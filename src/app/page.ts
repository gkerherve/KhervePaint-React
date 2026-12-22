// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// Page sizes: journal figure widths, paper and slides (after
// khervepaint/canvassize.py). Sizes in mm unless `px`.
export interface Preset { id: string, name: string, group: string, w: number, h: number, dpi: number, px?: boolean }
const j = (id: string, name: string, w: number, h = w * 0.77): Preset => ({ id, name, group: 'Journals', w, h: Math.round(h * 10) / 10, dpi: 300 })
export const PRESETS: Preset[] = [
  j('acs1', 'ACS — single column', 82.55, 63.5), j('acs2', 'ACS — double column', 177.8, 110),
  j('nature1', 'Nature — single column', 89), j('nature2', 'Nature — double column', 183, 120),
  j('science1', 'Science — 1 column', 55), j('science2', 'Science — 2 columns', 121), j('science3', 'Science — 3 columns', 183, 120),
  j('cell1', 'Cell — 1 column', 85), j('cell15', 'Cell — 1.5 columns', 114), j('cell2', 'Cell — 2 columns', 174, 115),
  j('rsc1', 'RSC — single column', 83), j('rsc2', 'RSC — double column', 171, 110),
  j('els1', 'Elsevier — single column', 90), j('els15', 'Elsevier — 1.5 columns', 140, 95), j('els2', 'Elsevier — double column', 190, 120),
  j('ieee1', 'IEEE — single column', 88.9), j('ieee2', 'IEEE — double column', 181, 115),
  j('wiley1', 'Wiley — single column', 80), j('wiley2', 'Wiley — double column', 170, 110),
  j('pnas1', 'PNAS — 1 column', 87), j('pnas15', 'PNAS — 1.5 columns', 114), j('pnas2', 'PNAS — 2 columns', 178, 115),
  { id: 'a4p', name: 'A4 portrait', group: 'Paper', w: 210, h: 297, dpi: 150 }, { id: 'a4l', name: 'A4 landscape', group: 'Paper', w: 297, h: 210, dpi: 150 },
  { id: 'a3l', name: 'A3 landscape', group: 'Paper', w: 420, h: 297, dpi: 150 }, { id: 'letter', name: 'US Letter', group: 'Paper', w: 215.9, h: 279.4, dpi: 150 },
  { id: 'square', name: 'Square, 100 mm', group: 'Paper', w: 100, h: 100, dpi: 300 },
  { id: 's169', name: 'Slide 16:9', group: 'Screen', w: 1920, h: 1080, dpi: 144, px: true }, { id: 's43', name: 'Slide 4:3', group: 'Screen', w: 1440, h: 1080, dpi: 144, px: true },
  { id: 'toc', name: 'Graphical abstract', group: 'Screen', w: 1328, h: 531, dpi: 300, px: true },
]
export const presetOf = (id: string): Preset => PRESETS.find(p => p.id === id) ?? PRESETS[0]
export const presetPx = (p: Preset): { w: number, h: number } => (p.px ? { w: p.w, h: p.h } : { w: Math.round(p.w / 25.4 * p.dpi), h: Math.round(p.h / 25.4 * p.dpi) })
