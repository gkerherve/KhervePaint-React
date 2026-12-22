// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// Every command that changes the drawing is one step of undo, and undo
// gives back exactly what was there.
import { beforeEach, describe, expect, it } from 'vitest'
import * as doc from '../src/app/doc.ts'
import { put } from '../src/app/insert.ts'
import { getState, setState } from '../src/app/store.ts'
import { boundingRect, centerOrigin, itemToParent, makeBox, makeLine, mapPt, newScene, pen, rectCenter, sceneBoundingRect, vectorItems, type Item, type Mat } from '../src/core/paint/paintModel.ts'
import { chemBond, placeChemAtom } from '../src/core/paint/paintOps.ts'
import { loadSvg, sceneToDict } from '../src/core/paint/paintSvg.ts'
import { changeSolid, solidOf } from '../src/core/three/solids.ts'

const now = () => JSON.stringify(sceneToDict(doc.scene()))
const items = () => vectorItems(doc.scene())
const all = () => doc.select(items())
function box(x: number, y: number, w = 100, h = 60): Item {
  const b = makeBox('rect', { x, y, w, h }, pen())
  centerOrigin(b)
  doc.scene().items.push(b)
  return b
}

beforeEach(() => {
  setState({ scene: Object.assign(newScene(2000, 1200), { dpi: 300 }), clip: null } as never)
  box(100, 100); box(400, 300, 50, 50)
  const l = makeLine('arrow', 700, 700, 900, 800)
  centerOrigin(l)
  doc.scene().items.push(l)
  doc.resetHistory()
})

const COMMANDS: [string, () => void][] = [
  ['delete', () => { all(); doc.remove() }], ['duplicate', () => { all(); doc.duplicate() }], ['group', () => { all(); doc.group() }],
  ['explode', () => { doc.select([items()[0]]); doc.explode() }], ['flip', () => { all(); doc.mirror(true) }], ['nudge', () => { all(); doc.nudge(3, 4) }],
  ['align', () => { all(); doc.align('left') }], ['distribute', () => { all(); doc.distribute(true) }], ['order', () => { doc.select([items()[0]]); doc.arrange('front') }],
  ['move', () => doc.moveTo(items()[0], 10, 20)], ['turn', () => doc.rotateTo(items()[0], 33)], ['resize', () => doc.resizeTo(items()[0], 222, 111)],
  ['line', () => { all(); doc.setPen({ width: 9, color: '#ffcc0000' }) }], ['page', () => doc.resizePage(1000, 600, 300, true)],
  ['object', () => { put({ kind: 'symbol', lib: 'labware', name: 'beaker' }, { x: 500, y: 500 }) }], ['3D object', () => { put({ kind: 'solid', name: 'cube' }, { x: 500, y: 500 }) }],
]
describe('undo', () => {
  it.each(COMMANDS)('%s is one step, back and forth', (_name, run) => {
    const before = now()
    run()
    const after = now()
    expect(after).not.toBe(before)
    expect(getState().dirty).toBe(true)
    doc.undo()
    expect(now()).toBe(before)
    expect(getState()).toMatchObject({ canUndo: false, canRedo: true, dirty: false })
    doc.redo()
    expect(now()).toBe(after)
  })
  it('a changed 3D object undoes too', () => {
    put({ kind: 'solid', name: 'cube' }, { x: 500, y: 500 })
    const g = items().at(-1)!
    if (g.type !== 'group') throw new Error('not a group')
    changeSolid(g, { material: 'metal' })
    doc.capture()
    doc.undo()
    expect(solidOf(items().at(-1))?.material).not.toBe('metal')
  })
  it('groups turned and resized, then ungrouped, stay where they are', () => {
    all(); doc.group()
    doc.rotateTo(items()[0], 25)
    doc.resizeTo(items()[0], 1500, 500)
    const g = items()[0]
    if (g.type !== 'group') throw new Error('not a group')
    const middles = (list: Item[], m?: Mat) => list.map(i => { const p = mapPt(itemToParent(i), rectCenter(boundingRect(i))); return m ? mapPt(m, p) : p })
    const before = middles(g.children, itemToParent(g))
    doc.ungroup()
    expect(items().length).toBe(3)
    middles(items()).forEach((p, i) => { expect(p.x).toBeCloseTo(before[i].x, 3); expect(p.y).toBeCloseTo(before[i].y, 3) })
    const shown = now()
    doc.undo(); doc.redo()
    expect(now()).toBe(shown)
  })
})

describe('atom labels', () => {
  const pen = { color: '#ff000000', width: 4 } as const
  const setup = (kind: string, to: number) => {
    const s = newScene(2100, 1300); s.dpi = 300
    const bond = chemBond(kind, { x: 500, y: 500 }, { x: 500 + to, y: 500 }, pen); s.items.push(bond)
    return { s, bond }
  }
  const xs = (it: Item) => { const b = sceneBoundingRect(it); return [b.x, b.x + b.w] }
  it('stop every kind of bond short of the letters', () => {
    for (const kind of ['single', 'double', 'triple', 'wedge', 'hash', 'hbond']) {
      const { s, bond } = setup(kind, 71)
      placeChemAtom(s, 'O', { x: 568, y: 503 }, pen)
      expect(xs(bond)[1], kind).toBeLessThan(560)
      expect(xs(bond)[0], kind).toBeLessThan(530)
    }
  })
  it('read away from the bond', () => {
    const right = setup('single', 71), left = setup('single', -71)
    expect(placeChemAtom(right.s, 'OH', { x: 570, y: 500 }, pen)).toMatchObject({ text: 'OH' })
    expect(placeChemAtom(left.s, 'OH', { x: 430, y: 500 }, pen)).toMatchObject({ text: 'HO' })
    expect(xs(left.bond)[0]).toBeGreaterThan(440)
  })
})

it('another program\'s SVG opens as a plain page', () => {
  expect(loadSvg('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="50"><rect width="9" height="9"/></svg>'))
    .toMatchObject({ width: 80, height: 50, infinite: false, snap: false, showGrid: false })
})

describe('stacking', () => {
  it('a new object goes on top of an opened drawing', async () => {
    const { saveSvg } = await import('../src/core/paint/paintSvg.ts')
    setState({ scene: loadSvg(saveSvg(doc.scene())) })
    doc.resetHistory()
    const it2 = put({ kind: 'symbol', lib: 'labware', name: 'beaker' }, { x: 150, y: 130 })
    expect(items().at(-1)).toBe(it2)
    // after a change of order too
    doc.select([items()[0]]); doc.arrange('front')
    const it3 = put({ kind: 'symbol', lib: 'labware', name: 'beaker' }, { x: 150, y: 130 })
    expect(items().at(-1)).toBe(it3)
  })
})
