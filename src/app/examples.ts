// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// The example drawings: figures made of the libraries' objects
// (figures.ts), and the old app's labelled schematics of lab techniques
// (public/examples, shape lists). Each opens as a new drawing.
import type { Scene } from '../core/paint/paintModel.ts'
import { sceneToSvg } from '../core/paint/paintRender.ts'
import { FIGURES } from './figures.ts'
import { IMAGING } from './techniqueImaging.ts'
import { METHODS } from './techniqueMethods.ts'
import { SPECTRA } from './techniqueSpectra.ts'
import { openScene } from './file.ts'
import { toast } from './store.ts'

export interface Example { id: string, name: string, category: string }
const ALL = [...FIGURES.map(f => ({ ...f, category: 'Figures' })), ...SPECTRA, ...METHODS, ...IMAGING]
export const EXAMPLES: Example[] = ALL.map(({ id, name, category }) => ({ id, name, category }))

export function sceneOf(id: string): Scene {
  const f = ALL.find(x => x.id === id)
  if (!f) throw new Error(`no example '${id}'`)
  return f.build()
}
const thumbs = new Map<string, Promise<string>>()
export function exampleThumb(id: string): Promise<string> {
  let t = thumbs.get(id)
  if (!t) { t = new Promise(done => setTimeout(done)).then(() => { const s = sceneOf(id); const k = 420 / Math.max(s.width, s.height); return 'data:image/svg+xml,' + encodeURIComponent(sceneToSvg(s, { x: 0, y: 0, w: s.width, h: s.height }, s.width * k, s.height * k)) }).catch(() => ''); thumbs.set(id, t) }
  return t
}
export async function openExample(id: string): Promise<void> {
  try { await openScene(await sceneOf(id), EXAMPLES.find(e => e.id === id)?.name.split(' — ')[0] ?? 'Example') }
  catch (e) { toast(`Could not open the example: ${e instanceof Error ? e.message : e}`) }
}
