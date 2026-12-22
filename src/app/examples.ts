// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// The example drawings: figures made of the libraries' objects
// (figures.ts), and the old app's labelled schematics of lab techniques
// (public/examples, shape lists). Each opens as a new drawing.
import { newScene, type Scene } from '../core/paint/paintModel.ts'
import { sceneToSvg } from '../core/paint/paintRender.ts'
import { specToItem } from '../core/paint/paintOps.ts'
import { recenter } from './doc.ts'
import { FIGURES } from './figures.ts'
import { openScene } from './file.ts'
import { toast } from './store.ts'

export interface Example { id: string, name: string, category: string }
const TECHNIQUES: [string, string, string][] = [
  ['xps', 'XPS — X-ray photoelectron spectroscopy', 'Spectroscopy'], ['ups', 'UPS — ultraviolet photoelectron spectroscopy', 'Spectroscopy'], ['aes', 'AES — Auger electron spectroscopy', 'Spectroscopy'],
  ['ftir', 'FTIR — infrared spectroscopy', 'Spectroscopy'], ['raman-spectroscopy', 'Raman spectroscopy', 'Spectroscopy'], ['uv-vis-spectroscopy', 'UV-Vis spectroscopy', 'Spectroscopy'],
  ['xrf', 'XRF — X-ray fluorescence', 'Spectroscopy'], ['nmr', 'NMR — nuclear magnetic resonance', 'Spectroscopy'], ['sims', 'SIMS — secondary-ion mass spectrometry', 'Mass spectrometry'],
  ['icp-ms', 'ICP-MS — plasma mass spectrometry', 'Mass spectrometry'], ['gc-ms', 'GC-MS — gas chromatography–mass spectrometry', 'Mass spectrometry'], ['xrd', 'XRD — X-ray diffraction', 'Diffraction'],
  ['leed', 'LEED — low-energy electron diffraction', 'Diffraction'], ['tem', 'TEM — transmission electron microscopy', 'Microscopy'], ['sem', 'SEM — scanning electron microscopy', 'Microscopy'],
  ['afm', 'AFM — atomic force microscopy', 'Microscopy'], ['stm', 'STM — scanning tunnelling microscopy', 'Microscopy'], ['tga', 'TGA — thermogravimetric analysis', 'Thermal & sorption'],
  ['dsc', 'DSC — differential scanning calorimetry', 'Thermal & sorption'], ['bet', 'BET — gas sorption', 'Thermal & sorption'], ['hplc', 'HPLC — liquid chromatography', 'Chromatography']]
export const EXAMPLES: Example[] = [...FIGURES.map(f => ({ id: f.id, name: f.name, category: 'Figures' })), ...TECHNIQUES.map(([id, name, category]) => ({ id, name, category }))]

export async function sceneOf(id: string): Promise<Scene> {
  const f = FIGURES.find(x => x.id === id)
  if (f) return f.build()
  const d = await (await fetch(`examples/${id}.json`)).json() as { width: number, height: number, dpi: number, specs: Parameters<typeof specToItem>[0][] }
  const s = Object.assign(newScene(d.width, d.height), { dpi: d.dpi, gridMm: 5, showGrid: false, snap: false })
  d.specs.forEach((sp, i) => { const it = specToItem(sp); if (it) { it.z = i * 1e-3; recenter(it); s.items.push(it) } })
  return s
}
const thumbs = new Map<string, Promise<string>>()
export function exampleThumb(id: string): Promise<string> {
  let t = thumbs.get(id)
  if (!t) { t = sceneOf(id).then(s => { const k = 420 / Math.max(s.width, s.height); return 'data:image/svg+xml,' + encodeURIComponent(sceneToSvg(s, { x: 0, y: 0, w: s.width, h: s.height }, s.width * k, s.height * k)) }).catch(() => ''); thumbs.set(id, t) }
  return t
}
export async function openExample(id: string): Promise<void> {
  try { await openScene(await sceneOf(id), EXAMPLES.find(e => e.id === id)?.name.split(' — ')[0] ?? 'Example') }
  catch (e) { toast(`Could not open the example: ${e instanceof Error ? e.message : e}`) }
}
