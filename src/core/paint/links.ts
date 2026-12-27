// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// Lines and arrows held by the objects they join. An end sits on the
// object's outline, on the way to the other end, or at the middle of a side
// or a corner when it was put there; when the object moves, is resized or
// turned, the end goes with it.
import {
  boundingRect, flatten, hasPen, IDENTITY, isLine, itemToParent, mapPt, matInvert, matMul, outlinePath, penIsNone, sceneBoundingRect,
  type Item, type LineItem, type Mat, type Pt, type Rect, type Scene,
} from './paintModel.ts'
import { newId, type LinkEnd, type Tags } from './paintTags.ts'

type Placed = { it: Item; m: Mat }
const linkOf = (it: Item, k: 'from' | 'to'): LinkEnd | undefined => (it as Tags)[k]
export const isLinked = (it: Item): boolean => isLine(it) && !!(linkOf(it, 'from') || linkOf(it, 'to'))
// Something an arrow can hold on to.
export const canHold = (it: Item): boolean => !isLine(it)

// The outlines of an object, mapped by `m` (its parent's place).
export function outlines(it: Item, m: Mat = IDENTITY): Pt[][] {
  const own = matMul(itemToParent(it), m)
  if (it.type === 'group') return it.children.flatMap(c => outlines(c, own))
  const cmds = isLine(it) ? null : outlinePath(it)
  if (cmds?.length) return flatten(cmds, 24).map(l => l.map(p => mapPt(own, p)))
  const r = boundingRect(it)
  return [corners(r).map(p => mapPt(own, p))]
}
const corners = (r: Rect): Pt[] => [{ x: r.x, y: r.y }, { x: r.x + r.w, y: r.y }, { x: r.x + r.w, y: r.y + r.h }, { x: r.x, y: r.y + r.h }, { x: r.x, y: r.y }]
const shapeBox = (it: Item): Rect => (it.type === 'rect' || it.type === 'ellipse' || it.type === 'roundrect' || it.type === 'arc' ? { x: it.x, y: it.y, w: it.w, h: it.h } : boundingRect(it))

// The places an end can be put: the middles of the sides and the corners.
export const PLACES: [number, number][] = [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5], [0, 0], [1, 0], [1, 1], [0, 1]]
const SIDES = PLACES.slice(0, 4)
export function placesOf(it: Item): [number, number][] {
  if (it.type === 'ellipse') return SIDES
  if (it.type !== 'polygon' || it.points.length > 16) return PLACES
  // The corners a polygon has, and the middles of its edges.
  const r = boundingRect(it)
  const n = it.points.length
  return it.points.flatMap((p, i) => { const q = it.points[(i + 1) % n]; return [p, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]] }).map(([x, y]) => [(x - r.x) / Math.max(r.w, 1e-9), (y - r.y) / Math.max(r.h, 1e-9)])
}
export function placeOf(it: Item, at: [number, number], m: Mat = IDENTITY): Pt {
  const r = shapeBox(it)
  return mapPt(matMul(itemToParent(it), m), { x: r.x + at[0] * r.w, y: r.y + at[1] * r.h })
}

// Where the way from `from` (inside) to `to` leaves the object.
export function leaves(it: Item, from: Pt, to: Pt, m: Mat = IDENTITY): Pt {
  const [dx, dy] = [to.x - from.x, to.y - from.y]
  const len = Math.hypot(dx, dy)
  if (len < 1e-9) return from
  let best = 0
  for (const line of outlines(it, m)) {
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]]
      const [ex, ey] = [b.x - a.x, b.y - a.y]
      const det = dx * ey - dy * ex
      if (Math.abs(det) < 1e-12) continue
      const t = ((a.x - from.x) * ey - (a.y - from.y) * ex) / det
      const u = ((a.x - from.x) * dy - (a.y - from.y) * dx) / det
      if (u >= -1e-9 && u <= 1 + 1e-9 && t > best) best = t
    }
  }
  // Not inside its own line: the tip touches the outer edge of it.
  const pen = hasPen(it) && !penIsNone(it.pen) ? it.pen.width / 2 * it.scale : 0
  const t = Math.min(best + pen / len, best > 0 ? Math.max(best, 1) : 0)
  return { x: from.x + dx * t, y: from.y + dy * t }
}

function index(s: Scene): Map<string, Placed> {
  const out = new Map<string, Placed>()
  const walk = (items: Item[], m: Mat) => {
    for (const it of items) {
      const id = (it as Tags).id
      if (id && !out.has(id)) out.set(id, { it, m })
      if (it.type === 'group') walk(it.children, matMul(itemToParent(it), m))
    }
  }
  walk(s.items, IDENTITY)
  return out
}
const middle = (p: Placed): Pt => placeOf(p.it, [0.5, 0.5], p.m)

// Put every attached end where its object is now. Returns the lines that
// changed.
export function follow(s: Scene): Item[] {
  const lines = s.items.filter((it): it is LineItem => isLinked(it))
  if (!lines.length) return []
  const all = index(s)
  const changed: Item[] = []
  for (const it of lines) {
    const t = it as LineItem & Tags
    const get = (k: 'from' | 'to') => {
      const l = t[k]
      const p = l && all.get(l.id)
      if (l && (!p || p.it === it)) { delete t[k]; return null }   // its object is gone
      return p ?? null
    }
    const [a, b] = [get('from'), get('to')]
    if (!a && !b) continue
    const m = itemToParent(it)
    const old: [Pt, Pt] = [mapPt(m, { x: it.x1, y: it.y1 }), mapPt(m, { x: it.x2, y: it.y2 })]
    const bend = it.bend ? mapPt(m, { x: it.bend[0], y: it.bend[1] }) : null
    // Which way each end looks: at the other end, or at the bend.
    const rough: [Pt, Pt] = [a ? (t.from!.at ? placeOf(a.it, t.from!.at, a.m) : middle(a)) : old[0], b ? (t.to!.at ? placeOf(b.it, t.to!.at, b.m) : middle(b)) : old[1]]
    const was: [Pt, Pt] = [a && t.from!.was ? { x: t.from!.was[0], y: t.from!.was[1] } : rough[0], b && t.to!.was ? { x: t.to!.was[0], y: t.to!.was[1] } : rough[1]]
    const curve = bend ? carry(bend, was, rough) : null
    if (a) t.from = { ...t.from!, was: [rough[0].x, rough[0].y] }
    if (b) t.to = { ...t.to!, was: [rough[1].x, rough[1].y] }
    const p1 = a && !t.from!.at ? leaves(a.it, rough[0], curve ?? rough[1], a.m) : rough[0]
    const p2 = b && !t.to!.at ? leaves(b.it, rough[1], curve ?? rough[0], b.m) : rough[1]
    if (Math.hypot(p1.x - old[0].x, p1.y - old[0].y) < 0.01 && Math.hypot(p2.x - old[1].x, p2.y - old[1].y) < 0.01) continue

    Object.assign(it, { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, pos: { x: 0, y: 0 }, rotation: 0, scale: 1 })
    delete it.matrix
    if (curve) it.bend = [curve.x, curve.y]
    const r = boundingRect(it)
    it._origin = { x: r.x + r.w / 2, y: r.y + r.h / 2 }
    changed.push(it)
  }
  return changed
}
// The bend goes along when the ends move: turned and stretched with them.
function carry(p: Pt, was: [Pt, Pt], now: [Pt, Pt]): Pt {
  const [ax, ay] = [was[1].x - was[0].x, was[1].y - was[0].y]
  const [bx, by] = [now[1].x - now[0].x, now[1].y - now[0].y]
  const d = ax * ax + ay * ay
  if (d < 1e-9) return { x: (now[0].x + now[1].x) / 2, y: (now[0].y + now[1].y) / 2 }
  const [c, s] = [(ax * bx + ay * by) / d, (ax * by - ay * bx) / d]
  const [x, y] = [p.x - was[0].x, p.y - was[0].y]
  return { x: now[0].x + c * x - s * y, y: now[0].y + s * x + c * y }
}

// What an end let go at `p` would hold: a place of the topmost object near
// it, the point of its outline, or (well inside a small object) the object
// itself. A big one can be drawn over: `small` is the most it can cover.
export interface Held { it: Item; at?: [number, number]; p: Pt }
export function holdAt(items: Item[], p: Pt, near: number, small: number, not?: Item): Held | null {
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i]
    if (it === not || !canHold(it)) continue
    const r = sceneBoundingRect(it)
    if (p.x < r.x - near || p.x > r.x + r.w + near || p.y < r.y - near || p.y > r.y + r.h + near) continue
    let best: Held & { d: number } | null = null
    for (const at of placesOf(it)) {
      const q = placeOf(it, at)
      const d = Math.hypot(q.x - p.x, q.y - p.y)
      if (d <= near && (!best || d < best.d)) best = { it, at, p: q, d }
    }
    if (best) return { it, at: best.at, p: best.p }
    const lines = outlines(it)
    const q = nearest(lines, p)
    if (q && Math.hypot(q.x - p.x, q.y - p.y) <= near) {
      const b = shapeBox(it)
      const l = mapPt(matInvert(itemToParent(it)), q)
      return { it, at: [(l.x - b.x) / Math.max(b.w, 1e-9), (l.y - b.y) / Math.max(b.h, 1e-9)], p: q }
    }
    if (r.w * r.h <= small && it.type !== 'image' && within(it, lines, p)) return { it, p }
  }
  return null
}
function nearest(lines: Pt[][], p: Pt): Pt | null {
  let best: Pt | null = null
  let d = Infinity
  for (const l of lines) for (let i = 1; i < l.length; i++) {
    const [a, b] = [l[i - 1], l[i]]
    const [x, y] = [b.x - a.x, b.y - a.y]
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * x + (p.y - a.y) * y) / (x * x + y * y || 1)))
    const q = { x: a.x + t * x, y: a.y + t * y }
    const e = Math.hypot(q.x - p.x, q.y - p.y)
    if (e < d) { d = e; best = q }
  }
  return best
}
function within(it: Item, lines: Pt[][], p: Pt): boolean {
  if (it.type === 'group' || it.type === 'text') {
    const r = sceneBoundingRect(it)
    return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h
  }
  let odd = false
  for (const l of lines) for (let i = 0, j = l.length - 1; i < l.length; j = i++) {
    if ((l[i].y > p.y) !== (l[j].y > p.y) && p.x < (l[j].x - l[i].x) * (p.y - l[i].y) / (l[j].y - l[i].y) + l[i].x) odd = !odd
  }
  return odd
}
export function hold(line: Item, end: 'from' | 'to', on: Held | null): void {
  const t = line as Tags
  if (!on) { delete t[end]; return }
  const other = t[end === 'from' ? 'to' : 'from']
  const target = on.it as Tags
  target.id ??= newId()
  // Both ends on one object only at two different places of it.
  if (other?.id === target.id && !(on.at && other.at)) { delete t[end]; return }
  t[end] = { id: target.id, ...(on.at ? { at: on.at } : {}) }
}
// Join two objects with a line already on the page.
export function join(line: Item, a: Item, b: Item): void { hold(line, 'from', { it: a, p: middleOf(a) }); hold(line, 'to', { it: b, p: middleOf(b) }) }
export const middleOf = (it: Item): Pt => placeOf(it, [0.5, 0.5])
// A line moved by hand lets go of the objects that did not move with it.
export function letGo(moved: Item[]): void {
  const with_ = new Set<string>()
  const walk = (items: Item[]) => { for (const it of items) { const id = (it as Tags).id; if (id) with_.add(id); if (it.type === 'group') walk(it.children) } }
  walk(moved)
  for (const it of moved) for (const k of ['from', 'to'] as const) { const l = (it as Tags)[k]; if (l && !with_.has(l.id)) delete (it as Tags)[k] }
}
