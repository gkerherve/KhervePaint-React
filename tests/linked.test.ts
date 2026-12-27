// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
import { expect, it } from 'vitest'
import { besidePath, hostOf } from '../src/app/linked.ts'
import { newScene } from '../src/core/paint/paintModel.ts'
import { dictToScene, loadSvg, saveSvg, sceneToDict } from '../src/core/paint/paintSvg.ts'

it('knows a kBook cell’s drawing by its place', () => {
  expect(hostOf('/var/folders/x/T/kbook-open/cell-12/Set-up.svg')).toBe('kBook')
  expect(hostOf('C:\\Users\\a\\AppData\\Local\\Temp\\kbook-open\\cell-3\\drawing.svg')).toBe('kBook')
  expect([hostOf('/Users/a/kbook-open.svg'), hostOf('/Users/a/fig.svg'), hostOf(null)]).toEqual([null, null, null])
})
it('the pictures beside a drawing keep its name, and the drawing remembers them', () => {
  expect(besidePath('/a.b/fig 1.svg', 'pdf')).toBe('/a.b/fig 1.pdf')
  const s = newScene(100, 100)
  expect(saveSvg(s)).not.toContain('beside')
  s.beside = ['pdf', 'png']
  expect(loadSvg(saveSvg(s)).beside).toEqual(['pdf', 'png'])
  expect(dictToScene(JSON.parse(JSON.stringify(sceneToDict(s)))).beside).toEqual(['pdf', 'png'])
})
