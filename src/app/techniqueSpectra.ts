// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// The spectroscopies among the examples: how each instrument works, beside
// the graph it gives. The curves are calculated with real positions and line
// shapes; double-click a graph to see its table.
import type { Scene } from '../core/paint/paintModel.ts'
import { alpha, ball, lin } from '../core/symbols/kit.ts'
import { Fig, gauss, lorentz, noise, peaks, span, step, type Peak } from './figureKit.ts'

const W = 178, H = 106
export const ELECTRON = '#2f7fd0', LASER = '#1fa34a', RED = '#d8443c', GOLD = '#e39a1c', GREY = '#5a6675'

function xps(): Scene {
  const f = new Fig(W, H)
  f.head('X-ray photoelectron spectroscopy (XPS)', 'Which elements are at a surface, and how they are bonded')
  const a = f.rect(f.put('vacuum:analyser', 62, 43, 46))
  const lens = a.x + a.w * 0.255, foot = a.y + a.h
  f.put('vacuum:sample_holder', lens, 84, 23)
  f.turned('vacuum:xray_source', 23, 63, 27, 37)
  f.arrow(35.5, 72.8, lens - 3, 81.5, { color: '#ff8a5cc8', w: 1.5 })
  for (const dx of [-2.2, 0, 2.2]) f.arrow(lens + dx * 0.9, 80.5, lens + dx * 0.5, foot + 1.5, { color: '#ff2f7fd0', w: 1.25 })
  f.label('X-ray source', 23, 48); f.label('Al Kα, 1486.6 eV', 23, 51.3, undefined, { color: '#ff5a6675' })
  f.label('Hemispherical\nanalyser', 95, 35, [a.x + a.w * 0.93, 38])
  f.label('Electron detector', 92, 55, [a.x + a.w * 0.84, a.y + a.h * 0.62])
  f.label('Transfer lens', 72, 65, [lens + 2.2, 62])
  f.label('Photoelectrons', 66, 74.5, [lens + 2.6, 74.5], { color: '#ff2f7fd0' })
  f.label('Sample in ultra-high vacuum', lens, 95)
  f.text('BE = hν − KE − φ', 87, 85, { size: 9, italic: true })
  const r = noise(3), E = span(0, 1200, 1200)
  const lines: Peak[] = [[530, 100, 3.6], [458.7, 78, 3.2], [464.4, 38, 4], [285, 30, 3.4], [565, 22, 8], [37, 14, 4], [62, 9, 5], [22, 4, 5], [975, 40, 14], [998, 14, 12], [1069, 26, 9], [1103, 20, 12], [1040, 8, 14]]
  const survey = E.map(e => 14 + lines.reduce((s, [c, h, w]) => s + h * w * 0.035 * step(e, c, 6), 0) * 1.5 + peaks(e, lines) + 0.7 * r())
  f.graph({ x: 122, y: 21, w: 51, h: 29, xs: E, curves: [{ v: survey }], xl: 'Binding energy / eV', yl: 'Intensity', bare: true, flip: true, xr: [0, 1200], yr: [0, 190],
    marks: [[543, 153, 'O 1s'], [430, 118, 'Ti 2p'], [285, 54, 'C 1s'], [975, 134, 'O KLL'], [1075, 160, 'Ti LMM'], [85, 30, 'Ti 3p']] })
  const e = span(281, 293, 120), part: Peak[] = [[284.8, 100, 1.25], [286.4, 30, 1.35], [288.9, 17, 1.3]]
  // Shirley: the step under a peak follows its area.
  const area = (x: number, [c, h, w]: Peak) => h * w * step(x, c, w * 0.3)
  const bg = e.map(x => 8 + part.reduce((s, p) => s + area(x, p) * 0.055, 0))
  const all = e.map((x, i) => bg[i] + peaks(x, part)), r2 = noise(11)
  f.graph({ x: 122, y: 66, w: 51, h: 29, xs: e, flip: true, xr: [282, 292], yr: [0, 128], xl: 'Binding energy / eV', yl: 'Intensity', bare: true,
    curves: [{ name: 'Data', v: all.map(v => v + 1.6 * r2()), kind: 'points', color: '#8a94a1' }, ...part.map((p, k) => ({ name: ['C–C', 'C–O', 'O–C=O'][k], v: e.map((x, i) => bg[i] + peaks(x, [p])), color: ['#0072b2', '#009e73', '#e69f00'][k] })), { name: 'Background', v: bg, color: '#5a6675', dash: true }, { name: 'Fit', v: all, color: '#d55e00' }],
    marks: [[284.8, 113, 'C–C'], [286.7, 50, 'C–O'], [289.1, 34, 'O–C=O']] })
  f.letters(['a', 7.5, 21], ['b', 113, 21], ['c', 113, 66])
  return f.s
}

function ups(): Scene {
  const f = new Fig(W, H)
  f.head('Ultraviolet photoelectron spectroscopy (UPS)', 'The valence band and the work function of a surface')
  const a = f.rect(f.put('vacuum:analyser', 48, 41, 40)), lens = a.x + a.w * 0.255, foot = a.y + a.h
  f.put('vacuum:sample_holder', lens, 84, 21)
  f.turned('vacuum:uv_lamp', 19, 66, 20, 32)
  f.arrow(28.5, 72.5, lens - 2.5, 81.5, { color: '#ff8a5cc8', w: 1.5 })
  for (const dx of [-1.8, 0.2, 2.2]) f.arrow(lens + dx, 80.5, lens + dx * 0.5, foot + 1.5, { color: '#ff2f7fd0', w: 1.25 })
  f.label('He discharge lamp', 20, 53); f.label('He I, 21.22 eV', 20, 56.3, undefined, { color: '#ff5a6675' })
  f.label('Electron analyser', 47, 19.8)
  f.label('Valence\nelectrons', 50.5, 71, [lens + 2.6, 71], { color: '#ff2f7fd0' })
  f.label('Clean gold, biased −5 V', lens, 94.5)
  f.text('φ = hν − cut-off = 5.10 eV', 87, 95.5, { size: 7, italic: true })
  // The energies: filled band, Fermi level, vacuum level, the photon.
  f.draw(d => {
    d.rect(75, 72, 23, 16, lin(alpha('#e8b93c', 0.95), alpha('#e8b93c', 0.15), 90), { s: null })
    d.line(74, 72, 99, 72, { s: '#2b3440', w: 2.4 })
    d.line(74, 58, 99, 58, { s: '#5a6675', w: 1.6, dash: 'dash' })
    d.circ(82, 80, 1.1, ball('#2f7fd0', '#cfe6ff'), { w: 1 })
    d.circ(82, 33, 1.1, ball('#2f7fd0', '#cfe6ff'), { w: 1 })
  })
  f.arrow(82, 78.5, 82, 34.8, { color: '#ff8a5cc8', w: 1.5 })
  f.arrow(93, 71.5, 93, 58.6, { color: '#ffd8443c', w: 1.25 })
  f.text('hν', 79, 50, { size: 9, italic: true, color: '#ff8a5cc8' }); f.text('φ', 95.5, 65, { size: 9, italic: true, color: '#ffd8443c' })
  f.label('Vacuum level', 92.5, 55.5); f.label('Fermi level', 91, 75); f.label('Valence band', 87, 85)
  const kT = 0.0257, r = noise(5), E = span(-1, 18, 700)
  const band: Peak[] = [[2.75, 34, 0.9], [3.9, 24, 1.1], [4.6, 22, 1.0], [6.2, 40, 1.2], [7.3, 20, 1.3]]
  const spec = E.map(e => ((8 + peaks(e, band, 0.2)) * step(e, 0, kT * 2) + 13 * step(e, 5, 1.2) + 105 * gauss(e, 15.7, 3.6) + 24 * gauss(e, 12, 7)) * (1 - step(e, 16.12, 0.045)) + 0.35 * r())
  f.graph({ x: 122, y: 21, w: 51, h: 29, xs: E, curves: [{ v: spec }], xl: 'Binding energy / eV', yl: 'Intensity', bare: true, flip: true, xr: [-1, 18], yr: [0, 160], marks: [[13.2, 137, 'Cut-off, 16.12 eV'], [5, 66, 'Au 5d']] })
  const e = span(-0.5, 0.5, 100), r2 = noise(17)
  f.graph({ x: 122, y: 66, w: 51, h: 29, xs: e, flip: true, xr: [-0.5, 0.5], yr: [0, 1.25], xl: 'Binding energy / eV', yl: 'Intensity', bare: true, legend: 'tr',
    curves: [{ name: 'Fermi edge', v: e.map(x => step(x, 0, kT) + 0.02 * r2()), kind: 'points', color: '#8a94a1' }, { name: 'Fit, 298 K', v: e.map(x => step(x, 0, kT)), color: '#d55e00' }] })
  f.letters(['a', 7.5, 21], ['b', 113, 21], ['c', 113, 66])
  return f.s
}

function aes(): Scene {
  const f = new Fig(W, H)
  f.head('Auger electron spectroscopy (AES)', 'The elements in the top few nanometres, at high lateral resolution')
  const y = 46
  f.draw(d => {
    // Two coaxial cylinders cut open, with the slots of the inner one.
    for (const s of [-1, 1]) {
      d.rect(27, y + s * 21 - (s > 0 ? 0 : 1.8), 60, 1.8, lin('#d9dfe6', '#7f8b99', 90))
      for (const [x, w] of [[27, 5], [37, 36], [78, 9]]) d.rect(x, y + s * 9 - 0.6, w, 1.2, lin('#d9dfe6', '#7f8b99', 90))
      d.path(`M14 ${y}L34.5 ${y + s * 9}C46 ${y + s * 20},64 ${y + s * 20},75.5 ${y + s * 9}L93 ${y}`, null, { s: alpha(ELECTRON, 0.22), w: 11 })
      d.path(`M14 ${y}L34.5 ${y + s * 9}C46 ${y + s * 20},64 ${y + s * 20},75.5 ${y + s * 9}L93 ${y}`, null, { s: ELECTRON, w: 2.2 })
    }
    d.line(14, y, 40, y, { s: alpha('#1fa34a', 0.3), w: 8 }); d.line(14, y, 40, y, { s: '#1fa34a', w: 2.4 })
    d.poly([[9.5, y - 7], [13, y - 5.4], [13, y + 9], [9.5, y + 7.4]], lin('#e3c078', '#b48a3a'))
    d.rect(5.5, y - 1.5, 4, 3, lin('#c9d0d8', '#7f8b99', 90))
  })
  f.draw(d => { d.rect(48, y - 4.2, 18, 8.4, lin('#eef1f5', '#aab4c0', 90), {}, 1); d.poly([[48, y - 3.4], [41, y - 1.6], [41, y + 1.6], [48, y + 3.4]], lin('#e0a985', '#a8683c', 90)); d.rect(46.8, y - 5, 1.6, 10, lin('#d9dfe6', '#7f8b99', 90)) })
  f.text('e⁻ gun', 57, y, { size: 7, bold: true })
  f.unit('Detector', 99, y, 13, 9, '#cfd9f2')
  f.label('Sample', 11.5, y + 13); f.label('Electron beam\n3–20 keV', 21, y - 16, [21, y - 0.8], { color: '#ff1b8a3e' })
  f.label('Outer cylinder, −V', 57, y - 25); f.label('Auger electrons', 57, y + 14, undefined, { color: '#ff2f7fd0' }); f.label('Inner cylinder, 0 V', 57, y - 12)
  // The three steps in the atom.
  ;['A core electron\nis knocked out', 'An outer electron\nfills the hole', 'The energy frees an\nAuger electron'].forEach((t, i) => {
    const x = 13 + i * 31.5
    f.draw(d => {
      for (const [k, lv] of [74.5, 77.2, 88].entries()) {
        d.line(x, lv, x + 24, lv, { s: '#2b3440', w: 1.8 })
        for (const ex of [7, 15]) {
          const gone = (k === 2 && ex === 15 && i < 2) || (k === 0 && ex === 7 && i > 0) || (k === 1 && ex === 15 && i > 1)
          d.circ(x + ex, lv, 0.95, gone ? '#ffffff' : ball(ELECTRON, '#cfe6ff'), { w: 1 })
        }
      }
    })
    if (i === 0) f.arrow(x + 15, 86.6, x + 21, 72, { color: '#ff1b8a3e', w: 1.25 })
    if (i === 1) f.arrow(x + 7.4, 76, x + 14.2, 86.6, { color: '#ffd8443c', w: 1.25 })
    if (i === 2) f.arrow(x + 15.6, 76, x + 21, 69.8, { color: '#ff2f7fd0', w: 1.25 })
    f.text(t, x + 12, 94, { size: 6.5 })
    if (i === 0) for (const [k, lv] of [['L₃', 74.2], ['L₁', 77.8], ['K', 88]] as const) f.text(k, x - 2, lv, { size: 6, color: '#ff5a6675' })
  })
  const E = span(100, 1000, 900), r = noise(9)
  const lines: Peak[] = [[272, 26, 9], [503, 34, 9], [776, 14, 8], [849, 26, 8], [920, 48, 7]]
  const N = (e: number) => 42 + 60 * Math.exp(-(e - 100) / 160) + e * 0.02 + lines.reduce((s, [c, h, w]) => s + h * (lorentz(e, c - 1, w) + 0.25 * (1 - step(e, c, 6)) * Math.exp((e - c) / 120)), 0)
  f.graph({ x: 122, y: 21, w: 51, h: 29, xs: E, curves: [{ v: E.map(e => N(e) + 0.5 * r()) }], xl: 'Kinetic energy / eV', yl: 'N(E)', bare: true, xr: [100, 1000], yr: [0, 135], marks: [[272, 100, 'C KLL'], [503, 93, 'O KLL'], [880, 119, 'Cu LMM']] })
  f.graph({ x: 122, y: 66, w: 51, h: 29, xs: E, curves: [{ v: E.map(e => (N(e + 1.5) - N(e - 1.5)) / 3), color: '#009e73' }], xl: 'Kinetic energy / eV', yl: 'dN/dE', bare: true, xr: [100, 1000], yr: [-12, 10], marks: [[272, 4.6, 'C'], [503, 6, 'O'], [860, 7.4, 'Cu']] })
  f.letters(['a', 7.5, 21], ['b', 7.5, 70.5], ['c', 113, 21], ['d', 113, 66])
  return f.s
}

function ftir(): Scene {
  const f = new Fig(W, H)
  f.head('Fourier-transform infrared spectroscopy (FTIR)', 'The bonds in a molecule, from the infrared light they absorb')
  const x = 52, y = 48
  f.beam([[20, y], [84, y]], '#e2603a'); f.beam([[x, 27], [x, 92]], '#e2603a')
  f.put('optics:lamp', 15, y - 2, 17)
  const mirror = (cx: number, cy: number, flat: boolean) => f.draw(d => {
    if (flat) { d.rect(cx - 8, cy, 16, 2, lin('#7f8b99', '#4b5663', 90)); d.rect(cx - 8, cy + 2, 16, 1.1, lin('#ffffff', '#a9cfe4', 90)) }
    else { d.rect(cx, cy - 8, 2, 16, lin('#7f8b99', '#4b5663')); d.rect(cx - 1.1, cy - 8, 1.1, 16, lin('#a9cfe4', '#ffffff')) }
  })
  mirror(x, 24, true); mirror(84.5, y, false)
  f.draw(d => { d.at(x, y, -45, () => { d.rect(-9, -0.7, 18, 1.4, lin(alpha('#e6f4fb', 0.95), alpha('#8fc1dc', 0.95), 90)) }) })
  f.arrow(80, y + 11, 90.5, y + 11, { w: 1.25 }); f.arrow(86, y + 11, 79, y + 11, { w: 1.25 })
  f.draw(d => { d.rect(x - 7, 66.5, 14, 6, lin(alpha('#bfe3c8', 0.85), alpha('#74b98a', 0.85), 90)) })
  f.turned('optics:detector', x, 90, 14, 90)
  f.label('Infrared source', 16, y + 13); f.label('Fixed mirror', 72, 25, [60.6, 25.5]); f.label('Moving mirror', 88, y - 12); f.label('Beam splitter', 36, 65, [x - 6.3, y + 6.8])
  f.label('Sample', 71, 69.5, [59.6, 69.5]); f.label('Detector', 71, 90, [57, 90])
  f.text('Michelson\ninterferometer', 90, 80, { size: 7, italic: true, color: '#ff5a6675' })
  const bands: [number, number, number][] = [[3340, 0.72, 270], [2974, 0.62, 45], [2927, 0.38, 40], [2887, 0.42, 50], [1455, 0.18, 60], [1380, 0.33, 45], [1275, 0.16, 60], [1090, 0.52, 32], [1050, 0.95, 36], [881, 0.55, 26], [660, 0.32, 200]]
  const d = span(-0.008, 0.008, 800)
  f.graph({ x: 122, y: 21, w: 51, h: 29, xs: d.map(v => v * 10), xr: [-0.08, 0.08], xl: 'Mirror position / mm', yl: 'Signal', bare: true, curves: [{ v: d.map(v => { let s = 0; for (let k = 600; k <= 3800; k += 10) s += Math.exp(-(((k - 1900) / 900) ** 2)) * Math.cos(4 * Math.PI * k * v); return s }), color: '#56739a' }] })
  const nu = span(500, 4000, 700)
  f.graph({ x: 122, y: 66, w: 51, h: 29, xs: nu, flip: true, xr: [500, 4000], yr: [0, 118], xl: 'Wavenumber / cm^-1', yl: 'Transmittance / %', curves: [{ v: nu.map(n => 97 * 10 ** -bands.reduce((s, [c, h, w]) => s + h * lorentz(n, c, w), 0)), color: '#d55e00' }],
    marks: [[3340, 101, 'O–H'], [2800, 101, 'C–H'], [1050, 101, 'C–O']] })
  f.letters(['a', 7.5, 21], ['b', 111.5, 21], ['c', 111.5, 63])
  return f.s
}

function raman(): Scene {
  const f = new Fig(W, H)
  f.head('Raman spectroscopy', 'Vibrations, strain and disorder, from the light a sample scatters')
  const x = 47
  f.beam([[26, 32], [x, 32], [x, 88]], LASER); f.beam([[x + 1.4, 88], [x + 1.4, 58], [78, 58]], RED, 0.8)
  const l = f.rect(f.laser(19, 32, 24, LASER))
  f.label('Laser, 532 nm', l.x + l.w / 2, 38.5)
  f.plate(x, 32, 45, '#8d99a8'); f.plate(x + 0.8, 58, 45, '#7cc79a')
  f.put('optics:objective', x + 0.6, 73, 14.5); f.put('optics:sample', x + 0.6, 90, 17)
  f.put('optics:filter', 63, 58, 12); f.put('optics:spectrometer', 88, 59.7, 24)
  f.label('Mirror', 60, 30, [52.6, 32]); f.label('Edge filter', 30, 55, [42, 56]); f.label('Objective', 30, 73, [x - 3.6, 73]); f.label('Sample', 30, 90, [x - 7, 90])
  f.label('Notch filter', 64, 66.5); f.label('Spectrometer', 88, 70)
  // Rayleigh, Stokes and anti-Stokes.
  f.draw(d => {
    for (const [y, c] of [[95, '#2b3440'], [91.5, '#2b3440']] as const) d.line(74, y, 103, y, { s: c, w: 1.8 })
    for (const [i, y] of [77, 77, 73.5].entries()) d.line(75 + i * 9.6, y, 82.5 + i * 9.6, y, { s: '#8a94a1', w: 1.4, dash: 'dash' })
  })
  const jump = (at: number, from: number, up: number, to: number, c: string) => { f.arrow(at, from, at, up, { color: '#ff1fa34a', w: 1.25 }); f.arrow(at + 3, up, at + 3, to, { color: c, w: 1.25 }) }
  jump(77.2, 95, 77.3, 95, '#ff1fa34a'); jump(86.8, 95, 77.3, 91.5, '#ffd8443c'); jump(96.4, 91.5, 73.8, 95, '#ff2f7fd0')
  f.text('Rayleigh', 78.7, 98.4, { size: 6 }); f.text('Stokes', 88.4, 98.4, { size: 6 }); f.text('anti-Stokes', 98.6, 98.4, { size: 6 })
  const nu = span(1200, 2900, 850), r = noise(21)
  const of = (list: Peak[], k: number) => nu.map(n => k + peaks(n, list, 1) + 0.5 * r())
  f.graph({ x: 122, y: 21, w: 51, h: 74, xs: nu, xr: [1200, 2900], yr: [0, 330], xl: 'Raman shift / cm^-1', yl: 'Intensity', bare: true,
    curves: [{ name: 'Graphite', v: of([[1581, 85, 14], [2690, 24, 45], [2727, 38, 38], [1350, 4, 40]], 12), color: '#5a6675' }, { name: 'Graphene', v: of([[1583, 40, 14], [2676, 92, 27], [2455, 5, 40]], 115), color: '#0072b2' }, { name: 'Defective graphene', v: of([[1346, 62, 28], [1585, 56, 24], [1621, 15, 16], [2682, 40, 48], [2930, 14, 60]], 225), color: '#d55e00' }],
    marks: [[1346, 290, 'D'], [1583, 290, 'G'], [2682, 269, '2D'], [2080, 236, 'Defective graphene', { color: '#ffd55e00' }], [2080, 126, 'Graphene', { color: '#ff0072b2' }], [2080, 23, 'Graphite', { color: '#ff5a6675' }]] })
  f.letters(['a', 7.5, 21], ['b', 73, 74], ['c', 113, 21])
  return f.s
}

function uvvis(): Scene {
  const f = new Fig(W, H)
  f.head('UV–visible spectroscopy', 'The colour of a solution, and how much is dissolved in it')
  const y = 50
  f.beam([[15, y], [31, y]], GOLD); f.beam([[57, y], [70, y]], LASER, 1.2); f.beam([[70, y], [87, y]], LASER, 0.45)
  f.put('optics:lamp', 14, y - 3, 17)
  const m = f.rect(f.put('optics:monochromator', 44, y - 4.6, 28))
  f.put('optics:cuvette', 71, y - 1, 19); f.put('optics:detector', 94, y, 17)
  f.label('Deuterium and\ntungsten lamps', 15.5, 68); f.label('Monochromator', m.x + m.w / 2, 66.3); f.label('Rhodamine B\nin ethanol', 71, 68); f.label('Detector', 94, 66.3)
  f.text('I₀', 61.5, y - 5, { size: 9, italic: true }); f.text('I', 82, y - 5, { size: 9, italic: true })
  f.draw(d => { d.line(67.6, 36.5, 74.4, 36.5, { s: GREY, w: 1.2 }); d.line(67.6, 35.4, 67.6, 37.6, { s: GREY, w: 1.2 }); d.line(74.4, 35.4, 74.4, 37.6, { s: GREY, w: 1.2 }) })
  f.text('l = 1 cm', 71, 33.5, { size: 7, italic: true })
  f.text('A = log(I₀ / I) = ε c l', 56, 86, { size: 11, italic: true })
  const L = span(450, 650, 200), conc = [1, 2, 3, 4, 5]
  const shape = (l: number) => 0.92 * gauss(l, 554, 34) + 0.36 * gauss(l, 520, 52) + 0.03 * gauss(l, 490, 90)
  const top = Math.max(...L.map(shape)), pink = ['#f2c1d6', '#e896ba', '#da6a9b', '#c43d7b', '#9c1c5a']
  f.graph({ x: 122, y: 21, w: 51, h: 29, xs: L, xr: [450, 650], yr: [0, 0.68], xl: 'Wavelength / nm', yl: 'Absorbance', curves: conc.map((c, i) => ({ name: `${c} µmol/l`, v: L.map(l => shape(l) / top * 0.107 * c), color: pink[i] })), marks: [[554, 0.55, '554 nm']] })
  const r = noise(4)
  f.graph({ x: 122, y: 66, w: 51, h: 29, xs: [0, ...conc, 5.5], xr: [0, 5.5], yr: [0, 0.68], xl: 'Rhodamine B / µmol l^-1', yl: 'Absorbance', curves: [{ name: 'Fit', v: [0, ...conc, 5.5].map(c => 0.107 * c), color: '#d55e00' }, { name: 'Measured', v: [null, ...conc.map(c => 0.107 * c + 0.006 * r()), null], kind: 'points', color: '#9c1c5a' }], marks: [[1.8, 0.5, 'A = 0.107 c']] })
  f.letters(['a', 7.5, 21], ['b', 110.5, 19], ['c', 110.5, 64])
  return f.s
}

function xrf(): Scene {
  const f = new Fig(W, H)
  f.head('X-ray fluorescence (XRF)', 'The elements in a solid, without damaging it')
  f.draw(d => { d.poly([[21, 85], [33, 77.5], [56, 77.5], [44, 85]], lin('#f2f5f8', '#c3ccd6')); d.poly([[44, 85], [56, 77.5], [56, 83.5], [44, 91]], '#76828f'); d.rect(21, 85, 23, 6, lin('#c3ccd6', '#97a3b0', 90)) })
  f.rename(f.turned('vacuum:xray_source', 17, 52, 26, 52), 'Rh')
  f.arrow(26, 63.5, 37, 80, { color: '#ff8a5cc8', w: 2 })
  f.arrow(39, 80, 50.5, 62, { color: '#ffe39a1c', w: 2 }); f.arrow(41.5, 81, 53.3, 63.4, { color: '#ffe39a1c', w: 1.25 })
  f.turned('optics:detector', 57, 53, 20, -52)
  f.label('X-ray tube', 20, 37); f.label('Silicon drift\ndetector', 60, 37.5); f.label('Stainless steel', 38, 97.5)
  f.label('Primary X-rays', 18, 74, undefined, { color: '#ff8a5cc8' }); f.label('Fluorescence', 58, 72, undefined, { color: '#ffb87408' })
  // An atom: the hole in the K shell and what fills it.
  const [cx, cy] = [88, 58]
  f.draw(d => {
    for (const [r, n] of [[5.5, 2], [10, 8], [14.5, 8]]) {
      d.circ(cx, cy, r, null, { s: '#9aa5b2', w: 1.4 })
      for (let i = 0; i < n; i++) { const a = 2 * Math.PI * i / n + r + (r === 5.5 ? 0.2 : 0); const hole = r === 5.5 && i === 0; d.circ(cx + r * Math.cos(a), cy + r * Math.sin(a), 0.95, hole ? '#ffffff' : ball(ELECTRON, '#cfe6ff'), { w: 1, ...(hole ? { s: RED } : {}) }) }
    }
    d.circ(cx, cy, 2.4, ball('#c0453e', '#ffd9d2'))
  })
  f.text('K', cx, cy - 7, { size: 6 }); f.text('L', cx, cy - 11.6, { size: 6 }); f.text('M', cx, cy - 16.1, { size: 6 })
  const hole = [cx + 5.5 * Math.cos(5.7), cy + 5.5 * Math.sin(5.7)]
  const from = 10 + Math.PI * 0.75
  f.arrow(cx + 9 * Math.cos(from), cy + 9 * Math.sin(from), hole[0] + 0.9, hole[1] + 0.3, { color: '#ffd8443c', w: 1.25 })
  f.text('L → K gives Kα\nM → K gives Kβ', cx, 80, { size: 7 })
  const E = span(0.5, 22, 1100), r = noise(8)
  const lines: Peak[] = [[5.41, 19000, 0.15], [5.95, 2700, 0.16], [6.4, 60000, 0.155], [7.06, 9000, 0.16], [7.48, 6200, 0.16], [8.26, 900, 0.17], [17.48, 900, 0.24], [19.6, 160, 0.26], [20.2, 700, 0.27], [19.2, 900, 0.7], [1.74, 160, 0.09], [2.7, 420, 0.11]]
  f.graph({ x: 122, y: 21, w: 51, h: 74, xs: E, xr: [0.5, 22], yr: [10, 200000], log: true, xl: 'Energy / keV', yl: 'Counts', curves: [{ v: E.map(e => Math.max(10.5, (35 + 110 * gauss(e, 12, 13) + peaks(e, lines, 0.004)) * (1 + 0.1 * r()))) }],
    marks: [[4.6, 19000, 'Cr Kα'], [6.4, 66000, 'Fe Kα'], [8.9, 8000, 'Fe Kβ'], [9.4, 4300, 'Ni Kα'], [17.1, 1100, 'Mo Kα'], [20.4, 1900, 'Rh'], [1.9, 230, 'Si']] })
  f.letters(['a', 7.5, 21], ['b', 71, 40], ['c', 110.5, 19])
  return f.s
}

function nmr(): Scene {
  const f = new Fig(W, H)
  f.head('Nuclear magnetic resonance (NMR)', 'The structure of a molecule, from its nuclei in a strong field')
  const x = 34
  f.draw(d => {
    // The magnet cut open: vacuum jacket, nitrogen, helium, the coil, the bore.
    d.path(`M${x - 23} 36A4 4 0 0 1 ${x - 19} 32H${x + 19}A4 4 0 0 1 ${x + 23} 36V84A4 4 0 0 1 ${x + 19} 88H${x - 19}A4 4 0 0 1 ${x - 23} 84Z`, lin('#f3f5f8', '#a3aebb'))
    for (const s of [-1, 1]) {
      const at = (a: number, b: number) => (s > 0 ? x + a : x - b)
      d.rect(at(15.5, 21), 36, 5.5, 48, lin('#dcefd9', '#93c78e'), { w: 1.1 }, 1)
      d.rect(at(5, 14), 40, 9, 41, lin('#d7ebf8', '#86bfe2'), { w: 1.1 }, 1)
      d.rect(at(6.5, 11.5), 49, 5, 26, lin('#e9b48c', '#a5653a', 90), { w: 1.1 })
      for (let i = 1; i < 10; i++) d.line(at(6.5, 11.5), 49 + i * 2.6, at(6.5, 11.5) + 5, 49 + i * 2.6, { s: '#8a5230', w: 0.8 })
      d.rect(at(8.3, 11.3), 26, 3, 6, lin('#f3f5f8', '#8f9ba9')); d.rect(at(16.8, 19.6), 27.5, 2.8, 4.5, lin('#f3f5f8', '#8f9ba9'))
    }
    d.rect(x - 3.6, 27, 7.2, 63, lin('#ffffff', '#e8edf2'), { w: 1.1 })
    d.rect(x - 2.2, 21, 4.4, 5.5, lin('#5b9be0', '#2b5f9e'), { w: 1 }, 0.6)
    d.path(`M${x - 1.1} 26.5V69A1.1 1.1 0 0 0 ${x + 1.1} 69V26.5Z`, alpha('#dcecf5', 0.8), { w: 1 })
    d.path(`M${x - 1.1} 55V69A1.1 1.1 0 0 0 ${x + 1.1} 69V55Z`, alpha('#f0b64a', 0.9), { w: 0.6 })
    for (let i = 0; i < 4; i++) d.path(`M${x - 2.2} ${58 + i * 2.6}C${x - 2.2} ${59.8 + i * 2.6},${x + 2.2} ${59.8 + i * 2.6},${x + 2.2} ${58 + i * 2.6}`, null, { s: '#d8443c', w: 1.8 })
    d.rect(x - 3, 74, 6, 20, lin('#c7ced7', '#7f8b99'), { w: 1.1 }, 0.7)
    for (const s of [-1, 1]) d.poly([[x + s * 15, 88], [x + s * 19, 88], [x + s * 21, 98], [x + s * 18, 98]], lin('#8f9ba9', '#5d6875'))
    d.path(`M${x} 94C${x} 100,66 99,72 88`, null, { s: '#39424e', w: 2.4 })
  })
  f.put('computing:desktop', 82, 82, 24)
  f.label('Sample tube', 60, 23, [x + 2.4, 23.5]); f.label('Liquid nitrogen, 77 K', 76, 39, [x + 18.5, 39]); f.label('Liquid helium, 4 K', 74, 45, [x + 12.5, 45]); f.label('Superconducting coil', 76, 53, [x + 9.5, 53]); f.label('Radio-frequency coil', 76, 61, [x + 2, 61])
  f.label('Console', 82, 97)
  const ppm = span(0, 5, 2500), w = 0.012, J = 0.0238
  const sig: Peak[] = [...[1, 3, 3, 1].map((h, i): Peak => [4.12 + (i - 1.5) * J, h * 7.6, w]), [2.04, 98, w], ...[1, 2, 1].map((h, i): Peak => [1.26 + (i - 1) * J, h * 24, w])]
  f.graph({ x: 114, y: 47, w: 59, h: 48, xs: ppm, flip: true, xr: [0, 5], yr: [-4, 128], xl: 'Chemical shift δ / ppm', yl: '', bare: true, curves: [{ v: ppm.map(p => peaks(p, sig, 1)), color: '#0072b2' }],
    marks: [[4.12, 36, 'b'], [2.04, 111, 'a'], [1.26, 62, 'c'], [4.12, 28, '2 H, q', { color: '#ff5a6675' }], [2.04, 103, '3 H, s', { color: '#ff5a6675' }], [1.26, 54, '3 H, t', { color: '#ff5a6675' }]] })
  const g = f.rect(f.put('molecule:ethyl_acetate', 143, 28, 36, 'skeletal'))
  f.text('a', g.x - 2, g.y + g.h * 0.62, { size: 8, bold: true, color: '#ff0072b2' }); f.text('b', g.x + g.w * 0.74, g.y + g.h + 0.5, { size: 8, bold: true, color: '#ff0072b2' }); f.text('c', g.x + g.w + 2, g.y + g.h * 0.72, { size: 8, bold: true, color: '#ff0072b2' })
  f.text('Ethyl acetate in CDCl₃, 300 MHz', 143, 43, { size: 7, color: '#ff5a6675' })
  f.letters(['a', 7.5, 21], ['b', 113, 21], ['c', 113, 43.5])
  return f.s
}

const S = 'Spectroscopy'
export const SPECTRA = [
  { id: 'xps', name: 'XPS — X-ray photoelectron spectroscopy', category: S, build: xps }, { id: 'ups', name: 'UPS — ultraviolet photoelectron spectroscopy', category: S, build: ups },
  { id: 'aes', name: 'AES — Auger electron spectroscopy', category: S, build: aes }, { id: 'ftir', name: 'FTIR — infrared spectroscopy', category: S, build: ftir },
  { id: 'raman-spectroscopy', name: 'Raman spectroscopy', category: S, build: raman }, { id: 'uv-vis-spectroscopy', name: 'UV-Vis spectroscopy', category: S, build: uvvis },
  { id: 'xrf', name: 'XRF — X-ray fluorescence', category: S, build: xrf }, { id: 'nmr', name: 'NMR — nuclear magnetic resonance', category: S, build: nmr },
]
