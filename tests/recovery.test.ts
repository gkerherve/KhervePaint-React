// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// The copy of an unsaved drawing, and the letters of a PDF.
import { beforeEach, expect, test, vi } from 'vitest'
import { unzlibSync } from 'fflate'

const box = vi.hoisted(() => ({ mine: null as string | null, left: [] as [string, string][], answer: 0, asked: [] as string[] }))
vi.mock('../src/platform/tauri.ts', async load => ({
  ...await load<object>(),
  keepCopy: async (t: string) => { box.mine = t },
  clearCopy: async () => { box.mine = null },
  leftCopies: async () => [...box.left],
  removeCopy: async (n: string) => { box.left = box.left.filter(c => c[0] !== n) },
}))
vi.mock('../src/ui/Dialogs.tsx', () => ({ askChoice: async (_: string, m: string) => { box.asked.push(m); return box.answer } }))

vi.stubGlobal('requestAnimationFrame', () => 0)
vi.stubGlobal('window', globalThis)
const { blankScene } = await import('../src/app/file.ts')
const { show } = await import('../src/app/file.ts')
const { capture, markSaved } = await import('../src/app/doc.ts')
const { getState } = await import('../src/app/store.ts')
const { dropCopy, keepNow, offerRecovery, startRecovery } = await import('../src/app/recovery.ts')
const { sceneToPdf } = await import('../src/core/paint/paintPdf.ts')
const { FIGURES } = await import('../src/app/figures.ts')
startRecovery()

const draw = () => { getState().scene.items.push(...FIGURES[0].build().items); capture() }
beforeEach(async () => { show(blankScene(), null, 'Untitled'); await dropCopy(); Object.assign(box, { mine: null, left: [], answer: 0, asked: [] }) })

test('a change is kept a moment later, and saving removes the copy', async () => {
  vi.useFakeTimers()
  draw()
  expect(box.mine).toBeNull()
  await vi.advanceTimersByTimeAsync(2000)
  expect(JSON.parse(JSON.parse(box.mine!).scene).items.length).toBe(getState().scene.items.length)
  vi.useRealTimers()
  markSaved()
  await keepNow()
  expect(box.mine).toBeNull()
})

test('a copy left by a crash comes back unsaved, and stays kept', async () => {
  draw()
  const n = getState().scene.items.length
  getState().path = '/tmp/figure.svg'
  await keepNow()
  box.left = [['old.json', box.mine!]]
  box.mine = null
  show(blankScene(), null, 'Untitled')
  expect(await offerRecovery()).toBe(true)
  expect(box.asked[0]).toContain('figure.svg')
  expect(getState().scene.items.length).toBe(n)
  expect(getState().dirty).toBe(true)
  expect(getState().path).toBe('/tmp/figure.svg')
  expect(box.mine).not.toBeNull()
  expect(box.left).toEqual([])
})

test('Not Now keeps the copy, Delete It removes it, a broken one is passed over', async () => {
  draw()
  await keepNow()
  box.left = [['bad.json', '{'], ['old.json', box.mine!]]
  box.answer = 2
  expect(await offerRecovery()).toBe(false)
  expect(box.left.length).toBe(2)
  box.answer = 1
  expect(await offerRecovery()).toBe(false)
  expect(box.left.map(c => c[0])).toEqual(['bad.json'])
})

test('a PDF spells every letter with the fonts it is given', () => {
  const face = { name: 'Test', bold: false, italic: false, cff: false, ascent: 800, descent: -200, cap: 700, angle: 0, bbox: [0, -200, 1000, 800], data: new Uint8Array(8) }
  for (const fig of FIGURES) {
    const s = fig.build()
    const pdf = sceneToPdf(s, { x: 0, y: 0, w: s.width, h: s.height }, { faces: [face], glyph: (_, c) => [0, c.codePointAt(0)!, 500] })
    const raw = Buffer.from(pdf).toString('latin1')
    expect(raw).toContain('/FontFile2')
    expect(raw).not.toContain('WinAnsiEncoding')
    const at = raw.lastIndexOf('/Filter /FlateDecode /Length')
    const from = raw.indexOf('stream\n', at) + 7
    const text = Buffer.from(unzlibSync(pdf.slice(from, raw.indexOf('\nendstream', from)))).toString('latin1')
    expect(text).toContain('Tj')
  }
})
