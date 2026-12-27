// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// Every object of every library, solid, crystal and molecule: it builds,
// it has a size, and it comes back from the SVG file and from the undo
// snapshot as what it was, still editable (the tags that say so included).
import { describe, expect, it } from 'vitest'
import { build, fromKey } from '../src/app/insert.ts'
import { inkRect } from '../src/app/doc.ts'
import { CATALOG, searchCatalog } from '../src/app/catalog.ts'
import { EXAMPLES, sceneOf } from '../src/app/examples.ts'
import { LIBRARIES } from '../src/core/symbols/index.ts'
import { centerOrigin, makeBox, makeText, newScene, pen, sceneBoundingRect, vectorItems, type Item } from '../src/core/paint/paintModel.ts'
import { itemFromDict, itemToDict, loadSvg, saveSvg } from '../src/core/paint/paintSvg.ts'
import { changeSolid, solidOf } from '../src/core/three/solids.ts'
import { MESHES, SOLID_CATEGORIES } from '../src/core/three/mesh.ts'
import { CRYSTAL_CATEGORIES } from '../src/core/three/models.ts'
import { buildMolecule, compoundModel } from '../src/core/mol/chem.ts'
import { autoBalance, balanceText, parseEquation } from '../src/core/mol/reaction.ts'

const page = () => Object.assign(newScene(2100, 1299), { dpi: 300 })
function make(key: string): Item {
  const p = fromKey(key)
  expect(p, key).not.toBeNull()
  const it = build(p!.kind === 'molecule' ? { ...p!, repr: '3d' } as typeof p & object : p!, page(), { x: 500, y: 500 }, 300)
  expect(it, key).not.toBeNull()
  return it!
}
const dict = (it: Item) => JSON.parse(JSON.stringify(itemToDict(it))) as Record<string, unknown>
const near = (a: { x: number, y: number, w: number, h: number }, b: typeof a, key: string) => {
  for (const k of ['x', 'y', 'w', 'h'] as const) expect(Math.abs(a[k] - b[k]), `${key} ${k}`).toBeLessThan(1.5)
}

const symbols = LIBRARIES.flatMap(l => l.categories.flatMap(c => c.items.map(n => `${l.id}:${n}`)))
const solids = SOLID_CATEGORIES.flatMap(c => c[1]).map(n => `solid:${n}`)
const crystals = CRYSTAL_CATEGORIES.flatMap(c => c[1]).map(n => `crystal:${n}`)

describe('the objects', () => {
  it('there are as many as the panel says, no key twice', () => {
    const keys = [...symbols, ...solids, ...crystals]
    expect(new Set(keys).size).toBe(keys.length)
    expect(symbols.length).toBeGreaterThan(440)
    expect(CATALOG.length).toBeGreaterThan(1000)
  })
  it.each([...symbols, ...solids, ...crystals])('%s builds and round-trips', key => {
    const it = make(key)
    const r = inkRect(it)
    expect(Math.max(r.w, r.h), key).toBeGreaterThan(100)
    expect([r.x, r.y, r.w, r.h].every(Number.isFinite), key).toBe(true)
    // the undo snapshot
    const back = itemFromDict(dict(it)) as Item
    near(inkRect(back), r, key)
    const again = dict(back) // zero-length segments are dropped once
    expect(dict(itemFromDict(again) as Item), key).toEqual(again)
    // the file
    const s = page()
    s.items.push(it)
    const file = loadSvg(saveSvg(s))
    expect(file.items.length, key).toBe(1)
    expect(file.items[0].symbol, key).toBe(it.symbol)
    near(inkRect(file.items[0]), r, key)
  })
  it('finds them by name', () => {
    expect(searchCatalog('erlenmeyer', 5)[0]?.key).toBe('labware:erlenmeyer')
    expect(searchCatalog('caffeine', 5)[0]?.key).toBe('molecule:caffeine')
    expect(searchCatalog('turbo', 5).some(x => x.key === 'vacuum:turbo_pump')).toBe(true)
  })
})

describe('resized and turned items', () => {
  it('keep their line width, letters and angle through the file', () => {
    const s = page()
    const t = makeText('Raman shift', { size: 37.5 })
    const r = makeBox('rect', { x: 100, y: 100, w: 300, h: 80 }, pen('#ff000000', 5))
    r.label = 'Sample'
    r.labelSize = 37.5
    const g = make('labware:beaker')
    for (const it of [t, r, g]) { centerOrigin(it); it.rotation = 30; it.matrix = [2, 0, 0, 1.5, 10, 20]; s.items.push(it) }
    const back = loadSvg(saveSvg(s))
    back.items.forEach((b, i) => {
      near(sceneBoundingRect(b), sceneBoundingRect(s.items[i]), b.type)
      expect(b.type).toBe(s.items[i].type)
      expect(b.rotation).toBeCloseTo(30, 3)
    })
    // and through undo
    for (const b of [...s.items, ...back.items]) near(sceneBoundingRect(itemFromDict(dict(b)) as Item), sceneBoundingRect(b), b.type)
    expect(back.items[0]).toMatchObject({ size: 37.5 })
    expect(back.items[1]).toMatchObject({ label: 'Sample', labelSize: 37.5, pen: { width: 5 } })
    expect(saveSvg(loadSvg(saveSvg(back)))).toBe(saveSvg(back))
  })
})

describe('3D objects', () => {
  it('turn, change colour and stay 3D after the file', () => {
    const g = make('solid:torus')
    if (g.type !== 'group') throw new Error('not a group')
    const c = inkRect(g)
    changeSolid(g, { az: 1.1, el: 0.2, color: '#d9534f', material: 'metal' })
    const d = inkRect(g)
    expect(Math.abs(c.x + c.w / 2 - d.x - d.w / 2)).toBeLessThan(3)
    const s = page()
    s.items.push(g)
    const back = solidOf(loadSvg(saveSvg(s)).items[0])
    expect(back).toMatchObject({ name: 'torus', az: 1.1, el: 0.2, color: '#d9534f', material: 'metal' })
  })
  it('every solid is in a menu', () => {
    expect(new Set(SOLID_CATEGORIES.flatMap(c => c[1]))).toEqual(new Set(Object.keys(MESHES).filter(k => k !== 'extrude' && k !== 'revolve')))
  })
})

describe('chemistry', () => {
  it('reads names, formulas and SMILES', () => {
    const count = (q: string) => compoundModel(q).atoms.length
    expect(count('ethanol')).toBe(9)
    expect(count('benzene')).toBe(12)
    const typed = buildMolecule('CC(=O)O')
    expect('mol' in typed && typed.mol?.atoms.length).toBe(8)
  })
  it('balances, charges included', () => {
    const r = parseEquation('MnO4^- + Fe^2+ + H+ -> Mn^2+ + Fe^3+ + H2O')
    expect(autoBalance(r)).toBeNull()
    expect([...r.reactants, ...r.products].map(s => String(s.coef))).toEqual(['1', '5', '8', '1', '5', '4'])
    expect(balanceText(r).ok).toBe(true)
  })
})

describe('the example figures', () => {
  it.each(EXAMPLES.map(e => e.id))('%s: every object is on the page and survives the file', id => {
    const s = sceneOf(id)
    for (const it of s.items) {
      const r = inkRect(it)
      expect(r.x > -2 && r.y > -2 && r.x + r.w < s.width + 2 && r.y + r.h < s.height + 2, `${it.symbol ?? it.type} ${JSON.stringify(r)}`).toBe(true)
    }
    const once = saveSvg(s)
    const back = loadSvg(once)
    expect(vectorItems(back).length).toBe(s.items.length)
    expect(back.items.filter(i => i.symbol).length).toBe(s.items.filter(i => i.symbol).length)
    // The graphs are still graphs.
    expect(back.items.filter(i => i.type === 'group' && i.plot).length).toBe(s.items.filter(i => i.type === 'group' && i.plot).length)
  })
  it('each example has its own id', () => expect(new Set(EXAMPLES.map(e => e.id)).size).toBe(EXAMPLES.length))
})
