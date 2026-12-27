// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// Mass spectrometry, chromatography, thermal analysis and gas sorption among
// the examples: how each instrument works, beside the graph it gives.
import type { Scene } from '../core/paint/paintModel.ts'
import { alpha, ball, type Draw, lin } from '../core/symbols/kit.ts'
import { Fig, gauss, noise, peaks, span, step, type Peak } from './figureKit.ts'

const W = 178, H = 106
const BLUE = '#2f7fd0', RED = '#d8443c', GREEN = '#1b8a3e', PURPLE = '#8a5cc8'
const METAL = lin('#eef1f5', '#8f9ba9', 90), COPPER = lin('#eec0a0', '#a5653a', 90)

// Four rods, of which one sees two; ions weave between them.
function quadrupole(d: Draw, x: number, y: number, w: number): void {
  for (const s of [-1, 1]) d.rect(x, y + s * 4.6 - 1.7, w, 3.4, lin('#ffffff', '#8793a1', 90), {}, 1.6)
  const at = (t: number, k: number) => `${(x + w * t).toFixed(2)} ${(y + k).toFixed(2)}`
  let p = `M${at(0, 0)}`
  for (let i = 0; i < 6; i++) p += `Q${at((i + 0.5) / 6, i % 2 ? 2.6 : -2.6)},${at((i + 1) / 6, 0)}`
  d.path(p, null, { s: GREEN, w: 2 })
}
const cone = (d: Draw, x: number, y: number, r: number, c = '#c98453') => { for (const s of [-1, 1]) d.poly([[x, y + s * 0.5], [x + 3.6, y + s * r], [x + 4.8, y + s * r], [x + 1.2, y + s * 0.5]], lin('#f0d2bd', c)) }

function sims(): Scene {
  const f = new Fig(W, H)
  f.head('Secondary-ion mass spectrometry (SIMS)', 'Trace elements, layer by layer, down to parts per billion')
  const X = 40, Y = 84
  f.turned('vacuum:ion_gun', 18, 53, 27, 50)
  f.rename(f.s.items.at(-1)!, 'O₂⁺')
  f.arrow(27, 64, X - 1, Y - 2.2, { color: '#ff8a5cc8', w: 1.75 })
  f.draw(d => {
    // The sample with its crater and layers.
    d.path(`M22 ${Y}H34L35.5 ${Y + 3}H44.5L46 ${Y}H60V${Y + 10}H22Z`, lin('#e8c27a', '#a97a32', 90))
    d.path(`M22 ${Y + 4.5}H60V${Y + 6.6}H22Z`, '#5b86c4', { w: 1 })
    d.path(`M22 ${Y + 6.6}H60V${Y + 10}H22Z`, lin('#c3ccd6', '#8a96a4', 90), { w: 1 })
    const list: [number, number, string][] = [[41, 77, '#e8a13a'], [44, 73, BLUE], [42.5, 69.5, '#e8a13a'], [38.5, 73.5, GREEN], [46.5, 77.5, '#e8a13a'], [45, 68, RED]]
    for (const [x, y, c] of list) d.circ(x, y, 1, ball(c, '#ffffff'), { w: 0.9 })
    // Extraction, flight tube, mirror, detector.
    for (const s of [-1, 1]) d.poly([[46 + s * 2, 62.5], [46 + s * 9, 65.5], [46 + s * 9, 63.8], [46 + s * 2, 60.8]], METAL)
    d.rect(37, 25, 58, 33, alpha('#dfe7f0', 0.8), { w: 1.4 }, 2.5)
    for (let i = 0; i < 6; i++) d.rect(83 + i * 1.9, 28, 0.9, 27, METAL, { w: 0.8 })
    d.path('M45.5 61C47 53,50 49.5,56 47.6L83 42.8C93.5 41,93.5 39.5,83 37.4L54 32.4', null, { s: alpha(BLUE, 0.25), w: 10 })
    d.path('M45.5 61C47 53,50 49.5,56 47.6L83 42.8C93.5 41,93.5 39.5,83 37.4L54 32.4', null, { s: BLUE, w: 2.2 })
    for (const [x, y, r] of [[61, 46.7, 0.8], [68, 45.4, 1.1], [76, 44, 0.8], [70, 35.1, 0.8], [62, 33.8, 1.1]]) d.circ(x, y, r, ball('#e8a13a', '#ffffff'), { w: 0.9 })
    d.rect(49.5, 27.5, 4, 9.5, lin('#5b9be0', '#2b5f9e'), {}, 0.6)
  })
  f.label('Primary ion gun', 19, 37); f.label('1 keV', 19, 40.4, undefined, { color: '#ff5a6675' })
  f.label('Secondary ions', 63, 73, [47.8, 72]); f.label('Extraction', 68, 64.5, [55.3, 64.7]); f.label('Detector', 47.5, 21.5); f.label('Reflectron', 88.5, 21.5)
  f.label('Time-of-flight tube', 68, 52.5); f.label('Sputtered crater', 77, 82, [46, 86.2]); f.label('Buried layer', 77, 89.5, [59.8, 89.6])
  f.text('m/z = 2 e U (t / L)²', 84, 96.5, { size: 8, italic: true })
  const r = noise(6), m = span(1, 80, 1580)
  const ions: Peak[] = [[1.01, 9e4, 0.09], [12, 9e3, 0.1], [14, 3000, 0.1], [23, 6e4, 0.12], [27, 2.4e4, 0.12], [28, 3e5, 0.12], [29, 1.6e4, 0.12], [30, 1.1e4, 0.12], [39, 3e4, 0.13], [40, 7e3, 0.13], [41, 2200, 0.13], [44, 4.4e3, 0.13], [45, 7e3, 0.13], [56, 2.2e4, 0.14], [57, 1200, 0.14], [69, 900, 0.15], [71, 620, 0.15]]
  f.graph({ x: 122, y: 21, w: 51, h: 29, xs: m, xr: [0, 80], yr: [10, 2e6], log: true, xl: 'm/z', yl: 'Counts', curves: [{ v: m.map(x => Math.max(11, (18 + peaks(x, ions, 0.002)) * (1 + 0.25 * r()))) }], marks: [[23, 7e4, 'Na⁺'], [30, 4.2e5, 'Si⁺'], [40, 4e4, 'K⁺'], [56, 2.6e4, 'Fe⁺'], [70, 1200, 'Ga⁺']] })
  const z = span(0, 600, 150), r2 = noise(14)
  f.graph({ x: 122, y: 66, w: 51, h: 29, xs: z, xr: [0, 600], yr: [1e15, 1e21], log: true, xl: 'Depth / nm', yl: 'Atoms / cm^-3', curves: [{ v: z.map(x => (1.6e20 * Math.exp(-(((x - 190) / (x < 190 ? 92 : 78)) ** 2) / 1.25) + 1e19 * Math.exp(-Math.abs(x - 170) / 48) + 3e15) * (1 + 0.1 * r2())), color: '#d55e00' }], marks: [[440, 1.6e19, 'B implanted\nin Si, 60 keV']] })
  f.letters(['a', 7.5, 21], ['b', 109.5, 19], ['c', 109.5, 64])
  return f.s
}

function icpms(): Scene {
  const f = new Fig(W, H)
  f.head('Inductively coupled plasma mass spectrometry (ICP-MS)', 'Almost every element at once, down to nanograms per litre')
  const y = 47
  f.draw(d => {
    // Sample bottle, nebuliser, spray chamber.
    d.path('M10 71H18V75L20 78V92H8V78L10 75Z', lin(alpha('#e6f2fa', 0.9), alpha('#b5d3e6', 0.9))); d.path('M8.3 82H19.7V91.7H8.3Z', alpha('#f0b64a', 0.8), { s: null })
    d.path(`M14 89V${y + 3}Q14 ${y} 17 ${y}H19`, null, { s: '#39424e', w: 1.8 })
    d.path(`M19 ${y - 1.4}H23L25 ${y - 0.5}V${y + 0.5}L23 ${y + 1.4}H19Z`, METAL)
    d.path(`M25 ${y - 5.5}H36Q39 ${y - 5.5} 39 ${y - 2.5}V${y + 2.5}Q39 ${y + 5.5} 36 ${y + 5.5}H25Z`, lin(alpha('#eef7fc', 0.9), alpha('#bcd9ea', 0.9), 90))
    const r = noise(2)
    for (let i = 0; i < 26; i++) d.circ(26 + i * 0.42, y + r() * (0.6 + i * 0.12), 0.35, '#4a90c8', { s: null, op: 0.75 })
    d.path(`M31 ${y + 5.5}V${y + 13}`, null, { s: '#39424e', w: 1.6 })
    // The torch in its coil, and the plasma.
    d.path(`M53 ${y - 4.2}C61 ${y - 7.2},68 ${y - 2.6},72.5 ${y}C68 ${y + 2.6},61 ${y + 7.2},53 ${y + 4.2}Q50 ${y} 53 ${y - 4.2}Z`, { kind: 'radial', c1: '#fffbe6', c2: '#f08a2c' }, { s: null, op: 0.95 })
    d.path(`M54 ${y - 2}C60 ${y - 3.4},65 ${y - 1.2},69 ${y}C65 ${y + 1.2},60 ${y + 3.4},54 ${y + 2}Z`, '#ffffff', { s: null, op: 0.75 })
    for (const s of [-1, 1]) d.rect(41, y + s * 6 - 0.45, 20, 0.9, alpha('#bcd9ea', 0.95), { w: 0.9 })
    for (const s of [-1, 1]) d.rect(41, y + s * 3.6 - 0.35, 11, 0.7, alpha('#bcd9ea', 0.95), { w: 0.9 })
    d.path(`M39 ${y}H51`, null, { s: '#4a90c8', w: 3 })
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) d.circ(54 + i * 3, y + s * 8.1, 1.15, ball('#b06a3c', '#ffe2cc'), { w: 1 })
    cone(d, 73, y, 9); cone(d, 78.5, y, 6, '#aab4c0')
  })
  f.draw(d => {
    // The mass spectrometer under it: the beam turns down to a cleaner path.
    d.path(`M80 ${y}H90Q97 ${y} 97 ${y + 7}V${y + 18}Q97 ${y + 29} 86 ${y + 29}H40`, null, { s: alpha(GREEN, 0.22), w: 9 })
    d.path(`M80 ${y}H90Q97 ${y} 97 ${y + 7}V${y + 18}Q97 ${y + 29} 86 ${y + 29}H79`, null, { s: GREEN, w: 2 })
    for (const s of [-1, 1]) { d.rect(97 + s * 4.2 - 0.6, y + 7, 1.2, 4, METAL); d.rect(97 + s * 3.4 - 0.6, y + 13, 1.2, 4, METAL) }
    quadrupole(d, 48, y + 29, 31)
    d.path(`M48 ${y + 29}H40`, null, { s: GREEN, w: 2 })
  })
  f.unit('Detector', 34, y + 29, 13, 9, '#cfd9f2')
  f.label('Nebuliser', 16.5, y - 4.8); f.label('Spray chamber', 32, y - 9); f.label('Sample solution', 17, 95.5)
  f.label('Argon plasma,\n6000–10 000 K', 58, y - 18.5, [60, y - 3]); f.label('RF coil', 48, y + 12.5, [53.2, y + 9]); f.label('Cones', 78, y - 14, [77, y - 9.2]); f.label('Ion lens', 85, y + 12, [92, y + 12])
  f.label('Quadrupole mass filter', 63.5, y + 38.5)
  const r = noise(12)
  const of = (a: number, b: number, list: [number, number][]) => { const xs = span(a, b, 900); return { xs, v: xs.map(x => 0.4 + 0.25 * Math.abs(r()) + peaks(x, list.map(([m, h]): Peak => [m, h, 0.55]), 0)) } }
  const one = of(50, 70, [[52, 38], [53, 4.4], [54, 4.4], [55, 52], [56, 70], [57, 1.7], [58, 24], [60, 9.3], [63, 46], [65, 20.5], [64, 26], [66, 14.7], [67, 2.2], [68, 10]]), two = of(202, 210, [[204, 2.7], [206, 46], [207, 42.2], [208, 100]])
  f.graph({ x: 122, y: 21, w: 51, h: 29, xs: one.xs, xr: [50, 70], yr: [0, 88], xl: 'm/z', yl: '10^3 counts / s', curves: [{ v: one.v }], marks: [[52, 40, 'Cr'], [54.6, 55, 'Mn'], [56.6, 72, 'Fe'], [58.3, 26, 'Ni'], [62.6, 48, 'Cu'], [65.8, 24, 'Zn']] })
  f.graph({ x: 122, y: 66, w: 51, h: 29, xs: two.xs, xr: [202, 210], yr: [0, 122], xl: 'm/z', yl: '10^3 counts / s', curves: [{ v: two.v, color: '#d55e00' }], marks: [[204, 5, '²⁰⁴Pb'], [205.8, 48, '²⁰⁶Pb'], [207, 58, '²⁰⁷Pb'], [208, 102, '²⁰⁸Pb']] })
  f.letters(['a', 7.5, 21], ['b', 110.5, 19], ['c', 110.5, 64])
  return f.s
}

function gcms(): Scene {
  const f = new Fig(W, H)
  f.head('Gas chromatography–mass spectrometry (GC-MS)', 'Separate a mixture of volatile compounds, then name each one')
  f.rename(f.put('labware:gas_cylinder', 14, 53, 34), 'He')
  f.draw(d => {
    d.path('M16 36.5V29Q16 27 18 27H36Q38 27 38 29V33', null, { s: '#c98453', w: 2.2 })
    // The oven and the column in it.
    d.rect(27, 41, 38, 40, lin('#f7f9fb', '#c3ccd6', 90), {}, 2); d.rect(30, 44, 32, 30, lin('#fdeee0', '#f6cfa8', 90), { w: 1.1 }, 1.2)
    d.rect(34, 33, 8, 9, lin('#eef1f5', '#8f9ba9'), {}, 0.8); d.rect(33, 38, 10, 1.6, METAL, { w: 1 })
    d.path('M38 42V50', null, { s: '#b5651d', w: 2 })
    for (let i = 0; i < 6; i++) d.ell(46, 57 + i * 1.5, 10.5, 5, null, { s: ['#8a4a12', '#b5651d'][i % 2], w: 1.8 })
    d.path('M38 50Q37 52 36 57', null, { s: '#b5651d', w: 2 }); d.path('M56.5 63Q58 60 62 60H71', null, { s: '#b5651d', w: 2 })
  })
  f.draw(d => { d.rect(30, 76, 12, 3.4, lin('#22303c', '#0f1821', 90), { w: 1 }, 0.5) }); f.text('60 → 280 °C', 53, 77.8, { size: 6 }); f.text('60.0', 36, 77.8, { size: 6, color: '#ff7df0c0' })
  f.draw(d => {
    d.rect(37, 25, 2, 8, alpha('#dcecf5', 0.9), { w: 1 }); d.rect(37.3, 28, 1.4, 5, '#e8a13a', { s: null }); d.rect(36.2, 23.6, 3.6, 1.4, BLUE, { w: 1 })
    // Mass spectrometer: source, rods, multiplier in a vacuum housing.
    d.rect(71, 47, 32, 26, lin('#f7f9fb', '#d3dae2', 90), {}, 2); d.rect(73, 53.5, 6.5, 13, lin('#f3c3bd', '#d37a70', 90), { w: 1.2 }, 0.6)
    d.path('M76.2 51.5V68.5', null, { s: '#e8a13a', w: 2.2, dash: 'dot' })
    quadrupole(d, 81.5, 60, 13); d.poly([[96.5, 56.5], [100.8, 54.5], [100.8, 65.5], [96.5, 63.5]], lin('#5b9be0', '#2b5f9e'), {})
    d.rect(83, 73, 9, 3, METAL)
  })
  f.put('vacuum:turbo_pump', 87.5, 83.5, 14)
  f.label('Helium', 14, 74.5); f.label('Injector', 52, 34, [42.4, 36]); f.label('Capillary column\nin an oven', 46, 86)
  f.label('Ion source,\n70 eV electrons', 76, 38.5, [76.2, 53]); f.label('Quadrupole', 92, 50.2); f.label('Detector', 100, 79, [99, 66]); f.label('Turbo pump', 87.5, 95)
  const t = span(2, 16, 1400), r = noise(16), pk: Peak[] = [[3.4, 42, 0.07], [5.1, 88, 0.08], [7.35, 61, 0.09], [7.62, 97, 0.09], [8.2, 52, 0.09], [10.4, 33, 0.1], [12.9, 70, 0.11]]
  f.graph({ x: 122, y: 21, w: 51, h: 29, xs: t, xr: [2, 16], yr: [0, 122], xl: 'Retention time / min', yl: 'Total ion current', bare: true, curves: [{ v: t.map(x => 3 + 0.25 * x + 0.35 * r() + peaks(x, pk, 0.1)) }], marks: [[3.4, 47, 'Benzene'], [5.1, 93, 'Toluene'], [9.1, 102, 'Xylenes'], [12.9, 76, 'Naphthalene']] })
  const ions: [number, number][] = [[27, 3], [38, 5], [39, 21], [41, 2], [45, 4], [46, 2], [50, 7], [51, 11], [62, 5], [63, 10], [64, 2], [65, 14], [74, 1], [77, 1], [86, 1], [89, 5], [90, 3], [91, 100], [92, 74], [93, 5]]
  const xs = span(20, 100, 80)
  f.graph({ x: 122, y: 66, w: 51, h: 29, xs, xr: [20, 100], yr: [0, 122], xl: 'm/z', yl: 'Abundance / %', curves: [{ v: xs.map(m => ions.find(i => i[0] === m)?.[1] ?? null), kind: 'bars', color: '#d55e00' }], marks: [[88, 102, '91'], [95, 76, '92'], [65, 17, '65'], [39, 24, '39']] })
  f.put('molecule:toluene', 134, 74, 14, 'skeletal')
  f.letters(['a', 7.5, 21], ['b', 111.5, 19], ['c', 111.5, 64])
  return f.s
}

function hplc(): Scene {
  const f = new Fig(W, H)
  f.head('High-performance liquid chromatography (HPLC)', 'Separate, identify and measure what is dissolved in a liquid')
  f.draw(d => {
    d.path('M13 40V28Q13 25 16 25H37Q40 25 40 28V33', null, { s: '#5f8fc4', w: 1.8 }); d.path('M24 40V31Q24 29 26 29H34Q36 29 36 31V33', null, { s: '#5f8fc4', w: 1.8 })
    d.path('M48 40H55', null, { s: '#5f8fc4', w: 1.8 }); d.path('M66 40H72Q75 40 75 43V46', null, { s: '#5f8fc4', w: 1.8 })
    d.path('M75 80V84Q75 87 72 87H66', null, { s: '#5f8fc4', w: 1.8 }); d.path('M48 87H29Q26 87 26 84V80', null, { s: '#5f8fc4', w: 1.8 })
  })
  f.put('labware:reagent_bottle', 13, 46, 18); f.rename(f.put('labware:reagent_bottle', 24, 46, 18), 'ACN')
  f.unit('Pump', 41, 40, 14, 14); f.unit('Injector', 60.5, 40, 13, 14, '#dbe7d8')
  f.draw(d => {
    // The column opened, with three bands on their way.
    d.rect(71.6, 48, 6.8, 30, lin('#f3f6f9', '#9aa6b4')); for (const y of [45.6, 77]) d.rect(70, y, 10, 3.6, lin('#eef1f5', '#7f8b99'), {}, 0.6)
    d.rect(73, 50.4, 4, 25.6, '#fbfcfd', { w: 1 })
    for (const [y, h, c] of [[54, 1.6, PURPLE], [61, 2.2, '#e8a13a'], [68.6, 2.8, RED]] as const) d.rect(73, y, 4, h, c, { s: null, op: 0.85 })
    const r = noise(33)
    for (let i = 0; i < 90; i++) d.circ(75 + Math.max(-1.6, Math.min(1.6, r() * 1.3)), 50.9 + (i % 30) * 0.84, 0.28, '#8a96a4', { s: null, op: 0.55 })
  })
  f.unit('UV detector', 57, 87, 18, 12, '#cfd9f2'); f.put('labware:erlenmeyer', 26, 73, 14)
  f.draw(d => { d.path('M57 81V72', null, { s: '#39424e', w: 1.8 }) }); f.put('computing:desktop', 55, 64.5, 19)
  f.label('Water and\nacetonitrile', 18.5, 59.5); f.label('100–400 bar', 42, 50.5, undefined, { color: '#ff5a6675' }); f.label('Column, C18\n5 µm particles', 92, 62, [78.6, 62]); f.label('Waste', 26, 90.5)
  const t = span(0, 12, 1200), r = noise(19), pk: Peak[] = [[1.3, 6, 0.1], [3.1, 58, 0.16], [4.7, 84, 0.2], [6.2, 98, 0.23], [9.1, 47, 0.3]]
  const names = ['', 'Theobromine', 'Theophylline', 'Caffeine', 'Phenol']
  f.graph({ x: 122, y: 21, w: 51, h: 29, xs: t, xr: [0, 12], yr: [-4, 125], xl: 'Retention time / min', yl: 'Absorbance / mAU', curves: [{ v: t.map(x => peaks(x, pk, 0.08) + 0.3 * r()) }], marks: pk.slice(1).map(([c, h], i): [number, number, string] => [c, h + 2, String(i + 1)]) })
  names.slice(1).forEach((n, i) => f.text(`${i + 1}  ${n}`, 122 + i % 2 * 26, 60.6 + (i >> 1) * 3.4, { size: 6.5, left: true, color: '#ff5a6675' }))
  const c = [0, 20, 40, 60, 80, 100], r2 = noise(41)
  f.graph({ x: 122, y: 71, w: 51, h: 24, xs: [...c, 110], xr: [0, 110], yr: [0, 44], xl: 'Caffeine / mg l^-1', yl: 'Peak area', curves: [{ name: 'Fit', v: [...c, 110].map(q => q * 0.36), color: '#d55e00' }, { name: 'Standards', v: [...c.map(q => (q ? q * 0.36 + 0.45 * r2() : null)), null], kind: 'points', color: '#0072b2' }] })
  f.letters(['a', 7.5, 21], ['b', 110.5, 19], ['c', 110.5, 70])
  return f.s
}

function tga(): Scene {
  const f = new Fig(W, H)
  f.head('Thermogravimetric analysis (TGA)', 'What a sample loses as it is heated, by weight')
  f.draw(d => {
    // Balance housing with the beam, its pivot, the counterweight.
    d.rect(24, 22, 62, 19, lin('#f7f9fb', '#c9d1da', 90), {}, 2.5); d.rect(27, 25, 56, 13, alpha('#e4eef5', 0.9), { w: 1.1 }, 1.5)
    d.poly([[55, 31], [52.4, 37.6], [57.6, 37.6]], METAL); d.rect(33, 29.6, 44, 1.5, lin('#f0d79a', '#a98335', 90)); d.circ(55, 30.4, 1.2, ball('#8f6d22', '#fff0c8'), { w: 1 })
    d.line(74, 31, 74, 35, { w: 1.4 }); d.rect(71.6, 34, 4.8, 3.4, lin('#eef1f5', '#7f8b99'), { w: 1.1 }, 0.4)
    // Furnace round the hanging crucible.
    d.rect(23, 47, 26, 47, lin('#f1f3f6', '#a3aebb'), {}, 2); d.rect(27, 47, 18, 41, lin('#fff1de', '#f4b27a', 90), { w: 1.2 }, 1)
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) d.circ(36 + s * 11, 52 + i * 4.2, 1.25, ball('#e0561f', '#ffe6b0'), { w: 1 })
    d.rect(34.6, 41, 2.8, 6, METAL, { w: 1.1 }); d.line(36, 31, 36, 67, { s: '#2b3440', w: 1.4 })
    d.path('M31.5 71L36 66.5L40.5 71', null, { s: '#2b3440', w: 1.3 }); d.path('M31.2 71H40.8L39.6 77.5Q39.4 78.5 38.4 78.5H33.6Q32.6 78.5 32.4 77.5Z', lin('#ffffff', '#c9b9a4')); d.path('M32 74.2Q36 72.4 40 74.2L39.4 77.4Q39.2 78 38.4 78H33.6Q32.8 78 32.6 77.4Z', '#8fb7d8', { w: 0.9 })
    d.path('M36 88V81.5', null, { s: '#2b3440', w: 2 }); d.circ(36, 81, 0.9, ball(RED, '#ffd9d2'), { w: 0.9 })
  })
  f.put('vacuum:mass_flow_controller', 74, 86, 20); f.arrow(63, 90.3, 50, 90.3, { color: '#ff2f7fd0', w: 1.5 }); f.arrow(49.8, 52, 58, 52, { color: '#ff2f7fd0', w: 1.5 })
  f.label('Microbalance', 55, 44.2); f.label('Counterweight', 96.5, 35.5, [76.8, 35.5]); f.label('Sample in a crucible', 71, 70, [40.8, 74]); f.label('Furnace', 14, 60, [22.8, 60]); f.label('Thermocouple', 66, 77, [37.2, 81]); f.label('Gases out', 66, 52); f.label('Nitrogen', 74, 97.5)
  const T = span(30, 900, 435), r = noise(23)
  const loss: [number, number, number][] = [[172, 12.3, 11], [505, 19.2, 11], [742, 30.1, 20]]
  const m = T.map(t => 100 - loss.reduce((s, [c, h, w]) => s + h * step(t, c, w), 0))
  f.graph({ x: 122, y: 21, w: 51, h: 36, xs: T, xr: [30, 900], yr: [30, 108], xl: 'Temperature / °C', yl: 'Mass / %', curves: [{ v: m.map(v => v + 0.08 * r()) }], marks: [[345, 91, '− H₂O, 12.3 %'], [350, 71, '− CO, 19.2 %'], [560, 47, '− CO₂, 30.1 %']] })
  f.graph({ x: 122, y: 71, w: 51, h: 24, xs: T, xr: [30, 900], yr: [0, 0.55], xl: 'Temperature / °C', yl: '−dm/dT / % K^-1', curves: [{ v: T.map(t => loss.reduce((s, [c, h, w]) => { const q = step(t, c, w); return s + h * q * (1 - q) / w }, 0)), color: '#d55e00' }], marks: [[172, 0.285, '172 °C'], [505, 0.44, '505 °C'], [742, 0.385, '742 °C']] })
  f.text('CaC₂O₄·H₂O, 10 K/min', 147.5, 17.5, { size: 7, color: '#ff5a6675' })
  f.letters(['a', 7.5, 21], ['b', 110.5, 19], ['c', 110.5, 69.5])
  return f.s
}

function dsc(): Scene {
  const f = new Fig(W, H)
  f.head('Differential scanning calorimetry (DSC)', 'Melting, crystallisation and the glass transition, by the heat they take')
  f.draw(d => {
    d.rect(14, 36, 84, 38, lin('#f1f3f6', '#a3aebb', 90), {}, 3); d.rect(19, 40, 74, 27, lin('#fff4e6', '#f7cfa3', 90), { w: 1.2 }, 1.5); d.rect(12, 31, 88, 6, METAL, {}, 1.5); d.rect(50, 27, 12, 4, METAL, {}, 1)
    for (let i = 0; i < 17; i++) d.circ(18 + i * 4.75, 70.6, 1.15, ball('#e0561f', '#ffe6b0'), { w: 0.9 })
    // The sensor and the two pans on it.
    d.rect(22, 61.4, 68, 1.8, lin('#f0d79a', '#b08a3a', 90), { w: 1.1 })
    for (const [x, full] of [[38, 1], [74, 0]]) {
      d.rect(x - 9, 59.6, 18, 1.8, COPPER, { w: 1.1 }); d.path(`M${x - 7} 52H${x + 7}V58.6Q${x + 7} 59.6 ${x + 6} 59.6H${x - 6}Q${x - 7} 59.6 ${x - 7} 58.6Z`, METAL)
      if (full) d.path(`M${x - 5.8} 55.2Q${x - 2} 54 ${x + 1} 55.2T${x + 5.8} 55V58.8H${x - 5.8}Z`, '#6fa8d6', { w: 0.9 }); d.rect(x - 7.6, 50.6, 15.2, 1.7, METAL, { w: 1.1 }, 0.6)
      d.path(`M${x} 63.2V80Q${x} 83 ${x + (full ? 3 : -3)} 83H${x + (full ? 9 : -9)}`, null, { s: full ? RED : BLUE, w: 2 })
    }
  })
  f.unit('ΔT', 56, 83, 17, 9, '#cfd9f2')
  f.label('Sample', 38, 47); f.label('Empty reference', 74, 47); f.label('Furnace', 56, 57); f.label('Thermocouples', 24, 83, [37.6, 79]);
  f.text('Heat flow = ΔT / R', 56, 93, { size: 9, italic: true })
  const T = span(30, 290, 520), r = noise(29)
  const flow = (t: number) => 0.05 + 0.0006 * t + 0.16 * step(t, 78, 2.2) + 0.035 * gauss(t, 83, 6) - 0.62 * gauss(t, 134, 13) + (t < 252 ? 1.1 * gauss(t, 252, 24) * 0.98 : 1.1 * gauss(t, 252, 9) * 0.98)
  f.graph({ x: 122, y: 21, w: 51, h: 74, xs: T, xr: [30, 290], yr: [-0.75, 1.7], xl: 'Temperature / °C', yl: 'Heat flow / W g^-1', curves: [{ v: T.map(t => flow(t) + 0.004 * r()) }],
    marks: [[78, 0.42, 'Glass transition\n78 °C'], [150, -0.53, 'Crystallisation, 134 °C'], [226, 1.43, 'Melting, 252 °C']] })
  f.arrow(126, 38, 126, 26, { w: 1 }); f.text('Endothermic', 129, 32, { size: 6.5, left: true, color: '#ff5a6675' })
  f.text('Quenched PET, 10 K/min', 147.5, 17.5, { size: 7, color: '#ff5a6675' })
  f.letters(['a', 7.5, 21], ['b', 110.5, 19])
  return f.s
}

function bet(): Scene {
  const f = new Fig(W, H)
  f.head('Gas sorption (BET)', 'The surface area and the pores of a powder, from the nitrogen it holds')
  const y = 33
  f.draw(d => {
    const pipe = (p: number[][]) => { d.lines(p, { s: '#5d6875', w: 8 }); d.lines(p, { s: '#c7ced7', w: 5 }) }
    pipe([[19, 45], [19, y], [93, y], [93, 66]]); pipe([[48, y], [48, 50]]); pipe([[70, y], [70, 27]])
  })
  const valve = (x: number) => f.draw(d => { d.poly([[x - 3.4, y - 2.4], [x + 3.4, y + 2.4], [x + 3.4, y - 2.4], [x - 3.4, y + 2.4]], lin('#f0d79a', '#a98335', 90)); d.line(x, y, x, y - 4, { w: 1.6 }); d.rect(x - 2.6, y - 5.2, 5.2, 1.6, lin('#e98079', '#b03a34', 90), { w: 1.1 }, 0.7) })
  valve(33); valve(59); valve(82)
  f.rename(f.put('labware:gas_cylinder', 17, 63, 40), 'N₂')
  f.put('vacuum:pressure_transducer', 70, 24.4, 13); f.put('vacuum:turbo_pump', 93, 68, 17)
  f.draw(d => {
    // The sample tube in its nitrogen bath.
    d.path('M36 62H60V89Q60 95 54 95H42Q36 95 36 89Z', lin('#eef1f5', '#8f9ba9')); d.path('M38.5 62H57.5V88.5Q57.5 92.5 53.5 92.5H42.5Q38.5 92.5 38.5 88.5Z', '#ffffff', { w: 1 }); d.path('M38.5 66Q43 65 48 66T57.5 66V88.5Q57.5 92.5 53.5 92.5H42.5Q38.5 92.5 38.5 88.5Z', lin(alpha('#d7ebf8', 0.95), alpha('#86bfe2', 0.95), 90), { s: null })
    d.path('M46.4 50V77.5A5 5 0 1 0 49.6 77.5V50Z', alpha('#f4fafd', 0.75), { w: 1.3 }); d.path('M43.6 83.6Q48 81.6 52.4 83.6A5 5 0 0 1 43.6 83.6Z', '#8a5a34', { w: 0.9 })
    d.rect(45.2, 47.6, 5.6, 3, METAL, { w: 1.1 }, 0.5)
    for (const [x, q] of [[47.5, 56], [48.6, 61], [47.4, 68], [48.5, 73], [46, 79.6], [50, 80.4]]) d.circ(x, q, 0.55, ball(BLUE, '#ffffff'), { s: null })
  })
  f.label('Nitrogen', 17, 86); f.label('Pressure\ngauge', 81, 22); f.label('Vacuum\npump', 93, 81); f.label('Liquid nitrogen, 77 K', 76, 89, [57.6, 89]); f.label('Powder', 68, 82.6, [52.6, 84]); f.label('Sample cell', 65, 56, [49.8, 56])
  const p = span(0.005, 0.99, 197)
  const uptake = (x: number, c: number) => 86 * 90 * x / ((1 - 0.62 * x) * (1 + 89 * x)) + 255 * step(x, c, 0.021) + 26 * x ** 14
  f.graph({ x: 122, y: 21, w: 51, h: 36, xs: p, xr: [0, 1], yr: [0, 620], xl: 'Relative pressure p/p_0', yl: 'N_2 uptake / cm^3 g^-1', legend: 'tl', curves: [{ name: 'Adsorption', v: p.map(x => uptake(x, 0.75)) }, { name: 'Desorption', v: p.map(x => (x > 0.35 ? uptake(x, 0.655) : null)), color: '#d55e00', dash: true }] })
  const q = [0.05, 0.08, 0.11, 0.14, 0.17, 0.2, 0.23, 0.26, 0.29], r = noise(37), line = (x: number) => 0.13 + 11.5 * x
  const all = [0, ...q, 0.32]
  f.graph({ x: 122, y: 71, w: 51, h: 24, xs: all, xr: [0, 0.32], yr: [0, 4.4], xl: 'Relative pressure p/p_0', yl: 'BET / g l^-1', curves: [{ name: 'Fit', v: all.map(line), color: '#d55e00' }, { name: 'Data', v: [null, ...q.map(x => line(x) + 0.03 * r()), null], kind: 'points', color: '#0072b2' }], marks: [[0.09, 3.1, '374 m²/g']] })
  f.letters(['a', 7.5, 21], ['b', 110.5, 19], ['c', 110.5, 69.5])
  return f.s
}

const M = 'Mass spectrometry', T = 'Thermal & sorption'
export const METHODS = [
  { id: 'sims', name: 'SIMS — secondary-ion mass spectrometry', category: M, build: sims }, { id: 'icp-ms', name: 'ICP-MS — plasma mass spectrometry', category: M, build: icpms },
  { id: 'gc-ms', name: 'GC-MS — gas chromatography–mass spectrometry', category: M, build: gcms }, { id: 'hplc', name: 'HPLC — liquid chromatography', category: 'Chromatography', build: hplc },
  { id: 'tga', name: 'TGA — thermogravimetric analysis', category: T, build: tga }, { id: 'dsc', name: 'DSC — differential scanning calorimetry', category: T, build: dsc },
  { id: 'bet', name: 'BET — gas sorption', category: T, build: bet },
]
