// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// TIFF and EPS.
import { describe, expect, it } from 'vitest'
import { lzw, tiff } from '../src/core/paint/tiff.ts'
import { sceneToEps, seesThrough } from '../src/core/paint/paintEps.ts'
import { centerOrigin, makeBox, makeText, newScene, pen, type Item } from '../src/core/paint/paintModel.ts'

function unlzw(b: Uint8Array): number[] {
  const out: number[] = []
  let acc = 0, bits = 0, at = 0, width = 9, prev: number[] | null = null
  let table: number[][] = []
  for (;;) {
    while (bits < width) { acc = (acc << 8 | b[at++]) >>> 0; bits += 8 }
    const code = acc >>> (bits - width) & ((1 << width) - 1)
    bits -= width; acc &= (1 << bits) - 1
    if (code === 257) return out
    if (code === 256) { table = Array.from({ length: 258 }, (_, i) => [i]); width = 9; prev = null; continue }
    const got: number[] = code < table.length ? table[code] : [...prev!, prev![0]]
    for (const v of got) out.push(v)
    if (prev) table.push([...prev, got[0]])
    if (table.length === 511) width = 10; else if (table.length === 1023) width = 11; else if (table.length === 2047) width = 12
    prev = got
  }
}
describe('TIFF', () => {
  it('LZW comes back as it was, across every width and a full table', () => {
    let seed = 3
    for (const [n, m] of [[0, 1], [1, 5], [300, 2], [5000, 256], [60000, 200], [40000, 3], [259, 256], [765, 256], [1789, 256]]) {
      const d = Uint8Array.from({ length: n }, () => (seed = (seed * 16807) % 2147483647) % m)
      const back = unlzw(lzw(d))
      expect(back.length).toBe(n)
      expect(back.every((v, i) => v === d[i])).toBe(true)
    }
  })
  it('says its size, its resolution and its channels', () => {
    const t = tiff(new Uint8Array(20 * 10 * 4).fill(200), 20, 10, 600, false)
    const d = new DataView(t.buffer)
    const tags = new Map(Array.from({ length: d.getUint16(8, true) }, (_, i) => [d.getUint16(10 + i * 12, true), i]))
    const val = (id: number) => d.getUint32(10 + tags.get(id)! * 12 + 8, true)
    expect([val(256), val(257), val(277) & 0xffff, val(296) & 0xffff]).toEqual([20, 10, 3, 2])
    expect(d.getUint32(val(282), true) / d.getUint32(val(282) + 4, true)).toBe(600)
  })
})
describe('EPS', () => {
  const scene = () => {
    const s = Object.assign(newScene(400, 300), { dpi: 300 })
    const a = makeBox('rect', { x: 20, y: 20, w: 100, h: 60 }, pen('#ff000000', 3), { color: '#ffff0000' })
    const b = makeBox('ellipse', { x: 60, y: 40, w: 100, h: 60 }, pen('#ff000000', 3), { gradient: { kind: 'sun', c1: '#ff0000ff', c2: '#ffffffff', angle: 0 } })
    const t = makeText('CO₂ (a)', { size: 30 })
    for (const it of [a, b, t] as Item[]) { centerOrigin(it); s.items.push(it) }
    return s
  }
  it('is a page of the drawing’s size, letters as outlines', () => {
    const s = scene()
    const eps = new TextDecoder('latin1').decode(sceneToEps(s, { x: 0, y: 0, w: 400, h: 300 }, { letter: () => ({ w: 500, d: '0 0 m 1 1 l h', bold: true, italic: true }) }, new Map()))
    expect(eps).toMatch(/^%!PS-Adobe-3\.0 EPSF-3\.0\n/)
    expect(eps).toContain('%%BoundingBox: 0 0 96 72')
    expect(eps).toContain('shfill')
    expect(eps).not.toContain('findfont pop')
    expect(eps.match(/0 0 m 1 1 l h/g)!.length).toBe(7)
    expect((eps.match(/gsave/g)!.length)).toBe(eps.match(/grestore/g)!.length * 2 - (eps.match(/grestore/g)!.length))
  })
  it('knows what is see-through', () => {
    const s = scene()
    expect(s.items.map(it => seesThrough(it, 300))).toEqual([false, false, false])
    s.items[0].opacity = 0.5
    ;(s.items[1] as { brush: unknown }).brush = { color: '#80ff0000' }
    expect(s.items.map(it => seesThrough(it, 300))).toEqual([true, true, false])
  })
})
