// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// The drawing's edits. Every finished change ends in capture(), which keeps
// a snapshot of the whole drawing, so everything that is saved is undoable
// and each action is one step.
import {
  centerOrigin, isLine, itemToParent, leaves, recenter, mapRect, sceneBoundingRect, vectorItems, rectUnion,
  type GroupItem, type Item, type PenDict, type Pt, type Rect, type Scene,
} from '../core/paint/paintModel.ts'
import {
  copyDicts, explodeItems, fitToContent, groupItems, mirrorItem, removeItems, reorder, spawn, ungroupItems,
} from '../core/paint/paintOps.ts'
import { dictToScene, sceneToDict } from '../core/paint/paintSvg.ts'
import { letGo } from '../core/paint/links.ts'
import type { EquationTag } from '../core/figure/equation.ts'
import type { Plot } from '../core/figure/plot.ts'
import { syncFigures } from '../core/figure/sync.ts'
import { isHidden, isLocked, sortLayers } from '../core/paint/paintTags.ts'
import type { ScaleBar } from '../core/figure/measure.ts'
import { currentBrush, type Style } from '../canvas/editorTools.ts'
import { getState, setState, toast } from './store.ts'

// ── drawing it again ──
// The canvas keeps each item's picture; `epoch` (all) and `touched` (one)
// say which are stale. Moving an item changes neither.
let epoch = 0
const versions = new WeakMap<Item, number>()
export const versionOf = (it: Item) => `${epoch}.${versions.get(it) ?? 0}`
export const touch = (it: Item) => { versions.set(it, (versions.get(it) ?? 0) + 1) }
export { recenter }
export const redraw = () => setState({ tick: getState().tick + 1 })
export const scene = () => getState().scene
export const selection = () => getState().sel

// ── history ──
const LIMIT = 200
let history: string[] = []
let at = 0
let saved = ''
const snapshot = () => JSON.stringify(sceneToDict(scene()))
// The drawing after its last finished change.
export const currentSnapshot = () => history[at]
const flags = () => ({ canUndo: at > 0, canRedo: at < history.length - 1, dirty: history[at] !== saved })

// The list itself is the stacking order, bottom to top: a new object pushed
// on it is on top, whatever the drawing was opened from or put in order.
function flattenStack(): void {
  const s = scene()
  s.items = sortLayers(s, vectorItems(s), getState().layer)
  for (const it of s.items) it.z = 0
}
// Attached arrows, scale bars, letters… go to where their objects are.
// `live`: while the pointer drags, pulled bars and graphs wait for its end.
export function followLinks(live = false): void { for (const it of syncFigures(scene(), live)) touch(it) }
// What can be picked and changed on the page.
export const liveItems = (s = scene()): Item[] => vectorItems(s).filter(it => !isHidden(s, it) && !isLocked(s, it))

export function resetHistory(clean = true): void {
  flattenStack()
  history = [snapshot()]
  at = 0
  saved = clean ? history[0] : ''
  epoch++
  setState({ ...flags(), sel: [], editing: null, mode: null, tick: getState().tick + 1 })
}
export function markSaved(): void { saved = history[at]; setState(flags()) }

export function capture(moved = false): void {
  if (!moved) epoch++
  followLinks()
  flattenStack()
  const now = snapshot()
  if (now !== history[at]) {
    history.splice(at + 1)
    history.push(now)
    if (history.length > LIMIT) history.shift()
    at = history.length - 1
  }
  setState({ ...flags(), tick: getState().tick + 1 })
}
function restore(i: number): void {
  if (i < 0 || i >= history.length) return
  // The same items stay picked, when they are still there.
  const order = vectorItems(scene())
  const picked = selection().map(x => order.indexOf(x))
  at = i
  const s = dictToScene(JSON.parse(history[i]))
  epoch++
  const items = vectorItems(s)
  const sel = items.length === order.length ? picked.filter(k => k >= 0).map(k => items[k]) : []
  setState({ scene: s, sel, editing: null, mode: null, ...flags(), tick: getState().tick + 1 })
}
export const undo = () => restore(at - 1)
export const redo = () => restore(at + 1)
// Drop what was done since the last capture(); true when there was any.
export function revert(): boolean {
  if (snapshot() === history[at]) return false
  restore(at)
  return true
}

// ── selection ──
export function select(sel: Item[]): void { setState({ sel, mode: null }) }
export function selectNew(items: Item[]): void { setState({ sel: items, mode: null, tool: 'pointer', placing: null }) }
export const selectAll = () => selectNew(liveItems())
export function boundsOf(items: Item[]): Rect | null {
  let r: Rect | null = null
  for (const it of items) { const b = inkRect(it); r = r ? rectUnion(r, b) : b }
  return r
}
// The shape itself, without the half pen width around it: what people
// measure and line up.
export function inkRect(it: Item): Rect {
  if (it.type === 'rect' || it.type === 'ellipse' || it.type === 'roundrect' || it.type === 'arc') return mapRect(itemToParent(it), { x: it.x, y: it.y, w: it.w, h: it.h })
  return sceneBoundingRect(it)
}

export function remove(items = selection()): void {
  if (!items.length) return
  removeItems(scene(), items)
  setState({ sel: selection().filter(x => !items.includes(x)), mode: null })
  capture()
}
let clip: Record<string, unknown>[] | null = null
let pasteShift = 0
export function copy(): void {
  if (!selection().length) return
  clip = copyDicts(selection())
  pasteShift = 0
  try { void navigator.clipboard?.writeText(JSON.stringify({ 'application/x-khervedoc-drawing-items': clip })).catch(() => {}) } catch { /* no clipboard */ }
}
export function cut(): void { copy(); remove() }
const step = () => Math.max(scene().width, scene().height) * 0.018
export function pasteItems(dicts: Record<string, unknown>[] | null = clip, where?: Pt): boolean {
  if (!dicts?.length) return false
  pasteShift += step()
  const made = spawn(scene(), dicts, where ? 0 : pasteShift)
  if (where) { const b = boundsOf(made)!; for (const it of made) it.pos = { x: it.pos.x + where.x - b.x - b.w / 2, y: it.pos.y + where.y - b.y - b.h / 2 } }
  selectNew(made)
  capture()
  return true
}
export function duplicate(): void {
  if (!selection().length) return
  selectNew(spawn(scene(), copyDicts(selection()), step()))
  capture()
}
export function group(): void { const g = groupItems(scene(), selection()); if (g) { select([g]); capture() } }
export function ungroup(): void {
  const groups = selection().filter((it): it is GroupItem => it.type === 'group')
  if (!groups.length) return
  select(ungroupItems(scene(), groups))
  capture()
}
// A group comes apart into its single shapes, all levels down; a shape
// into its edges.
export function explode(): void {
  let items = selection()
  let groups = items.filter((it): it is GroupItem => it.type === 'group')
  if (!groups.length) {
    const layer = items[0]?.layer
    const made = explodeItems(scene(), items)
    if (layer) for (const it of made) it.layer = layer
    if (made.length) { select(made); capture() }
    return
  }
  while (groups.length) {
    items = [...items.filter(it => it.type !== 'group'), ...ungroupItems(scene(), groups)]
    groups = items.filter((it): it is GroupItem => it.type === 'group')
  }
  select(items)
  capture()
}
export function mirror(horizontal: boolean): void {
  const items = selection()
  if (!items.length) return
  const b = boundsOf(items)!
  letGo(items)
  for (const it of items) {
    const a = inkRect(it)
    mirrorItem(it, horizontal)
    const n = inkRect(it)
    // Several items flip as one picture.
    const want = horizontal ? { x: 2 * b.x + b.w - a.x - a.w, y: a.y } : { x: a.x, y: 2 * b.y + b.h - a.y - a.h }
    it.pos = { x: it.pos.x + want.x - n.x, y: it.pos.y + want.y - n.y }
  }
  capture()
}
export function arrange(where: string): void {
  const order = vectorItems(scene())
  const items = selection().slice().sort((a, b) => order.indexOf(a) - order.indexOf(b))
  // Front and forward start from the top item, back and backward from the bottom.
  if (where === 'forward' || where === 'back') items.reverse()
  let any = false
  for (const it of items) any = reorder(scene(), it, where) || any
  if (any) capture()
}
export function nudge(dx: number, dy: number): void {
  if (!selection().length) return
  letGo(selection())
  for (const it of selection()) it.pos = { x: it.pos.x + dx, y: it.pos.y + dy }
  capture(true)
}
// Line the picked items up; one item lines up with the page.
export function align(how: string): void {
  const items = selection()
  if (!items.length) return
  const s = scene()
  letGo(items)
  const b = items.length === 1 ? { x: 0, y: 0, w: s.width, h: s.height } : boundsOf(items)!
  for (const it of items) {
    const r = inkRect(it)
    const dx = how === 'left' ? b.x - r.x : how === 'right' ? b.x + b.w - r.x - r.w : how === 'center' ? b.x + b.w / 2 - r.x - r.w / 2 : 0
    const dy = how === 'top' ? b.y - r.y : how === 'bottom' ? b.y + b.h - r.y - r.h : how === 'middle' ? b.y + b.h / 2 - r.y - r.h / 2 : 0
    it.pos = { x: it.pos.x + dx, y: it.pos.y + dy }
  }
  capture(true)
}
// Equal gaps between three items or more.
export function distribute(horizontal: boolean): void {
  const items = selection()
  if (items.length < 3) { toast('Pick three objects or more to space them evenly.'); return }
  letGo(items)
  const list = items.map(it => ({ it, r: inkRect(it) })).sort((a, b) => (horizontal ? a.r.x - b.r.x : a.r.y - b.r.y))
  const b = boundsOf(items)!
  const size = (r: Rect) => (horizontal ? r.w : r.h)
  const gap = (size(b) - list.reduce((n, l) => n + size(l.r), 0)) / (list.length - 1)
  let p = horizontal ? b.x : b.y
  for (const { it, r } of list) {
    if (horizontal) it.pos = { x: it.pos.x + p - r.x, y: it.pos.y }
    else it.pos = { x: it.pos.x, y: it.pos.y + p - r.y }
    p += size(r) + gap
  }
  capture(true)
}

// ── geometry typed in the panel ──
export function moveTo(it: Item, x: number | null, y: number | null): void {
  const r = inkRect(it)
  letGo([it])
  it.pos = { x: it.pos.x + (x === null ? 0 : x - r.x), y: it.pos.y + (y === null ? 0 : y - r.y) }
  capture(true)
}
export function rotateTo(it: Item, deg: number): void { letGo([it]); recenter(it); it.rotation = ((deg + 180) % 360 + 360) % 360 - 180; capture() }
export function resizeTo(it: Item, w: number, h: number): void {
  const r = inkRect(it)
  if (r.w < 1e-6 || r.h < 1e-6 && !isLine(it)) return
  letGo([it])
  scaleItem(it, w / Math.max(r.w, 1e-6), h / Math.max(r.h, 1e-6), { x: r.x, y: r.y })
  capture()
}
// Grow about a fixed point of the page; shapes keep their pen width.
export function scaleItem(it: Item, sx: number, sy: number, anchor: Pt): void {
  const before = inkRect(it)
  const want = { x: anchor.x + (before.x - anchor.x) * sx, y: anchor.y + (before.y - anchor.y) * sy }
  const quarter = Math.abs(Math.round(it.rotation / 90) % 2) === 1
  const [lx, ly] = quarter ? [sy, sx] : [sx, sy]
  if (it.type === 'rect' || it.type === 'ellipse' || it.type === 'roundrect' || it.type === 'arc') { it.w = Math.max(0.5, it.w * lx); it.h = Math.max(0.5, it.h * ly) }
  else if (it.type === 'polygon') it.points = it.points.map(([x, y]) => [x * lx, y * ly])
  else if (it.type === 'path') it.cmds = it.cmds.map(c => c.map((v, i) => (i === 0 ? v : (v as number) * (i % 2 ? lx : ly))) as typeof c)
  else if (isLine(it)) {
    Object.assign(it, { x1: it.x1 * lx, x2: it.x2 * lx, y1: it.y1 * ly, y2: it.y2 * ly })
    if (it.bend) it.bend = [it.bend[0] * lx, it.bend[1] * ly]
  } else if (it.type === 'text') it.scale = (it.scale || 1) * (Math.abs(sx - 1) > Math.abs(sy - 1) ? sx : sy)
  else {
    const m = it.matrix ?? [1, 0, 0, 1, 0, 0]
    it.matrix = [m[0] * lx, m[1] * ly, m[2] * lx, m[3] * ly, m[4] * lx, m[5] * ly]
  }
  centerOrigin(it)
  touch(it)
  const now = inkRect(it)
  it.pos = { x: it.pos.x + want.x - now.x, y: it.pos.y + want.y - now.y }
}

// ── style: the toolbar's, given to what is picked too ──
export function setStyle(patch: Partial<Style>): void { setState({ style: { ...getState().style, ...patch } }) }
function restyle(fn: (it: Item) => void): void {
  const items = leaves(selection())
  if (!items.length) return
  items.forEach(fn)
  capture()
}
const withPen = (it: Item, change: (p: PenDict) => void) => {
  const p = (it as { pen?: PenDict }).pen
  if (!p || it.type === 'image') return
  const next = { ...p }
  change(next)
  ;(it as { pen: PenDict }).pen = next
}
export function setPen(change: Partial<PenDict>): void {
  const pen = { ...getState().style.pen, none: undefined, ...change }
  if (!pen.none) delete pen.none
  if (!pen.dash || pen.dash === 'solid') delete pen.dash
  setStyle({ pen })
  restyle(it => {
    if (it.type === 'text') { if (change.color) it.color = change.color; return }
    withPen(it, p => { delete p.none; Object.assign(p, change); if (!p.none) delete p.none; if (!p.dash || p.dash === 'solid') delete p.dash })
  })
}
export function setFill(patch: Partial<Style>): void {
  setStyle({ fillEnabled: true, ...patch })
  const b = currentBrush(getState().style)
  restyle(it => { if (!isLine(it) && 'brush' in it) (it as { brush: unknown }).brush = structuredClone(b) })
}
export function setHead(head: string): void { setStyle({ arrowHead: head }); restyle(it => { if (it.type === 'arrow') it.head = head }) }
export function setFont(patch: Partial<Style>): void {
  setStyle(patch)
  restyle(it => {
    if (it.type === 'text') { for (const k of ['family', 'size', 'bold', 'italic'] as const) if (patch[k] !== undefined) (it as unknown as Record<string, unknown>)[k] = patch[k]; recenter(it) }
    else if ('label' in it) {
      const map = { family: 'labelFamily', size: 'labelSize', bold: 'labelBold', italic: 'labelItalic' } as const
      for (const k of Object.keys(map) as (keyof typeof map)[]) if (patch[k] !== undefined) (it as unknown as Record<string, unknown>)[map[k]] = patch[k]
    }
  })
}
export function edit(it: Item, patch: Record<string, unknown>): void { Object.assign(it, patch); recenter(it); capture() }

// The toolbar shows the one picked shape's style.
export function pullStyle(it: Item): void {
  const st = getState().style
  if (it.type === 'group' || it.type === 'image') return
  if (it.type === 'text') { setStyle({ family: it.family, size: Math.round(it.size * 10) / 10, bold: it.bold, italic: it.italic, pen: { ...st.pen, color: it.color } }); return }
  const patch: Partial<Style> = {}
  if (!it.pen.none) patch.pen = { ...it.pen }
  if (it.type === 'arrow') patch.arrowHead = it.head ?? 'filled'
  if (!isLine(it)) {
    const b = it.brush
    patch.fillEnabled = b !== null
    if (b && 'gradient' in b) Object.assign(patch, { fillColor: b.gradient.c1, fillColor2: b.gradient.c2, fillStyle: b.gradient.kind, fillAngle: b.gradient.angle ?? 90 })
    else if (b) Object.assign(patch, { fillColor: b.color, fillStyle: 'solid' })
  }
  setStyle(patch)
}

// ── the page ──
export function setPage(patch: Partial<Scene>): void { Object.assign(scene(), patch); capture() }
export function fitPage(): void {
  if (!vectorItems(scene()).length) return
  fitToContent(scene(), null, Math.round(scene().dpi / 25.4 * 2))
  capture()
}
// Another resolution, the same drawing: everything grows with it.
export function resizePage(w: number, h: number, dpi: number, scaleContent: boolean): void {
  const s = scene()
  if (scaleContent) {
    const k = Math.min(w / s.width, h / s.height)
    if (Math.abs(k - 1) > 1e-6) {
      for (const it of s.items) scaleWhole(it, k)
    }
  }
  Object.assign(s, { width: w, height: h, dpi })
  select([])
  capture()
}
// Everything about an item times k, its pens and letters too.
function scaleWhole(it: Item, k: number): void {
  if (it.type === 'group') for (const c of it.children) scaleWhole(c, k)
  const o = it._origin ?? { x: 0, y: 0 }
  it.pos = { x: it.pos.x * k, y: it.pos.y * k }
  it._origin = { x: o.x * k, y: o.y * k }
  if (it.type !== 'group' && 'pen' in it && it.pen) it.pen = { ...it.pen, width: it.pen.width * k }
  if (it.type === 'rect' || it.type === 'ellipse' || it.type === 'roundrect' || it.type === 'arc') {
    Object.assign(it, { x: it.x * k, y: it.y * k, w: it.w * k, h: it.h * k })
    if (it.radius) it.radius *= k
  } else if (it.type === 'polygon') it.points = it.points.map(([x, y]) => [x * k, y * k])
  else if (it.type === 'path') it.cmds = it.cmds.map(c => c.map((v, i) => (i === 0 ? v : (v as number) * k)) as typeof c)
  else if (isLine(it)) { Object.assign(it, { x1: it.x1 * k, y1: it.y1 * k, x2: it.x2 * k, y2: it.y2 * k }); if (it.bend) it.bend = [it.bend[0] * k, it.bend[1] * k] }
  else if (it.type === 'text') it.size *= k
  else if (it.type === 'image') it.scale = (it.scale || 1) * k
  if (it.type !== 'group' && 'label' in it && it.labelSize) it.labelSize *= k
  if (it.calib && it.type !== 'image') it.calib = { ...it.calib, per: it.calib.per / k }
  for (const e of ['from', 'to'] as const) if (it[e]?.was) it[e] = { ...it[e], was: [it[e].was![0] * k, it[e].was![1] * k] }
  if (it.panel) it.panel = { ...it.panel, b: [it.panel.b[0] * k, it.panel.b[1] * k] }
  if (it.type === 'group') {
    if (it.matrix) it.matrix = [it.matrix[0], it.matrix[1], it.matrix[2], it.matrix[3], it.matrix[4] * k, it.matrix[5] * k]
    for (const key of ['model_box']) if (typeof it[key as keyof GroupItem] === 'number') (it as unknown as Record<string, number>)[key] *= k
    if (it.solid) it.solid = { ...(it.solid as object), box: Number((it.solid as { box: number }).box) * k }
    if (it.equation) { const e = it.equation as EquationTag; it.equation = { ...e, size: e.size * k } }
    if (it.plot) { const p = it.plot as Plot; it.plot = { ...p, w: p.w * k, h: p.h * k, size: p.size * k, line: p.line * k } }
    if (it.scalebar) { const b = it.scalebar as ScaleBar; it.scalebar = { ...b, per: b.per / k, size: b.size * k, thick: b.thick * k, ...(b.m ? { m: b.m.map(v => v * k) } : {}) } }
    if (it.reaction) it.reaction = { ...(it.reaction as object), unit: Number((it.reaction as { unit?: number }).unit ?? 40) * k }
  }
  centerOrigin(it)
}
