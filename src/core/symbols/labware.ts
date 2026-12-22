// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// Laboratory glassware and apparatus, side on and slightly from above.
import {
  ball, BLACK, BLUE, BRASS, COPPER, dark, DARKSTEEL, Draw, GREEN, INK, light, lin, mix, ORANGE, PURPLE, RED, RUBBER, STEEL, sym, turn,
  WATER, WHITE, WOOD, YELLOW, alpha, type Profile, type Table,
} from './kit.ts'

const beaker = (d: Draw, cx: number, y: number, r: number, h: number, level?: number, liquid?: string) => {
  d.lathe(cx, [[r + 5, y], [r, y + 7], [r, y + h - 10], ...turn(r - 10, y + h - 10, 10, 10, 0, 75, 6)], { level, liquid })
  d.path(`M${cx - r - 4} ${y - 1}q-10 -6 -13 -2q4 6 14 10`, alpha('#dcebf4', 0.8), { w: 1.4 })
}
const cone = (d: Draw, cx: number, y: number, neck: number, r: number, h: number, level?: number, liquid?: string) =>
  d.lathe(cx, [[neck + 4, y], [neck, y + 6], [neck, y + h * 0.26], [r - 3, y + h - 14], ...turn(r - 10, y + h - 9, 10, 9, -20, 75, 6)], { level, liquid })
const round = (y: number, neck: number, nh: number, R: number): Profile => {
  const a = Math.asin(neck / R) * 180 / Math.PI
  return [[neck + 4, y], [neck, y + 6], [neck, y + nh], ...turn(0, y + nh + R * Math.cos(a * Math.PI / 180), R, R, -90 + a, 90, 26)]
    .map(([r, v]) => [r, v]) as Profile
}
const tap = (d: Draw, x: number, y: number, c = BLUE) => {
  d.rect(x - 9, y - 6, 18, 12, lin('#eef6fb', '#bcd2e0', 90), {}, 4)
  d.rect(x + 8, y - 3, 12, 6, lin(light(c), c, 90), {}, 2)
  d.rect(x + 19, y - 11, 6, 22, lin(light(c), dark(c, 0.15)), {}, 3)
}
const flame = (d: Draw, x: number, y: number, k = 1) => {
  d.path(`M${x} ${y - 78 * k}C${x + 26 * k} ${y - 40 * k} ${x + 15 * k} ${y - 5 * k} ${x} ${y}C${x - 15 * k} ${y - 5 * k} ${x - 26 * k} ${y - 40 * k} ${x} ${y - 78 * k}Z`, lin(alpha('#7fb8ff', 0.55), alpha('#3f6df0', 0.85), 90), { s: null })
  d.path(`M${x} ${y - 44 * k}C${x + 12 * k} ${y - 22 * k} ${x + 8 * k} ${y - 3 * k} ${x} ${y}C${x - 8 * k} ${y - 3 * k} ${x - 12 * k} ${y - 22 * k} ${x} ${y - 44 * k}Z`, lin('#e6f6ff', '#8fd0ff', 90), { s: null })
}
const stand = (d: Draw, x: number, h: number, base = 110) => {
  d.block(x - 24, h - 16, base, 13, 12, DARKSTEEL)
  d.cyl(x - 4, 8, 8, h - 32, STEEL, { e: 2 })
}

export const GLASSWARE: Table = {
  beaker: sym('Beaker', 150, 170, d => { beaker(d, 80, 16, 58, 140, 80); d.marks(132, 70, 130, 6, 18, 2) }),
  beaker_empty: sym('Beaker (empty)', 150, 170, d => { beaker(d, 80, 16, 58, 140); d.marks(132, 50, 130, 8, 18, 2) }),
  erlenmeyer: sym('Erlenmeyer flask', 150, 190, d => { cone(d, 75, 12, 20, 68, 166, 118, '#f0a94a'); d.marks(108, 118, 156, 3, 14, 1) }, 'conical'),
  filter_flask: sym('Büchner flask & funnel', 160, 240, d => {
    cone(d, 76, 88, 20, 68, 140, 192, '#d8c48c')
    d.path('M95 104L128 96L130 106L97 118Z', lin('#eef6fb', '#b9cfdd', 90))
    d.rect(60, 74, 32, 18, lin(light(RUBBER, 0.3), dark(RUBBER)), {}, 3)
    d.lathe(76, [[46, 14], [46, 50], [9, 62], [7, 84]], { glass: '#eef1f4', tilt: 0.16 })
    d.ell(76, 48, 43, 6, '#fbfaf2', { w: 1 })
  }, 'vacuum filtration'),
  round_flask: sym('Round-bottom flask', 140, 200, d => { d.lathe(70, round(12, 15, 64, 60), { level: 136 }) }),
  three_neck: sym('Three-neck flask', 190, 200, d => {
    d.at(42, 58, -28, () => d.lathe(0, [[14, -44], [11, -38], [11, 34]], {}))
    d.at(148, 58, 28, () => d.lathe(0, [[14, -44], [11, -38], [11, 34]], {}))
    d.lathe(95, round(10, 15, 54, 66), { level: 138, liquid: PURPLE })
  }),
  flat_flask: sym('Florence flask', 140, 190, d => {
    const R = 60, p = round(12, 15, 58, R).filter(([, y]) => y < 176)
    d.lathe(70, p, { level: 118, liquid: GREEN })
  }, 'flat bottom'),
  volumetric: sym('Volumetric flask', 120, 230, d => {
    d.lathe(60, [[13, 24], [9, 30], [9, 118], ...turn(8, 172, 44, 44, -88, 60, 22), [42, 216]], { level: 82, liquid: '#5aa9e6' })
    d.line(50, 82, 70, 82, { s: RED, w: 1.8 })
    d.rect(51, 8, 18, 17, lin(light(BLUE), dark(BLUE, 0.2)), {}, 3)
  }),
  test_tube: sym('Test tube', 56, 200, d => { d.lathe(28, [[21, 12], [16, 18], [16, 164], ...turn(0, 164, 16, 18, 0, 90, 10)], { level: 88, liquid: RED }) }),
  tube_rack: sym('Test-tube rack', 260, 170, d => {
    d.block(14, 146, 220, 14, 16, WOOD)
    ;[RED, ORANGE, YELLOW, GREEN, BLUE, PURPLE].forEach((c, i) => d.lathe(42 + i * 34, [[13, 12], [10, 17], [10, 128], ...turn(0, 128, 10, 12, 0, 90, 8)], { level: 60 + (i * 23) % 40, liquid: c }))
    d.block(14, 62, 220, 12, 16, WOOD)
    d.rect(14, 62, 12, 86, lin(light(WOOD, 0.2), dark(WOOD, 0.2))).rect(222, 62, 12, 86, lin(light(WOOD, 0.2), dark(WOOD, 0.2)))
  }),
  graduated_cylinder: sym('Graduated cylinder', 100, 240, d => {
    d.cyl(18, 214, 64, 10, '#8fb6d6', { e: 8 })
    d.lathe(50, [[25, 12], [20, 20], [20, 210]], { level: 92 }); d.marks(68, 50, 196, 15, 16, 5)
  }, 'measuring'),
  burette: sym('Burette', 60, 280, d => {
    d.lathe(26, [[12, 10], [9, 14], [9, 212], [4, 224], [4, 236]], { level: 60, liquid: '#5aa9e6' }); d.marks(34, 40, 200, 20, 10, 5)
    d.lathe(26, [[3.5, 246], [3.5, 256], [1.4, 274]], { rim: false, level: 247, wall: 0.8, liquid: '#5aa9e6' }); tap(d, 26, 240)
  }, 'titration'),
  pipette: sym('Volumetric pipette', 50, 270, d => {
    d.lathe(25, [[5, 8], [5, 92], ...turn(4, 122, 12, 30, -84, 84, 14), [5, 156], [5, 232], [1.5, 262]], { level: 70, wall: 1.2, liquid: PURPLE })
    d.line(20, 60, 30, 60, { s: RED, w: 1.6 })
  }),
  dropper: sym('Dropper', 54, 200, d => {
    d.lathe(27, [[8, 70], [8, 150], [2.5, 190]], { rim: false, level: 118, wall: 1.4 })
    d.path('M17 72V52C10 40 12 10 27 8C42 10 44 40 37 52V72Z', lin(light(RED, 0.4), dark(RED, 0.25)))
    d.path('M18 44C14 30 18 18 23 15', null, { s: '#ffffff', w: 3, op: 0.6 }).rect(14, 66, 26, 8, lin(light(RED, 0.2), dark(RED, 0.3)), {}, 3)
  }, 'pasteur'),
  funnel: sym('Funnel', 140, 170, d => { d.lathe(70, [[62, 18], [60, 24], [10, 92], [7, 158]], { tilt: 0.17 }) }),
  sep_funnel: sym('Separating funnel', 130, 270, d => {
    d.lathe(62, [[12, 26], [11, 44], ...turn(8, 98, 44, 46, -86, 20, 18), [12, 184], [6, 200], [5, 218]], { level: 124, liquid: YELLOW })
    d.lathe(62, [[33.5, 150], [12, 184], [6, 199]], { rim: false, level: 150.1, wall: 1.6, liquid: BLUE })
    d.lathe(62, [[5, 218], [4, 258]], { rim: false }); tap(d, 62, 210)
    d.path('M52 28L54 12H70L72 28Z', lin(light(BLUE), dark(BLUE, 0.2)))
  }, 'separatory extraction'),
  condenser: sym('Liebig condenser', 96, 270, d => {
    d.rect(64, 60, 24, 12, lin('#eef6fb', '#b9cfdd', 90), {}, 3).rect(8, 194, 24, 12, lin('#eef6fb', '#b9cfdd', 90), {}, 3)
    d.lathe(48, [[8, 26], [22, 42], [22, 224], [8, 240]], { rim: false, level: 44, liquid: '#a9d8f5' })
    d.lathe(48, [[13, 8], [8, 26], [8, 240], [6, 262]], {})
    d.arrow(2, 200, 9, 200, BLUE, 2, 7).arrow(88, 66, 95, 66, RED, 2, 7)
  }),
  distillation: sym('Distillation set-up', 400, 300, d => {
    stand(d, 38, 292, 130)
    d.lathe(96, round(52, 13, 62, 48), { level: 168, liquid: ORANGE })
    d.rect(38, 112, 48, 8, lin(light(STEEL), DARKSTEEL, 90), {}, 3)
    // still head and its side arm, the thermometer, the condenser
    d.path('M106 66L170 88L166 100L106 84Z', lin('#eef6fb', '#b9cfdd', 90))
    d.lathe(96, [[11, 28], [11, 84]], {})
    d.rect(93, 4, 6, 80, lin('#ffffff', '#cfdbe4'), { w: 1.2 }, 3).line(96, 30, 96, 80, { s: RED, w: 2 }).circ(96, 82, 4, RED, { w: 1 })
    d.at(160, 92, -66, () => { d.lathe(0, [[6, 6], [17, 20], [17, 150], [6, 164]], { rim: false, level: 21, liquid: '#a9d8f5' }); d.lathe(0, [[7, -4], [6, 178]], { rim: false }) })
    d.path('M318 156q14 6 14 22v10h-10v-8q0 -10 -8 -14Z', lin('#eef6fb', '#b9cfdd'))
    cone(d, 327, 186, 13, 40, 102, 262, '#cfeaf8')
    d.block(62, 246, 76, 30, 14, WHITE).knob(78, 262, 7).screen(94, 255, 34, 14, '78')
  }),
  soxhlet: sym('Reflux set-up', 170, 330, d => {
    stand(d, 34, 322, 120)
    d.rect(34, 176, 52, 8, lin(light(STEEL), DARKSTEEL, 90), {}, 3).rect(34, 70, 44, 8, lin(light(STEEL), DARKSTEEL, 90), {}, 3)
    d.lathe(98, [[7, 28], [18, 40], [18, 150], [7, 162]], { rim: false, level: 41, liquid: '#a9d8f5' })
    d.lathe(98, [[11, 8], [7, 22], [7, 186]], {})
    d.lathe(98, round(166, 12, 26, 44), { level: 234, liquid: GREEN })
    d.block(56, 284, 84, 28, 14, WHITE).knob(74, 298, 7)
  }, 'reflux condenser'),
  watch_glass: sym('Watch glass', 180, 60, d => { d.path('M8 22A82 16 0 0 1 172 22Q90 66 8 22Z', lin(alpha('#eef7fc', 0.8), alpha('#a8c6d8', 0.8), 90)).ell(90, 22, 82, 13, alpha('#dcecf6', 0.75)).path('M30 20Q80 8 128 14', null, { s: '#ffffff', w: 3, op: 0.8 }) }),
  petri_dish: sym('Petri dish', 200, 100, d => {
    d.cyl(18, 42, 164, 26, '#b7cfdd', { e: 26, shine: false }).ell(100, 44, 76, 22, lin('#f6d9a8', '#e9bd7c', 60), { w: 1 })
    for (const [x, y, r] of [[70, 38, 7], [96, 50, 9], [124, 36, 6], [140, 48, 5], [84, 54, 4], [110, 32, 4]]) d.ell(x, y, r, r * 0.55, ball('#7fae58', '#dff0bd'), { w: 0.9 })
    d.path('M30 34A80 24 0 0 1 90 18', null, { s: '#ffffff', w: 3, op: 0.8 })
  }, 'culture agar'),
  crucible: sym('Crucible', 110, 100, d => { d.lathe(55, [[44, 34], [40, 58], [24, 88]], { glass: '#f1ede6', tilt: 0.2 }).ell(55, 32, 47, 10, lin('#ffffff', '#d9d3c8')).path('M47 24q8 -14 16 0', null, { w: 4, s: '#c9c2b5' }) }),
  mortar: sym('Mortar & pestle', 150, 130, d => {
    d.ell(75, 48, 60, 14, '#d9d5cc'); d.at(92, 48, 32, () => d.rect(-7, -52, 14, 70, lin('#ffffff', '#c6c0b4'), {}, 7))
    d.path('M15 48C18 90 40 108 48 112H102C110 108 132 90 135 48A60 14 0 0 1 15 48Z', lin('#ffffff', '#bdb7aa')).path('M27 66Q32 88 48 102', null, { s: '#ffffff', w: 6, op: 0.8 }).ell(75, 112, 34, 6, '#cfc9bd')
  }),
  vial: sym('Vial', 70, 130, d => { d.lathe(35, [[14, 30], [14, 38], ...turn(15, 50, 12, 12, -90, 0, 6), [27, 116]], { level: 74, liquid: BLUE }).cyl(17, 12, 36, 22, '#3f4a57', { e: 5 }) }),
  reagent_bottle: sym('Reagent bottle', 110, 180, d => {
    d.lathe(55, [[17, 34], [17, 48], ...turn(19, 78, 28, 28, -90, 0, 8), [47, 162]], { level: 88, liquid: WATER }).cyl(34, 16, 42, 22, BLUE, { e: 6 })
    d.rect(24, 104, 62, 38, '#ffffff', { w: 1.2 }, 3).text(55, 123, 'H₂O', 17, INK, { bold: true })
  }),
  wash_bottle: sym('Wash bottle', 120, 200, d => {
    d.path('M52 40V24Q52 12 40 12H12L8 22', null, { s: INK, w: 7 }).path('M52 40V24Q52 12 40 12H12L8 22', null, { s: '#e9eef3', w: 4 })
    d.lathe(56, [[15, 54], [15, 62], ...turn(14, 92, 26, 28, -90, 0, 8), [40, 184]], { level: 104, glass: '#e6edf2' }).cyl(38, 38, 36, 20, RED, { e: 5 }).text(56, 142, 'DI', 20, '#ffffff', { bold: true })
  }),
  desiccator: sym('Desiccator', 180, 200, d => {
    d.lathe(90, [[74, 98], [66, 118], [66, 150], [46, 184]], { tilt: 0.16 }); d.ell(90, 122, 62, 10, lin('#f4f6f8', '#c5ccd4'), { w: 1.2 }); d.lathe(90, [[24, 114], [22, 104], [22, 122]], { level: 112, liquid: ORANGE })
    d.path('M16 94C18 52 48 30 78 28H102C132 30 162 52 164 94A74 12 0 0 1 16 94Z', lin(alpha('#ffffff', 0.55), alpha('#a9c4d4', 0.55))).path('M34 78Q40 52 66 42', null, { s: '#ffffff', w: 5, op: 0.8 }).ell(90, 24, 13, 9, ball('#9cbccd', '#ffffff'))
    d.path('M16 94A74 12 0 0 0 164 94V102A74 12 0 0 1 16 102Z', lin('#e4eff6', '#9fbccc'))
  }),
}

export const APPARATUS: Table = {
  bunsen: sym('Bunsen burner', 120, 230, d => {
    flame(d, 60, 98); d.path('M68 176H104Q112 176 112 184', null, { s: INK, w: 9 }).path('M68 176H104Q112 176 112 184', null, { s: ORANGE, w: 6 })
    d.stack(60, 210, [[84, 9, DARKSTEEL], [34, 12, DARKSTEEL], [16, 32, BRASS], [24, 20, BRASS], [16, 38, STEEL]]); d.ell(60, 148, 4, 5, INK, { s: null })
  }, 'gas flame'),
  hotplate: sym('Hotplate stirrer', 190, 130, d => {
    d.rect(30, 114, 20, 8, RUBBER, {}, 2).rect(140, 114, 20, 8, RUBBER, {}, 2)
    d.path('M22 44H168L182 108Q183 116 175 116H15Q7 116 8 108Z', lin('#ffffff', '#c3cbd5', 90)).cyl(38, 28, 114, 10, '#e6e9ec', { e: 13 })
    d.knob(40, 90, 13).knob(150, 90, 13, BLACK, -120).screen(66, 78, 58, 24, '80 °C')
  }, 'stirring magnetic heat'),
  hotplate_beaker: sym('Heated, stirred beaker', 190, 240, d => {
    d.at(0, 112, 0, () => APPARATUS.hotplate.draw(d)); beaker(d, 95, 30, 44, 114, 74, ORANGE); d.rect(80, 134, 30, 7, lin('#ffffff', '#c9d2db', 90), { w: 1.1 }, 3.5)
    d.path('M84 84Q95 106 106 84', null, { s: '#ffffff', w: 2, op: 0.7 })
  }),
  heating_mantle: sym('Heating mantle', 180, 120, d => { d.path('M20 34H160L170 98Q170 108 160 108H20Q10 108 10 98Z', lin('#5a6675', '#2c3540', 90)).ell(90, 34, 70, 14, '#d8d3c8').ell(90, 36, 54, 9, lin('#8d8577', '#5d574c', 90)).knob(48, 82, 11, STEEL).screen(80, 72, 58, 20, '120', '#ff9b6b') }),
  oil_bath: sym('Oil bath', 170, 90, d => { d.cyl(14, 28, 142, 40, STEEL, { e: 16 }).ell(85, 29, 63, 12, lin('#f1cf74', '#c99632', 60), { w: 1 }) }),
  retort_stand: sym('Retort stand & clamp', 150, 250, d => {
    stand(d, 36, 242, 116); d.rect(26, 76, 20, 22, lin(light(DARKSTEEL, 0.4), dark(DARKSTEEL, 0.2)), {}, 3).rect(44, 83, 56, 8, lin(light(STEEL), DARKSTEEL, 90), {}, 3)
    d.path('M98 78C108 64 128 64 138 72', null, { w: 6, s: DARKSTEEL }).path('M98 96C108 110 128 110 138 102', null, { w: 6, s: DARKSTEEL }).circ(24, 87, 6, ball(BLACK, '#8a95a2'))
  }, 'clamp ring'),
  titration: sym('Titration set-up', 170, 350, d => {
    stand(d, 34, 342, 130); d.rect(34, 78, 66, 8, lin(light(STEEL), DARKSTEEL, 90), {}, 3); d.at(76, 4, 0, () => GLASSWARE.burette.draw(d), 0.8)
    d.at(58, 230, 0, () => { cone(d, 40, 2, 12, 40, 94, 62, PINK_SOLUTION) })
    d.rect(86, 74, 20, 16, lin(light(DARKSTEEL, 0.4), dark(DARKSTEEL, 0.2)), {}, 3)
  }),
  tripod: sym('Tripod & gauze', 160, 150, d => {
    d.line(80, 40, 80, 118, { w: 6, s: DARKSTEEL }); d.line(28, 36, 12, 142, { w: 7, s: '#4d5865' }); d.line(132, 36, 148, 142, { w: 7, s: '#4d5865' })
    d.cyl(18, 28, 124, 7, DARKSTEEL, { e: 16 }).ell(80, 26, 52, 12, '#e7e3da').ell(80, 26, 30, 7, '#ffffff', { s: '#b9b2a3', w: 1 })
  }, 'wire gauze'),
  gas_cylinder: sym('Gas cylinder', 80, 260, d => {
    d.path('M12 84C12 58 28 50 40 50C52 50 68 58 68 84V238A28 8 0 0 1 12 238Z', lin(light(RED, 0.35), dark(RED, 0.35))).path('M20 84C20 70 26 62 32 60V240L20 236Z', '#ffffff', { s: null, op: 0.35 })
    d.stack(40, 50, [[22, 10, BRASS], [14, 12, BRASS]]).valueOf(); d.rect(50, 34, 16, 8, lin(light(BRASS), BRASS, 90), {}, 2).cyl(24, 14, 32, 8, BLACK, { e: 4 }).rect(18, 120, 44, 40, '#ffffff', { w: 1 }, 3).text(40, 140, 'H₂', 20, INK, { bold: true })
  }),
  balance: sym('Analytical balance', 180, 190, d => {
    d.box(12, 122, 156, 56, WHITE).screen(56, 138, 68, 24, '0.1023').knob(34, 150, 7, STEEL).knob(146, 150, 7, STEEL)
    d.rect(26, 14, 128, 108, lin(alpha('#eef7fc', 0.55), alpha('#b4cddc', 0.55), 45)).line(90, 14, 90, 122, { w: 1, op: 0.5 }).cyl(82, 104, 16, 14, STEEL, { e: 3 }).ell(90, 102, 38, 8, lin('#f7f9fa', '#a9b3bf'))
    d.path('M36 24L60 24L36 70Z', '#ffffff', { s: null, op: 0.6 })
  }, 'scale weighing'),
  ph_meter: sym('pH meter', 180, 170, d => { d.box(10, 78, 100, 78, WHITE).screen(22, 90, 76, 30, '7.00'); [34, 60, 86].forEach((x, i) => d.circ(x, 138, 7, [BLUE, STEEL, GREEN][i], { w: 1 })); d.path('M100 84C130 10 146 14 148 44', null, { w: 3, s: BLACK }).rect(141, 40, 14, 22, lin(light(BLUE), dark(BLUE)), {}, 3).lathe(148, [[5, 62], [5, 136], ...turn(0, 142, 7, 8, -40, 90, 8)], { rim: false, level: 84, wall: 1 }) }),
  thermometer: sym('Thermometer', 40, 230, d => { d.rect(13, 8, 14, 190, lin('#ffffff', '#c8d8e2'), {}, 7).circ(20, 206, 13, ball(dark(RED, 0.2), '#ff9d92')).rect(17.5, 84, 5, 114, RED, { s: null }); for (let i = 0; i < 14; i++) d.line(27, 24 + i * 12, i % 2 ? 23 : 20, 24 + i * 12, { w: 1 }) }),
  centrifuge: sym('Centrifuge', 180, 160, d => { d.path('M18 66Q18 46 40 46H140Q162 46 162 66L168 136Q168 150 154 150H26Q12 150 12 136Z', lin('#ffffff', '#bfc8d2', 90)).path('M28 52C34 16 146 16 152 52Z', lin(alpha('#5e6f80', 0.95), '#39444f', 90)).path('M46 40Q90 18 132 38', null, { s: '#ffffff', w: 3, op: 0.5 }).screen(34, 88, 62, 26, '4000').knob(124, 102, 13).knob(150, 102, 8, STEEL) }),
  vortex: sym('Vortex mixer', 110, 120, d => { d.path('M20 52H90L102 104Q103 112 95 112H15Q7 112 8 104Z', lin(light(BLUE, 0.3), dark(BLUE, 0.3), 90)).cyl(32, 26, 46, 20, RUBBER, { e: 7 }).ell(55, 26, 12, 3.5, '#20262e').knob(55, 84, 12, STEEL) }),
  fume_hood: sym('Fume hood', 260, 280, d => {
    d.block(10, 186, 220, 84, 16, '#c3ccd6').rect(22, 200, 94, 60, '#dbe2e9').rect(124, 200, 94, 60, '#dbe2e9').rect(100, 224, 6, 16, DARKSTEEL).rect(134, 224, 6, 16, DARKSTEEL)
    d.block(10, 26, 220, 160, 16, '#dfe5eb').rect(24, 54, 192, 124, lin('#8b98a5', '#c9d2da', 90)).rect(24, 54, 192, 62, alpha('#d5ebf7', 0.75)).rect(24, 112, 192, 7, STEEL)
    d.path('M40 58L82 58L52 110H40Z', '#ffffff', { s: null, op: 0.5 }); d.at(70, 118, 0, () => cone(d, 20, 0, 6, 20, 54, 34, GREEN)); d.at(136, 122, 0, () => beaker(d, 24, 4, 18, 48, 26, ORANGE)); d.screen(150, 33, 56, 14, '0.5 m/s')
  }),
  oven: sym('Drying oven', 180, 190, d => { d.block(8, 24, 146, 154, 18, '#e3e8ed').rect(20, 60, 122, 104, lin('#cdd5dd', '#aab5c0', 90), {}, 5).rect(36, 74, 90, 72, lin('#ffcf85', '#a8551f', 90), {}, 3).line(36, 98, 126, 98, { s: DARKSTEEL }).line(36, 122, 126, 122, { s: DARKSTEEL }).rect(130, 94, 6, 36, BLACK, {}, 3).screen(24, 34, 54, 18, '105°C', '#ff9b6b').knob(126, 43, 8) }),
  tube_furnace: sym('Tube furnace', 300, 150, d => {
    d.at(8, 72, -90, () => d.lathe(0, [[13, 0], [13, 284]], { rim: true })); d.block(62, 38, 160, 70, 18, '#dfe4ea').rect(78, 60, 128, 26, lin('#ffd98a', '#e0561f', 90), {}, 4)
    for (let i = 0; i < 7; i++) d.line(86 + i * 18, 62, 86 + i * 18, 84, { s: '#fff2c4', w: 3 })
    d.block(62, 112, 160, 28, 18, BLACK).screen(76, 118, 50, 16, '900°C', '#ff9b6b').knob(196, 126, 8, STEEL); d.arrow(2, 42, 36, 42, BLUE, 2.4).text(18, 28, 'Ar', 13)
  }, 'CVD annealing quartz'),
  glove_box: sym('Glove box', 300, 200, d => {
    d.block(14, 168, 250, 14, 20, DARKSTEEL).block(14, 40, 200, 128, 20, '#dfe5eb').path('M30 58H198L186 118H42Z', lin(alpha('#e2f2fb', 0.95), alpha('#9fbfd1', 0.95), 60)).path('M46 62H84L64 114H50Z', '#ffffff', { s: null, op: 0.5 })
    for (const x of [78, 150]) d.ell(x, 136, 22, 22, BLACK).ell(x, 136, 16, 16, ball('#15191e', '#5f6b78'))
    d.at(232, 104, -90, () => d.cyl(-24, 0, 48, 46, STEEL, { e: 9 })); d.circ(282, 104, 5, ball(BLACK, WHITE))
  }, 'inert argon'),
  sonicator: sym('Ultrasonic bath', 180, 120, d => { d.block(10, 36, 146, 76, 18, STEEL).poly([[20, 33], [34, 26], [164, 26], [152, 33]], lin('#bfe3f7', '#6db7e8')).knob(40, 84, 11).screen(66, 74, 56, 20, '15:00'); for (const y of [50, 56]) d.path(`M24 ${y}q8 -5 16 0t16 0t16 0t16 0t16 0t16 0`, null, { s: BLUE, w: 1.4 }) }),
  rotavap: sym('Rotary evaporator', 300, 260, d => {
    d.block(12, 236, 250, 14, 16, DARKSTEEL).cyl(178, 44, 18, 184, STEEL, { e: 4 }); d.cyl(22, 186, 104, 40, WHITE, { e: 14 }).ell(74, 187, 45, 10, lin('#bfe3f7', '#6db7e8'), { w: 1 })
    d.at(182, 104, 58, () => { d.lathe(0, round(34, 9, 50, 36), { level: 132, liquid: ORANGE }) }); d.block(152, 76, 62, 36, 14, BLUE)
    d.lathe(244, [[10, 18], [22, 32], [22, 116], [8, 130]], { level: 33, liquid: '#a9d8f5' }); d.lathe(244, round(132, 8, 14, 32), { level: 192, liquid: '#cfeaf8' })
  }),
  autoclave: sym('Teflon-lined autoclave', 110, 150, d => { d.stack(55, 136, [[74, 74, STEEL], [84, 22, DARKSTEEL], [44, 10, STEEL], [16, 9, DARKSTEEL]]) }, 'hydrothermal reactor'),
  syringe: sym('Syringe', 50, 250, d => { d.line(25, 196, 25, 242, { w: 2, s: DARKSTEEL }).rect(20, 14, 10, 80, lin('#ffffff', '#c5ced7')).rect(8, 8, 34, 7, lin('#ffffff', '#b3bec9', 90), {}, 3); d.lathe(25, [[13, 60], [13, 172], [5, 180], [4, 196]], { level: 106 }).rect(13, 94, 24, 12, RUBBER, {}, 3).rect(4, 58, 42, 6, lin('#ffffff', '#b3bec9', 90), {}, 3).marks(37, 80, 164, 12, 10, 4) }),
  micropipette: sym('Micropipette', 60, 260, d => { d.rect(23, 6, 14, 26, lin(light(BLUE), dark(BLUE)), {}, 4).path('M14 34Q14 28 20 28H40Q46 28 46 34L42 128H18Z', lin('#ffffff', '#b7c1cc')).path('M44 40Q58 42 54 60L45 58', '#d7dee5').rect(22, 52, 16, 40, '#22303c', { w: 1 }, 3); ['1', '0', '0'].forEach((t, i) => d.text(30, 60 + i * 12, t, 11, '#7df0c0')); d.path('M22 128H38L35 196H25Z', lin(light(BLUE, 0.4), dark(BLUE, 0.1))).path('M24.5 196H35.5L31 250H29Z', alpha('#e6eef4', 0.9)) }),
  eppendorf: sym('Microtube (Eppendorf)', 70, 140, d => { d.path('M22 26Q8 14 20 8H54Q58 8 58 14V20H22', lin('#f3f8fb', '#b9cfdd', 90)).lathe(38, [[20, 26], [20, 32], [16, 34], [16, 80], [6, 122], ...turn(0, 122, 6, 7, 0, 90, 6)], { level: 78, liquid: BLUE }) }),
  spatula: sym('Spatula', 30, 200, d => { d.path('M11 40Q8 8 15 8Q22 8 19 40L17.5 150Q24 158 22 188Q15 198 8 188Q6 158 12.5 150Z', lin('#f3f6f8', DARKSTEEL)) }),
  tongs: sym('Tweezers', 60, 200, d => { d.path('M30 10C16 60 10 120 26 192L29 192C22 130 26 70 32 26Z', lin('#f3f6f8', DARKSTEEL)).path('M30 10C46 60 52 120 34 192L31 192C38 130 36 70 30 26Z', lin(STEEL, '#4f5b68')) }),
  spray_bottle: sym('Spray bottle', 110, 190, d => { d.path('M30 40L20 24H78V40L66 52H44Z', lin(light(BLUE), dark(BLUE, 0.2), 90)).rect(8, 24, 14, 10, BLUE, {}, 2).path('M32 44Q24 60 34 72', null, { w: 5, s: BLUE }).lathe(56, [[12, 52], [12, 62], [34, 92], [34, 176]], { level: 98, glass: '#e6edf2' }) }),
  stir_bar: sym('Stir bar', 90, 30, d => { d.rect(4, 7, 82, 16, lin('#ffffff', '#c1cad3', 90), {}, 8).rect(39, 5, 12, 20, lin('#ffffff', '#c1cad3', 90), {}, 4) }),
  copper_wire: sym('Wire coil', 100, 90, d => { for (let i = 0; i < 7; i++) d.ell(18 + i * 10.5, 45, 9, 32, null, { s: dark(COPPER, 0.25), w: 4.6 }).ell(18 + i * 10.5, 45, 9, 32, null, { s: light(COPPER, 0.2), w: 2.4 }) }),
  powder: sym('Powder pile', 130, 60, d => { d.path('M8 50Q40 44 52 20Q62 6 74 20Q90 44 122 50Q64 60 8 50Z', lin('#ffffff', mix('#c2b8a8', '#ffffff', 0.1), 20)); for (const [x, y] of [[50, 38], [66, 24], [74, 42], [90, 46], [38, 48], [60, 48]]) d.circ(x, y, 1.6, '#a99f8e', { s: null }) }),
}
const PINK_SOLUTION = '#ec8fc0'
