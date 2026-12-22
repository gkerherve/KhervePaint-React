// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
// The drawing editor's pointer geometry and pixel work (from KherveTeX-React's
// DrawingDialog): browser text metrics for the engine, selection handles,
// hit testing, the canvas render behind the bucket and the colour picker,
// and the bucket's scanline flood.
import {
  boundingRect, curvePath, flatten, isLine, itemToParent, mapPt, matInvert, outlinePath, rectCenter, setTextMetrics,
  type BrushDict, type Item, type LineItem, type PenDict, type Pt, type Rect,
} from '../core/paint/paintModel.ts'

// ------------------------------------------------------------ text metrics
// QFontMetrics from the browser's own layout, so text items and labels
// size as they draw (the engine's default metrics are a rough estimate).
let measureCtx: CanvasRenderingContext2D | null = null
export function installBrowserTextMetrics(): void {
  if (measureCtx || typeof document === 'undefined') return
  measureCtx = document.createElement('canvas').getContext('2d')
  if (!measureCtx) return
  const css = (f: { family: string; px: number; bold: boolean; italic: boolean }) =>
    `${f.italic ? 'italic ' : ''}${f.bold ? 'bold ' : ''}${f.px}px "${f.family}", Helvetica, Arial, sans-serif`
  setTextMetrics({
    width: (t, f) => { measureCtx!.font = css(f); return measureCtx!.measureText(t).width },
    ascent: f => { measureCtx!.font = css(f); const m = measureCtx!.measureText('Hg'); return m.fontBoundingBoxAscent ?? f.px * 0.77 },
    lineHeight: f => {
      measureCtx!.font = css(f)
      const m = measureCtx!.measureText('Hg')
      return (m.fontBoundingBoxAscent ?? f.px * 0.77) + (m.fontBoundingBoxDescent ?? f.px * 0.23) + 1
    },
  })
}

// ------------------------------------------------------------ handles
export type HandleKind = 'line' | 'polygon' | 'box' | 'scale' | 'gbox' | 'rotate'
export interface Handle { role: string; p: Pt; round?: boolean }
const BOX_ROLES = ['nw', 'ne', 'se', 'sw', 'n', 's', 'e', 'w']

export function handleKind(it: Item, rotate: boolean): HandleKind {
  if (rotate) return 'rotate'
  if (it.type === 'group' || it.type === 'image') return 'gbox'
  if (isLine(it)) return 'line'
  if (it.type === 'polygon') return 'polygon'
  if (it.type === 'rect' || it.type === 'ellipse' || it.type === 'roundrect' || it.type === 'arc') return 'box'
  return 'scale'
}

export function boxAnchor(r: Rect, role: string): Pt {
  const cx = r.x + r.w / 2
  const cy = r.y + r.h / 2
  return ({ nw: { x: r.x, y: r.y }, ne: { x: r.x + r.w, y: r.y }, se: { x: r.x + r.w, y: r.y + r.h },
    sw: { x: r.x, y: r.y + r.h }, n: { x: cx, y: r.y }, s: { x: cx, y: r.y + r.h }, e: { x: r.x + r.w, y: cy },
    w: { x: r.x, y: cy } } as Record<string, Pt>)[role]
}

export function handlesFor(it: Item, kind: HandleKind): Handle[] {
  const m = itemToParent(it)
  const to = (p: Pt) => mapPt(m, p)
  if (kind === 'rotate') {
    const br = boundingRect(it)
    const c = rectCenter(br)
    return [{ role: 'rotate', p: to({ x: c.x, y: br.y - 22 }), round: true }, { role: 'centre', p: to(c) }]
  }
  if (kind === 'line') {
    const li = it as LineItem
    const out: Handle[] = [{ role: 'p1', p: to({ x: li.x1, y: li.y1 }) }, { role: 'p2', p: to({ x: li.x2, y: li.y2 }) }]
    if (li.type !== 'dimension') {
      const mid = { x: (li.x1 + li.x2) / 2, y: (li.y1 + li.y2) / 2 }
      const p = li.bend ? { x: (mid.x + li.bend[0]) / 2, y: (mid.y + li.bend[1]) / 2 } : mid
      out.push({ role: 'mid', p: to(p), round: true })
    }
    return out
  }
  if (kind === 'polygon') {
    return (it as { points: [number, number][] }).points.map((q, i) => ({ role: String(i), p: to({ x: q[0], y: q[1] }) }))
  }
  const r = kind === 'box' ? { x: (it as { x: number }).x, y: (it as { y: number }).y, w: (it as { w: number }).w, h: (it as { h: number }).h }
    : boundingRect(it)
  const roles = kind === 'scale' ? ['nw', 'ne', 'se', 'sw'] : BOX_ROLES
  return roles.map(role => ({ role, p: to(boxAnchor(r, role)) }))
}

// ------------------------------------------------------------ helpers
export const rectsMeet = (a: Rect, b: Rect) => a.x <= b.x + b.w && b.x <= a.x + a.w && a.y <= b.y + b.h && b.y <= a.y + a.h

function segDist(p: Pt, a: Pt, b: Pt): number {
  const vx = b.x - a.x
  const vy = b.y - a.y
  const l2 = vx * vx + vy * vy
  const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / l2)) : 0
  return Math.hypot(p.x - a.x - t * vx, p.y - a.y - t * vy)
}

function insidePolys(polys: Pt[][], p: Pt): boolean {
  let inside = false
  for (const poly of polys) {
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i]
      const b = poly[j]
      if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) inside = !inside
    }
  }
  return inside
}

// The item's shape under the pointer: an outline for hollow shapes (a
// filled or labelled one keeps its clickable interior), the pen's ribbon
// at least 8 px wide for lines.
export function hitItem(it: Item, scenePt: Pt, tol: number): boolean {
  const p = mapPt(matInvert(itemToParent(it)), scenePt)
  if (it.type === 'group') return it.children.some(c => hitItem(c, p, tol))
  if (it.type === 'text' || it.type === 'image') {
    const r = boundingRect(it)
    return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h
  }
  if (isLine(it)) {
    const half = Math.max(it.pen.width, 8) / 2 + tol
    return flatten(curvePath(it)).some(line => line.some((q, i) => i > 0 && segDist(p, line[i - 1], q) <= half))
  }
  const path = outlinePath(it) ?? []
  const polys = flatten(path)
  const half = Math.max((it as { pen: PenDict }).pen.width, 8) / 2 + tol
  if (polys.some(line => line.some((q, i) => i > 0 && segDist(p, line[i - 1], q) <= half))) return true
  const hollow = (it as { brush: BrushDict }).brush === null && !(it as { label?: string }).label
  return !hollow && insidePolys(polys, p)
}

export async function svgToCanvas(svg: string, w: number, h: number, white = true): Promise<HTMLCanvasElement | null> {
  const img = new Image()
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
  try { await img.decode() } catch { return null }
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  if (white) {
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, w, h)
  }
  ctx.drawImage(img, 0, 0, w, h)
  return canvas
}

// fill.flood_runs: a scanline flood of similar colour from (sx, sy).
export function floodRuns(img: ImageData, sx: number, sy: number, tol: number): [number, number, number][] {
  const { width: w, height: h, data } = img
  const base = (sy * w + sx) * 4
  const [tr, tg, tb] = [data[base], data[base + 1], data[base + 2]]
  const match = (x: number, y: number) => {
    const i = (y * w + x) * 4
    return Math.abs(data[i] - tr) <= tol && Math.abs(data[i + 1] - tg) <= tol && Math.abs(data[i + 2] - tb) <= tol
  }
  const visited = new Uint8Array(w * h)
  const runs: [number, number, number][] = []
  const stack: [number, number][] = [[sx, sy]]
  while (stack.length) {
    const [x, y] = stack.pop()!
    const row = y * w
    if (visited[row + x] || !match(x, y)) continue
    let xl = x
    while (xl > 0 && !visited[row + xl - 1] && match(xl - 1, y)) xl--
    let xr = x
    while (xr < w - 1 && !visited[row + xr + 1] && match(xr + 1, y)) xr++
    for (let xx = xl; xx <= xr; xx++) visited[row + xx] = 1
    runs.push([y, xl, xr])
    for (let xx = xl; xx <= xr; xx++) {
      if (y > 0 && !visited[row - w + xx] && match(xx, y - 1)) stack.push([xx, y - 1])
      if (y < h - 1 && !visited[row + w + xx] && match(xx, y + 1)) stack.push([xx, y + 1])
    }
  }
  return runs
}

// Runs stacked with the same span merge into one rectangle.
export function mergeRuns(runs: [number, number, number][]): [[number, number], number, number][] {
  const sorted = [...runs].sort((a, b) => a[1] - b[1] || a[2] - b[2] || a[0] - b[0])
  const out: [[number, number], number, number][] = []
  for (const [y, xl, xr] of sorted) {
    const last = out[out.length - 1]
    if (last && last[1] === xl && last[2] === xr && last[0][1] === y - 1) last[0][1] = y
    else out.push([[y, y], xl, xr])
  }
  return out
}
