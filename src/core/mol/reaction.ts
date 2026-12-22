// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// Reaction schemes, after khervepaint/reaction.py: a typed equation
// ("CH4 + 2 O2 -> CO2 + 2 H2O(g)") read into species, balanced exactly,
// and laid out on one axis with every molecule at one bond length. The
// dict is KhervePaint's own, so old drawings' schemes open for editing.
import type { SymbolSpec } from '../paint/paintSymbols.ts'
import { COMPOUNDS, compoundModel } from './chem.ts'
import type { Atom3, Bond } from './model.ts'
import { condensedFormula, depict, molecularFormula, normalize, shift, sizeFor, specBounds, textSize, textSpec } from './repr.ts'
import { SYMBOLS } from './elements.ts'

export interface Species { name?: string, formula?: string, atoms?: Atom3[], bonds?: Bond[], coef: string, state?: string, mode?: string }
export interface Reaction { reactants: Species[], products: Species[], arrow: string, above: string, below: string, style: string, states: boolean, labels: boolean, unit?: number }
export const ARROWS: [string, string][] = [['forward', '→  Reaction'], ['equilibrium', '⇌  Equilibrium'], ['reversible', '⇄  Reversible'],
  ['resonance', '↔  Resonance'], ['retro', '⇒  Retrosynthesis'], ['none', '↛  No reaction']]
export const STYLES: [string, string][] = [['skeletal', 'Skeletal'], ['structural', 'Structural'], ['lewis', 'Lewis'], ['condensed', 'Condensed formula'], ['formula', 'Molecular formula']]
const TOKENS: [string, string][] = [['-/->', 'none'], ['↛', 'none'], ['<=>', 'equilibrium'], ['⇌', 'equilibrium'], ['<->', 'resonance'], ['↔', 'resonance'],
  ['⇄', 'reversible'], ['-->', 'forward'], ['->', 'forward'], ['→', 'forward'], ['=>', 'retro'], ['⇒', 'retro'], ['=', 'forward']]
const ARROW_TEXT: Record<string, string> = { forward: '->', equilibrium: '<=>', reversible: '⇄', resonance: '<->', retro: '=>', none: '-/->' }
const ALIASES: Record<string, string> = { c2h5oh: 'ethanol', etoh: 'ethanol', meoh: 'methanol', acoh: 'acetic acid', hcho: 'formaldehyde' }
const INK = '#1a1a1a'
const ELEMENTS = new Set([...SYMBOLS, 'D'])

const plain = (s: string) => s.replace(/[₀-₉]/g, d => String(d.charCodeAt(0) - 0x2080))
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹'

// ("SO4", -2) from "SO4^2-", "SO₄²⁻" or "SO4--"; NH4+ is NH₄⁺.
export function splitCharge(text: string): [string, number] {
  const t = text.trim().replaceAll('−', '-')
  const u = /([⁰¹²³⁴⁵⁶⁷⁸⁹]*)([⁺⁻]+)$/.exec(t)
  const m = u ?? /\^\s*(\d*)\s*([+-]+)$/.exec(t) ?? /()([+-]+)$/.exec(t)
  if (!m) return [t, 0]
  const digits = m[1].replace(/./g, d => (SUP.includes(d) ? String(SUP.indexOf(d)) : d))
  const signs = m[2].replaceAll('⁺', '+').replaceAll('⁻', '-')
  const net = signs.split('+').length - signs.split('-').length
  return [t.slice(0, m.index).trim(), digits ? Number(digits) * (signs[0] === '+' ? 1 : -1) : net]
}
type Counts = Record<string, number>
function group(s: string): Counts {
  const tokens = s.match(/[A-Z][a-z]?|\d+|[()[\]{}]/g) ?? []
  if (tokens.join('') !== s) throw new Error(`can't read "${s}" as a formula`)
  const stack: Counts[] = [{}]
  for (let i = 0; i < tokens.length;) {
    const tok = tokens[i++]
    const n = () => (/^\d/.test(tokens[i] ?? '') ? Number(tokens[i++]) : 1)
    if ('([{'.includes(tok)) stack.push({})
    else if (')]}'.includes(tok)) {
      if (stack.length === 1) throw new Error('unbalanced bracket')
      const g = stack.pop()!
      const k = n()
      for (const [e, c] of Object.entries(g)) stack[stack.length - 1][e] = (stack[stack.length - 1][e] ?? 0) + c * k
    } else if (/^\d/.test(tok)) throw new Error('a number with no element')
    else if (!ELEMENTS.has(tok)) throw new Error(`unknown element ${tok}`)
    else stack[stack.length - 1][tok] = (stack[stack.length - 1][tok] ?? 0) + n()
  }
  if (stack.length !== 1) throw new Error('unbalanced bracket')
  return stack[0]
}
const HYDRATE = /[·•∙*.]/
export function parseFormula(text: string): [Counts, number] {
  const [core0, q] = splitCharge(text)
  const core = plain(core0).replaceAll(' ', '')
  if (core === 'e') return [{}, q || -1]
  const total: Counts = {}
  for (const part of core.split(HYDRATE)) {
    if (!part) throw new Error('empty formula')
    const m = /^(\d+)(\D.*)$/.exec(part)
    for (const [e, c] of Object.entries(group(m ? m[2] : part))) total[e] = (total[e] ?? 0) + c * (m ? Number(m[1]) : 1)
  }
  return [total, q]
}
export function prettyFormula(text: string): string {
  try { parseFormula(text) } catch { return text }
  const [core, q] = splitCharge(text)
  const s = plain(core).split(HYDRATE).map(p => {
    const m = /^(\d+)(\D.*)$/.exec(p)
    return (m ? m[1] : '') + (m ? m[2] : p).replace(/([A-Za-z)\]}])(\d+)/g, (_, a: string, d: string) => a + d.replace(/\d/g, x => '₀₁₂₃₄₅₆₇₈₉'[+x]))
  }).join('·')
  return s + (q ? (Math.abs(q) > 1 ? String(Math.abs(q)).replace(/\d/g, x => SUP[+x]) : '') + (q > 0 ? '⁺' : '⁻') : '')
}
const prettyText = (t: string) => t.replace(/[^\s,;/]+/g, w => (w.toLowerCase() === 'hv' ? 'hν' : /[A-Z]/.test(w) && /\d/.test(w) ? prettyFormula(w) : w))

// ── species ──
export function speciesModel(sp: Species): { atoms: Atom3[], bonds: Bond[] } | null {
  if (sp.atoms?.length) return { atoms: sp.atoms, bonds: sp.bonds ?? [] }
  if (!sp.name) return null
  try { const m = compoundModel(sp.name.replaceAll('_', ' ')); return { atoms: m.atoms, bonds: m.bonds } } catch { return null }
}
export function composition(sp: Species): [Counts, number] | null {
  const m = speciesModel(sp)
  if (m) { const c: Counts = {}; for (const a of m.atoms) c[a[0]] = (c[a[0]] ?? 0) + 1; return [c, 0] }
  try { return parseFormula(sp.formula ?? '') } catch { return null }
}
const normF = (t: string) => plain(t).replace(/[ =≡]/g, '')
let library: { key: string, counts: string, cond: string }[] | null = null
const countKey = (c: Counts) => Object.entries(c).sort().map(([e, n]) => e + n).join()
function formulas(): NonNullable<typeof library> {
  library ??= [...COMPOUNDS.values()].filter(c => c.smiles.length < 40).flatMap(c => {
    try { return [{ key: c.name, counts: countKey(parseFormula(c.formula)[0]), cond: '' }] } catch { return [] }
  })
  return library
}
// A library molecule when the name or the formula names exactly one, else
// the formula as typed.
export function resolveSpecies(text: string): Omit<Species, 'coef'> {
  const t = text.trim()
  const alias = ALIASES[t.toLowerCase()]
  if (alias) return { name: alias }
  let counts: string | null = null
  let charged = false
  try { const [c, q] = parseFormula(t.replace(/[=≡]/g, '')); counts = countKey(c); charged = q !== 0 } catch { /* a name */ }
  if (counts === null) { try { return { name: compoundModel(t).label || t } } catch { return { formula: t } } }
  if (charged) return { formula: t }
  const hits = formulas().filter(e => e.counts === counts)
  if (hits.length === 1) return { name: hits[0].key }
  for (const h of hits.slice(0, 40)) {
    if (!h.cond) { const m = speciesModel({ name: h.key, coef: '1' }); h.cond = m ? normF(condensedFormula(m.atoms, m.bonds)) : '-' }
    if (h.cond === normF(t)) return { name: h.key }
  }
  return { formula: t }
}

// ── equations ──
const VULGAR: Record<string, string> = { '½': '1/2', '⅓': '1/3', '⅔': '2/3', '¼': '1/4', '¾': '3/4' }
function coefValue(sp: { coef?: string | number }): [number, number] {
  const raw = String(sp.coef ?? 1).trim()
  const m = /^(\d*\.?\d+)(?:\/(\d+))?$/.exec(VULGAR[raw] ?? raw)
  if (!m) return [1, 1]
  let [n, d] = [Number(m[1]), Number(m[2] ?? 1)]
  while (n % 1 && d < 1e4) { n = +(n * 10).toFixed(6); d *= 10 }
  const g = gcd(n, d)
  return n > 0 && d > 0 ? [n / g, d / g] : [1, 1]
}
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a))
export function coefText(sp: Species): string {
  const [n, d] = coefValue(sp)
  if (n === 1 && d === 1) return ''
  return d === 1 ? String(n) : Object.keys(VULGAR).find(k => VULGAR[k] === `${n}/${d}`) ?? `${n}/${d}`
}
function side(text: string): Species[] {
  return text.trim().split(/\s+\+\s+|(?<=[\w)\]])\+(?=[\w([])/).map(t => t.trim()).filter(Boolean).map(term => {
    const m = /^(\d+\/\d+|\d*\.\d+|\d+|[½⅓⅔¼¾])?\s*(.+?)\s*(?:\((s|l|g|aq)\))?$/.exec(term)!
    let [coef, body] = [m[1], m[2]]
    if (coef && "-,'".includes(body[0])) [coef, body] = ['', term]
    const [n, d] = coefValue({ coef: coef || '1' })
    return { ...resolveSpecies(body), coef: d === 1 ? String(n) : `${n}/${d}`, state: m[3] ?? '' }
  })
}
export const newReaction = (): Reaction => ({ reactants: [], products: [], arrow: 'forward', above: '', below: '', style: 'skeletal', states: true, labels: false })
export function parseEquation(text: string): Reaction {
  const s = text.trim()
  const hit = TOKENS.find(([t]) => s.includes(t))
  if (!hit) throw new Error('No reaction arrow yet: write ->, <=>, =>…')
  const k = s.indexOf(hit[0])
  let right = s.slice(k + hit[0].length)
  const rxn = { ...newReaction(), arrow: hit[1] }
  const m = /^\s*\[([^\]]*)\](?:\s*\[([^\]]*)\])?/.exec(right)
  if (m) { rxn.above = m[1].trim(); rxn.below = (m[2] ?? '').trim(); right = right.slice(m[0].length) }
  return { ...rxn, reactants: side(s.slice(0, k)), products: side(right) }
}
export function toEquation(r: Reaction): string {
  const token = (sp: Species) => {
    const m = speciesModel(sp)
    if (!m) return sp.formula ?? '?'
    const c = plain(condensedFormula(m.atoms, m.bonds))
    return sp.name && resolveSpecies(c).name !== sp.name ? sp.name : c
  }
  const part = (l: Species[]) => l.map(sp => { const [n, d] = coefValue(sp); return (n === 1 && d === 1 ? '' : (d === 1 ? n : `${n}/${d}`) + ' ') + token(sp) + (sp.state ? `(${sp.state})` : '') }).join(' + ')
  const cond = r.above || r.below ? `[${r.above}]${r.below ? `[${r.below}]` : ''}` : ''
  return `${part(r.reactants)} ${ARROW_TEXT[r.arrow] ?? '->'}${cond} ${part(r.products)}`.trim()
}

// ── balancing, with exact integers ──
export function balanceText(r: Reaction): { ok: boolean, text: string } {
  if (!r.reactants.length || !r.products.length) return { ok: false, text: 'Add reactants and products.' }
  const tot = [r.reactants, r.products].map(l => {
    const c: Counts = {}
    for (const sp of l) {
      const comp = composition(sp)
      if (!comp) return sp.formula ?? '?'
      const [n, d] = coefValue(sp)
      for (const [e, k] of Object.entries(comp[0])) c[e] = (c[e] ?? 0) + k * n / d
      if (comp[1]) c.charge = (c.charge ?? 0) + comp[1] * n / d
    }
    return c
  })
  const bad = tot.find(t => typeof t === 'string')
  if (bad) return { ok: false, text: `Can't count ${bad as string}.` }
  const [a, b] = tot as Counts[]
  const f = (v = 0) => String(+v.toFixed(3))
  const diffs = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort().filter(e => Math.abs((a[e] ?? 0) - (b[e] ?? 0)) > 1e-9)
  return diffs.length ? { ok: false, text: 'Not balanced: ' + diffs.map(e => `${e} ${f(a[e])} → ${f(b[e])}`).join('; ') } : { ok: true, text: 'Balanced ✓' }
}
// The smallest whole coefficients; the reason when there are none.
export function autoBalance(r: Reaction): string | null {
  const sp = [...r.reactants, ...r.products]
  if (!r.reactants.length || !r.products.length) return 'Add reactants and products first.'
  const comps = sp.map(composition)
  if (comps.some(c => !c)) return 'Some species have no formula to count.'
  const sign = sp.map((_, i) => (i < r.reactants.length ? 1n : -1n))
  const big = (n: number) => BigInt(n)
  const rows = [...new Set(comps.flatMap(c => Object.keys(c![0])))].map(e => comps.map((c, i) => big(c![0][e] ?? 0) * sign[i]))
  if (comps.some(c => c![1])) rows.push(comps.map((c, i) => big(c![1]) * sign[i]))
  const g2 = (a: bigint, b: bigint): bigint => (b ? g2(b, a % b) : a < 0n ? -a : a)
  const pivots: number[] = []
  let k = 0
  for (let col = 0; col < sp.length && k < rows.length; col++) {
    const p = rows.findIndex((row, i) => i >= k && row[col] !== 0n)
    if (p < 0) continue
    ;[rows[k], rows[p]] = [rows[p], rows[k]]
    rows.forEach((row, i) => {
      if (i === k || row[col] === 0n) return
      const [a, b] = [rows[k][col], row[col]]
      const next = row.map((v, q) => v * a - rows[k][q] * b)
      const g = next.reduce(g2, 0n) || 1n
      rows[i] = next.map(v => v / g)
    })
    pivots.push(col)
    k++
  }
  const free = sp.map((_, i) => i).filter(i => !pivots.includes(i))
  if (!free.length) return 'No way to balance these species: check the formulas.'
  if (free.length > 1) return 'More than one independent reaction here: set some coefficients by hand.'
  const abs = (v: bigint) => (v < 0n ? -v : v)
  const l = pivots.reduce((m, c, i) => m * abs(rows[i][c]) / (g2(m, rows[i][c]) || 1n), 1n)
  const x = sp.map(() => 0n)
  x[free[0]] = l
  pivots.forEach((c, i) => { x[c] = -rows[i][free[0]] * l / rows[i][c] })
  if (x.some(v => v <= 0n)) return 'No positive solution: is every species on the right side?'
  const g = x.reduce(g2, 0n)
  sp.forEach((s, i) => { s.coef = String(x[i] / g) })
  return null
}

// ── layout ──
type Spec = Record<string, unknown>
interface Part { specs: Spec[], w: number, h: number, cy: number, before: number }

export function arrowSpecs(kind: string, x0: number, x1: number, y: number, unit: number): Spec[] {
  const lw = Math.max(1.2, unit * 0.045)
  const [hl, hw, d] = [unit * 0.32, unit * 0.12, unit * 0.09]
  const seg = (a: number, b: number, c: number, e: number): Spec => ({ shape: 'line', x1: a, y1: b, x2: c, y2: e, stroke: INK, width: lw })
  const tip = (x: number, yy: number, dir: number, half = 0): Spec => ({ shape: 'polygon', stroke: INK, width: 1, fill: INK,
    points: [[x, yy], [x - dir * hl, half === 1 ? yy : yy - hw], [x - dir * hl, half === -1 ? yy : yy + hw]] })
  if (kind === 'equilibrium') return [seg(x0, y - d, x1 - 1, y - d), tip(x1, y - d, 1, -1), seg(x0 + 1, y + d, x1, y + d), tip(x0, y + d, -1, 1)]
  if (kind === 'reversible') return [seg(x0, y - 2 * d, x1 - hl, y - 2 * d), tip(x1, y - 2 * d, 1), seg(x0 + hl, y + 2 * d, x1, y + 2 * d), tip(x0, y + 2 * d, -1)]
  if (kind === 'resonance') return [seg(x0 + hl, y, x1 - hl, y), tip(x1, y, 1), tip(x0, y, -1)]
  if (kind === 'retro') return [seg(x0, y - d, x1 - hl * 0.55, y - d), seg(x0, y + d, x1 - hl * 0.55, y + d), seg(x1 - hl, y - hw * 1.9, x1, y), seg(x1, y, x1 - hl, y + hw * 1.9)]
  const out = [seg(x0, y, x1 - hl, y), tip(x1, y, 1)]
  if (kind === 'none') { const [c, k] = [(x0 + x1 - hl) / 2, hw * 1.4]; out.push(seg(c - k, y - k, c + k, y + k), seg(c - k, y + k, c + k, y - k)) }
  return out
}

export function reactionSpecs(r: Reaction, unit = 40): { specs: SymbolSpec[], w: number, h: number } {
  const fs = sizeFor(unit * 0.62)
  const small = sizeFor(unit * 0.46)
  const gap = unit * 0.32
  const text = (t: string, size: number, before: number): Part => { const [w, h] = textSize(t, size); return { specs: [textSpec(t, w / 2, h / 2, size)], w, h, cy: h / 2, before } }
  const parts: Part[] = []
  ;[r.reactants, r.products].forEach((list, s) => {
    list.forEach((sp, k) => {
      if (k) parts.push(text('+', fs, gap))
      const c = coefText(sp)
      if (c) parts.push(text(c, fs, gap))
      const m = speciesModel(sp)
      const mode = sp.mode ?? r.style
      const d = !m ? normalize([textSpec(prettyFormula(sp.formula ?? '?'), 0, 0, fs)])
        : mode === 'formula' ? normalize([textSpec(molecularFormula(m.atoms), 0, 0, fs)]) : depict(mode === '3d' ? 'skeletal' : mode, m.atoms, m.bonds, unit)
      const cy = d.h / 2
      let { w, h } = d
      if (r.labels && sp.name) {
        const cap = sp.name.replace(/\s*\(.*\)$/, '').replaceAll('_', ' ')
        const [cw, ch] = textSize(cap, small)
        if (cw > w) { shift(d.specs, (cw - w) / 2, 0); w = cw }
        d.specs.push(textSpec(cap, w / 2, h + unit * 0.3 + ch / 2, small, '#444444'))
        h += unit * 0.3 + ch
      }
      parts.push({ specs: d.specs, w, h, cy, before: c ? unit * 0.1 : gap })
      if (r.states && sp.state) parts.push(text(`(${sp.state})`, small, unit * 0.05))
    })
    if (s === 0) {
      const [above, below] = [prettyText(r.above).trim(), prettyText(r.below).trim()]
      const [aw, ah] = above ? textSize(above, small) : [0, 0]
      const [bw, bh] = below ? textSize(below, small) : [0, 0]
      const len = Math.max(unit * 2.4, aw + unit * 0.8, bw + unit * 0.8)
      const specs = arrowSpecs(r.arrow, 0, len, 0, unit)
      const b = specBounds(specs)
      if (above) specs.push(textSpec(above, len / 2, b[1] - unit * 0.16 - ah / 2, small))
      if (below) specs.push(textSpec(below, len / 2, b[3] + unit * 0.16 + bh / 2, small))
      const all = specBounds(specs)
      shift(specs, -all[0], -all[1])
      parts.push({ specs, w: all[2] - all[0], h: all[3] - all[1], cy: -all[1], before: gap * 1.3 })
    }
  })
  const top = Math.max(...parts.map(p => p.cy))
  const low = Math.max(...parts.map(p => p.h - p.cy))
  let x = 0
  const out: Spec[] = []
  parts.forEach((p, i) => { if (i) x += p.before; out.push(...shift(p.specs, x, top - p.cy)); x += p.w })
  return { specs: out as unknown as SymbolSpec[], w: x, h: top + low }
}
