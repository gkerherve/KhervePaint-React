// Structure files → molecules and unit cells.
import { describe, expect, it } from 'vitest'
import { findBonds, parseCif, readOp, readStructure } from '../src/core/mol/files.ts'
import { molecularFormula } from '../src/core/mol/repr.ts'
import { newScene } from '../src/core/paint/paintModel.ts'
import { loadSvg, saveSvg } from '../src/core/paint/paintSvg.ts'
import { changeModel, isLattice, modelOf, placeModel, stacks } from '../src/core/three/models.ts'

const BENZENE = `12\nbenzene\n${Array.from({ length: 6 }, (_, i) => { const a = i * Math.PI / 3; return `C ${1.39 * Math.cos(a)} ${1.39 * Math.sin(a)} 0\nH ${2.48 * Math.cos(a)} ${2.48 * Math.sin(a)} 0` }).join('\n')}`
const cif = (cell: string, ops: string[], atoms: string) => `data_x\n# a comment\n${cell.trim().split(' ').map((v, i) => `_cell_${['length_a', 'length_b', 'length_c', 'angle_alpha', 'angle_beta', 'angle_gamma'][i]} ${v}`).join('\n')}\nloop_\n_symmetry_equiv_pos_as_xyz\n${ops.map(o => `'${o}'`).join('\n')}\nloop_\n_atom_site_label\n_atom_site_type_symbol\n_atom_site_fract_x\n_atom_site_fract_y\n_atom_site_fract_z\n${atoms}\n`
const F = ['x,y,z', 'x,y+1/2,z+1/2', 'x+1/2,y,z+1/2', 'x+1/2,y+1/2,z']
const NACL = cif('5.64(1) 5.64 5.64 90 90 90', F, 'Na1 Na1+ 0 0 0\nCl1 Cl1- 0.5 0.5 0.5')

describe('structure files', () => {
  it('XYZ: bonds, and the double ones, from the distances', () => {
    const s = readStructure('a.xyz', BENZENE)
    expect(s.name).toBe('benzene')
    const { atoms, bonds } = s.shapes[0].shape
    expect([atoms.length, bonds.length, bonds.filter(b => b[2] === 2).length]).toEqual([12, 12, 3])
    const co2 = readStructure('c.xyz', '3\n\nO -1.16 0 0\nC 0 0 0\nO 1.16 0 0').shapes[0].shape
    expect(co2.bonds.length).toBe(2)
    const hcn = readStructure('h.xyz', '3\n\nH -1.06 0 0\nC 0 0 0\nN 1.15 0 0').shapes[0].shape
    expect(hcn.bonds.map(b => b[2]).sort()).toEqual([1, 3])
  })
  it('MOL: V2000 with aromatic bonds, V3000, and a flat drawing', () => {
    const row = (x: number, y: number, z: number, e: string) => [x, y, z].map(v => v.toFixed(4).padStart(10)).join('') + ' ' + e.padEnd(3) + ' 0  0'
    const ring = Array.from({ length: 6 }, (_, i) => row(1.4 * Math.cos(i * Math.PI / 3), 1.4 * Math.sin(i * Math.PI / 3), 0.1 * (i % 2), 'C'))
    const v2 = ['ring', '  x', '', '  6  6  0  0  0  0  0  0  0  0999 V2000', ...ring, ...Array.from({ length: 6 }, (_, i) => `${String(i + 1).padStart(3)}${String((i + 1) % 6 + 1).padStart(3)}  4  0`), 'M  END'].join('\n')
    expect(readStructure('r.mol', v2).shapes[0].shape.bonds.filter(b => b[2] === 2).length).toBe(3)
    const v3 = 'x\n\n\n  0  0  0     0  0            999 V3000\nM  V30 BEGIN CTAB\nM  V30 COUNTS 2 1 0 0 0\nM  V30 BEGIN ATOM\nM  V30 1 C 0 0 0.5 0\nM  V30 2 O 1.2 0 0 0\nM  V30 END ATOM\nM  V30 BEGIN BOND\nM  V30 1 2 1 2\nM  V30 END BOND\nM  V30 END CTAB\nM  END'
    expect(readStructure('v.mol', v3).shapes[0].shape).toMatchObject({ atoms: [['C', 0, 0, 0.5], ['O', 1.2, 0, 0]], bonds: [[0, 1, 2]] })
    const flat = ['ethanol', '', '', '  3  2  0  0  0  0  0  0  0  0999 V2000', row(0, 0, 0, 'C'), row(1.3, 0.75, 0, 'C'), row(2.6, 0, 0, 'O'), '  1  2  1  0', '  2  3  1  0', 'M  END'].join('\n')
    const e = readStructure('e.mol', flat)
    expect(molecularFormula(e.shapes[0].shape.atoms)).toBe('C₂H₆O')
    expect(e.notes.length).toBe(1)
  })
  it('CIF: rock salt, its whole cell with every side', () => {
    const s = readStructure('NaCl.cif', NACL)
    expect(s.name).toBe('NaCl')
    expect(s.shapes.map(q => q.kind)).toEqual(['cell'])
    const { atoms, edges } = s.shapes[0].shape
    expect(atoms.filter(a => a[0] === 'Na').length).toBe(14)
    expect(atoms.filter(a => a[0] === 'Cl').length).toBe(13)
    expect(edges!.length).toBe(12)
  })
  it('CIF: a crystal of molecules gives the molecule and a cell of whole ones', () => {
    // Water across the cell wall.
    const s = readStructure('w.cif', cif('8 8 8 90 100 90', ['x,y,z', '-x,-y,-z'], 'O1 O 0.98 0.3 0.3\nH1 H 0.08 0.35 0.3\nH2 H 0.96 0.18 0.3'))
    expect(s.shapes.map(q => q.kind)).toEqual(['molecule', 'cell'])
    expect(molecularFormula(s.shapes[0].shape.atoms)).toBe('H₂O')
    expect(findBonds(s.shapes[0].shape.atoms).length).toBe(2)
    expect(s.shapes[1].shape.atoms.length).toBe(6)
    expect(s.shapes[1].shape.bonds.length).toBe(4)
  })
  it('CIF: quotes, texts and operations as they are written', () => {
    const c = parseCif("data_a\n_a 'it''s'\n_b\n;\nloop_ _not\n;\n_c.d 5\nloop_\n_x\n_y\n1 'a b'\n2 \"c\"\n")
    expect(c.one.get('_b')).toBe('loop_ _not')
    expect(c.one.get('_c_d')).toBe('5')
    expect(c.loops[0].rows).toEqual([['1', 'a b'], ['2', 'c']])
    expect(readOp('-y+2/3, x-y, 1/2+z')!([0.1, 0.2, 0.3]).map(v => +v.toFixed(4))).toEqual([0.4667, -0.1, 0.8])
  })
  it('PDB: a chain, without its water', () => {
    const at = (i: number, name: string, res: string, x: number, het = false) => `${het ? 'HETATM' : 'ATOM  '}${String(i).padStart(5)} ${name.padEnd(4)} ${res} A${String(i).padStart(4)}    ${[x, i % 2, 0].map(v => v.toFixed(3).padStart(8)).join('')}  1.00  0.00          ${name.trim()[0].padStart(2)}`
    const s = readStructure('1abc.pdb', [...Array.from({ length: 20 }, (_, i) => at(i + 1, ' CA', 'GLY', i * 3.6)), at(90, ' O', 'HOH', 5, true)].join('\n'))
    expect(s.shapes.map(q => q.kind)).toEqual(['molecule', 'trace'])
    expect(s.shapes[1].shape).toMatchObject({ atoms: { length: 20 }, bonds: { length: 19 } })
    expect(s.notes[0]).toMatch(/water/)
  })
  it('says what is wrong', () => {
    expect(() => readStructure('a.mol', 'hello')).toThrow('not a MOL')
    expect(() => readStructure('a.cif', 'data_x\n_cell_length_a 3')).toThrow('unit cell')
    expect(() => readStructure('a.xyz', '')).toThrow('No atoms')
  })
  it('a crystal from a file stacks, tilts and is kept in the drawing', () => {
    const { shape } = readStructure('NaCl.cif', NACL).shapes[0]
    const s = newScene(1000, 1000)
    const g = placeModel(s, { name: 'NaCl', atoms: shape.atoms, bonds: shape.bonds, edges: shape.edges }, { x: 500, y: 500 })!
    expect([isLattice(g), stacks(g)]).toEqual([true, true])
    const n = g.children.length
    expect(changeModel(g, { cells: [2, 1, 1] })).toBe(true)
    expect(g.children.length).toBeGreaterThan(n * 1.5)
    expect(changeModel(g, { tilts: { '1,0,0': [0, 0, 10] } })).toBe(true)
    const back = modelOf(loadSvg(saveSvg(s)).items[0])!
    expect(back.edges).toEqual(shape.edges)
    expect(back.atoms!.length).toBe(27)
  })
})
