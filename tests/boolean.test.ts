// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// Shapes joined, cut out and crossed, checked by their areas.
import { beforeEach, describe, expect, it } from 'vitest'
import * as doc from '../src/app/doc.ts'
import { combineShapes } from '../src/app/combine.ts'
import { setState } from '../src/app/store.ts'
import { combine, type BoolOp } from '../src/core/paint/boolean.ts'
import { centerOrigin, makeBox, newScene, outlinePath, pen, vectorItems, type Cmd, type PathItem } from '../src/core/paint/paintModel.ts'

const rect = (x: number, y: number, w: number, h: number): Cmd[] => [['M', x, y], ['L', x + w, y], ['L', x + w, y + h], ['L', x, y + h], ['L', x, y]]
const disc = (x: number, y: number, r: number): Cmd[] => outlinePath(makeBox('ellipse', { x: x - r, y: y - r, w: 2 * r, h: 2 * r }, pen()))!
const turned = (cmds: Cmd[], a: number): Cmd[] => cmds.map(c => { const o: (string | number)[] = [c[0]]; for (let i = 1; i < c.length; i += 2) { const [x, y] = [c[i] as number, c[i + 1] as number]; o.push(x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)) } return o as unknown as Cmd })
// Signed area by Green's rule, curves in fine steps: holes run the other way.
function area(cmds: Cmd[]): number {
  let s = 0, x = 0, y = 0, x0 = 0, y0 = 0
  const to = (u: number, v: number) => { s += x * v - u * y; x = u; y = v }
  for (const c of cmds) {
    if (c[0] === 'M') { to(x0, y0); [x, y, x0, y0] = [c[1], c[2], c[1], c[2]] }
    else if (c[0] === 'L') to(c[1], c[2])
    else { const [a, b] = [x, y]; for (let i = 1; i <= 200; i++) { const t = i / 200, u = 1 - t; to(u ** 3 * a + 3 * u * u * t * c[1] + 3 * u * t * t * c[3] + t ** 3 * c[5], u ** 3 * b + 3 * u * u * t * c[2] + 3 * u * t * t * c[4] + t ** 3 * c[6]) } }
  }
  to(x0, y0)
  return Math.abs(s / 2)
}
const loops = (c: Cmd[]) => c.filter(q => q[0] === 'M').length
const areas = (a: Cmd[], b: Cmd[]) => Object.fromEntries((['unite', 'cutout', 'intersect', 'exclude'] as BoolOp[]).map(op => [op, area(combine([[a], [b]], op))]))

describe('combine', () => {
  it('two rectangles that overlap', () => {
    const [a, b] = [rect(0, 0, 100, 100), rect(50, 50, 100, 100)]
    const r = areas(a, b)
    expect([r.unite, r.cutout, r.intersect, r.exclude].map(Math.round)).toEqual([17500, 7500, 2500, 15000])
    const u = combine([[a], [b]], 'unite')
    expect([loops(u), u.length]).toEqual([1, 9])
  })
  it('shapes side by side lose the edge between them', () => {
    const u = combine([[rect(0, 0, 50, 50)], [rect(50, 0, 50, 50)]], 'unite')
    expect(loops(u)).toBe(1)
    expect(Math.round(area(u))).toBe(5000)
    expect(u.length).toBe(5)
  })
  it('the same shape twice', () => {
    const r = areas(rect(0, 0, 100, 100), rect(0, 0, 100, 100))
    expect([r.unite, r.cutout, r.intersect, r.exclude].map(Math.round)).toEqual([10000, 0, 10000, 0])
  })
  it('a hole, and shapes apart', () => {
    const c = combine([[rect(0, 0, 100, 100)], [disc(50, 50, 20)]], 'cutout')
    expect(loops(c)).toBe(2)
    expect(area(c)).toBeCloseTo(10000 - Math.PI * 400, -1)
    expect(combine([[rect(0, 0, 10, 10)], [rect(50, 0, 10, 10)]], 'intersect')).toEqual([])
    expect(loops(combine([[rect(0, 0, 10, 10)], [rect(50, 0, 10, 10)]], 'unite'))).toBe(2)
  })
  it('curves stay curves', () => {
    const l = combine([[disc(0, 0, 100)], [disc(100, 0, 100)]], 'intersect')
    expect(l.filter(c => c[0] === 'L').length).toBe(0)
    expect(l.length).toBeLessThan(9)
    expect(Math.abs(area(l) - (2 * Math.PI / 3 - Math.sqrt(3) / 2) * 10000)).toBeLessThan(20)
  })
  it('three discs, everything adds up', () => {
    const d = [[disc(0, 0, 60)], [disc(50, 0, 60)], [disc(25, 40, 60)]]
    const u = area(combine(d, 'unite')), all = area(combine(d, 'intersect'))
    const two = [[0, 1], [0, 2], [1, 2]].reduce((s, [i, j]) => s + area(combine([d[i], d[j]], 'intersect')), 0)
    expect(Math.abs(u - (3 * Math.PI * 3600 - two + all))).toBeLessThan(20)
  })
  it('many turned shapes keep to a + b = joined + overlap', () => {
    let seed = 7
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (let i = 0; i < 150; i++) {
      const one = () => turned(rnd() < 0.5 ? rect(rnd() * 80, rnd() * 80, 20 + rnd() * 100, 20 + rnd() * 100) : disc(rnd() * 120, rnd() * 120, 15 + rnd() * 60), rnd() < 0.3 ? 0 : rnd() * 6)
      const [a, b] = [one(), one()]
      const r = areas(a, b)
      const tol = 12
      expect(Math.abs(area(a) + area(b) - r.unite - r.intersect), `case ${i}`).toBeLessThan(tol)
      expect(Math.abs(area(a) - r.intersect - r.cutout), `case ${i}`).toBeLessThan(tol)
      expect(Math.abs(r.unite - r.intersect - r.exclude), `case ${i}`).toBeLessThan(tol)
    }
  })
})

describe('in the drawing', () => {
  beforeEach(() => {
    const s = newScene(800, 600)
    for (const [x, c] of [[100, '#ffff0000'], [160, '#ff0000ff']] as const) { const b = makeBox('rect', { x, y: 100, w: 100, h: 100 }, pen('#ff000000', 2)); b.brush = { color: c }; centerOrigin(b); s.items.push(b) }
    setState({ scene: s }); doc.resetHistory()
  })
  it('the lowest gives its look, and one undo brings both back', () => {
    doc.select([...vectorItems(doc.scene())].reverse())
    combineShapes('cutout')
    const [p, ...rest] = vectorItems(doc.scene()) as PathItem[]
    expect(rest).toEqual([])
    expect(p.type).toBe('path')
    expect(p.brush).toEqual({ color: '#ffff0000' })
    expect(Math.round(area(p.cmds))).toBe(6000)
    doc.undo()
    expect(vectorItems(doc.scene()).length).toBe(2)
  })
  it('nothing happens to shapes that do not overlap', () => {
    const s = doc.scene(); Object.assign(s.items[1], { x: 400 })
    doc.select(vectorItems(s)); combineShapes('intersect')
    expect(vectorItems(doc.scene()).length).toBe(2)
  })
})
