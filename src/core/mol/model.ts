// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// KherveMol's molecule and its classic renderer (model.py): a Molecule is
// atoms [el, x, y, z (, colour)] in ångström, bonds [i, j, order] and a
// view (az, el, bond spread, ball size). `project` is model._proj, the
// isometric camera; `molSpecs` is model._model, which lays the projected
// model into a box and returns flat shape specs (lit spheres, sticks,
// cell edges) drawn back to front — the cell paints them on a canvas.
// Qt-free and DOM-free.
import { color as elColor, luma, mix, radius as elRadius, vdwRadius } from './elements.ts'
import { pySum, type V3 } from './smiles.ts'

export type { V3 }
export type Atom3 = [string, number, number, number, ...unknown[]]
export type Bond = [number, number, number]
export type Edge = [V3, V3, string]

export interface Mol3D {
  name: string
  label: string
  az: number
  el: number
  bond: number
  rscale: number
  crystal: boolean
  atoms: Atom3[]
  bonds: Bond[]
  edges: Edge[] | null
  // Scene annotations (a reaction's text and arrows): drawn, never edited.
  notes: Record<string, unknown>[] | null
  cell_visible: boolean
  colors: Record<string, string>
  poly: boolean
}

export type Atom2 = [string, number, number]
export interface Sketch { atoms: Atom2[], bonds: Bond[] }

export const DEFAULT_AZ = 28.0 * (Math.PI / 180.0)
export const DEFAULT_EL = 20.0 * (Math.PI / 180.0)
const HALF = Math.PI / 2

// Molecule(name="empty"): what a new cell holds.
export function emptyMol(name = 'empty'): Mol3D {
  return {
    name, label: name, az: DEFAULT_AZ, el: DEFAULT_EL, bond: 1.6, rscale: 0.92, crystal: false,
    atoms: [], bonds: [], edges: null, notes: null, cell_visible: true, colors: {}, poly: false,
  }
}

// model._proj: (screen x, screen y, depth) at view (az, el); depth grows
// toward the viewer, screen y downward.
export function project(x: number, y: number, z: number, az = DEFAULT_AZ, el = DEFAULT_EL): V3 {
  const ca = Math.cos(az)
  const sa = Math.sin(az)
  const ce = Math.cos(el)
  const se = Math.sin(el)
  const xr = x * ca - y * sa
  const yr = x * sa + y * ca
  return [xr, yr * se - z * ce, yr * ce + z * se]
}

// Molecule.formula: C first, H second, the rest alphabetical (H stays
// second even without carbon, unlike smiles.hill_formula).
export function molFormula(atoms: readonly (readonly unknown[])[]): string {
  const counts = new Map<string, number>()
  for (const a of atoms) counts.set(String(a[0]), (counts.get(String(a[0])) ?? 0) + 1)
  const order: string[] = []
  if (counts.has('C')) order.push('C')
  if (counts.has('H')) order.push('H')
  order.push(...[...counts.keys()].filter(e => e !== 'C' && e !== 'H').sort())
  return order.map(e => e + (counts.get(e)! > 1 ? String(counts.get(e)) : '')).join('')
}

// The orbit of a drag (viewer3d._View.mouseMoveEvent): az wraps, el is
// held between straight down and straight up.
export function orbit(az: number, el: number, dx: number, dy: number): [number, number] {
  const a = (az + dx * 0.012) % (2 * Math.PI)
  return [a < 0 ? a + 2 * Math.PI : a, Math.max(-HALF, Math.min(HALF, el - dy * 0.012))]
}

// viewer3d.STANDARD_VIEWS.
export const STANDARD_VIEWS: [string, string, number, number][] = [
  ['front', 'Front', 0.0, 0.0], ['back', 'Back', Math.PI, 0.0], ['left', 'Left', -HALF, 0.0],
  ['right', 'Right', HALF, 0.0], ['top', 'Top', 0.0, HALF], ['bottom', 'Bottom', 0.0, -HALF],
  ['isometric', 'Isometric', DEFAULT_AZ, DEFAULT_EL],
]

// ── the 2D sketch of a 3D molecule ───────────────────────────────────

// MolCell._sketch_of without RDKit (KherveBook's .venv has none): the 3D
// model projected at its view, explicit hydrogens dropped, 46 px per Å.
export function sketchOfMol(mol: Mol3D): Sketch {
  if (!mol.atoms.length || (mol.notes && mol.notes.length) || mol.atoms.length > 400) return { atoms: [], bonds: [] }
  const keep = mol.atoms.map((a, i) => (mol.crystal || a[0] !== 'H' ? i : -1)).filter(i => i >= 0)
  const remap = new Map(keep.map((old, k) => [old, k]))
  const atoms: Atom2[] = keep.map(i => {
    const a = mol.atoms[i]
    const [px, py] = project(a[1], a[2], a[3], mol.az, mol.el)
    return [a[0], px * 46.0, py * 46.0]
  })
  const bonds: Bond[] = mol.bonds.filter(([i, j]) => remap.has(i) && remap.has(j)).map(([i, j, o]) => [remap.get(i)!, remap.get(j)!, o])
  return { atoms, bonds }
}

// ── shape specs (model._model) ───────────────────────────────────────

export type Spec =
  | { shape: 'circle', x: number, y: number, w: number, h: number, stroke: string, width: number, rim: string, hi: string, atom: number }
  | { shape: 'line', x1: number, y1: number, x2: number, y2: number, stroke: string, width: number, bond?: number }
  | { shape: 'text', text: string, x: number, y: number, size: number, stroke: string, bold: boolean }
  | { shape: 'polygon', points: [number, number][], fill: string, stroke: string, width: number, opacity: number }

export type MolStyle = 'ball_and_stick' | 'space_filling' | 'sticks'
export const STYLES: [MolStyle, string][] = [['ball_and_stick', 'Ball & stick'], ['space_filling', 'Space filling'], ['sticks', 'Sticks']]

const BOND_COLOR = '#6b6f76'
const FRAME_COLOR = '#202020'
const EDGE_COLOR = '#555555'

// model.atom_specs: a sphere lit from the top left, in the element's CPK
// colour (or the atom's own), its symbol on top when labelled.
export function atomSpecs(cx: number, cy: number, r: number, element: string, label: boolean, color: string | null, atom: number): Spec[] {
  const body = color || elColor(element)
  const spec: Spec = {
    shape: 'circle', x: cx - r, y: cy - r, w: 2 * r, h: 2 * r, stroke: mix(body, '#000000', 0.52),
    width: Math.max(0.8, r * 0.10), rim: mix(body, '#000000', 0.40), hi: mix(body, '#ffffff', 0.62), atom,
  }
  if (!label) return [spec]
  const ink = luma(body) > 0.6 ? '#161616' : '#ffffff'
  return [spec, { shape: 'text', text: element, x: cx, y: cy, size: Math.max(6, Math.trunc(r * 0.85)), stroke: ink, bold: true }]
}

// model.bond_specs: one, two or three parallel sticks.
export function bondSpecs(p1: [number, number], p2: [number, number], order = 1, width = 6.0, color = BOND_COLOR, bond = -1): Spec[] {
  const [x1, y1] = p1
  const [x2, y2] = p2
  const dx = x2 - x1
  const dy = y2 - y1
  const length = Math.hypot(dx, dy)
  if (length < 1e-6) return []
  const px = -dy / length
  const py = dx / length
  let rows: number[]
  let lw: number
  let sep: number
  if (order <= 1) { rows = [0.0]; lw = width; sep = 0.0 } else if (order === 2) {
    rows = [-1.0, 1.0]; lw = width * 0.62; sep = width * 0.85
  } else { rows = [-1.0, 0.0, 1.0]; lw = width * 0.52; sep = width * 1.0 }
  return rows.map(o => ({ shape: 'line', x1: x1 + px * o * sep, y1: y1 + py * o * sep, x2: x2 + px * o * sep, y2: y2 + py * o * sep, stroke: color, width: lw, bond }))
}

function dashed(p1: [number, number], p2: [number, number], color: string, width: number, dash: number, gap: number): Spec[] {
  const [x1, y1] = p1
  const [x2, y2] = p2
  const length = Math.hypot(x2 - x1, y2 - y1) || 1.0
  const ux = (x2 - x1) / length
  const uy = (y2 - y1) / length
  const out: Spec[] = []
  for (let pos = 0.0; pos < length;) {
    const end = Math.min(pos + dash, length)
    out.push({ shape: 'line', x1: x1 + ux * pos, y1: y1 + uy * pos, x2: x1 + ux * end, y2: y1 + uy * end, stroke: color, width })
    pos = end + gap
  }
  return out
}

function centroidOf(atoms: Atom3[]): V3 {
  const n = atoms.length || 1
  return [pySum(atoms.map(a => a[1])) / n, pySum(atoms.map(a => a[2])) / n, pySum(atoms.map(a => a[3])) / n]
}

// The atom's drawn colour: its own 5th slot, else a crystal's override
// map (molcolor.apply_colors / color_key), else the element's.
function atomColor(a: Atom3, colors: Record<string, string>): string | null {
  const tint = a.length > 4 && typeof a[4] === 'string' && a[4] ? a[4] as string : null
  const key = tint ? `${a[0]}@${tint}` : a[0]
  return colors[key] || tint
}

export interface SpecOptions {
  labels?: boolean
  style?: MolStyle
  margin?: number
  // Extra zoom about the box centre (the viewer's wheel zoom).
  zoom?: number
  // A fixed scale (px per Å) with this projected point in the box's middle,
  // instead of fitting what this view shows.
  scale?: number
  about?: V3
}

// model._model for a Molecule: spheres sorted far to near so the near
// ones cover the far, bonds under them, cell edges under everything.
// Sizes follow the box (w, h), so a narrow cell shows a smaller molecule.
export function molSpecs(mol: Mol3D, w: number, h: number, opts: SpecOptions = {}): Spec[] {
  const style = opts.style ?? 'ball_and_stick'
  const factor = mol.bond
  let atoms = mol.atoms
  let edges = mol.cell_visible ? mol.edges : null
  if (factor !== 1.0 && atoms.length) {
    const [cx, cy, cz] = centroidOf(atoms)
    const sc = (p: V3): V3 => [cx + (p[0] - cx) * factor, cy + (p[1] - cy) * factor, cz + (p[2] - cz) * factor]
    atoms = atoms.map(a => [a[0], ...sc([a[1], a[2], a[3]]), ...a.slice(4)] as Atom3)
    if (edges) edges = edges.map(e => [sc(e[0]), sc(e[1]), e[2]] as Edge)
  }
  const proj = atoms.map(a => project(a[1], a[2], a[3], mol.az, mol.el))
  // Space filling draws van der Waals spheres at the true (unspread)
  // scale; sticks a thin ball the width of the bond.
  const rad = atoms.map(a => style === 'space_filling' ? vdwRadius(a[0]) * factor : elRadius(a[0]) * mol.rscale)
  const xs: number[] = []
  const ys: number[] = []
  atoms.forEach((_, i) => { xs.push(proj[i][0] - rad[i], proj[i][0] + rad[i]); ys.push(proj[i][1] - rad[i], proj[i][1] + rad[i]) })
  const pedges = (edges ?? []).map(e => {
    const pa = project(e[0][0], e[0][1], e[0][2], mol.az, mol.el)
    const pb = project(e[1][0], e[1][1], e[1][2], mol.az, mol.el)
    xs.push(pa[0], pb[0])
    ys.push(pa[1], pb[1])
    return [pa, pb, e[2] || 'solid'] as const
  })
  if (!xs.length) return []
  const minx = Math.min(...xs)
  const maxx = Math.max(...xs)
  const miny = Math.min(...ys)
  const maxy = Math.max(...ys)
  const spanx = (maxx - minx) || 1.0
  const spany = (maxy - miny) || 1.0
  const m = (opts.margin ?? 0.12) * Math.min(w, h)
  const z = opts.zoom ?? 1
  const s = opts.scale ?? Math.min((w - 2 * m) / spanx, (h - 2 * m) / spany) * z
  const ox = opts.about ? w / 2 - s * opts.about[0] : (w - s * spanx) / 2.0 - s * minx
  const oy = opts.about ? h / 2 - s * opts.about[1] : (h - s * spany) / 2.0 - s * miny
  const T = (px: number, py: number): [number, number] => [ox + s * px, oy + s * py]

  const specs: Spec[] = []
  const ew = Math.max(2.2, s * 0.062)
  for (const [pa, pb, st] of pedges) {
    const p1 = T(pa[0], pa[1])
    const p2 = T(pb[0], pb[1])
    if (st === 'dash') specs.push(...dashed(p1, p2, EDGE_COLOR, Math.max(1.0, s * 0.028), s * 0.10, s * 0.07))
    else specs.push({ shape: 'line', x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1], stroke: FRAME_COLOR, width: ew })
  }
  const bw = style === 'sticks' ? Math.max(3.0, s * 0.26) : Math.max(2.0, s * 0.11)
  if (style !== 'space_filling') {
    mol.bonds.forEach(([i, j, order], bi) => {
      if (!proj[i] || !proj[j]) return
      if (style === 'sticks') {
        // a stick half in each atom's colour (the GL view's sticks)
        const a = T(proj[i][0], proj[i][1])
        const b = T(proj[j][0], proj[j][1])
        const mid: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
        const ci = atomColor(atoms[i], mol.colors) || elColor(atoms[i][0])
        const cj = atomColor(atoms[j], mol.colors) || elColor(atoms[j][0])
        specs.push(...bondSpecs(a, mid, order, bw, mix(ci, '#000000', 0.15), bi), ...bondSpecs(mid, b, order, bw, mix(cj, '#000000', 0.15), bi))
      } else {
        specs.push(...bondSpecs(T(proj[i][0], proj[i][1]), T(proj[j][0], proj[j][1]), order, bw, BOND_COLOR, bi))
      }
    })
  }
  const order = atoms.map((_, i) => i).sort((p, q) => proj[p][2] - proj[q][2])
  for (const idx of order) {
    const [cx, cy] = T(proj[idx][0], proj[idx][1])
    const r = style === 'sticks' ? bw * 0.5 : rad[idx] * s
    specs.push(...atomSpecs(cx, cy, r, atoms[idx][0], !!opts.labels, atomColor(atoms[idx], mol.colors), idx))
  }
  return specs
}
