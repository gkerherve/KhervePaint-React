// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// Microscopy and diffraction among the examples: the column or the scanner,
// beside what it shows. The pictures are drawn, atom by atom and grain by
// grain, so they too can be taken apart.
import type { Scene } from '../core/paint/paintModel.ts'
import { alpha, ball, type Draw, lin, mix, rad } from '../core/symbols/kit.ts'
import { Fig, gauss, noise, peaks, span, step, type Peak } from './figureKit.ts'

const W = 178, H = 106
const BLUE = '#2f7fd0', RED = '#d8443c', GREEN = '#1fa34a', PURPLE = '#8a5cc8', WIRE = '#39424e'
const METAL = lin('#eef1f5', '#8f9ba9', 90), GOLD = lin('#f0d79a', '#a98335', 90)

// A round magnetic lens cut through its axis: iron yoke, copper windings.
function lens(d: Draw, x: number, y: number, inner: number, w: number, h: number): void {
  for (const s of [-1, 1]) {
    const l = s > 0 ? x + inner : x - inner - w
    d.rect(l, y - h / 2, w, h, lin('#dfe4ea', '#8b97a5', 90), {}, 0.8)
    d.rect(l + 1.4, y - h / 2 + 1.4, w - 2.8, h - 2.8, lin('#eec0a0', '#a5653a', 90), { w: 1 })
    d.path(`M${l + 1.4} ${y - h / 2 + 1.4}L${l + w - 1.4} ${y + h / 2 - 1.4}M${l + w - 1.4} ${y - h / 2 + 1.4}L${l + 1.4} ${y + h / 2 - 1.4}`, null, { s: '#7d4522', w: 0.8 })
  }
}
const aperture = (d: Draw, x: number, y: number, gap: number, w: number) => { for (const s of [-1, 1]) d.rect(s > 0 ? x + gap : x - gap - w, y - 0.5, w, 1, '#39424e', { s: null }) }
function gun(d: Draw, x: number, y: number): void {
  d.rect(x - 5, y, 10, 5, lin('#eef1f5', '#7f8b99'), {}, 0.8); d.poly([[x - 1.2, y + 5], [x + 1.2, y + 5], [x, y + 8]], '#e8a13a', { w: 1 })
}
// A scale bar on a picture.
const bar = (f: Fig, x: number, y: number, w: number, t: string): void => { f.draw(d => { d.rect(x, y, w, 0.9, '#ffffff', { s: null }) }); f.text(t, x + w / 2, y - 2.1, { size: 7, bold: true, color: '#ffffffff' }) }

function xrd(): Scene {
  const f = new Fig(W, H)
  f.head('X-ray diffraction (XRD)', 'Which crystalline phases a powder holds, and how its atoms are spaced')
  const cx = 56, cy = 60, R = 37, th = 32 * Math.PI / 180, at = (a: number, r: number): [number, number] => [cx + r * Math.cos(a), cy - r * Math.sin(a)]
  const [sx, sy] = at(Math.PI - th, R), [dx, dy] = at(th, R)
  f.draw(d => {
    d.path(`M${cx - R} ${cy}A${R} ${R} 0 0 1 ${cx + R} ${cy}`, null, { s: '#a9b4c0', w: 1.6, dash: 'dash' })
    d.line(cx - R - 4, cy, cx + R + 4, cy, { s: '#a9b4c0', w: 1.2, dash: 'dash' })
    d.path(`M${cx - 9} ${cy + 0.8}H${cx + 9}V${cy + 4}H${cx - 9}Z`, lin('#dfe4ea', '#8b97a5', 90)); d.path(`M${cx - 6.5} ${cy + 0.8}V${cy}H${cx + 6.5}V${cy + 0.8}Z`, '#b9853f', { w: 1 })
    d.rect(cx - 2.4, cy + 4, 4.8, 6, METAL)
    d.path(`M${cx - 14} ${cy}A14 14 0 0 1 ${at(Math.PI - th, 14).join(' ')}`, null, { s: '#5a6675', w: 1.4 }); d.path(`M${cx + 14} ${cy}A14 14 0 0 0 ${at(th, 14).join(' ')}`, null, { s: '#5a6675', w: 1.4 })
  })
  f.beam([[sx, sy], [cx, cy]], PURPLE); f.beam([[cx, cy], [dx, dy]], '#e39a1c')
  for (const [a, r, turn] of [[Math.PI - th, 24, 32], [th, 24, -32]] as const) { const [x, y] = at(a, r); f.draw(d => { d.at(x, y, turn, () => { d.rect(-0.7, -4.4, 1.4, 3.6, WIRE, { s: null }); d.rect(-0.7, 0.8, 1.4, 3.6, WIRE, { s: null }) }) }) }
  const tube = f.turned('vacuum:xray_source', ...at(Math.PI - th, R + 5.5), 22, 32); f.rename(tube, 'Cu')
  f.turned('optics:detector', ...at(th, R + 7), 17, -32)
  f.label('X-ray tube, Cu Kα', 22, 23.5); f.label('Detector', 91, 23.5); f.label('Slits', 56, 38); f.label('Powder', 40, cy + 6, [cx - 6.7, cy + 1.2])
  f.text('θ', cx - 17, cy - 4.6, { size: 9, italic: true }); f.text('θ', cx + 17, cy - 4.6, { size: 9, italic: true })
  // Bragg's law: the lower ray goes 2 d sin θ further.
  f.draw(d => {
    const x = 34, y = 80, sp = 8, a = 32 * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a)
    for (const k of [0, 1]) d.lines([[x - 18 * ux, y + k * sp - 18 * uy], [x, y + k * sp], [x + 18 * ux, y + k * sp - 18 * uy]], { s: k ? '#e39a1c' : PURPLE, w: 2.2 })
    d.lines([[x - sp * uy * ux, y + sp - sp * uy * uy], [x, y + sp], [x + sp * uy * ux, y + sp - sp * uy * uy]], { s: RED, w: 3.4 })
    d.line(x, y, x - sp * uy * ux, y + sp - sp * uy * uy, { s: '#5a6675', w: 1.2, dash: 'dash' }); d.line(x, y, x + sp * uy * ux, y + sp - sp * uy * uy, { s: '#5a6675', w: 1.2, dash: 'dash' })
    for (let k = 0; k < 2; k++) for (let i = -4; i <= 4; i++) d.circ(x + i * 5, y + k * sp, 1.35, ball(BLUE, '#cfe6ff'), { w: 1 })
    d.line(58.5, y, 58.5, y + sp, { s: WIRE, w: 1.4 }); for (const q of [y, y + sp]) d.line(57.5, q, 59.5, q, { s: WIRE, w: 1.4 })
  })
  f.text('d', 61, 84, { size: 9, italic: true }); f.text('n λ = 2 d sin θ', 83, 84, { size: 11, italic: true })
  const T = span(20, 100, 1600), r = noise(3), si: [number, number, string][] = [[28.44, 100, '111'], [47.3, 55, '220'], [56.12, 30, '311'], [69.13, 6, '400'], [76.38, 11, '331'], [88.03, 12, '422'], [94.95, 6, '511']]
  // Kα1 with its weaker Kα2 beside it.
  const lines: Peak[] = si.flatMap(([c, h]): Peak[] => [[c, h, 0.22], [c + 0.284 * Math.tan(c * Math.PI / 360), h / 2, 0.22]])
  f.graph({ x: 122, y: 21, w: 51, h: 74, xs: T, xr: [20, 100], yr: [0, 178], xl: '2θ / °', yl: 'Intensity', bare: true, curves: [{ v: T.map(t => 2.2 + 2.6 * Math.exp(-(t - 20) / 25) + 0.35 * r() + peaks(t, lines, 0.6)) }], marks: si.map(([c, h, n]): [number, number, string] => [c, h * 1.38 + 4, n]) })
  f.text('Silicon powder', 158, 27, { size: 7, color: '#ff5a6675' })
  f.letters(['a', 7.5, 21], ['b', 7.5, 74], ['c', 113, 21])
  return f.s
}

function leed(): Scene {
  const f = new Fig(W, H)
  f.head('Low-energy electron diffraction (LEED)', 'How the atoms are ordered in the topmost layers of a crystal')
  const cx = 34, cy = 56, arc = (r: number, a = 54) => { const t = a * Math.PI / 180; return `M${cx + r * Math.cos(t)} ${cy - r * Math.sin(t)}A${r} ${r} 0 0 1 ${cx + r * Math.cos(t)} ${cy + r * Math.sin(t)}` }
  f.draw(d => {
    // Diffracted beams, the grids, the screen.
    for (const a of [-42, -21, 21, 42]) { const t = a * Math.PI / 180; d.line(cx, cy, cx + 40 * Math.cos(t), cy + 40 * Math.sin(t), { s: alpha(GREEN, 0.25), w: 9 }); d.line(cx, cy, cx + 40 * Math.cos(t), cy + 40 * Math.sin(t), { s: GREEN, w: 2 }) }
    for (const r of [28, 31, 34]) d.path(arc(r), null, { s: '#5a6675', w: 1.6, dash: 'dash' })
    d.path(arc(40.6), null, { s: '#5d6875', w: 8.5 }); d.path(arc(40.6), null, { s: '#a7e3b4', w: 5.5 })
    for (const a of [-42, -21, 21, 42]) { const t = a * Math.PI / 180; d.circ(cx + 40.4 * Math.cos(t), cy + 40.4 * Math.sin(t), 1.5, rad('#ffffff', '#35c65c'), { s: null }) }
    d.line(46, cy, cx, cy, { s: alpha(BLUE, 0.28), w: 9 }); d.line(60, cy, cx, cy, { s: BLUE, w: 2.4 })
    // Gun on the axis; crystal on its holder.
    d.rect(58, cy - 4.4, 26, 8.8, lin('#eef1f5', '#8f9ba9', 90), {}, 1.2); d.poly([[58, cy - 3], [52, cy - 1.4], [52, cy + 1.4], [58, cy + 3]], lin('#eec0a0', '#a5653a', 90)); for (const x of [63, 67, 71]) d.line(x, cy - 4.4, x, cy + 4.4, { w: 1 })
    d.rect(27, cy - 9, 3, 18, lin('#dfe4ea', '#8b97a5')); d.rect(30, cy - 7, 3.6, 14, GOLD); d.rect(12, cy - 1.6, 15, 3.2, METAL)
  })
  f.text('e⁻ gun', 77.5, cy, { size: 7, bold: true })
  f.label('Crystal', 22, cy + 14, [31.6, cy + 7.2]); f.label('Electrons\n20–300 eV', 43.5, cy + 24.5, [43.5, cy + 0.6], { color: '#ff2f7fd0' }); f.label('Diffracted beams', 38, 29, [55, cy - 19], { color: '#ff1b8a3e' })
  f.label('Retarding grids', 49, 93, [50.6, cy + 23.5]); f.label('Fluorescent screen', 84, 92, [59, cy + 32.6]); f.label('Seen by a camera\nthrough a window', 91, 37)
  f.arrow(78, cy - 13, 100, cy - 13, { color: '#ff1fa34a', w: 1.25 })
  const pattern = (y: number, over: boolean): void => {
    const X = 147, Rr = 17
    f.draw(d => {
      d.circ(X, y, Rr + 1.6, lin('#9aa6b4', '#4f5a67', 60), { w: 1.4 }); d.circ(X, y, Rr, rad('#123322', '#04100a'), { w: 1 })
      const a = 8.6
      for (let h = -4; h <= 4; h++) for (let k = -4; k <= 4; k++) {
        if (!over && (h % 2 || k % 2)) continue
        const px = X + a * (h + k / 2) * 0.86, py = y + a * k * 0.866 * 0.86, q = Math.hypot(px - X, py - y)
        if (q > Rr - 1.6 || (h === 0 && k === 0)) continue
        const main = !(h % 2 || k % 2), rr = main ? 1.9 : 1.15
        d.circ(px, py, rr, rad(alpha('#7dffa0', 0.75), alpha('#1c6b38', 0)), { s: null }); d.circ(px, py, rr * 0.5, main ? '#eafff0' : '#a4f0ba', { s: null, op: 1 - q / Rr * 0.35 })
      }
      // The shadow of the crystal and its holder.
      d.path(`M${X - 2.6} ${y - 2.6}H${X + 2.6}V${y + 2.6}H${X + 0.9}V${y + Rr - 0.3}H${X - 0.9}V${y + 2.6}H${X - 2.6}Z`, '#020604', { s: null })
    })
  }
  pattern(40, false); pattern(84, true)
  f.text('Pt(111), (1 × 1)', 147, 18.6, { size: 7.5 }); f.text('Oxygen on Pt(111), p(2 × 2)', 147, 62.6, { size: 7.5 })
  f.letters(['a', 7.5, 21], ['b', 118, 21], ['c', 118, 63])
  return f.s
}

function tem(): Scene {
  const f = new Fig(W, H)
  f.head('Transmission electron microscopy (TEM)', 'Structure down to single columns of atoms, through a thin specimen')
  const x = 36
  f.draw(d => {
    d.rect(x - 21, 19, 42, 78, lin('#f7f9fb', '#d6dce4'), { w: 1.4 }, 3)
    d.poly([[x, 28], [x + 4.4, 37], [x + 0.7, 45], [x + 2.6, 54], [x + 3.4, 58], [x + 5.2, 64], [x + 0.6, 73], [x + 4, 79], [x + 1, 84], [x + 13, 93.4], [x - 13, 93.4], [x - 1, 84], [x - 4, 79], [x - 0.6, 73], [x - 5.2, 64], [x - 3.4, 58], [x - 2.6, 54], [x - 0.7, 45], [x - 4.4, 37]], lin(alpha('#59c878', 0.75), alpha('#59c878', 0.35), 90), { s: GREEN, w: 1.1 })
    gun(d, x, 20.5); lens(d, x, 37, 6, 9, 6.5); aperture(d, x, 45, 1.6, 8); lens(d, x, 50, 6, 9, 5.4)
    d.rect(x - 14, 57.6, 28, 0.9, lin('#eec0a0', '#a5653a', 90), { w: 1 }); d.rect(x + 14, 56.2, 14, 3.6, METAL, {}, 0.8)
    lens(d, x, 65, 7, 8, 7); aperture(d, x, 73, 1.5, 8); lens(d, x, 80, 6, 9, 6)
    d.rect(x - 15, 93.4, 30, 2.4, lin('#5b9be0', '#2b5f9e', 90), {}, 0.6)
  })
  const names: [string, number, number][] = [['Electron gun, 200 kV', 23, 5.4], ['Condenser lenses', 37, 15.4], ['Condenser aperture', 45, 9.8], ['Specimen on a grid', 58, 28.4], ['Objective lens', 65, 15.4], ['Objective aperture', 73, 9.8], ['Projector lens', 80, 15.4], ['Camera', 94.6, 15.4]]
  for (const [t, y, o] of names) { f.text(t, 72, y, { size: 7, left: true }); f.line(71.2, y, x + o, y, '#ff8a94a1', 0.5) }
  // Bright field: gold particles on carbon.
  const r = noise(51), u = (() => { const q = noise(77); return () => Math.min(1, Math.max(0, 0.5 + q() / 3.2)) })()
  f.draw(d => {
    d.rect(118, 19, 55, 36, lin('#c9ccd0', '#a9adb3', 60), { w: 1 })
    for (let i = 0; i < 90; i++) { const g = 0.7 + 1.6 * u(); d.circ(120 + 51 * u(), 21 + 32 * u(), g, u() > 0.5 ? '#d3d6da' : '#a3a7ad', { s: null, op: 0.22 }) }
    const put: [number, number][] = []
    for (let i = 0; i < 400 && put.length < 24; i++) {
      const px = 122.5 + 46 * ((i * 0.618034) % 1), py = 22.5 + 25 * ((i * 0.754877 + 0.1) % 1)
      if (put.some(([a, b]) => Math.hypot(a - px, b - py) < 5.4) || (px < 140 && py > 45)) continue
      put.push([px, py])
      const s = 2 + 0.28 * r(), n = [6, 8, 7][put.length % 3], a0 = u() * 6
      const pts = Array.from({ length: n }, (_, k) => { const a = a0 + 2 * Math.PI * k / n, q = s * (1 + 0.07 * r()); return [px + q * Math.cos(a), py + q * Math.sin(a)] })
      const g = mix('#1d2127', '#565c65', u())
      d.poly(pts, rad(g, mix(g, '#7b818a', 0.55)), { s: alpha('#eef0f2', 0.7), w: 0.8 })
      if (put.length % 4 === 0) d.line((pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2, (pts[n >> 1][0] + pts[(n >> 1) + 1][0]) / 2, (pts[n >> 1][1] + pts[(n >> 1) + 1][1]) / 2, { s: '#8d939c', w: 1.1 })
    }
  })
  bar(f, 121, 51.6, 11, '20 nm')
  // Diffraction rings of gold, spotty as few grains give.
  f.draw(d => {
    const X = 145.5, Y = 80
    d.rect(118, 62, 55, 36, '#07090c', { w: 1 }); d.circ(X, Y, 7, rad(alpha('#ffffff', 0.55), alpha('#ffffff', 0)), { s: null }); d.circ(X, Y, 1.3, '#ffffff', { s: null })
    const G: [number, number, number][] = [[7.4, 46, 1], [8.55, 30, 0.7], [12.1, 34, 0.65], [14.2, 40, 0.65], [14.85, 14, 0.35]]
    for (const [q, n, op] of G) { d.circ(X, Y, q, null, { s: alpha('#dfe9f5', op * 0.4), w: 1.6 }); for (let i = 0; i < n; i++) { const a = 2 * Math.PI * u() + i * 2.399963; d.circ(X + q * Math.cos(a), Y + q * Math.sin(a), 0.26 + 0.2 * u(), '#ffffff', { s: null, op: op * (0.5 + 0.5 * u()) }) } }
  })
  for (const [t, q, a] of [['111', 7.4, -0.75], ['200', 8.55, 0.55], ['220', 12.1, -0.42], ['311', 14.2, 0.5]] as const) f.text(t, 145.5 + (q + 3) * Math.cos(a), 80 + (q + 2) * Math.sin(a), { size: 6.5, color: '#ffffd166' })
  bar(f, 121, 94.6, 9, '5 nm⁻¹')
  f.text('Bright field: gold particles', 145.5, 15.7, { size: 7, color: '#ff5a6675' }); f.text('Diffraction from the same area', 145.5, 58.8, { size: 7, color: '#ff5a6675' })
  f.letters(['a', 7.5, 21], ['b', 111, 20.5], ['c', 111, 63.5])
  return f.s
}

function sem(): Scene {
  const f = new Fig(W, H)
  f.head('Scanning electron microscopy (SEM)', 'The shape of a surface, and with X-rays (EDS) its composition')
  const x = 40
  f.draw(d => {
    d.path(`M${x - 13} 21Q${x - 13} 19 ${x - 11} 19H${x + 11}Q${x + 13} 19 ${x + 13} 21V63L${x + 30} 67V95Q${x + 30} 97 ${x + 28} 97H${x - 28}Q${x - 30} 97 ${x - 30} 95V67L${x - 13} 63Z`, lin('#f7f9fb', '#d6dce4'), { w: 1.4 })
    d.poly([[x, 28], [x + 3, 35], [x + 0.6, 42], [x + 3, 48.5], [x + 3.4, 62], [x + 0.2, 83], [x - 0.2, 83], [x - 3.4, 62], [x - 3, 48.5], [x - 0.6, 42], [x - 3, 35]], lin(alpha('#59c878', 0.75), alpha('#59c878', 0.45), 90), { s: GREEN, w: 1.1 })
    gun(d, x, 20.5); lens(d, x, 35, 4.6, 6.6, 6); aperture(d, x, 42, 1.4, 6); lens(d, x, 48.5, 4.6, 6.6, 5)
    for (const s of [-1, 1]) { d.rect(s > 0 ? x + 4.6 : x - 7.8, 53.8, 3.2, 2.6, lin('#eec0a0', '#a5653a', 90), { w: 1 }); d.poly([[x + s * 4.6, 58.4], [x + s * 11.4, 58.4], [x + s * 11.4, 63.6], [x + s * 3.8, 71], [x + s * 2.8, 70]], lin('#dfe4ea', '#8b97a5', 90)) }
    d.rect(x - 12, 83, 24, 3, GOLD); d.rect(x - 14, 86, 28, 3.2, METAL); d.rect(x - 4, 89.2, 8, 6, METAL)
    d.at(x + 22, 72.5, 24, () => { d.rect(-8, -2.2, 16, 4.4, lin('#eef1f5', '#8f9ba9', 90), {}, 0.6); d.rect(-9.6, -3, 1.8, 6, '#e8a13a', { w: 1 }) })
    d.at(x - 22, 73, -24, () => { d.rect(-8, -2, 15, 4, lin('#5b9be0', '#2b5f9e', 90), {}, 0.6); d.poly([[7, -2], [11, -1], [11, 1], [7, 2]], METAL) })
    d.path(`M${x + 1} 82C${x + 3} 77,${x + 6} 74,${x + 11.6} 69.2`, null, { s: '#e39a1c', w: 2 })
    let p = `M${x - 1} 82`
    for (let i = 0; i < 6; i++) { const q = (t: number, k: number) => `${(x - 1 - 9.6 * t - k * 0.55).toFixed(2)} ${(82 - 10.5 * t - k * 0.55).toFixed(2)}`; p += `Q${q((i + 0.5) / 6, i % 2 ? 1.8 : -1.8)},${q((i + 1) / 6, 0)}` }
    d.path(p, null, { s: PURPLE, w: 1.8 })
  })
  const names: [string, number, number][] = [['Electron gun, 1–30 kV', 23, 5.4], ['Condenser lenses', 35, 11.6], ['Scan coils', 55, 8.2], ['Objective lens', 60.8, 11.8]]
  for (const [t, y, o] of names) { f.text(t, 76, y, { size: 7, left: true }); f.line(75.2, y, x + o, y, '#ff8a94a1', 0.5) }
  f.text('Electron', 76, 72, { size: 7, left: true }); f.text('detector', 76, 75, { size: 7, left: true }); f.line(75.2, 73.4, 69.4, 75.2, '#ff8a94a1', 0.5)
  f.text('Specimen', 76, 84.5, { size: 7, left: true }); f.line(75.2, 84.5, x + 12.2, 84.5, '#ff8a94a1', 0.5)
  f.text('Stage', 76, 91, { size: 7, left: true }); f.line(75.2, 91, x + 4.2, 91, '#ff8a94a1', 0.5)
  f.text('X-ray detector', 15.5, 62, { size: 7 })
  // Secondary electrons: spheres, brighter at their edges.
  f.draw(d => {
    d.rect(118, 19, 55, 36, lin('#2a2d31', '#15171a', 90), { w: 1 })
    const all: [number, number, number][] = []
    for (let i = 0; i < 1500 && all.length < 62; i++) { const R = 2.4 + 2.2 * ((i * 0.3247) % 1), a = 118.6 + R + (53.8 - 2 * R) * ((i * 0.618034 + 0.31) % 1), b = 19.6 + R + (34.8 - 2 * R) * ((i * 0.754877) % 1); if (all.every(([p, q, s]) => Math.hypot(p - a, q - b) > (s + R) * 0.8)) all.push([a, b, R]) }
    all.sort((p, q) => p[1] + p[2] * 0.4 - q[1] - q[2] * 0.4).forEach(([a, b, R], i) => {
      const t = 0.35 + 0.65 * (b - 19) / 36
      d.circ(a + 0.4, b + 0.5, R, '#08090b', { s: null, op: 0.55 })
      d.circ(a, b, R, rad(mix('#1a1c1f', '#80858b', t), mix('#1a1c1f', '#e6e9ec', t)), { s: alpha('#ffffff', 0.35 + 0.4 * t), w: 1 })
      d.ell(a - R * 0.3, b - R * 0.38, R * 0.34, R * 0.24, rad(alpha('#ffffff', 0.5), alpha('#ffffff', 0)), { s: null })
      if (i % 5 === 0) d.circ(a + R * 0.35, b + R * 0.1, R * 0.12, alpha('#ffffff', 0.55), { s: null })
    })
    d.rect(119.4, 47.6, 14, 6.2, alpha('#0a0b0d', 0.72), { s: null }, 0.6)
  })
  bar(f, 121, 52, 11, '2 µm')
  const E = span(0, 5, 900), r = noise(61), eds: Peak[] = [[0.277, 11, 0.06], [0.525, 78, 0.07], [1.74, 100, 0.082], [1.84, 2.5, 0.08], [2.12, 13, 0.1], [2.2, 4, 0.1]]
  f.graph({ x: 122, y: 66, w: 51, h: 29, xs: E, xr: [0, 5], yr: [0, 122], xl: 'Energy / keV', yl: 'Counts', bare: true, curves: [{ v: E.map(e => (4.2 * gauss(e, 1.4, 3) + 2.4) * step(e, 0.18, 0.02) + 0.5 * r() * step(e, 0.15, 0.03) + peaks(e, eds, 0.02)) }], marks: [[0.2, 17, 'C'], [0.6, 83, 'O Kα'], [1.74, 104, 'Si Kα'], [2.4, 18, 'Au M'], [3.9, 100, 'SiO₂ spheres', { color: '#ff5a6675' }]] })
  f.letters(['a', 7.5, 21], ['b', 111, 20.5], ['c', 113, 66])
  return f.s
}

function atomRow(d: Draw, x0: number, x1: number, y: number, r: number, rows: number, c = '#8d99a8'): void {
  for (let k = rows - 1; k >= 0; k--) for (let i = 0; x0 + r + 2 * r * i + (k % 2) * r <= x1 - r + 0.01; i++) d.circ(x0 + r + 2 * r * i + (k % 2) * r, y + r + k * r * 1.72, r, ball(mix(c, '#2b3440', k * 0.12), '#f4f7fa'), { w: 0.9 })
}

function afm(): Scene {
  const f = new Fig(W, H)
  f.head('Atomic force microscopy (AFM)', 'The height of a surface in tenths of a nanometre, felt by a sharp tip')
  const tx = 47
  f.beam([[26, 33], [tx + 1, 59], [tx + 26.5, 33.5]], RED, 0.8)
  f.turned('optics:laser_diode', 23, 29, 15, 125)
  f.draw(d => {
    // Four quarters of a photodiode.
    d.at(76, 31, 43, () => { d.rect(-6.6, -6.6, 13.2, 13.2, lin('#5f6b79', '#39424e', 90), {}, 1.2); for (const [a, b] of [[-5.4, -5.4], [0.4, -5.4], [-5.4, 0.4], [0.4, 0.4]]) d.rect(a, b, 5, 5, lin('#b8d9ee', '#5b93b8', 90), { w: 1 }); d.circ(0, 0, 1.7, rad('#ff8a80', alpha('#ff3b30', 0.4)), { s: null }) })
    // The lever bends over its chip.
    d.poly([[14, 53], [25, 53], [27, 60.6], [14, 60.6]], lin('#dfe4ea', '#7f8b99', 90))
    d.path(`M25 58.6C34 58.7,42 59.4,${tx + 4} 60.4V62C42 61,34 60.6,25 60.6Z`, lin('#f3f6f9', '#8b97a5', 90)); d.poly([[tx - 2.6, 61.6], [tx + 3.2, 62], [tx + 0.6, 71]], lin('#eef1f5', '#6f7b89'))
    // Terraces, and the scanner under them.
    d.path('M20 80H31V77H41V74H53V71.4H64V74.4H76V84H20Z', lin('#e8c27a', '#b98b3d', 90)); d.path('M20 80H31V77H41V74H53V71.4H64V74.4H76', null, { s: '#7a5a1e', w: 2.2 })
    d.rect(18, 84, 60, 2.4, METAL)
    d.rect(26, 86.4, 44, 9.6, lin('#dfeaf6', '#8fb2d6'), {}); for (let i = 1; i < 8; i++) d.line(26 + i * 5.5, 86.4, 26 + i * 5.5, 96, { s: '#5b7ea3', w: 1 })
    d.path('M83 34H92V50', null, { s: WIRE, w: 1.8 }); d.path('M92 60V91H71', null, { s: WIRE, w: 1.8 })
  })
  f.arrow(92, 47, 92, 50.2, { w: 1.25 }); f.arrow(75, 91, 70.6, 91, { w: 1.25 })
  f.unit('Feedback', 92, 55, 19, 9.5, '#cfd9f2')
  f.label('Laser', 14, 40); f.label('Photodiode', 77, 20.5); f.label('Cantilever', 19, 66.5, [32, 60.8]); f.label('Tip', 61, 65, [tx + 2.4, 66]); f.label('Sample', 12.5, 82, [20, 82]); f.label('Piezo scanner', 48, 91.2, undefined, { bold: true })
  f.arrow(83.5, 81, 83.5, 73, { w: 1 }); f.text('z', 81.5, 77, { size: 8, italic: true })
  // Height across four atomic steps.
  const X = span(0, 1000, 500), r = noise(71), hgt = (q: number) => 0.235 * ([150, 390, 610].reduce((s, c) => s + step(q, c, 4), 0) - step(q, 830, 4))
  f.graph({ x: 122, y: 21, w: 51, h: 29, xs: X, xr: [0, 1000], yr: [-0.12, 0.95], xl: 'Distance / nm', yl: 'Height / nm', curves: [{ v: X.map(q => hgt(q) + 0.014 * r()) }], marks: [[290, 0.62, 'Au(111)\n0.24 nm steps']] })
  const z = span(-20, 60, 320), Fz = (q: number, back: boolean) => (q < 0 ? -q * 0.32 : back ? (q < 26 ? -q * 0.24 : 0) : q < 5 ? -1.6 * (1 - q / 5) ** 0.2 * (q < 4.5 ? 1 : 0) : 0)
  const r2 = noise(83)
  f.graph({ x: 122, y: 66, w: 51, h: 29, xs: z, xr: [-20, 60], yr: [-8.5, 7.5], xl: 'Tip–sample distance / nm', yl: 'Force / nN', legend: 'tr', curves: [{ name: 'Approach', v: z.map(q => Fz(q, false) + 0.09 * r2()) }, { name: 'Retract', v: z.map(q => Fz(q, true) + 0.09 * r2()), color: '#d55e00' }], marks: [[45, -5.8, 'Adhesion']] })
  f.letters(['a', 7.5, 21], ['b', 110, 19], ['c', 110, 64])
  return f.s
}

function stm(): Scene {
  const f = new Fig(W, H)
  f.head('Scanning tunnelling microscopy (STM)', 'Single atoms and their electronic states, by a current through vacuum')
  const x = 40
  f.draw(d => {
    d.path(`M${x + 5} 37H61V48H66`, null, { s: WIRE, w: 1.8 }); d.path('M42 90V95H12V48', null, { s: WIRE, w: 1.8 })
    for (const [k, w] of [[0, 4], [1.2, 2.6], [2.4, 1.2]]) d.line(12 - w, 48 - k, 12 + w, 48 - k, { s: WIRE, w: 1.8 })
    d.rect(24, 21, 32, 12, lin('#dfeaf6', '#8fb2d6'), {}, 0.8); for (let i = 1; i < 6; i++) d.line(24 + i * 5.33, 21, 24 + i * 5.33, 33, { s: '#5b7ea3', w: 1 })
    d.rect(x - 5, 33, 10, 7, METAL)
    d.poly([[x - 3, 40], [x + 3, 40], [x + 2.6, 50], [x - 2.6, 50]], lin('#f3f6f9', '#7f8b99'))
    // The tip ends in one atom.
    for (const [n, y] of [[5, 52], [4, 55.6], [3, 59.2], [2, 62.8], [1, 66.4]]) for (let i = 0; i < n; i++) d.circ(x + (i - (n - 1) / 2) * 4.1, y, 2.15, ball(n === 1 ? '#c98b1d' : '#7f8b99', '#ffffff'), { w: 1 })
    for (const [q, op] of [[1.6, 0.8], [3, 0.45], [4.4, 0.22]]) d.ell(x, 71.6, q, 2.4, alpha('#5aa6ff', op * 0.5), { s: null })
    atomRow(d, 14, 70, 74.6, 2.15, 3)
    d.path('M14 86.5H70V90H14Z', METAL);
  })
  f.arrow(x, 69.4, x, 73.6, { color: '#ff2f7fd0', w: 1.5 })
  f.draw(d => { d.circ(12, 60, 5, lin('#ffffff', '#dfe4ea', 90)); }); f.text('V', 12, 60, { size: 9, italic: true })
  f.unit('Current amplifier', 80, 48, 27, 8.5, '#dbe7d8'); f.unit('Feedback', 80, 27, 27, 8.5, '#cfd9f2')
  f.arrow(80, 43.6, 80, 31.5, { w: 1.25 }); f.arrow(66.4, 27, 56.4, 27, { w: 1.25 })
  f.label('Piezo scanner', 40, 27, undefined, { bold: true }); f.label('Tungsten tip', 25, 45.4, [x - 2.9, 46]); f.label('Tunnelling current\n10 pA – 1 nA', 64, 71.6, [x + 5, 71.6], { color: '#ff2f7fd0' }); f.label('Conducting sample', 87, 81.5, [70.4, 79])
  f.text('I ∝ V exp(−2 κ d)', 82, 95, { size: 9, italic: true }); f.text('d ≈ 0.5 nm', 26, 70.8, { size: 7, italic: true })
  // Atoms of a close-packed surface, one of them missing, one of another kind.
  f.draw(d => {
    d.rect(118, 19, 55, 36, lin('#5a2a0c', '#3a1705', 60), { w: 1 })
    const a = 4.6
    for (let k = 0; k < 9; k++) for (let i = 0; i < 13; i++) {
      const px = 120.4 + a * (i + (k % 2) / 2), py = 21.4 + a * 0.866 * k
      if (px > 171 || py > 53) continue
      if (i === 8 && k === 3) continue
      const odd = i === 4 && k === 5
      d.circ(px, py, 2.25, rad(odd ? '#ffffff' : '#ffd98a', alpha(odd ? '#ffc04d' : '#b8590f', odd ? 0.5 : 0.12)), { s: null })
    }
    d.rect(119.4, 47.4, 13.6, 6.4, alpha('#1d0b02', 0.78), { s: null }, 0.6)
  })
  bar(f, 121, 52, 10, '0.5 nm')
  const V = span(-6, 6, 480), r = noise(91), D = 1.3, G = 0.12
  // Superconducting gap: density of states with a finite lifetime.
  const dos = (e: number) => { const re = e * e - G * G - D * D, im = -2 * e * G, m = Math.hypot(re, im), sr = Math.sqrt((m + re) / 2), si = (im < 0 ? -1 : 1) * Math.sqrt(Math.max(0, (m - re) / 2)); return Math.abs((e * sr - G * si) / m) }
  f.graph({ x: 122, y: 66, w: 51, h: 29, xs: V, xr: [-6, 6], yr: [0, 3], xl: 'Bias / mV', yl: 'dI/dV (norm.)', curves: [{ v: V.map(e => dos(e) + 0.018 * r()), color: '#d55e00' }], marks: [[4, 2.35, 'NbSe₂, 0.4 K'], [0, 1.15, '2Δ']] })
  f.text('Close-packed metal surface', 145.5, 15.7, { size: 7, color: '#ff5a6675' })
  f.letters(['a', 7.5, 21], ['b', 111, 20.5], ['c', 110, 64])
  return f.s
}

const D = 'Diffraction', M = 'Microscopy'
export const IMAGING = [
  { id: 'xrd', name: 'XRD — X-ray diffraction', category: D, build: xrd }, { id: 'leed', name: 'LEED — low-energy electron diffraction', category: D, build: leed },
  { id: 'tem', name: 'TEM — transmission electron microscopy', category: M, build: tem }, { id: 'sem', name: 'SEM — scanning electron microscopy', category: M, build: sem },
  { id: 'afm', name: 'AFM — atomic force microscopy', category: M, build: afm }, { id: 'stm', name: 'STM — scanning tunnelling microscopy', category: M, build: stm },
]
