// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// The letters of equations as paths. The outlines (glyphs.json, from
// Latin Modern Math by scripts/math_glyphs.py) are loaded once, when the
// first equation is made.
import { GLYPHS, UPM } from './fontData.ts'

export type Cmd = [string, ...number[]]
let glyphs: Record<string, string> | null = null
let loading: Promise<void> | null = null
export const loadGlyphs = (): Promise<void> => (loading ??= import('./glyphs.json').then(m => { glyphs = m.default as Record<string, string>; parsed.clear() }))
export const glyphsReady = () => !!glyphs

const parsed = new Map<string, Cmd[]>()
// One letter in font units, y up; H and V as L.
function outline(cp: number): Cmd[] {
  const hit = parsed.get(String(cp))
  if (hit) return hit
  const out: Cmd[] = []
  let x = 0, y = 0
  for (const [, c, args] of (glyphs?.[cp] ?? '').matchAll(/([MLHVCZ])([^MLHVCZ]*)/g)) {
    const n = (args.match(/-?\d+/g) ?? []).map(Number)
    if (c === 'Z') out.push(['Z'])
    else if (c === 'H') for (const v of n) out.push(['L', x = v, y])
    else if (c === 'V') for (const v of n) out.push(['L', x, y = v])
    else for (let i = 0, k = c === 'C' ? 6 : 2; i < n.length; i += k) {
      const p = n.slice(i, i + k)
      out.push([c === 'M' && i ? 'L' : c, ...p])
      ;[x, y] = p.slice(-2)
    }
  }
  if (glyphs) parsed.set(String(cp), out)
  return out
}

// Text at a size with its baseline starting at (x, y), y down.
export function textPath(text: string, px: number, x: number, y: number): Cmd[] {
  const s = px / UPM
  const out: Cmd[] = []
  for (const ch of text) {
    const cp = ch.codePointAt(0)!
    for (const [c, ...n] of outline(cp)) out.push([c, ...n.map((v, i) => (i % 2 ? y - v * s : x + v * s))])
    x += (GLYPHS[cp]?.[0] ?? UPM / 2) * s
  }
  return out
}
export const inFont = (text: string): boolean => [...text].every(ch => GLYPHS[ch.codePointAt(0)!])
const r3 = (v: number) => Math.round(v * 1000) / 1000
export const pathData = (cmds: Cmd[]): string => cmds.map(([c, ...n]) => c + n.map(r3).join(' ')).join('')
