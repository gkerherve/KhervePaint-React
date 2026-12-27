// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// What a figure is put together with: arrows that hold on to objects, and
// layers. Everything goes through undo and the SVG file.
import { beforeEach, describe, expect, it } from 'vitest'
import * as doc from '../src/app/doc.ts'
import * as layers from '../src/app/layers.ts'
import { getState, setState } from '../src/app/store.ts'
import { holdAt, hold } from '../src/core/paint/links.ts'
import { centerOrigin, contentRect, itemToParent, makeBox, makeLine, mapPt, newScene, pen, vectorItems, type Item, type LineItem } from '../src/core/paint/paintModel.ts'
import { scenePrims } from '../src/core/paint/paintRender.ts'
import { loadSvg, saveSvg, sceneToDict } from '../src/core/paint/paintSvg.ts'

const now = () => JSON.stringify(sceneToDict(doc.scene()))
const items = () => vectorItems(doc.scene())
function box(x: number, y: number, w = 100, h = 60, type: 'rect' | 'ellipse' = 'rect'): Item {
  const b = makeBox(type, { x, y, w, h }, pen('#ff000000', 2))
  centerOrigin(b)
  doc.scene().items.push(b)
  return b
}
const ends = (it: Item) => { const l = it as LineItem; const m = itemToParent(l); return [mapPt(m, { x: l.x1, y: l.y1 }), mapPt(m, { x: l.x2, y: l.y2 })] }
const near = (p: { x: number, y: number }, x: number, y: number, d = 0.5) => { expect(Math.abs(p.x - x)).toBeLessThan(d); expect(Math.abs(p.y - y)).toBeLessThan(d) }

beforeEach(() => {
  setState({ scene: Object.assign(newScene(2000, 1200), { dpi: 300 }), layer: 'base' })
  box(100, 100); box(500, 100, 100, 60, 'ellipse')
  doc.resetHistory()
})

describe('attached arrows', () => {
  const join = () => { doc.select(items()); layers.connect(); return items().at(-1)! }
  it('reach from outline to outline and follow', () => {
    const a = join()
    near(ends(a)[0], 201, 130); near(ends(a)[1], 499, 130)
    doc.moveTo(items()[1], 500, 500)
    const [p, q] = ends(items().at(-1)!)
    expect(p.y).toBeGreaterThan(159); near(p, 181, 161, 1)
    expect(q.y).toBeGreaterThan(498); expect(q.y).toBeLessThan(512)
    doc.undo()
    near(ends(items().at(-1)!)[1], 499, 130)
    doc.redo()
    near(ends(items().at(-1)!)[1], q.x, q.y)
  })
  it('are still attached after saving and opening', () => {
    join()
    setState({ scene: loadSvg(saveSvg(doc.scene())) })
    doc.resetHistory()
    doc.moveTo(items()[0], 100, 700)
    expect(ends(items().at(-1)!)[0].y).toBeGreaterThan(600)
    expect(now()).toContain('"from"')
  })
  it('hold a place of the object, whatever its size and turn', () => {
    const l = makeLine('line', 0, 0, 10, 10)
    centerOrigin(l)
    doc.scene().items.push(l)
    const at = holdAt(items(), { x: 203, y: 128 }, 9, 1e9, l)
    expect(at?.at).toEqual([1, 0.5])
    hold(l, 'to', at)
    doc.capture()
    near(ends(items().at(-1)!)[1], 200, 130)
    doc.resizeTo(items()[0], 300, 60)
    near(ends(items().at(-1)!)[1], 400, 130)
    doc.rotateTo(items()[0], 90)
    near(ends(items().at(-1)!)[1], 250, 280)
  })
  it('let go when moved by hand, or when the object is deleted', () => {
    const a = join()
    doc.select([a]); doc.nudge(5, 5)
    expect(items().at(-1)!.from).toBeUndefined()
    doc.undo()
    doc.select([items()[0]]); doc.remove()
    expect(items().at(-1)).toMatchObject({ to: { id: expect.any(String) } })
    expect(items().at(-1)!.from).toBeUndefined()
  })
  it('copied with their objects hold the copies', () => {
    join(); doc.selectAll(); doc.duplicate()
    const all = items()
    expect(all.length).toBe(6)
    expect(new Set(all.map(i => i.id).filter(Boolean)).size).toBe(4)
    expect(all[5].from!.id).toBe(all[3].id)
    // Alone, it holds nothing.
    doc.select([all[5]]); doc.duplicate()
    expect(items().at(-1)!.from).toBeUndefined()
  })
  it('a bend goes along', () => {
    const a = join() as LineItem
    a.bend = [350, 30]
    doc.capture()
    for (const it of items().slice(0, 2)) it.pos = { x: it.pos.x, y: it.pos.y + 400 }
    doc.capture()
    expect((items().at(-1) as LineItem).bend![1]).toBeGreaterThan(400)
  })
})

describe('layers', () => {
  it('order the stack, and new objects go on the one in use', () => {
    const top = layers.addLayer('Notes')
    box(0, 0); doc.capture()
    expect(items().at(-1)!.layer).toBe(top.id)
    setState({ layer: 'base' })
    box(10, 10); doc.capture()
    expect(items().map(i => i.layer)).toEqual(['base', 'base', 'base', top.id])
    layers.moveLayer(top.id, -1)
    expect(items()[0].layer).toBe(top.id)
    layers.removeLayer(top.id)
    expect(doc.scene().layers).toBeUndefined()
    expect(items().every(i => !i.layer)).toBe(true)
  })
  it('hidden is not drawn or exported, locked is not picked, and the file keeps both', () => {
    layers.changeLayer('base', { hidden: true })
    expect(scenePrims(doc.scene()).length).toBe(0)
    expect(contentRect(doc.scene())).toMatchObject({ w: 0 })
    const text = saveSvg(doc.scene())
    expect(text.match(/display="none"/g)?.length).toBe(2)
    expect(loadSvg(text).layers).toEqual([{ id: 'base', name: '', hidden: true }])
    layers.changeLayer('base', { hidden: false, locked: true })
    doc.selectAll()
    expect(getState().sel).toEqual([])
    expect(layers.canDraw()).toBe(false)
  })
  it('single objects too', () => {
    doc.select([items()[0]]); layers.lockPicked()
    expect(getState().sel).toEqual([])
    expect(doc.liveItems().length).toBe(1)
    layers.rename(items()[0], 'Sample')
    const back = loadSvg(saveSvg(doc.scene())).items[0]
    expect(back).toMatchObject({ locked: true, name: 'Sample' })
    layers.freeAll()
    expect(doc.liveItems().length).toBe(2)
  })
  it.each<[string, () => void]>([['new layer', () => { layers.addLayer() }], ['lock', () => layers.lockPicked()], ['hide', () => layers.hidePicked()], ['join', () => layers.connect()]])('%s is one step of undo', (_n, run) => {
    doc.select(items())
    const before = now()
    run()
    const after = now()
    expect(after).not.toBe(before)
    doc.undo(); expect(now()).toBe(before)
    doc.redo(); expect(now()).toBe(after)
  })
})
