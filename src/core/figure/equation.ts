// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// An equation as objects of the page: LaTeX laid out by src/math and drawn
// as paths. The group keeps the LaTeX, so it can be changed again.
import * as mb from '../../math/mathbox.ts'
import { Layout, type Box } from '../../math/mathlayout.ts'
import { inFont, textPath } from '../../math/outlines.ts'

// size: the height of the letters' square, in page px.
export interface EquationTag { tex: string; size: number; color: string }

const CE_ARROWS: Record<string, string> = {
  '<=>': '\\rightleftharpoons', '<->': '\\leftrightarrow',
  '->': '\\rightarrow', '<-': '\\leftarrow', '=': '=', '+': '+',
}

// One mhchem species ("2H2O", "SO4^2-", "Na+", "CuSO4.5H2O", "H2O(l)") as
// upright math: element symbols roman, counts subscripted, charge up,
// hydrate dots centred.
export function ceSpecies(tok: string): string {
  if (tok.includes('.') || tok.includes('*')) return tok.split(/[.*]/).map(ceSpecies).join('\\cdot ')
  const m = /^(\d*)(.*?)(\((?:s|l|g|aq)\))?$/s.exec(tok)!
  const coeff = m[1]!
  let body = m[2]!
  const state = m[3] ?? ''
  let charge = ''
  const cm = /\^\{?([0-9]*[+-])\}?$/.exec(body) ?? /(?<=[A-Za-z0-9)\]])([0-9]*[+-])$/.exec(body)
  if (cm && body.slice(0, cm.index)) {
    charge = cm[1]!
    body = body.slice(0, cm.index)
  }
  const out: string[] = []
  for (const part of body.match(/[A-Z][a-z]?|\d+|[a-z]+|./gu) ?? []) {
    if (/^\d+$/.test(part)) out.push(`_{${part}}`)
    else if (mb.isAlphaStr(part)) out.push(`\\mathrm{${part}}`)
    else out.push(part)
  }
  let res = out.join('')
  if (charge) res += `^{${charge}}`
  if (state) res += `\\,\\mathrm{${state}}`
  return coeff ? `${coeff}\\,${res}` : res
}

// Rewrite \ce{...} (mhchem) into plain math the typesetter draws, covering
// ordinary formulas and reactions; the LaTeX output still uses mhchem.
export function ceToMath(latex: string): string {
  return latex.replace(/\\ce\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}/g, (_m, g1: string) => {
    const body = g1.trim()
    return body.split(/\s+/).filter(Boolean).map(t => CE_ARROWS[t] ?? ceSpecies(t)).join(' ')
  })
}

export function cleanTex(tex: string): string {
  const src = tex.trim().replace(/^\$+|\$+$/g, '').replace(/^\\\[|\\\]$/g, '').replace(/\\(label\{[^}]*\}|nonumber|notag)/g, '').trim()
  return src.includes('\\ce{') ? ceToMath(src) : src
}
// What the typesetter does not know in it, as \macro names.
export function unknownTex(tex: string): string[] {
  const out = new Set<string>()
  for (const r of mb.walkRows(mb.parseLatex(cleanTex(tex)))) for (const n of r.children) if (n instanceof mb.Raw) out.add((n as unknown as { latex?: string; text?: string }).latex ?? (n as unknown as { text?: string }).text ?? '?')
  return [...out]
}

// Laid out at 100 px, where rounding letters to whole pixels does not show.
const PX = 100
type Spec = Record<string, unknown>
export function equationSpecs(e: EquationTag): Spec[] {
  const box = new Layout(PX, true).layout(mb.parseLatex(cleanTex(e.tex)))
  const k = e.size / PX
  const out: Spec[] = []
  const path = (cmds: [string, ...number[]][], line = 0) => {
    if (!cmds.length) return
    out.push({ shape: 'path', cmds: cmds.map(([c, ...n]) => [c, ...n.map(v => v * k)]), ...(line ? { stroke: e.color, width: line * k } : { fill: e.color, stroke: 'none' }) })
  }
  const walk = (b: Box, x: number, y: number) => {
    for (const op of b.ops) {
      if (op.k === 't' && inFont(op.text)) path(textPath(op.text, op.px, x + op.dx, y + op.dy))
      else if (op.k === 't' || op.k === 'chip') {
        const px = op.px
        out.push({ shape: 'text', text: op.text, x: (x + op.dx) * k, y: (op.k === 'chip' ? y + op.dy : y + op.dy - px * 0.93) * k, size: px * k, color: e.color })
      } else if (op.k === 'rule') { const [l, t, r, d] = [x + op.dx, y + op.dy, x + op.dx + op.w, y + op.dy + op.h]; path([['M', l, t], ['L', r, t], ['L', r, d], ['L', l, d], ['Z']]) }
      else if (op.k === 'fill' || op.k === 'stroke') path(fromSvg(op.path.svg(x, y)), op.k === 'stroke' ? op.width : 0)
    }
    for (const [dx, dy, kid] of b.kids) walk(kid, x + dx, y + dy)
  }
  walk(box, 0, 0)
  return out
}
const fromSvg = (d: string): [string, ...number[]][] => [...d.matchAll(/([MLCZ])([^MLCZ]*)/g)].map(([, c, n]) => [c, ...(n.match(/-?[\d.]+(?:e-?\d+)?/g) ?? []).map(Number)])
