// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// Tilting one cell of a stacked crystal: a defect in a joined lattice.
import { describe, expect, it } from 'vitest'
import * as doc from '../src/app/doc.ts'
import { put } from '../src/app/insert.ts'
import { setState } from '../src/app/store.ts'
import { newScene, type GroupItem } from '../src/core/paint/paintModel.ts'
import { loadSvg, saveSvg, sceneToDict } from '../src/core/paint/paintSvg.ts'
import { changeModel, modelOf, supercell, type Tilts } from '../src/core/three/models.ts'

const dist = (a: readonly unknown[], b: readonly unknown[]) => Math.hypot(...[1, 2, 3].map(k => Number(a[k]) - Number(b[k])))
describe('tilted cells', () => {
  const flat = supercell({ name: 'simple_cubic' }, [3, 1, 1])
  const bent = supercell({ name: 'simple_cubic' }, [3, 1, 1], { '1,0,0': [10, 0, 25] })
  it('adds and drops no atom, bond or edge', () => {
    expect([bent.atoms.length, bent.bonds.length, bent.edges.length]).toEqual([flat.atoms.length, flat.bonds.length, flat.edges.length])
  })
  it('turns the cell as a whole and leaves the far atoms alone', () => {
    const mine = bent.members!.get('1,0,0')!
    for (const i of mine) for (const j of mine) expect(dist(bent.atoms[i], bent.atoms[j])).toBeCloseTo(dist(flat.atoms[i], flat.atoms[j]), 6)
    flat.atoms.forEach((a, i) => { const moved = dist(a, bent.atoms[i]); if (mine.includes(i)) expect(moved).toBeGreaterThan(0.01); else expect(moved).toBe(0) })
  })
  it('an atom two tilted cells share moves by the average', () => {
    const [a, b, both] = ([{ '0,0,0': [0, 0, 20] }, { '1,0,0': [0, 0, 20] }, { '0,0,0': [0, 0, 20], '1,0,0': [0, 0, 20] }] as Tilts[]).map(t => supercell({ name: 'simple_cubic' }, [2, 1, 1], t))
    const shared = both.members!.get('0,0,0')!.filter(i => both.members!.get('1,0,0')!.includes(i))
    expect(shared).toHaveLength(4)
    for (const i of shared) for (const k of [1, 2, 3]) expect(both.atoms[i][k]).toBeCloseTo((Number(a.atoms[i][k]) + Number(b.atoms[i][k])) / 2, 9)
  })
  it('is undone, saved and opened again; fewer cells drop it', () => {
    setState({ scene: newScene(1000, 800) })
    doc.resetHistory()
    const g = put({ kind: 'crystal', name: 'nacl' }, { x: 500, y: 400 }) as GroupItem
    changeModel(g, { cells: [2, 2, 1] })
    doc.capture()
    const before = JSON.stringify(sceneToDict(doc.scene()))
    expect(changeModel(g, { tilts: { '0,1,0': [0, 15, 0], '1,1,0': [0, 0, 0], '5,0,0': [9, 9, 9] } })).toBe(true)
    doc.capture()
    expect(modelOf(g)!.tilts).toEqual({ '0,1,0': [0, 15, 0] })
    const back = loadSvg(saveSvg(doc.scene())).items[0]
    expect(modelOf(back)!.tilts).toEqual({ '0,1,0': [0, 15, 0] })
    doc.undo()
    expect(JSON.stringify(sceneToDict(doc.scene()))).toBe(before)
    doc.redo()
    const again = doc.scene().items[0] as GroupItem
    changeModel(again, { cells: [1, 1, 1] })
    expect(modelOf(again)!.tilts).toBeNull()
  })
})
