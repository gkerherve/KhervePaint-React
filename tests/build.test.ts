// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// The molecule builder's edits: valences, shapes, and the drawing kept.
import { describe, expect, it } from 'vitest'
import * as doc from '../src/app/doc.ts'
import { put } from '../src/app/insert.ts'
import { setState } from '../src/app/store.ts'
import { addAtom, type Build, bondOf, deleteAtom, dropHydrogens, fillHydrogens, freeValence, moveAtom, setBond, setElement, tidy } from '../src/core/mol/build.ts'
import { molecularFormula } from '../src/core/mol/repr.ts'
import { newScene, type GroupItem } from '../src/core/paint/paintModel.ts'
import { loadSvg, saveSvg } from '../src/core/paint/paintSvg.ts'
import { changeModel, modelOf } from '../src/core/three/models.ts'

const NONE: Build = { atoms: [], bonds: [] }
const f = (m: Build) => molecularFormula(m.atoms)
const angle = (m: Build, a: number, b: number, c: number) => {
  const v = (i: number) => [1, 2, 3].map(k => Number(m.atoms[i][k]) - Number(m.atoms[b][k]))
  const [p, q] = [v(a), v(c)]
  return Math.acos(p.reduce((s, x, i) => s + x * q[i], 0) / Math.hypot(...p) / Math.hypot(...q)) * 180 / Math.PI
}
const apart = (m: Build) => Math.min(...m.atoms.flatMap((a, i) => m.atoms.slice(i + 1).map(b => Math.hypot(a[1] - b[1], a[2] - b[2], a[3] - b[3]))))
const full = (m: Build) => m.atoms.every((_, i) => freeValence(m, i) === 0)

describe('building a molecule', () => {
  it('starts as methane, tetrahedral', () => {
    const m = addAtom(NONE, null, 'C')
    expect(f(m)).toBe('CH₄')
    for (const [a, b] of [[1, 2], [1, 3], [1, 4], [2, 3], [2, 4], [3, 4]]) expect(angle(m, a, 0, b)).toBeCloseTo(109.47, 0)
  })
  it('grows a chain, then an alcohol', () => {
    let m = addAtom(NONE, null, 'C')
    for (const el of ['C', 'C', 'O']) m = addAtom(m, m.at!, el)
    expect(f(m)).toBe('C₃H₈O')
    expect(full(m)).toBe(true)
    expect(apart(m)).toBeGreaterThan(0.9)
  })
  it('makes flat double and straight triple bonds', () => {
    const o = addAtom(addAtom(NONE, null, 'C'), 0, 'O', 2)
    expect(f(o)).toBe('CH₂O')
    const hs = o.atoms.flatMap((a, i) => (a[0] === 'H' ? [i] : []))
    expect(angle(o, hs[0], 0, hs[1])).toBeCloseTo(120, 0)
    const n = addAtom(addAtom(NONE, null, 'C'), 0, 'N', 3)
    expect(f(n)).toBe('CHN')
    expect(angle(n, n.at!, 0, n.atoms.findIndex(a => a[0] === 'H'))).toBeCloseTo(180, 0)
  })
  it('closes a ring and tidies it', () => {
    let m = addAtom(NONE, null, 'C')
    const chain = [0]
    for (let i = 0; i < 5; i++) { m = dropHydrogens(addAtom(m, m.at ?? chain.at(-1)!, 'C')); chain.push(m.atoms.length - 1); m = { ...m, at: m.atoms.length - 1 } as Build & { at: number } }
    const ring = tidy(fillHydrogens(setBond(m, 0, 5, 1)))
    expect(f(ring)).toBe('C₆H₁₂')
    for (const [a, b] of ring.bonds) {
      const d = Math.hypot(...[1, 2, 3].map(k => Number(ring.atoms[a][k]) - Number(ring.atoms[b][k])))
      expect(d).toBeGreaterThan(0.95)
      expect(d).toBeLessThan(1.7)
    }
  })
  it('changes an element and a bond with the hydrogens', () => {
    const ethane = addAtom(addAtom(NONE, null, 'C'), 0, 'C')
    expect(f(setElement(ethane, 0, 'N'))).toBe('CH₅N')
    const ene = setBond(ethane, 0, ethane.at!, 2)
    expect([f(ene), full(ene)]).toEqual(['C₂H₄', true])
    expect(f(setBond(ene, 0, ene.atoms.findIndex((a, i) => i > 0 && a[0] === 'C'), 1))).toBe('C₂H₆')
  })
  it('refuses more bonds than an atom takes', () => {
    const m = addAtom(NONE, null, 'F')
    expect(() => addAtom(addAtom(m, 0, 'C'), addAtom(m, 0, 'C').atoms.findIndex(a => a[0] === 'F'), 'C')).toThrow(/no free bond/)
    expect(() => addAtom(addAtom(NONE, null, 'C'), 0, 'O', 3)).toThrow(/takes 2 bonds/)
    expect(() => addAtom(addAtom(NONE, null, 'C'), 1, 'C')).toThrow()
    expect(() => setElement(addAtom(addAtom(NONE, null, 'C'), 0, 'O', 2), 0, 'F')).toThrow()
  })
  it('deletes an atom with its hydrogens and fills the gap', () => {
    const m = addAtom(addAtom(NONE, null, 'C'), 0, 'O')
    expect(f(deleteAtom(m, m.at!))).toBe('CH₄')
    expect(bondOf(m, 0, m.at!)).toBe(1)
  })
  it('an edited molecule on the page keeps its atom size, is saved and undone', () => {
    setState({ scene: newScene(1000, 800) })
    doc.resetHistory()
    const g = put({ kind: 'molecule', name: 'methane' }, { x: 500, y: 400 }) as GroupItem
    const size = () => Math.max(...g.children.map(c => (c.type === 'ellipse' ? c.w : 0)))
    const was = size()
    let m: Build = { atoms: modelOf(g)!.atoms!, bonds: modelOf(g)!.bonds! }
    const carbon = m.atoms.findIndex(a => a[0] === 'C')
    m = moveAtom(addAtom(m, carbon, 'C'), 0, [0.1, 0, 0])
    expect(changeModel(g, { atoms: m.atoms, bonds: m.bonds, name: 'C₂H₆' })).toBe(true)
    doc.capture()
    expect(size()).toBeCloseTo(was, 1)
    expect(modelOf(loadSvg(saveSvg(doc.scene())).items[0])!.atoms).toHaveLength(8)
    doc.undo()
    expect(modelOf(doc.scene().items[0])!.atoms).toHaveLength(5)
  })
})
