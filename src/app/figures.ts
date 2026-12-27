// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// Figures made of kPaint's own objects, as a paper would print them: the
// first examples of the start page, and the pictures of the guide.
import type { Item, Scene } from '../core/paint/paintModel.ts'
import { Fig } from './figureKit.ts'

function abstract(): Scene {
  const f = new Fig(112, 60)
  f.panel(2, 2, 108, 56, '#fff6f1e2', 4)
  f.put('molecule:carbon_dioxide', 15, 20, 13)
  f.put('molecule:hydrogen', 13, 33, 6)
  f.put('molecule:hydrogen', 21, 37, 6)
  f.text('CO₂ + 3 H₂', 17, 48, { size: 8, bold: true })
  f.arrow(26, 27, 37, 29, { w: 2, color: '#ff876410' })
  f.put('materials:supported_np', 56, 32, 32)
  f.text('Cu/ZnO', 56, 48, { size: 8, bold: true })
  f.put('optics:sun', 56, 10, 10)
  f.arrow(75, 29, 86, 27, { w: 2, color: '#ff876410' })
  f.put('molecule:methanol', 96, 23, 15)
  f.put('molecule:water', 96, 38, 8)
  f.text('CH₃OH + H₂O', 95, 48, { size: 8, bold: true })
  return f.s
}
function bench(): Scene {
  const f = new Fig(178, 92)
  f.text('Confocal Raman microscope', 89, 6, { size: 10, bold: true })
  const RED = '#ffe04030', GREEN = '#ff1fa34a'
  f.line(120, 28, 120, 66, GREEN, 2)
  f.line(88, 28, 88, 66, RED, 2); f.line(88, 66, 36, 66, RED, 2)
  f.laser(24, 28, 30, '#1fa34a'); f.text('Laser, 532 nm', 24, 40)
  f.line(33.5, 28, 120, 28, GREEN, 2)
  f.put('optics:filter', 50, 28, 14); f.text('Line filter', 50, 40)
  f.put('optics:convex_lens', 68, 28, 16); f.text('Lens', 68, 40)
  f.plate(88, 28, 45, '#7cc79a'); f.text('Dichroic', 100, 36)
  f.plate(120, 28, 45, '#8d99a8'); f.text('Mirror', 134, 27)
  f.put('optics:objective', 120, 48, 16); f.text('Objective, 50×', 138, 48)
  f.put('optics:sample', 120, 68, 18); f.text('Sample', 120, 78)
  f.put('optics:iris', 66, 66, 14); f.text('Pinhole', 66, 77)
  f.plate(88, 66, -45, '#8d99a8')
  f.bare('optics:spectrometer', 26, 66, 30); f.text('Spectrometer', 26, 80)
  f.put('maths:gaussian', 160, 70, 26); f.text('Raman shift / cm⁻¹', 160, 86, { size: 7 })
  return f.s
}
function synthesis(): Scene {
  const f = new Fig(178, 78)
  const steps: [string, string, string, number][] = [['labware:three_neck', 'Mix', 'Pb(OAc)₂, oleic acid\n120 °C, N₂', 27], ['labware:syringe', 'Inject', 'CsBr in octadecene\n5 s', 22], ['labware:centrifuge', 'Wash', '6000 rpm, 10 min\nmethyl acetate', 25],
    ['labware:tube_furnace', 'Anneal', '150 °C, 1 h\nargon', 29], ['crystal:perovskite', 'CsPbBr₃', '10 nm cubes\n515 nm emission', 26]]
  steps.forEach(([key, name, note, size], i) => {
    const x = 18 + i * 35.5
    f.panel(x - 15.5, 6, 31, 66, i === 4 ? '#fffbe9b8' : '#fff1f3f6')
    f.put('arrows:number_badge', x - 10.5, 11.5, 6.5)
    f.text(name, x + 2, 11.5, { size: 9, bold: true })
    f.rename(f.put(key, x, 35, size), i === 2 ? '6000' : i === 3 ? '150°C' : '', '4000', '900°C')
    f.text(note, x, 62, { size: 7, color: '#ff404040' })
    if (i < 4) f.arrow(x + 15.9, 36, x + 19.4, 36, { w: 1.5, color: '#ff876410' })
  })
  // Every badge its own number.
  let k = 0
  const number = (it: Item): void => { if (it.type === 'text') it.text = String(k); if (it.type === 'group') it.children.forEach(number); if ('label' in it && it.label) (it as { label: string }).label = String(k) }
  for (const it of f.s.items) if (it.symbol === 'arrows:number_badge') { k++; number(it) }
  return f.s
}
function uhv(): Scene {
  const f = new Fig(178, 105)
  f.text('Ultra-high-vacuum preparation and analysis system', 89, 6, { size: 10, bold: true })
  const PIPE = '#ff7a8694'
  f.line(40, 47, 89, 47, PIPE, 5); f.line(89, 48, 89, 90, PIPE, 4); f.line(89, 86, 126, 86, PIPE, 2.5); f.line(30, 47, 30, 86, PIPE, 3); f.line(96, 36, 119, 36, PIPE, 4); f.line(117.5, 36, 117.5, 30, PIPE, 4)
  f.put('vacuum:load_lock', 28, 46, 28); f.text('Load lock', 28, 30)
  f.put('vacuum:gate_valve', 56, 47, 12); f.text('Gate valve', 56, 37)
  f.put('vacuum:chamber', 89, 44, 38); f.text('Analysis chamber\n< 5 × 10⁻¹⁰ mbar', 62, 18, { size: 7.5 })
  f.put('vacuum:analyser', 122, 24, 26); f.text('Electron analyser', 150, 20)
  f.turned('vacuum:xray_source', 117, 46, 24, 180); f.text('X-ray source', 141, 46)
  f.put('vacuum:ion_gauge', 30, 72, 13)
  f.text('Ion gauge', 46, 72)
  f.put('vacuum:turbo_pump', 89, 74, 20); f.text('Turbo pump\n300 l/s', 68, 78, { size: 7.5 })
  f.put('vacuum:angle_valve', 109, 85, 11)
  f.put('vacuum:scroll_pump', 137, 86, 24); f.text('Scroll pump', 161, 86)
  f.put('vacuum:turbo_pump', 30, 90, 16); f.text('Turbo pump', 50, 92)
  return f.s
}
function device(): Scene {
  const f = new Fig(120, 92)
  f.text('Perovskite solar cell', 60, 6, { size: 10, bold: true })
  const layers: [string, string, string, string][] = [['#cfe3f2', 'glass', 'Glass', '1.1 mm'], ['#7fa6c9', 'plastic', 'FTO', '500 nm'], ['#f0f0f0', 'ceramic', 'TiO₂', '50 nm'], ['#7b3b2a', 'plastic', 'Perovskite', '450 nm'], ['#6aa84f', 'plastic', 'Spiro-OMeTAD', '180 nm'], ['#ffc928', 'metal', 'Au', '80 nm']]
  layers.forEach(([color, material, name, thick], i) => {
    const y = 66 - i * 7.4
    f.solid('plate', 42, y, i === 5 ? 30 : 56, color, material)
    const edge = i === 5 ? 57 : 69
    f.line(edge, y, 78, y, '#ff808080', 0.5)
    f.text(name, 80, y, { size: 8, bold: true, left: true })
    f.text(thick, 105, y, { size: 7, color: '#ff606060', left: true })
  })
  for (const x of [26, 42, 58]) f.arrow(x, 89, x, 82, { w: 2, color: '#ffe6a01e' })
  f.text('Light', 70, 87, { size: 8, italic: true })
  return f.s
}
function ester(): Scene {
  const f = new Fig(150, 96)
  f.text('Fischer esterification', 75, 7, { size: 10, bold: true })
  f.scheme('acetic acid + ethanol <=>[H2SO4][Δ] ethyl acetate + water', 75, 24, 5.4, { labels: true })
  f.put('labware:distillation', 40, 66, 52)
  f.text('Distil the ester as it forms', 40, 92, { size: 7.5, italic: true })
  f.put('molecule:ethyl_acetate', 112, 64, 36)
  f.text('Ethyl acetate, b.p. 77 °C', 112, 88, { size: 7.5, italic: true })
  return f.s
}

export const FIGURES: { id: string, name: string, build: () => Scene }[] = [
  { id: 'abstract', name: 'Graphical abstract — methanol from CO₂', build: abstract }, { id: 'bench', name: 'Raman microscope', build: bench },
  { id: 'synthesis', name: 'Nanocrystal synthesis', build: synthesis }, { id: 'device', name: 'Perovskite solar cell', build: device },
  { id: 'uhv', name: 'Vacuum system', build: uhv }, { id: 'ester', name: 'Fischer esterification', build: ester },
]
