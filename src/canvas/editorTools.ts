// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
// The drawing editor's tool tables and style .
import { ARROW_RIGHT, brushFor, CHEVRON, DIAMOND, HEPTAGON, HEXAGON, HOUSE, LIGHTNING, OCTAGON, PARALLELOGRAM, PENTAGON, PLUS, RIGHT_TRIANGLE, STAR, STAR6, TRAPEZOID, TRIANGLE, type BrushDict, type Dash, type PenDict } from '../core/paint/paintModel.ts'

export const DASHES: [Dash, string][] = [['solid', 'Solid'], ['dash', 'Dashed'], ['dot', 'Dotted'], ['dashdot', 'Dash-dot']]
export const HEADS: [string, string][] = [['filled', 'Filled'], ['open', 'Open'], ['stealth', 'Stealth'], ['double', 'Double-ended']]
export const FILL_STYLES: [string, string][] = [['solid', 'Solid'], ['linear', 'Linear gradient'],
  ['radial', 'Radial gradient'], ['sun', 'Sphere highlight']]


// Dropdown shape groups: [title, [tool, label][]].
export const SHAPE_GROUPS: [string, [string, string][]][] = [
  ['Polygons', [[TRIANGLE, 'Triangle'], [RIGHT_TRIANGLE, 'Right triangle'], [DIAMOND, 'Diamond shape'],
    [PARALLELOGRAM, 'Parallelogram'], [TRAPEZOID, 'Trapezoid'], [PENTAGON, 'Pentagon'], [HEXAGON, 'Hexagon'],
    [HEPTAGON, 'Heptagon'], [OCTAGON, 'Octagon']]],
  ['Stars & symbols', [[STAR, 'Star (5-point)'], [STAR6, 'Star (6-point)'], [PLUS, 'Cross / plus'],
    [CHEVRON, 'Chevron'], [ARROW_RIGHT, 'Block arrow'], [LIGHTNING, 'Lightning bolt'], [HOUSE, 'House']]],
]



export const TYPE_NAMES: Record<string, string> = {
  dimension: 'Dimension', arrow: 'Arrow', line: 'Line', roundrect: 'Rounded rectangle', rect: 'Rectangle',
  ellipse: 'Ellipse', polygon: 'Polygon', arc: 'Arc', path: 'Path', image: 'Image', group: 'Group', text: 'Text',
}

export const FONT_FAMILIES = ['Helvetica', 'Arial', 'Times New Roman', 'Georgia', 'Courier New', 'Verdana',
  'Trebuchet MS', 'Palatino', 'Garamond', 'Futura', 'Menlo', 'Segoe UI']

// ------------------------------------------------------------ the scene state
export interface Style {
  pen: PenDict
  arrowHead: string
  fillEnabled: boolean
  fillColor: string
  fillColor2: string
  fillStyle: string
  fillAngle: number
  family: string
  size: number
  bold: boolean
  italic: boolean
}

export const currentBrush = (st: Style): BrushDict =>
  st.fillEnabled ? brushFor(st.fillStyle, st.fillColor, st.fillColor2, st.fillAngle) : null
