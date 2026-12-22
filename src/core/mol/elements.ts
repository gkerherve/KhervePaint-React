// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// Element data, a port of KherveMol's elements.py (plus the van der Waals
// radii and valence electrons of smiles.py and the space-filling radii of
// glview.py). The tables themselves are KherveMol's, copied into
// data/elements.json by scripts/mol/export_mol_data.py.
import DATA from './data/elements.json' with { type: 'json' }

interface ElementData {
  symbols: string[]
  weights: number[]
  jmol: Record<string, string>
  colors: Record<string, string>
  radii: Record<string, number>
  default_radius: number
  valence: Record<string, number>
  palette: string[]
  covalent: Record<string, number>
  default_covalent: number
  order_shrink: Record<string, number>
  bond_lengths: [string, string, number, number][]
  smiles_vdw: Record<string, number>
  valence_electrons: Record<string, number>
  gl_vdw: Record<string, number>
}

const D = DATA as unknown as ElementData

export const SYMBOLS: readonly string[] = D.symbols
export const NUMBERS: ReadonlyMap<string, number> = new Map(D.symbols.map((s, i) => [s, i + 1]))
// Elements offered in the sketcher's element list.
export const PALETTE: readonly string[] = D.palette
export const VALENCE_ELECTRONS: Readonly<Record<string, number>> = D.valence_electrons

const BOND_LENGTHS = new Map(D.bond_lengths.map(([a, b, o, v]) => [`${a}|${b}|${o}`, v]))

const own = <T>(table: Record<string, T>, key: string): T | undefined =>
  Object.prototype.hasOwnProperty.call(table, key) ? table[key] : undefined

export function isElement(symbol: string): boolean {
  return NUMBERS.has(symbol)
}

// elements.color: the tuned ball-and-stick colour, else Jmol's CPK colour.
export function color(element: string): string {
  return own(D.colors, element) || own(D.jmol, element) || '#c8c8c8'
}

// elements.radius: the relative ball radius (ball-and-stick look).
export function radius(element: string): number {
  return own(D.radii, element) ?? D.default_radius
}

export function valence(element: string): number {
  return own(D.valence, element) ?? 4
}

export function weight(element: string): number {
  const n = NUMBERS.get(element)
  return n ? D.weights[n - 1] : 0
}

export function covalentRadius(element: string): number {
  return own(D.covalent, element) ?? D.default_covalent
}

// elements.bond_length: the experimental A–B length for the pairs a
// builder meets, else the covalent radii summed and shortened for
// double / triple bonds.
export function bondLength(a: string, b: string, order = 1): number {
  const o = Math.max(1, Math.min(3, Math.trunc(order)))
  const [x, y] = a <= b ? [a, b] : [b, a]
  const exact = BOND_LENGTHS.get(`${x}|${y}|${o}`)
  if (exact !== undefined) return exact
  return (covalentRadius(a) + covalentRadius(b)) * D.order_shrink[String(o)]
}

// smiles.vdw: van der Waals radii for the embedder's clash floor.
export function smilesVdw(element: string): number {
  return own(D.smiles_vdw, element) ?? 2.0
}

// glview's space-filling radius: van der Waals, else 1.5 × covalent.
export function vdwRadius(element: string): number {
  return own(D.gl_vdw, element) ?? 1.5 * covalentRadius(element)
}

// Perceived brightness 0..1 of a #rrggbb colour (elements.text_color).
export function luma(hex: string): number {
  const [r, g, b] = rgb(hex)
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255
}

export function rgb(hex: string): [number, number, number] {
  let h = hex.trim().replace(/^#/, '')
  if (h.length === 3) h = h.split('').map(c => c + c).join('')
  const n = parseInt(h.slice(0, 6), 16)
  return Number.isNaN(n) ? [200, 200, 200] : [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

// model._mix: blend colour a toward b by t (0..1), Qt's rounding.
export function mix(a: string, b: string, t: number): string {
  const ca = rgb(a)
  const cb = rgb(b)
  const out = ca.map((v, i) => pyRound(v + (cb[i] - v) * t))
  return '#' + out.map(v => v.toString(16).padStart(2, '0')).join('')
}

// Python's round(): halves go to the even neighbour.
export function pyRound(x: number): number {
  const r = Math.round(x)
  return Math.abs(x % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r
}
