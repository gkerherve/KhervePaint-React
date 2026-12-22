// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// Symbols for diagrams: circuits, flowcharts, process plant, arrows and maths.
import { alpha, ball, BLUE, dark, DARKSTEEL, Draw, GREEN, INK, light, lin, ORANGE, PURPLE, RED, STEEL, sym, WHITE, YELLOW, type Entry, type Fill, type Table } from './kit.ts'

const W = { w: 2.6 }
// A two-lead component: wires in and out of a 140 × 60 box.
const part = (label: string, a: number, b: number, draw: (d: Draw) => void, tags = '', h = 60) => sym(label, 140, h, d => { d.line(4, h / 2, a, h / 2, W).line(b, h / 2, 136, h / 2, W); draw(d) }, tags)
const ray = (d: Draw, x: number, y: number, out = true) => { for (const k of [0, 14]) { if (out) d.arrow(x + k, y, x + k + 14, y - 16, ORANGE, 2, 7); else d.arrow(x + k + 14, y - 16, x + k, y, ORANGE, 2, 7) } }
const diode = (d: Draw, fill: Fill = lin(light(BLUE, 0.6), light(BLUE, 0.2))) => d.poly([[52, 12], [52, 48], [86, 30]], fill, W).line(86, 12, 86, 48, { w: 3 })
const source = (label: string, inner: (d: Draw) => void, tags = '') => part(label, 40, 100, d => { d.circ(70, 40, 30, lin('#ffffff', '#e2eaf2', 60), W); inner(d) }, tags, 80)

export const COMPONENTS: Table = {
  resistor: part('Resistor (IEC)', 36, 104, d => d.rect(36, 18, 68, 24, lin('#fdf3da', '#ecd6a0', 90), W)),
  resistor_us: part('Resistor (ANSI)', 34, 106, d => d.lines([[34, 30], [40, 16], [52, 44], [64, 16], [76, 44], [88, 16], [100, 44], [106, 30]], W)),
  variable_resistor: part('Variable resistor', 36, 104, d => d.rect(36, 18, 68, 24, lin('#fdf3da', '#ecd6a0', 90), W).arrow(42, 54, 98, 6, RED, 2.4, 9), 'potentiometer rheostat'),
  thermistor: part('Thermistor', 36, 104, d => d.rect(36, 18, 68, 24, lin('#fdf3da', '#ecd6a0', 90), W).lines([[36, 52], [48, 52], [98, 8]], { w: 2.4, s: RED })),
  capacitor: part('Capacitor', 62, 78, d => d.line(62, 8, 62, 52, { w: 4 }).line(78, 8, 78, 52, { w: 4 })),
  polarized_capacitor: part('Electrolytic capacitor', 62, 76, d => d.line(62, 8, 62, 52, { w: 4 }).path('M84 8Q68 30 84 52', null, { w: 4 }).text(48, 14, '+', 18, RED)),
  inductor: part('Inductor', 32, 108, d => d.path('M32 30A9.5 11 0 0 1 51 30A9.5 11 0 0 1 70 30A9.5 11 0 0 1 89 30A9.5 11 0 0 1 108 30', null, W)),
  transformer: sym('Transformer', 120, 120, d => { for (const s of [0, 1]) { const x = s ? 80 : 40, w = s ? 0 : 1; d.line(s ? 116 : 4, 16, x, 16, W).line(s ? 116 : 4, 104, x, 104, W); d.path(`M${x} 16` + [38, 60, 82, 104].map(y => `A11 11 0 0 ${w} ${x} ${y}`).join(''), null, W) } d.line(56, 14, 56, 106, { w: 3 }).line(64, 14, 64, 106, { w: 3 }) }),
  diode: part('Diode', 52, 86, d => diode(d)),
  zener: part('Zener diode', 52, 86, d => { diode(d); d.lines([[78, 8], [86, 12], [86, 48], [94, 52]], { w: 3 }) }),
  led: part('LED', 52, 86, d => { diode(d, lin('#ffd9d4', '#f08a80')); ray(d, 74, 14) }, 'light', 60),
  photodiode_sym: part('Photodiode', 52, 86, d => { diode(d); ray(d, 74, 12, false) }),
  npn_transistor: sym('NPN transistor', 110, 120, d => { d.circ(60, 60, 40, lin('#ffffff', '#e2eaf2', 60), W).line(4, 60, 46, 60, W).line(46, 36, 46, 84, { w: 4 }).lines([[46, 50], [76, 30], [76, 4]], W).lines([[46, 70], [76, 90], [76, 116]], W).arrow(52, 74, 74, 88.6, INK, 2.4, 10) }, 'BJT'),
  pnp_transistor: sym('PNP transistor', 110, 120, d => { d.circ(60, 60, 40, lin('#ffffff', '#e2eaf2', 60), W).line(4, 60, 46, 60, W).line(46, 36, 46, 84, { w: 4 }).lines([[46, 50], [76, 30], [76, 4]], W).lines([[46, 70], [76, 90], [76, 116]], W).arrow(72, 87, 50, 72.7, INK, 2.4, 10) }, 'BJT'),
  mosfet: sym('N-MOSFET', 110, 120, d => { d.circ(60, 60, 42, lin('#ffffff', '#e2eaf2', 60), W).lines([[4, 78], [40, 78], [40, 40]], W); for (const y of [36, 54, 72]) d.line(48, y, 48, y + 12, { w: 4 }); d.lines([[48, 42], [78, 42], [78, 4]], W).lines([[48, 78], [78, 78], [78, 116]], W).line(56, 60, 78, 60, W).line(78, 60, 78, 78, W).arrow(74, 60, 50, 60, INK, 2.4, 10) }, 'FET'),
  opamp: sym('Op-amp', 160, 130, d => { d.poly([[34, 12], [34, 118], [128, 65]], lin('#eef5fc', '#c3d9ef', 40), W).line(4, 40, 34, 40, W).line(4, 90, 34, 90, W).line(128, 65, 156, 65, W).text(48, 40, '−', 22).text(48, 90, '+', 22) }, 'amplifier'),
  fuse: part('Fuse', 34, 106, d => d.rect(34, 18, 72, 24, '#ffffff', W, 4).line(34, 30, 106, 30, { w: 2, s: RED })),
  switch: part('Switch', 44, 96, d => d.line(46, 28, 94, 8, W).circ(44, 30, 5, '#ffffff', W).circ(96, 30, 5, '#ffffff', W)),
  push_button: part('Push button', 44, 96, d => d.circ(44, 30, 5, '#ffffff', W).circ(96, 30, 5, '#ffffff', W).line(38, 18, 102, 18, W).line(70, 18, 70, 4, W)),
  lamp: source('Lamp', d => d.line(49, 19, 91, 61, W).line(91, 19, 49, 61, W), 'bulb'),
  motor: source('Motor', d => d.text(70, 40, 'M', 26, INK, { bold: true })),
  relay: sym('Relay', 130, 110, d => { d.rect(24, 60, 60, 34, lin('#fdf3da', '#ecd6a0', 90), W).line(84, 60, 24, 94, W).line(54, 94, 54, 108, W).line(54, 60, 54, 50, { w: 2, dash: 'dash' }).line(4, 28, 34, 28, W).line(36, 26, 82, 8, W).circ(34, 28, 4.5, '#ffffff', W).circ(88, 28, 4.5, '#ffffff', W).line(92, 28, 126, 28, W) }),
  junction: sym('Junction', 60, 60, d => d.line(4, 30, 56, 30, W).line(30, 4, 30, 56, W).circ(30, 30, 6, INK)),
  crossing: sym('Crossing (no contact)', 80, 60, d => d.line(40, 4, 40, 56, W).path('M4 30H28A12 12 0 0 1 52 30H76', null, W)),
}
const gate = (label: string, body: string, bubble: boolean, two = true, extra?: string) => sym(label, 130, 80, d => { for (const y of two ? [24, 56] : [40]) d.line(4, y, 38, y, W); d.line(bubble ? 104 : 94, 40, 126, 40, W).path(body, lin('#eef5fc', '#c3d9ef', 40), W); if (extra) d.path(extra, null, W); if (bubble) d.circ(99, 40, 5, '#ffffff', W) }, 'logic gate')
const AND = 'M32 10H62A30 30 0 0 1 62 70H32Z', OR = 'M28 10H52Q82 14 94 40Q82 66 52 70H28Q46 40 28 10Z'
export const SOURCES_GROUND: Table = {
  battery: part('Battery', 46, 94, d => { for (const x of [46, 74]) d.line(x, 6, x, 54, W).line(x + 14, 18, x + 14, 42, { w: 5 }); d.line(60, 30, 74, 30, W).line(88, 30, 94, 30, W) }, 'cell'),
  dc_source: source('DC source', d => d.text(56, 40, '+', 22, RED).text(84, 40, '−', 22, BLUE)),
  ac_source: source('AC source', d => d.path('M52 40C58 20 64 20 70 40S82 60 88 40', null, W)),
  current_source: source('Current source', d => d.arrow(50, 40, 90, 40, INK, 2.6, 12)),
  voltmeter: source('Voltmeter', d => d.text(70, 40, 'V', 26, INK, { bold: true })),
  ammeter: source('Ammeter', d => d.text(70, 40, 'A', 26, INK, { bold: true })),
  ground: sym('Earth', 80, 80, d => d.line(40, 4, 40, 36, W).line(10, 36, 70, 36, { w: 3.4 }).line(21, 50, 59, 50, { w: 3.4 }).line(32, 64, 48, 64, { w: 3.4 }), 'ground'),
  chassis: sym('Chassis ground', 80, 80, d => { d.line(40, 4, 40, 40, W).line(12, 40, 68, 40, { w: 3.4 }); for (const x of [14, 40, 66]) d.line(x, 40, x - 11, 62, W) }),
  antenna: sym('Antenna', 80, 100, d => d.line(40, 6, 40, 96, W).lines([[8, 6], [40, 46], [72, 6]], W)),
}
export const LOGIC: Table = {
  and_gate: gate('AND gate', AND, false), nand_gate: gate('NAND gate', AND, true), or_gate: gate('OR gate', OR, false), nor_gate: gate('NOR gate', OR, true),
  xor_gate: gate('XOR gate', OR, false, true, 'M18 10Q36 40 18 70'), not_gate: gate('NOT gate', 'M36 10L94 40L36 70Z', true, false),
}
const plan = (label: string, draw: (d: Draw) => void) => sym(label, 90, 90, draw, 'installation plan')
export const INSTALLATION: Table = {
  socket_outlet: plan('Socket outlet', d => d.path('M14 60A31 31 0 0 1 76 60Z', '#ffffff', W).line(45, 29, 45, 8, W).line(14, 29, 76, 29, W)),
  double_socket: plan('Double socket', d => d.path('M14 66A31 31 0 0 1 76 66Z', lin('#ffffff', '#d4e2ef', 90), W).line(45, 35, 45, 6, W).line(14, 35, 76, 35, W).text(45, 54, '2', 17)),
  light_switch: plan('Light switch', d => d.lines([[36, 62], [66, 18], [78, 27]], W).circ(32, 68, 10, '#ffffff', W)),
  two_way_switch: plan('Two-way switch', d => d.lines([[50, 40], [74, 10], [84, 18]], W).lines([[40, 50], [16, 80], [6, 72]], W).circ(45, 45, 10, '#ffffff', W)),
  ceiling_light: plan('Ceiling light', d => d.circ(45, 45, 34, { kind: 'radial', c1: '#fffef2', c2: '#ffe48f' }, W).line(21, 21, 69, 69, W).line(69, 21, 21, 69, W)),
  wall_light: plan('Wall light', d => d.path('M12 74A33 33 0 0 1 78 74Z', { kind: 'radial', c1: '#fffef2', c2: '#ffe48f' }, W).line(6, 74, 84, 74, { w: 5 }).line(45, 74, 24, 50, W).line(45, 74, 66, 50, W)),
  consumer_unit: sym('Consumer unit', 130, 80, d => { d.box(8, 10, 114, 60, WHITE, 5); for (let i = 0; i < 7; i++) d.rect(16 + i * 14.4, 24, 11, 34, '#dbe2e9', { w: 1.2 }, 2).rect(19 + i * 14.4, i === 3 ? 42 : 29, 5, 12, i ? BLACKISH : RED, { s: null }) }, 'fuse box installation'),
  junction_box: plan('Junction box', d => { d.rect(14, 14, 62, 62, lin('#ffffff', '#d3dbe3', 60), W, 6).circ(45, 45, 7, INK); for (const [x, y] of [[4, 45], [86, 45], [45, 4], [45, 86]]) d.line(45, 45, x, y, W) }),
  ceiling_fan: plan('Ceiling fan', d => { for (let i = 0; i < 4; i++) d.at(45, 45, i * 90, () => d.path('M-5 -8L-12 -38Q0 -46 12 -38L5 -8Z', lin('#e3eaf1', '#a9b7c4'))); d.circ(45, 45, 10, ball(DARKSTEEL, WHITE)) }),
  smoke_detector: plan('Smoke detector', d => { d.circ(45, 45, 36, ball('#c2ccd6', '#ffffff')).circ(45, 45, 24, null, { w: 1.4 }).circ(45, 45, 5, RED); for (const y of [36, 45, 54]) d.path(`M24 ${y}q4 -5 8 0`, null).path(`M58 ${y}q4 -5 8 0`, null) }),
}
const BLACKISH = '#4a5663'

const node = (label: string, w: number, h: number, c: string, text: string, draw: (d: Draw, f: Fill) => void, ty = h / 2): Entry => sym(label, w, h, d => { draw(d, lin(light(c, 0.82), light(c, 0.55), 90)); if (text) d.text(w / 2, ty, text, 16) })
const S = (c: string) => ({ w: 2.2, s: dark(c, 0.15) })
export const NODES: Table = {
  process: node('Process', 170, 90, BLUE, 'Process', (d, f) => d.rect(6, 6, 158, 78, f, S(BLUE), 4)),
  decision: node('Decision', 180, 120, ORANGE, 'Decision?', (d, f) => d.poly([[90, 5], [175, 60], [90, 115], [5, 60]], f, S(ORANGE))),
  terminator: node('Start / end', 170, 70, GREEN, 'Start', (d, f) => d.rect(6, 6, 158, 58, f, S(GREEN), 29), 35),
  data: node('Input / output', 180, 90, PURPLE, 'Data', (d, f) => d.poly([[34, 6], [174, 6], [146, 84], [6, 84]], f, S(PURPLE))),
  document: node('Document', 170, 100, BLUE, 'Document', (d, f) => d.path('M6 6H164V82C130 66 110 76 85 88S40 100 6 86Z', f, S(BLUE)), 42),
  documents: node('Documents', 180, 110, BLUE, 'Documents', (d, f) => { for (const k of [16, 8, 0]) d.path(`M${6 + k} ${22 - k}H${156 + k}V${92 - k}C${122 + k} ${78 - k} ${102 + k} ${86 - k} ${80 + k} ${96 - k}S${40 + k} ${106 - k} ${6 + k} ${94 - k}Z`, f, S(BLUE)) }, 56),
  predefined_process: node('Subroutine', 180, 90, BLUE, 'Subroutine', (d, f) => d.rect(6, 6, 168, 78, f, S(BLUE)).line(22, 6, 22, 84, S(BLUE)).line(158, 6, 158, 84, S(BLUE))),
  preparation: node('Preparation', 180, 90, ORANGE, 'Prepare', (d, f) => d.poly([[34, 6], [146, 6], [174, 45], [146, 84], [34, 84], [6, 45]], f, S(ORANGE))),
  manual_input: node('Manual input', 170, 90, PURPLE, 'Input', (d, f) => d.poly([[6, 32], [164, 6], [164, 84], [6, 84]], f, S(PURPLE)), 54),
  manual_op: node('Manual operation', 170, 90, PURPLE, 'By hand', (d, f) => d.poly([[6, 6], [164, 6], [136, 84], [34, 84]], f, S(PURPLE))),
  delay: node('Delay', 160, 80, RED, 'Delay', (d, f) => d.path('M6 6H116A34 34 0 0 1 116 74H6Z', f, S(RED))),
  note: node('Note', 170, 100, YELLOW, 'Note', (d, f) => d.path('M6 6H138L164 32V94H6Z', f, S(YELLOW)).path('M138 6V32H164Z', light(YELLOW, 0.3), S(YELLOW))),
  swimlane: sym('Swim lane', 340, 120, d => { d.rect(4, 4, 332, 112, '#ffffff', S(BLUE)).rect(4, 4, 34, 112, lin(light(BLUE, 0.6), light(BLUE, 0.35)), S(BLUE)).text(21, 60, '1', 18, INK, { bold: true }) }),
}
export const DATA_NODES: Table = {
  database: node('Database', 120, 130, GREEN, 'Database', (d, f) => d.path('M8 24V106A52 18 0 0 0 112 106V24Z', f, S(GREEN)).ell(60, 24, 52, 18, light(GREEN, 0.75), S(GREEN)), 80),
  stored_data: node('Stored data', 170, 90, GREEN, 'Stored', (d, f) => d.path('M26 6H164Q144 45 164 84H26Q-6 45 26 6Z', f, S(GREEN))),
  display: node('Display', 180, 90, PURPLE, 'Display', (d, f) => d.path('M6 45L36 6H140Q176 20 174 45Q176 70 140 84H36Z', f, S(PURPLE))),
  connector: node('Connector', 64, 64, YELLOW, 'A', (d, f) => d.circ(32, 32, 26, f, S(YELLOW))),
  off_page: node('Off-page link', 70, 80, YELLOW, 'B', (d, f) => d.poly([[8, 6], [62, 6], [62, 48], [35, 74], [8, 48]], f, S(YELLOW)), 34),
  sum_node: sym('Summing junction', 70, 70, d => d.circ(35, 35, 28, lin('#ffffff', '#dfe8f1', 90), W).line(15, 15, 55, 55, W).line(55, 15, 15, 55, W)),
  flow_arrow: sym('Flow arrow', 160, 26, d => { d.arrow(6, 13, 154, 13, INK, 2.8, 14) }),
  flow_line: sym('Flow line', 160, 20, d => { d.line(6, 10, 154, 10, { w: 2.8 }) }),
}

const VS = lin('#f6f9fb', '#a6b5c4')
const bow = (d: Draw, f: Fill = lin('#ffffff', '#c2ced9', 90)) => d.line(4, 70, 24, 70, W).line(96, 70, 116, 70, W).poly([[24, 48], [60, 70], [24, 92]], f, W).poly([[96, 48], [60, 70], [96, 92]], f, W)
const vlv = (label: string, draw: (d: Draw) => void) => sym(label, 120, 110, draw, 'valve P&ID')
export const VESSELS: Table = {
  tank: sym('Storage tank', 150, 160, d => d.path('M14 36V144H136V36A61 24 0 0 0 14 36Z', VS, W).line(14, 36, 136, 36, { w: 1.4 }).path('M28 48V136', null, { s: '#ffffff', w: 7, op: 0.8 })),
  vessel: sym('Pressure vessel', 210, 100, d => d.path('M40 14H170A30 36 0 0 1 170 86H40A30 36 0 0 1 40 14Z', lin('#f6f9fb', '#a6b5c4', 90), W).line(40, 14, 40, 86, { w: 1.2 }).line(170, 14, 170, 86, { w: 1.2 }).path('M46 26H164', null, { s: '#ffffff', w: 7, op: 0.8 })),
  column: sym('Distillation column', 90, 260, d => { d.path('M14 34A31 26 0 0 1 76 34V226A31 26 0 0 1 14 226Z', VS, W); for (let i = 0; i < 8; i++) d.line(i % 2 ? 26 : 14, 52 + i * 22, i % 2 ? 76 : 64, 52 + i * 22, W) }, 'tower'),
  packed_column: sym('Packed column', 90, 230, d => { d.path('M14 34A31 26 0 0 1 76 34V196A31 26 0 0 1 14 196Z', VS, W).rect(14, 60, 62, 104, '#e8eef4', W).line(14, 60, 76, 164, W).line(76, 60, 14, 164, W) }),
  reactor: sym('Stirred reactor', 150, 200, d => { d.path('M18 70A57 30 0 0 1 132 70V146A57 36 0 0 1 18 146Z', VS, W).path('M22 98H128V146A53 32 0 0 1 22 146Z', lin(alpha('#8fcaf0', 0.9), alpha('#4e93c9', 0.9)), { s: null }).line(75, 26, 75, 140, { w: 4 }).rect(56, 6, 38, 24, lin(light(BLUE), BLUE, 90), W, 4).text(75, 18, 'M', 15, '#ffffff', { bold: true }).ell(56, 142, 19, 6, STEEL).ell(94, 142, 19, 6, STEEL) }, 'CSTR'),
  heat_exchanger: sym('Heat exchanger', 150, 120, d => d.circ(75, 60, 44, lin('#ffffff', '#c2ced9', 60), W).lines([[4, 60], [46, 60], [60, 34], [88, 86], [102, 60], [146, 60]], { w: 2.8, s: RED })),
  shell_tube: sym('Shell & tube exchanger', 250, 110, d => { d.rect(18, 24, 214, 62, lin('#f6f9fb', '#a6b5c4', 90), W, 28).line(54, 24, 54, 86, W).line(196, 24, 196, 86, W); for (const y of [38, 50, 62, 74]) d.line(54, y, 196, y, { w: 2.4, s: '#c0562f' }); d.line(82, 24, 82, 6, W).line(168, 86, 168, 104, W) }),
  hopper: sym('Hopper', 130, 150, d => d.poly([[12, 14], [118, 14], [118, 66], [76, 124], [76, 142], [54, 142], [54, 124], [12, 66]], VS, W).line(12, 66, 118, 66, { w: 1.3 })),
  filter_pid: sym('Filter', 110, 110, d => d.rect(20, 14, 70, 82, VS, W).line(20, 96, 90, 14, { w: 2.4, dash: 'dash' }).line(4, 55, 20, 55, W).line(90, 55, 106, 55, W)),
}
export const MACHINES: Table = {
  pump: sym('Centrifugal pump', 140, 120, d => d.poly([[40, 76], [24, 110], [100, 110], [84, 76]], lin(WHITE, STEEL), W).path('M62 22H128V46H98A38 38 0 1 1 62 22Z', lin(light(BLUE, 0.75), light(BLUE, 0.2), 60), W).circ(62, 60, 12, '#ffffff', W).line(4, 60, 50, 60, W)),
  gear_pump: sym('Positive-displacement pump', 130, 110, d => d.circ(65, 55, 42, lin(light(BLUE, 0.75), light(BLUE, 0.2), 60), W).circ(65, 38, 15, '#ffffff', W).circ(65, 70, 15, '#ffffff', W).line(4, 55, 23, 55, W).line(107, 55, 126, 55, W)),
  compressor: sym('Compressor', 140, 110, d => d.circ(70, 55, 44, lin(light(ORANGE, 0.75), light(ORANGE, 0.2), 60), W).line(36, 28, 111, 42, W).line(36, 82, 111, 68, W).line(4, 55, 26, 55, W).line(114, 55, 136, 55, W)),
  turbine: sym('Turbine', 130, 110, d => d.poly([[22, 40], [104, 12], [104, 98], [22, 70]], lin(light(GREEN, 0.75), light(GREEN, 0.2), 60), W).line(4, 55, 22, 55, W).line(104, 55, 126, 55, W)),
  blower: sym('Fan / blower', 130, 120, d => { d.circ(65, 60, 48, lin('#ffffff', '#c2ced9', 60), W); for (let i = 0; i < 3; i++) d.at(65, 60, i * 120, () => d.path('M0 0C-22 -14 -18 -42 4 -40C16 -36 12 -14 0 0Z', lin(light(BLUE), BLUE))); d.circ(65, 60, 7, WHITE) }),
}
export const PID_VALVES: Table = {
  gate_valve: vlv('Gate valve', d => bow(d)),
  globe_valve: vlv('Globe valve', d => bow(d).circ(60, 70, 9, INK)),
  ball_valve: vlv('Ball valve', d => bow(d).circ(60, 70, 13, '#ffffff', W)),
  check_valve: vlv('Check valve', d => d.line(4, 70, 24, 70, W).line(96, 70, 116, 70, W).poly([[24, 48], [90, 70], [24, 92]], lin('#ffffff', '#c2ced9', 90), W).line(94, 46, 94, 94, { w: 4 })),
  control_valve: vlv('Control valve', d => bow(d).line(60, 70, 60, 34, W).path('M36 34A24 24 0 0 1 84 34Z', lin(light(BLUE, 0.6), BLUE, 90), W)),
  solenoid_pid: vlv('Solenoid valve', d => bow(d).line(60, 70, 60, 36, W).rect(44, 8, 32, 28, light(YELLOW, 0.4), W).text(60, 22, 'S', 16, INK, { bold: true })),
  three_way_valve: vlv('Three-way valve', d => bow(d).poly([[38, 106], [60, 70], [82, 106]], lin('#ffffff', '#c2ced9', 90), W)),
  relief_pid: vlv('Safety valve', d => d.poly([[36, 104], [60, 66], [84, 104]], lin('#ffffff', '#c2ced9', 90), W).poly([[98, 44], [60, 66], [98, 88]], lin('#ffffff', '#c2ced9', 90), W).lines([[60, 66], [60, 54], [50, 48], [70, 40], [50, 32], [70, 24], [60, 18], [60, 8]], W)),
}
const tagc = (label: string, t: string, line = true) => sym(label, 90, 90, d => { d.circ(45, 45, 36, lin('#ffffff', '#dce7f1', 90), W); if (line) d.line(9, 45, 81, 45, { w: 1.8 }); d.text(45, line ? 29 : 45, t, 20, INK, { bold: true }); if (line) d.text(45, 61, '101', 15) }, 'instrument P&ID')
export const INSTRUMENTS: Table = {
  instrument: tagc('Temperature controller', 'TIC'), pressure_ind: tagc('Pressure indicator', 'PI', false), level_ind: tagc('Level transmitter', 'LT', false), flow_ctrl: tagc('Flow controller', 'FIC'),
  flow_meter: sym('Flow meter', 140, 90, d => d.line(4, 45, 34, 45, W).line(106, 45, 136, 45, W).circ(70, 45, 36, lin('#ffffff', '#dce7f1', 90), W).arrow(48, 45, 94, 45, BLUE, 3)),
  gauge: sym('Gauge', 90, 110, d => { d.line(45, 80, 45, 106, W).circ(45, 45, 36, lin('#ffffff', '#dce7f1', 90), W); for (let i = 0; i < 7; i++) { const a = (160 + i * 36.6) * Math.PI / 180; d.line(45 + 31 * Math.cos(a), 45 + 31 * Math.sin(a), 45 + 25 * Math.cos(a), 45 + 25 * Math.sin(a), { w: 1.6 }) } d.line(45, 45, 63, 28, { w: 3, s: RED }).circ(45, 45, 4, INK) }),
}

const A = (c: string, a = 90) => lin(light(c, 0.35), dark(c, 0.08), a)
const arrowSym = (label: string, w: number, h: number, c: string, d0: string, a = 90) => sym(label, w, h, d => { d.path(d0, A(c, a), { s: dark(c, 0.3), w: 1.8 }) })
export const BLOCK_ARROWS: Table = {
  arrow_right: arrowSym('Arrow right', 170, 90, BLUE, 'M6 28H108V6L164 45L108 84V62H6Z'), arrow_left: arrowSym('Arrow left', 170, 90, BLUE, 'M164 28H62V6L6 45L62 84V62H164Z'),
  arrow_up: arrowSym('Arrow up', 90, 170, BLUE, 'M28 164V62H6L45 6L84 62H62V164Z', 0), arrow_down: arrowSym('Arrow down', 90, 170, BLUE, 'M28 6V108H6L45 164L84 108H62V6Z', 0),
  double_arrow: arrowSym('Double arrow', 190, 90, GREEN, 'M6 45L58 6V28H132V6L184 45L132 84V62H58V84Z'), chevron_arrow: arrowSym('Chevron', 150, 90, ORANGE, 'M6 6H106L144 45L106 84H6L42 45Z'),
  pentagon_arrow: arrowSym('Step arrow', 170, 90, ORANGE, 'M6 6H126L164 45L126 84H6Z'), quad_arrow: arrowSym('Four-way arrow', 150, 150, PURPLE, 'M75 5L100 34H85V65H116V50L145 75L116 100V85H85V116H100L75 145L50 116H65V85H34V100L5 75L34 50V65H65V34H50Z'),
}
export const SPECIAL_ARROWS: Table = {
  curved_arrow: arrowSym('Curved arrow', 180, 120, PURPLE, 'M8 112C10 40 70 6 130 34L140 12L172 66L112 80L121 58C78 38 38 58 34 112Z', 40),
  bent_arrow: arrowSym('Bent arrow', 150, 140, RED, 'M10 134V64Q10 28 46 28H96V6L144 44L96 82V60H52Q42 60 42 70V134Z'),
  u_arrow: arrowSym('U-turn arrow', 150, 140, RED, 'M10 134V62A45 48 0 0 1 116 62V84H142L100 134L58 84H84V62A15 20 0 0 0 42 62V134Z'),
  circular_arrow: sym('Cycle', 160, 160, d => { [BLUE, GREEN, ORANGE].forEach((c, i) => d.at(80, 80, i * 120, () => d.path('M-52 -30A60 60 0 0 1 30 -52L38 -66L58 -24L12 -20L20 -35A40 40 0 0 0 -35 -20Z', A(c, 40), { s: dark(c, 0.3), w: 1.6 }))) }, 'circular recycle'),
  swoosh: arrowSym('Swoosh arrow', 190, 120, BLUE, 'M6 112C60 104 116 78 142 36L122 30L176 6L184 64L166 50C134 92 70 116 6 112Z', 20),
  equilibrium: sym('Equilibrium arrows', 170, 50, d => { d.path('M6 20H160L138 6', null, { w: 3 }).path('M164 32H10L32 46', null, { w: 3 }) }, 'reversible reaction'),
  reaction_arrow: sym('Reaction arrow', 190, 70, d => { d.arrow(6, 40, 184, 40, INK, 3, 16).text(92, 20, 'cat., Δ', 16) }),
}
export const CALLOUTS: Table = {
  callout_rect: arrowSym('Callout', 180, 120, YELLOW, 'M14 6H166Q174 6 174 14V74Q174 82 166 82H78L44 114L52 82H14Q6 82 6 74V14Q6 6 14 6Z'),
  callout_round: arrowSym('Speech bubble', 180, 130, BLUE, 'M90 6C140 6 174 26 174 52S140 98 90 98C82 98 76 97 68 96L34 122L42 90C18 82 6 68 6 52C6 26 40 6 90 6Z'),
  thought: sym('Thought bubble', 180, 140, d => { const c = { s: '#5f86b5', w: 2.2 }, f = lin('#ffffff', '#c9dcf0', 90); d.path('M46 94C10 94 4 58 34 52C30 18 76 6 94 28C122 4 162 24 152 54C182 60 176 96 142 94C128 108 104 106 94 96C78 108 56 106 46 94Z', f, c).ell(48, 116, 11, 8, f, c).ell(28, 130, 6, 4.5, f, c) }),
  banner: sym('Banner', 240, 80, d => { d.poly([[6, 24], [60, 24], [60, 72], [6, 72], [22, 48]], A(dark(RED, 0.15))).poly([[234, 24], [180, 24], [180, 72], [234, 72], [218, 48]], A(dark(RED, 0.15))).poly([[36, 62], [60, 62], [60, 72]], dark(RED, 0.5)).poly([[204, 62], [180, 62], [180, 72]], dark(RED, 0.5)).rect(36, 8, 168, 54, A(RED)) }),
  burst: sym('Burst', 150, 150, d => { d.poly(Array.from({ length: 32 }, (_, i) => { const a = i * Math.PI / 16, r = i % 2 ? 50 : 69; return [75 + r * Math.cos(a), 75 + r * Math.sin(a)] }), A(YELLOW), { s: dark(YELLOW, 0.3), w: 1.8 }) }),
  number_badge: sym('Number badge', 70, 70, d => { d.circ(35, 35, 28, ball(dark(BLUE, 0.15), light(BLUE, 0.4))).text(35, 35, '1', 28, '#ffffff', { bold: true }) }),
  check: arrowSym('Tick', 120, 110, GREEN, 'M8 58L26 40L48 62L96 8L114 26L48 100Z'), crossmark: arrowSym('Cross', 110, 110, RED, 'M22 6L55 38L88 6L104 22L72 55L104 88L88 104L55 72L22 104L6 88L38 55L6 22Z'),
  warning: sym('Warning', 140, 130, d => { d.path('M62 12Q70 0 78 12L132 108Q138 122 124 122H16Q2 122 8 108Z', A(YELLOW), { w: 3 }).path('M64 44H76L73 84H67Z', INK).circ(70, 100, 6, INK) }, 'hazard'),
  bracket: sym('Scale bar', 160, 40, d => { d.rect(8, 6, 144, 9, INK).text(80, 28, '100 nm', 16) }),
}
export const LINE_CONNECTORS: Table = {
  connector_curve: sym('Curved connector', 160, 110, d => { d.path('M6 102C90 102 70 16 140 16', null, { w: 2.8 }).poly([[154, 16], [138, 8], [138, 24]], INK, { s: null }) }),
  connector_elbow: sym('Elbow connector', 150, 110, d => { d.lines([[6, 16], [120, 16], [120, 92]], { w: 2.8 }).poly([[120, 106], [112, 90], [128, 90]], INK, { s: null }) }),
  connector_zigzag: sym('Z connector', 170, 110, d => { d.lines([[6, 16], [80, 16], [80, 92], [150, 92]], { w: 2.8 }).poly([[164, 92], [148, 84], [148, 100]], INK, { s: null }) }),
  connector_u: sym('U connector', 130, 110, d => { d.lines([[14, 6], [14, 98], [112, 98], [112, 22]], { w: 2.8 }).poly([[112, 6], [104, 22], [120, 22]], INK, { s: null }) }),
}

const axes = (d: Draw, w: number, h: number) => d.arrow(26, h - 24, w - 6, h - 24, INK, 2.4, 11).arrow(26, h - 24, 26, 6, INK, 2.4, 11)
const glyph = (t: string, label: string, c = INK) => sym(label, 80, 90, d => { d.text(40, 45, t, 66, c, { family: 'Times New Roman' }) }, 'symbol greek')
export const GRAPHS: Table = {
  axes_2d: sym('x–y axes', 210, 170, d => { axes(d, 210, 170); d.text(198, 160, 'x', 18, INK, { italic: true }).text(12, 14, 'y', 18, INK, { italic: true }) }),
  axes_3d: sym('x–y–z axes', 190, 180, d => { d.arrow(76, 108, 180, 126, RED, 3, 12).arrow(76, 108, 20, 158, GREEN, 3, 12).arrow(76, 108, 76, 10, BLUE, 3, 12).circ(76, 108, 4, INK).text(180, 142, 'x', 18, RED, { italic: true }).text(12, 166, 'y', 18, GREEN, { italic: true }).text(92, 14, 'z', 18, BLUE, { italic: true }) }),
  number_line: sym('Number line', 260, 50, d => { d.arrow(130, 16, 6, 16, INK, 2.2, 10).arrow(130, 16, 254, 16, INK, 2.2, 10); for (let i = -4; i <= 4; i++) d.line(130 + i * 25, 10, 130 + i * 25, 22, W).text(130 + i * 25, 36, String(i).replace('-', '−'), 13) }),
  grid_graph: sym('Grid graph', 200, 180, d => { for (let i = 1; i < 8; i++) d.line(26 + i * 20, 14, 26 + i * 20, 156, { w: 0.9, s: '#b9c6d3' }).line(26, 156 - i * 18, 180, 156 - i * 18, { w: 0.9, s: '#b9c6d3' }); axes(d, 200, 180) }),
  curve: sym('Sine curve', 210, 150, d => { d.arrow(8, 75, 204, 75, INK, 2, 10).arrow(26, 144, 26, 6, INK, 2, 10).path('M26 75C44 6 62 6 80 75S116 144 134 75S170 6 188 75', null, { w: 3.4, s: BLUE }) }),
  exponential: sym('Exponential decay', 210, 150, d => { axes(d, 210, 150); d.path('M28 18C48 92 90 116 190 121', null, { w: 3.4, s: RED }) }),
  gaussian: sym('Gaussian peak', 210, 150, d => { axes(d, 210, 150); const p = Array.from({ length: 61 }, (_, i) => [34 + i * 2.6, 124 - 96 * Math.exp(-(((i - 30) / 9) ** 2) / 2)].map(v => +v.toFixed(1))); d.poly([...p, [190, 125], [34, 125]], lin(alpha(BLUE, 0.45), alpha(BLUE, 0.12), 90), { s: null }).lines(p, { w: 3, s: BLUE }) }, 'spectrum normal'),
  bar_chart: sym('Bar chart', 200, 160, d => { axes(d, 200, 160); [48, 80, 62, 104].forEach((h, i) => d.rect(40 + i * 35, 135 - h, 25, h, A([BLUE, ORANGE, GREEN, PURPLE][i], 0))) }),
  scatter: sym('Scatter & fit', 210, 160, d => { axes(d, 210, 160); d.line(34, 122, 186, 30, { w: 2.4, s: RED }); for (const [x, y] of [[44, 122], [62, 100], [82, 98], [98, 76], [120, 76], [138, 54], [160, 52], [176, 30]]) d.circ(x, y, 5, ball(dark(BLUE), light(BLUE, 0.6)), { w: 1 }) }),
}
export const GEOMETRY: Table = {
  vector: sym('Vector', 160, 80, d => { d.arrow(8, 68, 148, 14, RED, 3.4, 16).text(66, 26, 'v', 22, RED, { italic: true, bold: true }) }),
  angle_arc: sym('Angle', 150, 110, d => { d.path('M12 98L62 98A50 50 0 0 0 48 62Z', alpha(ORANGE, 0.35), { s: null }).line(12, 98, 142, 98, W).line(12, 98, 112, 8, W).path('M62 98A50 50 0 0 0 49 64.6', null, { w: 2.2, s: ORANGE }).text(82, 76, 'θ', 20, INK, { italic: true }) }),
  right_angle: sym('Right angle', 110, 110, d => { d.lines([[12, 8], [12, 98], [102, 98]], W).lines([[12, 76], [34, 76], [34, 98]], { w: 2, s: ORANGE }) }),
  triangle_right: sym('Pythagoras triangle', 170, 130, d => { d.poly([[18, 108], [150, 108], [150, 14]], lin(light(BLUE, 0.8), light(BLUE, 0.5), 60), W).rect(134, 92, 16, 16, null, { w: 1.8 }).text(84, 121, 'a', 17, INK, { italic: true }).text(162, 62, 'b', 17, INK, { italic: true }).text(74, 50, 'c', 17, INK, { italic: true }) }),
  brace: sym('Brace', 180, 40, d => { d.path('M6 34C6 14 22 20 60 20C80 20 90 18 90 5C90 18 100 20 120 20C158 20 174 14 174 34', null, W) }),
  matrix: sym('Matrix', 130, 110, d => { d.path('M24 6H8V104H24M106 6H122V104H106', null, W); ['a', 'b', 'c', 'd'].forEach((t, i) => d.text(42 + (i % 2) * 46, 32 + (i >> 1) * 46, t, 24, INK, { italic: true, family: 'Times New Roman' })) }),
}
export const GLYPHS: Table = { sum: glyph('∑', 'Sum'), integral: glyph('∫', 'Integral'), pi: glyph('π', 'Pi'), infinity: glyph('∞', 'Infinity'), delta: glyph('Δ', 'Delta'), theta: glyph('θ', 'Theta'), lambda: glyph('λ', 'Lambda'), omega: glyph('Ω', 'Omega'), mu: glyph('μ', 'Micro'), partial: glyph('∂', 'Partial'), nabla: glyph('∇', 'Nabla'), sqrt: glyph('√', 'Root'), hbar: glyph('ℏ', 'h-bar'), angstrom: glyph('Å', 'Ångström') }
