// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// What belongs to something else is brought up to date after each change:
// attached arrows, scale bars, measured areas, panel letters. Returns the
// objects that changed.
import {
  boundingRect, centerOrigin, itemToParent, mapPt, matInvert, matMul, sceneBoundingRect,
  type GroupItem, type Item, type Mat, type Scene,
} from '../paint/paintModel.ts'
import { follow } from '../paint/links.ts'
import { groupFrom } from '../three/solids.ts'
import type { SymbolSpec } from '../paint/paintSymbols.ts'
import { plotSpecs, type Plot } from './plot.ts'
import { areaLabel, barLength, barSpecs, barWidth, pictures, type ScaleBar } from './measure.ts'

// A group drawn again from specs, its middle staying where it is.
export function refill(g: GroupItem, specs: Record<string, unknown>[]): void {
  const r = boundingRect(g)
  const at = mapPt(itemToParent(g), { x: r.x + r.w / 2, y: r.y + r.h / 2 })
  g.children = groupFrom(specs as unknown as SymbolSpec[], 0, { x: 0, y: 0 }).children
  centerOrigin(g)
  moveMiddle(g, at)
}
export function moveMiddle(g: Item, at: { x: number; y: number }): void {
  const r = boundingRect(g)
  const p = mapPt(itemToParent(g), { x: r.x + r.w / 2, y: r.y + r.h / 2 })
  g.pos = { x: g.pos.x + at.x - p.x, y: g.pos.y + at.y - p.y }
}
export const middle = (it: Item) => { const r = boundingRect(it); return mapPt(itemToParent(it), { x: r.x + r.w / 2, y: r.y + r.h / 2 }) }

// A graph pulled wider or taller is drawn again in its new size, its
// letters staying as they are.
function syncPlots(s: Scene, changed: Item[]): void {
  for (const g of s.items) {
    if (g.type !== 'group' || !g.plot || !g.matrix) continue
    const x = g.matrix
    const [sx, sy] = [Math.hypot(x[0], x[1]), Math.hypot(x[2], x[3])]
    if (Math.abs(sx - 1) < 1e-6 && Math.abs(sy - 1) < 1e-6) continue
    const p = g.plot as Plot
    const r = boundingRect(g)
    const at = middle(g)
    const [least, tall] = [p.size * 4, p.size * 3]
    g.plot = { ...p, w: Math.max(least, p.w + (sx - 1) * r.w), h: Math.max(tall, p.h + (sy - 1) * r.h) }
    delete g.matrix
    refill(g, plotSpecs(g.plot as Plot))
    moveMiddle(g, at)
    changed.push(g)
  }
}
function syncBars(s: Scene, changed: Item[], live: boolean): void {
  const bars = s.items.filter((it): it is GroupItem => it.type === 'group' && !!it.scalebar)
  if (!bars.length) return
  const pics = pictures(s)
  for (const g of bars) {
    const b = g.scalebar as ScaleBar
    const next = { ...b }
    let dirty = false
    const pic = b.image ? pics.find(p => p.it.id === b.image) : undefined
    if (b.image && !pic) { delete next.image; delete next.m; dirty = true }   // its picture is gone or hidden
    if (pic?.it.calib) {
      const m = pic.m
      const per = pic.it.calib.per / Math.hypot(m[0], m[1])
      if (Math.abs(per - b.per) > 1e-9 * per || pic.it.calib.unit !== b.perUnit) { next.per = per; next.perUnit = pic.it.calib.unit; dirty = true }
      const was = b.m as Mat | undefined
      if (!was || was.some((v, i) => Math.abs(v - m[i]) > 1e-6)) {
        if (was) moveMiddle(g, mapPt(matMul(matInvert(was), m), middle(g)))
        next.m = [...m]
        dirty = true
      }
    }
    // Pulled longer or shorter: the next round length that fits.
    const x = g.matrix
    if (!live && x && (Math.abs(x[0] - 1) > 1e-6 || Math.abs(x[3] - 1) > 1e-6)) {
      if (Math.abs(x[0] - 1) > 1e-6) Object.assign(next, barLength(barWidth(b) * Math.abs(x[0]) * 1.02, next))
      const at = middle(g)
      delete g.matrix
      moveMiddle(g, at)
      dirty = true
    }
    if (!dirty) continue
    g.scalebar = next
    refill(g, barSpecs(next))
    changed.push(g)
  }
}
function syncAreas(s: Scene, changed: Item[]): void {
  for (const it of s.items) {
    if (!it.measure || !('label' in it || it.type === 'polygon' || it.type === 'rect' || it.type === 'ellipse' || it.type === 'roundrect' || it.type === 'arc')) continue
    const text = areaLabel(it, s.dpi)
    const l = it as { label?: string }
    if (l.label !== text) { l.label = text; changed.push(it) }
  }
}
function syncPanels(s: Scene, changed: Item[]): void {
  const letters = s.items.filter(it => it.panel)
  if (!letters.length) return
  const byId = new Map(s.items.map(it => [it.id, it]))
  for (const t of letters) {
    const p = t.panel!
    const on = byId.get(p.of)
    if (!on) { delete t.panel; continue }
    const r = sceneBoundingRect(on)
    const [dx, dy] = [r.x - p.b[0], r.y - p.b[1]]
    if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) continue
    t.pos = { x: t.pos.x + dx, y: t.pos.y + dy }
    t.panel = { ...p, b: [r.x, r.y] }
    changed.push(t)
  }
}

export function syncFigures(s: Scene, live = false): Item[] {
  const changed: Item[] = follow(s)
  if (!live) syncPlots(s, changed)
  syncBars(s, changed, live)
  syncAreas(s, changed)
  syncPanels(s, changed)
  return changed
}
