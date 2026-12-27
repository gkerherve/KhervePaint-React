// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// Shapes made one: joined, cut out, crossed. The lowest gives its look and
// its place; what lies on it is used up.
import { combine, type BoolOp, type Region } from '../core/paint/boolean.ts'
import { centerOrigin, isLine, itemToParent, makePath, mapPt, matMul, outlinePath, pen, type BrushDict, type Cmd, type Item, type Mat, type PenDict } from '../core/paint/paintModel.ts'
import { removeItems } from '../core/paint/paintOps.ts'
import { capture, pullStyle, scene, selection, selectNew } from './doc.ts'
import { toast } from './store.ts'

const mapped = (cmds: Cmd[], m: Mat): Cmd[] => cmds.map(c => {
  const out: (string | number)[] = [c[0]]
  for (let i = 1; i < c.length; i += 2) { const p = mapPt(m, { x: c[i] as number, y: c[i + 1] as number }); out.push(p.x, p.y) }
  return out as unknown as Cmd
})
export function regionOf(it: Item, m: Mat = [1, 0, 0, 1, 0, 0]): Region {
  const own = matMul(itemToParent(it), m)
  if (it.type === 'group') return it.children.flatMap(c => regionOf(c, own))
  if (isLine(it)) return []
  const p = outlinePath(it)
  return p && p.length > 2 ? [mapped(p, own)] : []
}
const looks = (it: Item): { pen: PenDict, brush: BrushDict } | null => (it.type === 'group' ? it.children.map(looks).find(l => l) ?? null : 'brush' in it ? { pen: it.pen, brush: it.brush } : null)

export function combineShapes(op: BoolOp): void {
  const why = combineItems(selection(), op)
  if (typeof why === 'string') toast(why)
}
// The new shape, or why there is none.
export function combineItems(list: Item[], op: BoolOp): Item | string {
  const all = scene().items
  const items = list.map(it => ({ it, region: regionOf(it) })).filter(q => q.region.length).sort((a, b) => all.indexOf(a.it) - all.indexOf(b.it))
  if (items.length < 2) return 'Pick two closed shapes or more first.'
  const cmds = combine(items.map(q => q.region), op)
  if (!cmds.length) return op === 'intersect' ? 'These shapes do not overlap.' : 'Nothing would be left of the shape.'
  const low = items[0].it
  const look = looks(low)
  const made = makePath(cmds, { ...(look?.pen ?? pen()) }, structuredClone(look?.brush ?? null))
  Object.assign(made, { opacity: low.opacity, z: low.z, ...(low.id ? { id: low.id } : {}), ...(low.layer ? { layer: low.layer } : {}), ...(low.name ? { name: low.name } : {}) })
  centerOrigin(made)
  all.splice(all.indexOf(low), 0, made)
  removeItems(scene(), items.map(q => q.it))
  selectNew([made])
  pullStyle(made)
  capture()
  return made
}
