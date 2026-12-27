// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// A drawing's file changed by another program, and the pictures beside it.
import { beforeEach, expect, it, vi } from 'vitest'

const disk = vi.hoisted(() => ({ files: {} as Record<string, { text: string, at: number }>, wrote: [] as string[], answer: 0, asked: 0 }))
vi.stubGlobal('requestAnimationFrame', () => 0)
vi.mock('../src/platform/tauri.ts', async real => ({
  ...await real<object>(),
  fileInfo: async (p: string) => ({ exists: p in disk.files, modified: disk.files[p]?.at ?? null }),
  readText: async (p: string) => disk.files[p].text,
  writeText: async (p: string, text: string) => { disk.files[p] = { text, at: (disk.files[p]?.at ?? 0) + 1 } },
  writeBinary: async (p: string) => { disk.wrote.push(p) },
}))
vi.mock('../src/ui/Dialogs.tsx', async real => ({ ...await real<object>(), askChoice: async () => { disk.asked++; return disk.answer } }))
const { lookAgain, noteFile, writeBeside } = await import('../src/app/linked.ts')
const { openText } = await import('../src/app/file.ts')
const { getState, setState } = await import('../src/app/store.ts')

const svg = (n: number) => `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100">${'<rect x="10" y="10" width="20" height="20"/>'.repeat(n)}</svg>`
const P = '/d/a.svg'
const count = () => getState().scene.items.length
beforeEach(async () => {
  Object.assign(disk, { wrote: [], answer: 0, asked: 0 })
  disk.files[P] = { text: svg(1), at: 1 }
  openText(svg(1), 'a.svg', P); await noteFile(P)
})

it('reads a file again only when it changed', async () => {
  await lookAgain(); expect(count()).toBe(1)
  disk.files[P] = { text: svg(3), at: 2 }
  await lookAgain()
  expect([count(), getState().dirty, disk.asked]).toEqual([3, false, 0])
})
it('asks when there are changes here, once for each change there', async () => {
  setState({ dirty: true }); disk.answer = 1
  disk.files[P] = { text: svg(2), at: 2 }
  await lookAgain(); await lookAgain()
  expect([count(), getState().dirty, disk.asked]).toEqual([1, true, 1])
  disk.answer = 0; disk.files[P] = { text: svg(2), at: 3 }
  await lookAgain()
  expect([count(), disk.asked]).toEqual([2, 2])
})
it('reads a half-written file at the next look', async () => {
  disk.files[P] = { text: '<svg xmlns="http://www.w3.org/2000/svg"><rect', at: 2 }
  await lookAgain(); expect(count()).toBe(1)
  disk.files[P].text = svg(2)
  await lookAgain(); expect(count()).toBe(2)
})
it('writes the PDF of the drawing’s name beside it', async () => {
  await writeBeside(P); expect(disk.wrote).toEqual([])
  getState().scene.beside = ['pdf']
  await writeBeside(P); expect(disk.wrote).toEqual(['/d/a.pdf'])
})
