// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// Rooms and laboratories from above. Sizes are centimetres, so everything
// placed on one plan is to scale.
import { alpha, ball, BLACK, BLUE, DARKSTEEL, Draw, GREEN, INK, light, lin, STEEL, sym, WHITE, WOOD, type Fill, type Table } from './kit.ts'
const T = { w: 1.3 }, WALL = '#4a5562'
const wood = (a = 0): Fill => lin('#e9cfa8', '#cfa777', a), cloth = (c: string, a = 60): Fill => lin(light(c, 0.6), light(c, 0.25), a), porcelain = lin('#ffffff', '#dbe3ea', 60)
const chair = (d: Draw, x: number, y: number, a: number, c = BLUE) => d.at(x, y, a, () => d.rect(-20, -18, 40, 38, cloth(c), T, 8).path('M-22 -4V-14Q-22 -24 -12 -24H12Q22 -24 22 -14V-4H16V-12Q16 -17 11 -17H-11Q-16 -17 -16 -12V-4Z', cloth(c, 90), T))
const sofa = (d: Draw, w: number, n: number, c: string) => { d.rect(4, 4, w, 86, cloth(c), T, 12).rect(4, 4, w, 22, cloth(c, 90), T, 9).rect(4, 4, 20, 86, cloth(c, 90), T, 9).rect(w - 16, 4, 20, 86, cloth(c, 90), T, 9); const s = (w - 40) / n; for (let i = 0; i < n; i++) d.rect(24 + i * s, 28, s, 58, cloth(c), T, 7) }
const bed = (d: Draw, w: number, two: boolean) => { d.rect(4, 4, w, 206, wood(), T, 4).rect(9, 16, w - 10, 190, '#ffffff', T, 6); for (let i = 0; i < (two ? 2 : 1); i++) d.rect(16 + i * (w / 2 - 3), 24, (two ? w / 2 : w) - 26, 34, lin('#ffffff', '#e2e8ee', 90), T, 8); d.path(`M9 84H${w - 1}V200Q${w - 1} 206 ${w - 7} 206H15Q9 206 9 200Z`, cloth('#7fa3c7'), T).path(`M9 84H${w - 1}L${w - 40} 112H9Z`, '#ffffff', T) }
const bench = (d: Draw, w: number, h: number) => d.rect(4, 4, w, h, lin('#f2f5f7', '#c9d3dc', 90), T, 2).rect(4, h - 4, w, 8, '#aebac5', T)

export const WALLS: Table = {
  wall: sym('Wall', 208, 18, d => { d.rect(4, 4, 200, 10, WALL, T) }),
  door: sym('Door', 98, 108, d => { d.rect(4, 94, 8, 10, WALL, T).rect(86, 94, 8, 10, WALL, T).path('M12 20A78 78 0 0 1 86 98', null, { w: 1, dash: 'dash' }).rect(12, 20, 5, 78, wood(), T) }),
  double_door: sym('Double door', 178, 108, d => { d.rect(4, 94, 8, 10, WALL, T).rect(166, 94, 8, 10, WALL, T).path('M12 20A78 78 0 0 1 89 98A78 78 0 0 1 166 20', null, { w: 1, dash: 'dash' }).rect(12, 20, 5, 78, wood(), T).rect(161, 20, 5, 78, wood(), T) }),
  sliding_door: sym('Sliding door', 178, 24, d => { d.rect(4, 6, 90, 5, alpha('#a9d3ea', 0.9), T).rect(82, 13, 90, 5, alpha('#a9d3ea', 0.9), T) }),
  window: sym('Window', 128, 20, d => { d.rect(4, 4, 120, 12, '#ffffff', T).rect(4, 8, 120, 4, '#a9d3ea', T) }),
  opening: sym('Opening', 108, 18, d => { d.rect(4, 4, 6, 10, WALL, T).rect(98, 4, 6, 10, WALL, T).line(10, 9, 98, 9, { w: 1, dash: 'dash' }) }),
  stairs: sym('Stairs', 108, 268, d => { for (let i = 0; i < 10; i++) d.rect(4, 4 + i * 26, 100, 26, lin('#f5f7f9', '#d5dde4', 90), T); d.arrow(54, 256, 54, 16, INK, 2, 11) }),
  column: sym('Column', 48, 48, d => { d.rect(4, 4, 40, 40, WALL, T) }),
}
export const LAB: Table = {
  lab_bench: sym('Lab bench', 188, 88, d => { bench(d, 180, 76) }, 'worktop'),
  island_bench: sym('Island bench', 308, 168, d => { d.rect(4, 4, 300, 160, lin('#f2f5f7', '#c9d3dc', 90), T, 3).rect(4, 74, 300, 20, '#aebac5', T); for (let i = 0; i < 6; i++) d.circ(30 + i * 50, 84, 4, BLUE, T) }),
  sink_bench: sym('Bench with sink', 128, 88, d => { bench(d, 120, 76); d.rect(34, 16, 60, 46, lin('#dfe6ec', '#aebac5', 60), T, 6).circ(64, 40, 4, DARKSTEEL, T).rect(61, 8, 6, 20, STEEL, T, 3) }),
  fume_cupboard: sym('Fume cupboard', 158, 98, d => { d.rect(4, 4, 150, 90, lin('#d7dfe6', '#a5b2be', 90), T, 2).rect(14, 14, 130, 64, '#f3f6f8', T).rect(14, 78, 130, 6, alpha('#a9d3ea', 0.9), T).text(79, 46, 'FC', 26, DARKSTEEL, { bold: true }) }, 'hood'),
  gas_cylinders: sym('Gas cylinders', 88, 38, d => { ['#d2504a', '#4fa66a', '#4a86cf'].forEach((c, i) => d.circ(18 + i * 26, 19, 12, ball(c, light(c, 0.7)), T)) }),
  xps_system: sym('UHV instrument', 228, 168, d => { d.rect(4, 100, 90, 60, lin('#f2f5f7', '#c9d3dc', 90), T, 4).circ(140, 84, 46, ball(DARKSTEEL, '#f4f7fa'), T).circ(140, 84, 24, ball('#7e8c9a', '#dfe7ee'), T); for (const [x, y, w, h] of [[128, 8, 24, 32], [184, 74, 38, 20], [60, 74, 36, 20], [128, 128, 24, 32]]) d.rect(x, y, w, h, STEEL, T, 3) }, 'XPS'),
  optical_bench: sym('Optical table', 248, 128, d => { d.rect(4, 4, 240, 120, lin('#dfe5ea', '#b4c0cb', 60), T, 3); for (let i = 0; i < 15; i++) for (let j = 0; j < 7; j++) d.circ(20 + i * 15, 19 + j * 15, 1.3, DARKSTEEL, { s: null }) }),
  safety_shower: sym('Safety shower', 98, 98, d => { d.circ(49, 49, 44, alpha(GREEN, 0.3), { w: 1.4, s: GREEN }).circ(49, 49, 20, GREEN, T).path('M49 40V58M40 49H58', null, { s: '#ffffff', w: 4 }) }),
  lab_stool: sym('Lab stool', 48, 48, d => { d.circ(24, 24, 19, ball(BLACK, '#8a96a3'), T) }),
  freezer: sym('−80 °C freezer', 98, 98, d => { d.rect(4, 4, 90, 90, porcelain, T, 4).rect(4, 84, 90, 8, '#aebac5', T).path('M49 24V64M32 34L66 54M66 34L32 54', null, { s: BLUE, w: 4 }) }),
}
export const HOME: Table = {
  desk: sym('Desk', 148, 118, d => { d.rect(4, 4, 140, 70, wood(), T, 3).rect(50, 10, 48, 7, BLACK, T, 2).rect(52, 30, 44, 15, '#dfe5ea', T, 2).rect(104, 32, 8, 12, WHITE, T, 4); chair(d, 74, 90, 180, BLACK) }),
  office_chair: sym('Office chair', 58, 58, d => { chair(d, 29, 32, 0, BLACK) }), chair: sym('Chair', 58, 58, d => { chair(d, 29, 32, 0) }),
  dining_table: sym('Dining table', 208, 188, d => { for (const x of [58, 150]) { chair(d, x, 34, 0); chair(d, x, 154, 180) } d.rect(14, 48, 180, 92, wood(), T, 6) }),
  meeting_table: sym('Meeting table', 308, 208, d => { for (const x of [64, 124, 184, 244]) { chair(d, x, 34, 0, BLACK); chair(d, x, 174, 180, BLACK) } d.rect(24, 46, 260, 116, wood(), T, 50) }),
  round_table: sym('Round table', 188, 188, d => { for (let i = 0; i < 4; i++) d.at(94, 94, i * 90, () => chair(d, 0, -62, 0)); d.circ(94, 94, 52, wood(), T) }),
  sofa: sym('Sofa', 228, 98, d => sofa(d, 220, 3, '#6f8fb0')), loveseat: sym('Two-seat sofa', 168, 98, d => sofa(d, 160, 2, '#6f8fb0')), armchair: sym('Armchair', 98, 98, d => sofa(d, 90, 1, '#c08a5a')),
  coffee_table: sym('Coffee table', 118, 68, d => { d.rect(4, 4, 110, 60, wood(), T, 6).rect(12, 12, 94, 44, alpha('#dff0fa', 0.7), T, 4) }),
  tv_unit: sym('TV unit', 168, 48, d => { d.rect(4, 6, 160, 38, wood(), T, 2).rect(24, 16, 120, 7, BLACK, T, 2) }),
  bookshelf: sym('Bookshelf', 128, 38, d => { d.rect(4, 4, 120, 30, wood(), T); for (let i = 0; i < 18; i++) d.rect(9 + i * 6.1, 8, 5.6, 16 + (i * 7) % 6, ['#c0564e', '#4f7fb5', '#e0b04a', '#5f9a6c'][i % 4], { w: 0.7 }) }),
  single_bed: sym('Single bed', 108, 214, d => bed(d, 100, false)), double_bed: sym('Double bed', 168, 214, d => bed(d, 160, true)),
  wardrobe: sym('Wardrobe', 168, 68, d => { d.rect(4, 4, 160, 60, wood(), T, 2).line(10, 34, 158, 34, { w: 2.4, s: STEEL }); for (let i = 0; i < 14; i++) d.line(18 + i * 10, 16, 21 + i * 10, 52, { w: 3, s: ['#7f97b0', '#b0796a', '#d8c08a'][i % 3] }) }),
  nightstand: sym('Bedside table', 54, 54, d => { d.rect(4, 4, 46, 46, wood(), T, 3).circ(27, 27, 14, ball('#e8c56a', '#fff7dc'), T) }),
  chest_of_drawers: sym('Chest of drawers', 118, 54, d => { d.rect(4, 4, 110, 42, wood(), T, 2).rect(4, 42, 110, 6, WOOD, T).circ(36, 48, 2.5, BLACK, T).circ(82, 48, 2.5, BLACK, T) }),
  plant: sym('Potted plant', 78, 78, d => { d.circ(39, 39, 18, lin('#c98a5f', '#955a35'), T); for (let i = 0; i < 9; i++) d.at(39, 39, i * 40, () => d.path('M0 0C-12 -12 -9 -30 0 -35C9 -30 12 -12 0 0Z', lin('#a9dd8f', '#3f8a3c'), { w: 1 })) }),
  rug: sym('Rug', 208, 138, d => { d.rect(10, 4, 188, 130, cloth('#b56a5a'), T).rect(20, 14, 168, 110, null, { s: '#ffffff', w: 3 }).poly([[104, 28], [160, 69], [104, 110], [48, 69]], alpha('#ffffff', 0.4), T); for (let i = 0; i < 16; i++) d.line(4, 8 + i * 8, 10, 8 + i * 8, T).line(198, 8 + i * 8, 204, 8 + i * 8, T) }),
}
export const KITCHEN_BATH: Table = {
  kitchen_counter: sym('Counter', 128, 68, d => { d.rect(4, 4, 120, 60, lin('#eceff1', '#c5ced5', 90), T, 2) }),
  kitchen_sink: sym('Kitchen sink', 128, 68, d => { d.rect(4, 4, 120, 60, lin('#eceff1', '#c5ced5', 90), T, 2); for (const x of [14, 66]) d.rect(x, 18, 46, 38, lin('#dfe6ec', '#aebac5', 60), T, 6).circ(x + 23, 37, 4, DARKSTEEL, T); d.rect(61, 8, 6, 24, STEEL, T, 3) }),
  stove: sym('Hob', 68, 68, d => { d.rect(4, 4, 60, 60, lin('#4a5562', '#242c35', 60), T, 4); for (const [x, y, r] of [[20, 20, 9], [48, 20, 11], [20, 46, 11], [48, 46, 9]]) d.circ(x, y, r, null, { s: '#d98a6a', w: 2 }).circ(x, y, r * 0.45, null, { s: '#d98a6a', w: 1.4 }) }, 'cooker'),
  fridge: sym('Fridge', 78, 74, d => { d.rect(4, 4, 70, 62, porcelain, T, 4).rect(4, 58, 70, 8, '#aebac5', T).text(39, 32, 'FR', 20, DARKSTEEL) }),
  dishwasher: sym('Dishwasher', 68, 68, d => { d.rect(4, 4, 60, 60, porcelain, T, 3).circ(34, 34, 21, null, { w: 1.4 }).circ(34, 34, 12, null, { w: 1.4 }).rect(12, 58, 44, 4, STEEL, T, 2) }),
  kitchen_island: sym('Kitchen island', 188, 138, d => { for (const x of [44, 94, 144]) d.circ(x, 116, 16, cloth('#c08a5a'), T); d.rect(4, 4, 180, 92, lin('#eceff1', '#c5ced5', 90), T, 4) }),
  toilet: sym('Toilet', 48, 78, d => { d.rect(4, 4, 40, 18, porcelain, T, 4).path('M9 24H39Q44 40 40 54Q34 74 24 74Q14 74 8 54Q4 40 9 24Z', porcelain, T).path('M14 32H34Q37 42 34 52Q30 65 24 65Q18 65 14 52Q11 42 14 32Z', '#cfe5f2', T) }),
  bathroom_sink: sym('Washbasin', 68, 54, d => { d.rect(4, 4, 60, 46, porcelain, T, 8).ell(34, 30, 22, 14, '#d6e8f2', T).circ(34, 30, 3, DARKSTEEL, T).rect(31, 6, 6, 16, STEEL, T, 3) }),
  bathtub: sym('Bathtub', 178, 84, d => { d.rect(4, 4, 170, 76, porcelain, T, 8).rect(14, 13, 150, 58, lin('#e3f1f9', '#bcd9ea'), T, 26).circ(148, 42, 4, DARKSTEEL, T).rect(160, 38, 12, 8, STEEL, T, 3) }),
  shower: sym('Shower', 98, 98, d => { d.rect(4, 4, 90, 90, lin('#eef6fa', '#c9dfeb', 60), T, 4).line(4, 4, 94, 94, { w: 0.8, op: 0.5 }).line(94, 4, 4, 94, { w: 0.8, op: 0.5 }).circ(49, 49, 6, DARKSTEEL, T).circ(20, 20, 10, STEEL, T) }),
  washing_machine: sym('Washing machine', 68, 68, d => { d.rect(4, 4, 60, 60, porcelain, T, 4).circ(34, 37, 19, STEEL, T).circ(34, 37, 13, ball('#4e7ea0', '#d6ecf8'), T).rect(8, 8, 52, 7, '#dbe2e9', T, 2) }),
}
