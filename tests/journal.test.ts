// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
import { describe, expect, it } from 'vitest'
import { checkFigure, guessJournal, journalOf, JOURNALS, repair } from '../src/core/figure/journal.ts'
import { PRESETS, presetPx } from '../src/app/page.ts'
import { centerOrigin, makeBox, makeGroup, makeText, newScene, pen, type ImageItem, type Item } from '../src/core/paint/paintModel.ts'

const page = (w: number, h: number) => Object.assign(newScene(Math.round(w / 25.4 * 300), Math.round(h / 25.4 * 300)), { dpi: 300 })
const pt = 300 / 72
const nature = journalOf('nature')!
describe('journal check', () => {
  it('every journal page fits its own journal', () => {
    for (const p of PRESETS.filter(q => q.group === 'Journals')) {
      const j = JOURNALS.find(q => p.id.startsWith(q.id))!
      const { w, h } = presetPx(p)
      const s = Object.assign(newScene(w, h), { dpi: p.dpi })
      expect(checkFigure(s, j), p.id).toEqual([])
      expect(guessJournal(s), p.id).not.toBeNull()
    }
  })
  it('sees small letters and thin lines through a group’s size, and mends them', () => {
    const s = page(89, 60)
    const t = makeText('x', { size: 8 * pt, pos: { x: 100, y: 100 } })
    const b = makeBox('rect', { x: 0, y: 0, w: 100, h: 50 }, pen('#ff000000', pt)); centerOrigin(b)
    const g = makeGroup(); g.children = [t, b] as Item[]; g.pos = { x: 200, y: 200 }; g.scale = 0.2
    s.items.push(g)
    const found = checkFigure(s, nature)
    expect(found.map(i => [i.kind, +i.worst.toFixed(2)])).toEqual([['text', 1.6], ['line', 0.2]])
    expect(repair(s, nature)).toBe(true)
    expect(checkFigure(s, nature)).toEqual([])
  })
  it('coarse pictures, a large page, objects over the edge, the export', () => {
    const s = page(200, 180)
    const pic = { type: 'image', image: '', _w: 300, _h: 300, pos: { x: 0, y: 0 }, rotation: 0, scale: 2, opacity: 1, z: 0, origin: { x: 0, y: 0 } } as unknown as ImageItem
    const off = makeBox('rect', { x: -50, y: 10, w: 100, h: 50 }, pen('#ff000000', pt)); centerOrigin(off)
    s.items.push(pic, off)
    expect(checkFigure(s, nature, 150).map(i => i.kind)).toEqual(['photo', 'export', 'width', 'height', 'off'])
    expect(checkFigure(s, nature).find(i => i.kind === 'photo')!.worst).toBeCloseTo(150, 0)
  })
})
