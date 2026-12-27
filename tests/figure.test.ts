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
import { boundingRect, centerOrigin, contentRect, itemToParent, makeBox, makeLine, mapPt, newScene, pen, vectorItems, type BoxItem, type GroupItem, type ImageItem, type Item, type LineItem, type TextItem } from '../src/core/paint/paintModel.ts'
import { cleanTex, unknownTex, type EquationTag } from '../src/core/figure/equation.ts'
import { isTable, newPlot, plotSpecs, pretty, rangeOf, readTable, ticksOf, type Plot } from '../src/core/figure/plot.ts'
import { letterPanels, measureArea, newBar, placeBar, placeEquation, placePlot, setScale } from '../src/app/figureTools.ts'
import { niceLength, panelText, stamp, tidy } from '../src/core/figure/measure.ts'
import { dimensionLabel, scenePrims } from '../src/core/paint/paintRender.ts'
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

const PNG = (w: number, h: number) => { const b = Buffer.alloc(33); Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex').copy(b); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); b[24] = 8; b[25] = 2; return b.toString('base64') }
const picture = (w = 400, h = 200, k = 2, x = 100, y = 300) => {
  const it: ImageItem = { type: 'image', image: PNG(w, h), _w: w, _h: h, pos: { x, y }, opacity: 1, rotation: 0, z: 0, scale: 1, matrix: [k, 0, 0, k, 0, 0], _origin: { x: 0, y: 0 } }
  doc.scene().items.push(it)
  doc.capture()
  return it
}
describe('real sizes', () => {
  it('a dimension over a picture reads its scale, and follows a new one', () => {
    const pic = picture()
    setScale(pic, 0.5, 'um')
    expect(pic.calib).toEqual({ per: 0.5, unit: 'µm' })
    const d = makeLine('dimension', 200, 400, 400, 400)
    centerOrigin(d)
    doc.scene().items.push(d)
    stamp(doc.scene(), d)
    expect(dimensionLabel(d, 300)).toBe('50.0 µm')
    d.unit = 'nm'
    expect(dimensionLabel(d, 300)).toBe('50000.0 nm')
    setScale(pic, 1, 'nm')
    expect(dimensionLabel(d, 300)).toBe('100.0 nm')
    const back = loadSvg(saveSvg(doc.scene()))
    expect(dimensionLabel(back.items.at(-1) as LineItem, 300)).toBe('100.0 nm')
    // Off the picture it is a printed length again.
    const e = makeLine('dimension', 1500, 50, 1800, 50); centerOrigin(e); stamp(doc.scene(), e)
    expect(dimensionLabel(e, 300)).toBe('25.4 mm')
  })
  it('areas are written in the shape and kept up to date', () => {
    const pic = picture()
    setScale(pic, 0.5, 'µm')
    const b = box(200, 350, 40, 40)
    doc.select([b]); measureArea()
    expect((b as BoxItem).label).toBe('100.0 µm²')
    doc.resizeTo(b, 80, 40)
    expect((b as BoxItem).label).toBe('200.0 µm²')
    measureArea([b])
    expect((b as BoxItem).label).toBe('')
  })
  it('a scale bar stays true when its picture is resized or moved', () => {
    const pic = picture()
    setScale(pic, 0.5, 'µm')
    const g = placeBar(newBar(pic), null, pic)
    const width = () => { const r = boundingRect((items().at(-1) as GroupItem).children[0]); return Math.round(r.w) }
    // 400 px of 0.5 µm: 28 % of 200 µm holds 50 µm, 200 page px.
    expect(g.scalebar).toMatchObject({ length: 50, unit: 'µm' })
    expect(width()).toBe(200)
    const at = doc.inkRect(g).x
    doc.moveTo(items()[2], 200, 300)
    expect(Math.round(doc.inkRect(items().at(-1)!).x - at)).toBe(100)
    doc.resizeTo(items()[2], 1600, 800)
    expect(width()).toBe(400)
    doc.undo()
    expect(width()).toBe(200)
    // Pulled to about twice its length, it says 100 µm.
    const r = doc.inkRect(items().at(-1)!)
    doc.resizeTo(items().at(-1)!, r.w * 2.05, r.h)
    expect((items().at(-1) as GroupItem).scalebar).toMatchObject({ length: 100, unit: 'µm' })
    expect(width()).toBe(400)
    const back = loadSvg(saveSvg(doc.scene())).items.at(-1) as GroupItem
    expect(back.scalebar).toMatchObject({ length: 100, per: 0.25, image: expect.any(String) })
  })
  it('round lengths', () => {
    expect([0.034, 7, 99, 1000].map(niceLength)).toEqual([0.02, 5, 50, 1000])
    expect(tidy(0.5, 'µm')).toEqual({ v: 500, unit: 'nm' })
    expect(tidy(2000, 'nm')).toEqual({ v: 2, unit: 'µm' })
  })
})
describe('panel letters', () => {
  const o = { style: '(a)', size: 8, bold: true, inside: false, color: '#ff000000' }
  it('go row by row, move with their panel and are redone', () => {
    picture(100, 100, 2, 1000, 700); picture(100, 100, 2, 300, 710); picture(100, 100, 2, 300, 300)
    doc.select([]); letterPanels(o)
    const letters = () => items().filter(i => i.panel) as TextItem[]
    expect(letters().map(l => [l.text, Math.round(l.pos.x / 100)])).toEqual([['(a)', 3], ['(b)', 3], ['(c)', 10]])
    const y = letters()[0].pos.y
    const first = items().find(i => i.id === letters()[0].panel!.of)!
    doc.moveTo(first, 300, 350)
    expect(letters()[0].pos.y - y).toBeCloseTo(50)
    doc.select([]); letterPanels({ ...o, style: 'A' })
    expect(letters().map(l => l.text)).toEqual(['A', 'B', 'C'])
    expect(loadSvg(saveSvg(doc.scene())).items.filter(i => i.panel).length).toBe(3)
  })
  it('styles', () => { expect([panelText(1, 'a)'), panelText(26, 'A'), panelText(3, 'i')]).toEqual(['b)', 'AA', 'iv']) })
})

describe('graphs', () => {
  const o = { w: 400, h: 300, size: 20, line: 2, family: 'Helvetica' }
  it('reads tables as they come', () => {
    expect(readTable('a\tb\n1\t2\n3\t4')).toEqual([{ name: 'a', v: [1, 3] }, { name: 'b', v: [2, 4] }])
    expect(readTable('x;y\n1,5;2,5\n2;3,25').map(c => c.v)).toEqual([[1.5, 2], [2.5, 3.25]])
    expect(readTable('# made by an instrument\nSample: gold\nDate: 1\n\nE  I\n1.0  20\n1.5  30\n2.0  25').map(c => [c.name, ...c.v])).toEqual([['E', 1, 1.5, 2], ['I', 20, 30, 25]])
    expect(readTable('name,yield\n"a, b",3\nc,4')[0].v).toEqual(['a, b', 'c'])
    expect(readTable('1e-3,,2\n2e-3,NaN,3').map(c => c.v)).toEqual([[0.001, 0.002], [2, 3]])
    expect([isTable('hello, world'), isTable('one\ntwo'), isTable('1\t2\n3\t4'), isTable('')]).toEqual([false, false, true, false])
  })
  it('chooses a sensible first graph', () => {
    const p = newPlot(readTable('Binding energy (eV)\tCounts\n285\t10\n284\t50\n283\t12'), o)
    expect(p).toMatchObject({ xCol: 0, x: { flip: true }, y: { label: 'Counts' }, legend: 'none' })
    const q = newPlot(readTable('S,Yield,SD\na,1,0.1\nb,2,0.1'), o)
    expect(q.curves).toEqual([{ col: 1, err: 2, kind: 'bars', color: '#0072b2' }])
    expect(rangeOf(q, 'y')[0]).toBe(0)
  })
  it('writes round numbers', () => {
    const t = (a: number, b: number, log = false) => { const k = ticksOf(a, b, log, 5); return [...k.major.map(k.text), k.times] }
    expect(t(0, 10)).toEqual(['0', '2', '4', '6', '8', '10', ''])
    expect(t(-0.5, 0.5)).toEqual(['−0.4', '−0.2', '0.0', '0.2', '0.4', ''])
    expect(t(0, 400000)).toEqual(['0', '1', '2', '3', '4', '×10⁵'])
    expect(t(1, 1000, true)).toEqual(['10⁰', '10¹', '10²', '10³', ''])
    expect(pretty('q (cm^-1) of H_2')).toBe('q (cm⁻¹) of H₂')
  })
  it('draws nothing outside its frame and nothing without a number', () => {
    const p = newPlot(readTable('x\ty\n0\t0\n1\t100\n2\t\n3\t-100\n4\t5'), o)
    p.y = { label: '', min: -10, max: 10 }
    const text = JSON.stringify(plotSpecs(p))
    expect(text).not.toMatch(/null|NaN/)
    for (const s of plotSpecs(p)) if (s.stroke === '#0072b2') for (const [, x, y] of s.cmds as number[][]) { expect(x).toBeGreaterThanOrEqual(0); expect(y).toBeGreaterThanOrEqual(-0.01); expect(y).toBeLessThanOrEqual(300.01) }
    for (const bad of ['x\ty\n0\t0\n0\t0', 'x\n1', 'x\ty\n-1\t-1\n-2\t-5']) { const b = newPlot(readTable(bad), o); b.x.log = b.y.log = true; expect(JSON.stringify(plotSpecs(b))).not.toMatch(/null|NaN|Infinity/) }
  })
  it('is one step, is resized by its frame and kept in the file', () => {
    const g = placePlot(newPlot(readTable('x\ty\n0\t1\n1\t2\n2\t4'), o), null)!
    const size = () => (((items().at(-1)! as GroupItem).children.find(c => c.type === 'text')) as TextItem).size
    const was = size()
    const r = doc.inkRect(g)
    doc.resizeTo(g, r.w * 1.5, r.h)
    const p = (items().at(-1)! as GroupItem).plot as Plot
    expect(p.w).toBeGreaterThan(560); expect(p.h).toBeCloseTo(300, 0)
    expect(size()).toBe(was)
    expect((items().at(-1)! as GroupItem).matrix).toBeUndefined()
    const back = loadSvg(saveSvg(doc.scene())).items.at(-1) as GroupItem
    expect(back.plot).toEqual(p)
    doc.undo(); expect((items().at(-1)! as GroupItem).plot).toMatchObject({ w: 400 })
    doc.undo(); expect(items().some(x => x.type === 'group' && x.plot)).toBe(false)
  })
  it('thousands of points stay a small file', () => {
    const rows = Array.from({ length: 50000 }, (_, i) => `${i}\t${Math.sin(i / 100) * 100 + (i === 7777 ? 900 : 0)}`).join('\n')
    const p = newPlot(readTable(rows), o)
    const s = plotSpecs(p).find(q => q.stroke === '#0072b2')!
    expect((s.cmds as unknown[]).length).toBeLessThan(5000)
    // The one spike is still there.
    expect(Math.min(...(s.cmds as number[][]).map(c => c[2]))).toBeLessThan(30)
  })
})
describe('equations', () => {
  it('are paths, change in place and stay editable in the file', async () => {
    const g = (await placeEquation('E = mc^2', 40, null))!
    expect(g.children.every(c => c.type === 'path')).toBe(true)
    expect(g.children.length).toBeGreaterThanOrEqual(5)
    const left = doc.inkRect(g).x
    doc.setFill({ brush: '#ffd55e00' } as never)
    await placeEquation(String.raw`E = \sqrt{\frac{a}{b}} mc^2`, 40, g)
    expect(doc.inkRect(items().at(-1)!).x).toBeCloseTo(left, 0)
    const back = loadSvg(saveSvg(doc.scene())).items.at(-1) as GroupItem
    expect((back.equation as EquationTag).tex).toContain('sqrt')
  })
  it('knows \\ce and says what it does not know', () => {
    expect(cleanTex(String.raw`$\ce{2H2O}$`)).toContain('_{2}')
    expect(unknownTex(String.raw`\foo + x`).length).toBe(1)
    expect(unknownTex(String.raw`\int_0^1 \alpha`)).toEqual([])
  })
})
