// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// Freehand strokes: the points the pen left, thinned and made into smooth
// curves; a brush whose width follows the pressure (or the speed, with a
// mouse); and curves through clicked points.
import type { Cmd, Pt } from '../core/paint/paintModel.ts'

export interface Dot { x: number, y: number, p: number }

// Ramer–Douglas–Peucker: the fewest points that keep the shape.
export function thin<T extends Pt>(pts: T[], tol: number): T[] {
  if (pts.length < 3) return pts
  const keep = new Uint8Array(pts.length)
  keep[0] = keep[pts.length - 1] = 1
  const stack: [number, number][] = [[0, pts.length - 1]]
  while (stack.length) {
    const [a, b] = stack.pop()!
    const [p, q] = [pts[a], pts[b]]
    const l = Math.hypot(q.x - p.x, q.y - p.y)
    let far = 0
    let at = -1
    for (let i = a + 1; i < b; i++) {
      const d = l < 1e-9 ? Math.hypot(pts[i].x - p.x, pts[i].y - p.y) : Math.abs((q.x - p.x) * (pts[i].y - p.y) - (q.y - p.y) * (pts[i].x - p.x)) / l
      if (d > far) { far = d; at = i }
    }
    if (at > 0 && far > tol) { keep[at] = 1; stack.push([a, at], [at, b]) }
  }
  return pts.filter((_, i) => keep[i])
}

// A smooth curve through every point (Catmull–Rom, as Béziers).
export function through(pts: Pt[], closed = false): Cmd[] {
  if (!pts.length) return []
  const n = pts.length
  const out: Cmd[] = [['M', pts[0].x, pts[0].y]]
  if (n === 2) return [...out, ['L', pts[1].x, pts[1].y]]
  const g = (i: number) => (closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))])
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)]
    out.push(['C', b.x + (c.x - a.x) / 6, b.y + (c.y - a.y) / 6, c.x - (d.x - b.x) / 6, c.y - (d.y - b.y) / 6, c.x, c.y])
  }
  return out
}
export const polyline = (pts: Pt[], closed = false): Cmd[] =>
  [...pts.map((p, i): Cmd => [i ? 'L' : 'M', p.x, p.y]), ...(closed ? [['L', pts[0].x, pts[0].y] as Cmd] : [])]

export const pencilPath = (dots: Dot[], tol: number): Cmd[] => through(thin(even(dots, 2), tol))

// A running mean, so a shaky hand draws a steady line.
function even(dots: Dot[], r: number): Dot[] {
  return dots.map((d, i) => {
    if (i === 0 || i === dots.length - 1) return d
    let [x, y, p, n] = [0, 0, 0, 0]
    for (let k = Math.max(0, i - r); k <= Math.min(dots.length - 1, i + r); k++) { x += dots[k].x; y += dots[k].y; p += dots[k].p; n++ }
    return { x: x / n, y: y / n, p: p / n }
  })
}

// The outline of a brush stroke `width` wide at full pressure.
export function brushPath(dots: Dot[], width: number, tol: number): Cmd[] {
  const pts = thin(even(dots, 2), tol)
  if (pts.length < 2) {
    const [p, r] = [dots[0], width / 2]
    const k = r * 0.5523
    return [['M', p.x + r, p.y], ['C', p.x + r, p.y + k, p.x + k, p.y + r, p.x, p.y + r], ['C', p.x - k, p.y + r, p.x - r, p.y + k, p.x - r, p.y],
      ['C', p.x - r, p.y - k, p.x - k, p.y - r, p.x, p.y - r], ['C', p.x + k, p.y - r, p.x + r, p.y - k, p.x + r, p.y]]
  }
  const left: Pt[] = []
  const right: Pt[] = []
  pts.forEach((p, i) => {
    const [a, b] = [pts[Math.max(0, i - 1)], pts[Math.min(pts.length - 1, i + 1)]]
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1
    // The ends taper, as a lifted brush does.
    const end = Math.min(1, 0.25 + 0.75 * Math.min(i, pts.length - 1 - i) / Math.min(3, pts.length / 2))
    const r = width / 2 * p.p * end
    const [nx, ny] = [-(b.y - a.y) / l * r, (b.x - a.x) / l * r]
    left.push({ x: p.x + nx, y: p.y + ny })
    right.push({ x: p.x - nx, y: p.y - ny })
  })
  const back = through(right.reverse())
  return [...through(left), ['L', right[0].x, right[0].y], ...back.slice(1), ['L', left[0].x, left[0].y]]
}
// A mouse has no pressure: fast strokes are thinner.
export const speedPressure = (speed: number, last: number) => last * 0.7 + 0.3 * Math.max(0.35, Math.min(1, 1.15 - speed * 0.32))

// Move one corner of a path, its curve handles with it.
export function movePoint(cmds: Cmd[], i: number, p: Pt): Cmd[] {
  const old = cmds[i]
  const n = old.length
  const [dx, dy] = [p.x - (old[n - 2] as number), p.y - (old[n - 1] as number)]
  const out = cmds.map(c => [...c]) as (string | number)[][]
  out[i][n - 2] = p.x
  out[i][n - 1] = p.y
  if (old[0] === 'C') { out[i][3] = old[3] + dx; out[i][4] = old[4] + dy }
  if (cmds[i + 1]?.[0] === 'C') { (out[i + 1][1] as number) += dx; (out[i + 1][2] as number) += dy }
  // A closed outline's first and last corner are one.
  const last = cmds[cmds.length - 1]
  if (i === 0 && cmds.length > 2) {
    const m = last.length
    if (Math.hypot((last[m - 2] as number) - (old[n - 2] as number), (last[m - 1] as number) - (old[n - 1] as number)) < 1e-3) {
      const o = out[out.length - 1]
      o[m - 2] = p.x; o[m - 1] = p.y
      if (last[0] === 'C') { (o[3] as number) += dx; (o[4] as number) += dy }
    }
  }
  return out as unknown as Cmd[]
}
