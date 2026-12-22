// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
import { Draw, type Entry, type Spec, type Table } from './kit.ts'
import { APPARATUS, GLASSWARE } from './labware.ts'
import { CHAMBER, FITTINGS, GAUGES, PUMPS, VALVES } from './vacuum.ts'
import { BEAMS, DETECTORS, ELEMENTS, SOURCES } from './optics.ts'
import { BIO_LAB, CELLS, LIFE_MOLECULES, ORGANISMS, ORGANS } from './biology.ts'
import * as G from './diagrams.ts'
import { HOME, KITCHEN_BATH, LAB, WALLS } from './rooms.ts'
import { COMPUTING, DEVICES, LAYERS, NANO, PHYSICS } from './materials.ts'

export interface Symbol { id: string, label: string, w: number, h: number, tags: string, build: () => Spec[] }
export interface Library {
  id: string, name: string
  // How many symbol px span the page's width.
  span: number
  categories: { name: string, items: string[] }[]
  get: (name: string) => Symbol
}
function redrawn(id: string, name: string, span: number, cats: [string, Table][]): Library {
  const all: Record<string, Entry> = Object.assign({}, ...cats.map(c => c[1]))
  return {
    id, name, span, categories: cats.map(([n, t]) => ({ name: n, items: Object.keys(t) })),
    get: n => { const e = all[n]; return { id: n, label: e.label, w: e.w, h: e.h, tags: e.tags ?? '', build: () => { const d = new Draw(); e.draw(d); return d.specs } } },
  }
}
export const LIBRARIES: Library[] = [
  redrawn('labware', 'Lab ware', 1000, [['Glassware', GLASSWARE], ['Apparatus', APPARATUS]]),
  redrawn('vacuum', 'Vacuum & surface science', 1200, [['Chambers & sources', CHAMBER], ['Pumps', PUMPS], ['Gauges', GAUGES], ['Valves', VALVES], ['Lines & fittings', FITTINGS]]),
  redrawn('optics', 'Optics & light', 1000, [['Light sources', SOURCES], ['Detectors', DETECTORS], ['Optical elements', ELEMENTS], ['Beams', BEAMS]]),
  redrawn('materials', 'Materials & physics', 1000, [['Layers & surfaces', LAYERS], ['Nano', NANO], ['Devices & energy', DEVICES], ['Physics', PHYSICS]]),
  redrawn('biology', 'Biology & medicine', 1000, [['Cells & microbes', CELLS], ['Molecules of life', LIFE_MOLECULES], ['Organisms', ORGANISMS], ['Organs', ORGANS], ['Bio lab', BIO_LAB]]),
  redrawn('electrical', 'Circuits', 900, [['Components', G.COMPONENTS], ['Sources & meters', G.SOURCES_GROUND], ['Logic', G.LOGIC], ['Installation', G.INSTALLATION]]),
  redrawn('pid', 'Process plant (P&ID)', 1200, [['Vessels', G.VESSELS], ['Machines', G.MACHINES], ['Valves', G.PID_VALVES], ['Instruments', G.INSTRUMENTS]]),
  redrawn('flowchart', 'Flowchart', 1000, [['Nodes', G.NODES], ['Data & links', G.DATA_NODES]]),
  redrawn('arrows', 'Arrows & callouts', 1000, [['Block arrows', G.BLOCK_ARROWS], ['Special arrows', G.SPECIAL_ARROWS], ['Callouts & marks', G.CALLOUTS], ['Connectors', G.LINE_CONNECTORS]]),
  redrawn('maths', 'Maths & graphs', 1000, [['Graphs', G.GRAPHS], ['Geometry', G.GEOMETRY], ['Symbols', G.GLYPHS]]),
  redrawn('floorplan', 'Rooms & lab layout', 900, [['Walls & doors', WALLS], ['Laboratory', LAB], ['Office & home', HOME], ['Kitchen & bathroom', KITCHEN_BATH]]),
  redrawn('computing', 'Computing & network', 900, [['Devices & network', COMPUTING]]),
]
