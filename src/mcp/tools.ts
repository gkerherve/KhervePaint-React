// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// The tools kPaint offers Claude and other assistants over MCP. `TOOLS` is
// the table the stdio server advertises; `ToolExecutor` runs one tool on the
// open drawing — the store directly for the items, a `ToolHost` for what
// needs the app (files, pictures). Every tool returns a plain object; one
// with an "error" key is reported to the client as a failed call.
//
// Positions and sizes are in millimetres from the page's corner, pens and
// letters in points: what prints, whatever the page's resolution. Items are
// addressed by an id that lives as long as the item does. Each tool that
// changes the drawing ends in one capture(): one Ctrl+Z.
import { boundingRect, centerOrigin, contentRect, colorArgb, fillable, hasPen, isLine, itemToParent, mapPt, type GroupItem, type Item, type LineItem, makeLine, makePath, parseColor, type PenDict, type Pt, type Rect, vectorItems } from '../core/paint/paintModel.ts'
import { groupItems, removeItems, reorder, specToItem, ungroupItems } from '../core/paint/paintOps.ts'
import { pathFromD } from '../core/paint/paintSvg.ts'
import type { SymbolSpec } from '../core/paint/paintSymbols.ts'
import { buildMolecule } from '../core/mol/chem.ts'
import type { Atom3, Bond } from '../core/mol/model.ts'
import { ARROWS, autoBalance, balanceText, parseEquation, STYLES, toEquation, type Reaction } from '../core/mol/reaction.ts'
import { REPR_MODES } from '../core/mol/repr.ts'
import { changeModel, isLattice, modelOf, stacks } from '../core/three/models.ts'
import { changeSolid, MATERIALS, solidOf } from '../core/three/solids.ts'
import { cleanTex, unknownTex, type EquationTag } from '../core/figure/equation.ts'
import { checkFigure, JOURNALS, journalOf, repair } from '../core/figure/journal.ts'
import { readTable, type CurveKind, type Plot } from '../core/figure/plot.ts'
import { readStructure, withoutHydrogens } from '../core/mol/files.ts'
import { combineItems } from '../app/combine.ts'
import { firstPlot, placeEquation, placePlot } from '../app/figureTools.ts'
import * as doc from '../app/doc.ts'
import { EXAMPLES } from '../app/examples.ts'
import { build, canTurn, centre, fromKey, placeReaction, placeStructure, turn, VIEWS } from '../app/insert.ts'
import { nameOf } from '../app/names.ts'
import { loadMyObjects, myObjects } from '../app/objects.ts'
import { PRESETS } from '../app/page.ts'
import { catalogItem, PAGES, searchCatalog } from '../app/catalog.ts'
import { getState, setState, type Placing } from '../app/store.ts'

type Schema = Record<string, unknown>
type Args = Record<string, unknown>
export type ToolResult = Record<string, unknown>

const INT = { type: 'integer' }
const NUM = { type: 'number' }
const STR = { type: 'string' }
const BOOL = { type: 'boolean' }
const IDS = { type: 'array', items: INT, description: 'Item ids, from list_items or the call that made them.' }
const oneOf = (list: readonly string[], description?: string) => ({ ...STR, enum: [...list], ...(description ? { description } : {}) })
const say = (t: Schema, description: string) => ({ ...t, description })
function obj(properties: Schema, required: string[] = []): Schema {
  return { type: 'object', properties, required, additionalProperties: false }
}
const DISCARD = say(BOOL, 'Throw away unsaved changes in the open drawing. Prefer save_drawing.')

const SHAPES = ['rect', 'rounded_rect', 'circle', 'ellipse', 'line', 'arrow', 'dimension', 'text', 'polygon', 'polyline', 'path', 'triangle', 'right_triangle', 'diamond', 'parallelogram', 'trapezoid',
  'pentagon', 'hexagon', 'heptagon', 'octagon', 'star', 'star6', 'plus', 'chevron', 'arrow_right', 'lightning', 'house', 'halfcircle', 'quartercircle']
const DASHES = ['solid', 'dash', 'dot', 'dashdot']
const HEADS = ['filled', 'open', 'stealth', 'double']
const LOOK = {
  stroke: say(STR, 'Line colour, "#rrggbb" or "none".'), line_width: say(NUM, 'Points; 1 when left out.'), dash: oneOf(DASHES),
  fill: say({}, '"#rrggbb", "none", or a gradient {"kind": "linear"|"radial"|"sun", "c1": "#…", "c2": "#…", "angle": 90}.'),
  opacity: say(NUM, '0 to 1.'), rotation: say(NUM, 'Degrees, clockwise.'),
  label: say(STR, 'Text centred inside a closed shape.'), label_size: say(NUM, 'Points.'), label_color: STR,
  size: say(NUM, 'Text size in points; 8 when left out.'), color: say(STR, 'Text colour.'), bold: BOOL, italic: BOOL, family: STR,
  head: oneOf(HEADS, 'An arrow\'s head.'),
}
const SHAPE = obj({
  shape: oneOf(SHAPES), x: say(NUM, 'Left, mm (of a text: see anchor).'), y: say(NUM, 'Top, mm.'), w: say(NUM, 'Width, mm.'), h: say(NUM, 'Height, mm.'),
  x1: NUM, y1: NUM, x2: NUM, y2: NUM, bend: say({ type: 'array', items: NUM }, 'A curved line or arrow passes near this point, [x, y].'),
  points: say({ type: 'array', items: { type: 'array', items: NUM } }, 'Corners of a polygon or polyline, [[x, y], …].'),
  d: say(STR, 'SVG path data of a "path", in mm.'), radius: say(NUM, 'Corner radius of a rounded_rect, mm.'),
  text: STR, anchor: oneOf(['corner', 'center'], 'Of a text: is x, y its top left corner or its centre?'), ...LOOK,
}, ['shape'])
const VIEW_NAMES = VIEWS.map(v => v[0].toLowerCase())
const REPRS = REPR_MODES.map(r => r[0])

export interface ToolSpec { name: string; description: string; input_schema: Schema }

export const TOOLS: ToolSpec[] = [
  // ── looking ──
  { name: 'get_status', description: 'The open drawing: name, file, unsaved changes, page size in mm, number of items, what is picked, undo and redo. Call this first.', input_schema: obj({}) },
  { name: 'list_items', description: 'Every item from bottom to top: id, type, name, box in mm (x, y is the top left corner), colours, text, and whether it lies off the page.',
    input_schema: obj({ ids: IDS, selected_only: BOOL }) },
  { name: 'render', description: 'A picture of the page, or of one region of it. Look at it after drawing: overlaps, clipped text and bad spacing show here and not in numbers. grid draws a ruler every 10 mm to read positions from.',
    input_schema: obj({ region: say({ type: 'array', items: NUM }, '[x, y, width, height] in mm; the whole page when left out.'), grid: BOOL, max_pixels: say(INT, 'Longest side, 200 to 2400; 1200 when left out.') }) },
  { name: 'find_objects', description: 'Search the 1200+ ready objects (glassware, vacuum, optics, materials, biology, circuits, P&ID, flowchart, arrows, maths, rooms, network, 3D solids, crystals, molecules) by words. Without a query, lists a library, or the libraries. Use the keys with place_objects.',
    input_schema: obj({ query: STR, library: say(STR, 'A library id: list its objects by category.'), limit: INT }) },
  { name: 'list_my_objects', description: 'The objects the user has kept for reuse. Their keys ("mine:…") work in place_objects.', input_schema: obj({}) },
  { name: 'list_page_sizes', description: 'Page sizes by name: journal columns, paper, slides. For set_page and new_drawing.', input_schema: obj({}) },
  { name: 'list_examples', description: 'The example drawings open_example opens.', input_schema: obj({}) },
  { name: 'recent_files', description: 'The recently opened drawings, newest first.', input_schema: obj({}) },
  { name: 'list_commands', description: 'The app\'s own commands (id, name, shortcut), optionally those matching a word; run_command runs one.', input_schema: obj({ query: STR }) },
  // ── drawing ──
  { name: 'draw', description: 'Draw shapes, lines, arrows and text, in order from bottom to top. A label belongs in the shape\'s own "label", not in a separate text.',
    input_schema: obj({ shapes: { type: 'array', items: SHAPE, minItems: 1 }, group: say(BOOL, 'Make them one group.') }, ['shapes']) },
  { name: 'place_objects', description: 'Put ready objects on the page by key (find_objects). x, y is the object\'s CENTRE. Answers with the box each one really takes.',
    input_schema: obj({ objects: { type: 'array', minItems: 1, items: obj({
      key: STR, x: NUM, y: NUM, size: say(NUM, 'The longer side, mm; its usual size when left out.'), rotation: NUM, opacity: NUM,
      caption: say(STR, 'A text under the object.'), caption_size: say(NUM, 'Points; 8 when left out.'),
      color: say(STR, 'A 3D solid\'s colour.'), material: oneOf(Object.keys(MATERIALS), 'A 3D solid\'s material.'),
      view: oneOf(VIEW_NAMES, 'Where a 3D object is seen from.'), cells: say({ type: 'array', items: INT }, 'A crystal\'s unit cells, [nx, ny, nz].'),
    }, ['key', 'x', 'y']) } }, ['objects']) },
  { name: 'place_molecule', description: 'Draw a molecule from its name, formula or SMILES, as 3D balls and sticks or as a formula. Or give your own atoms and bonds. x, y is the centre.',
    input_schema: obj({ molecule: say(STR, 'e.g. "caffeine", "C2H6O", "CC(=O)Oc1ccccc1C(=O)O".'), x: NUM, y: NUM, size: say(NUM, 'The longer side, mm.'), as: oneOf(REPRS), name: STR,
      atoms: say({ type: 'array', items: { type: 'array' } }, '[["C", x, y, z], …] in ångström, hydrogens included.'), bonds: say({ type: 'array', items: { type: 'array', items: INT } }, '[[atom, atom, order], …], atoms counted from 0.') }, ['x', 'y']) },
  { name: 'draw_reaction', description: 'A reaction scheme from one line, e.g. "ethanol + O2 -> CO2 + H2O" or "A + B <=>[H2SO4][80 °C] C(aq)". Names are drawn as structures. Balances it unless told not to. Give id to change a scheme on the page.',
    input_schema: obj({ equation: STR, x: say(NUM, 'Centre, mm.'), y: NUM, width: say(NUM, 'The widest it may be, mm.'), balance: BOOL, style: oneOf(STYLES.map(s => s[0])), arrow: oneOf(ARROWS.map(a => a[0])), names: say(BOOL, 'Write the compounds\' names under them.'), states: BOOL, id: INT }, ['equation']) },
  { name: 'draw_equation', description: 'A typeset equation from LaTeX, e.g. "E = \\frac{hc}{\\lambda}"; \\ce{H2SO4} works too. With id it replaces that equation.',
    input_schema: obj({ tex: STR, x: say(NUM, 'Centre, mm.'), y: NUM, size: say(NUM, 'Letters in points; 10 when left out.'), id: INT }, ['tex']) },
  { name: 'draw_graph', description: 'A graph from a table: text with one row a line, columns apart by tabs or commas, the names in the first row. The first column goes across. It stays a graph: double-click edits it, and with id it is drawn again.',
    input_schema: obj({ table: STR, kind: oneOf(['line', 'points', 'both', 'bars', 'area']), x: say(NUM, 'Centre, mm.'), y: NUM, width: say(NUM, 'mm'), height: say(NUM, 'mm'), x_label: STR, y_label: STR, title: STR,
      x_min: NUM, x_max: NUM, y_min: NUM, y_max: NUM, log_x: BOOL, log_y: BOOL, reverse_x: say(BOOL, 'High values on the left, as for binding energies.'), grid: BOOL, legend: oneOf(['none', 'tr', 'tl', 'br', 'bl'], 'Which corner.'), font_size: say(NUM, 'pt'), id: INT }, ['table']) },
  { name: 'draw_structure', description: 'A molecule or a crystal\'s unit cell from the text of a structure file: CIF, MOL, SDF, XYZ or PDB. It can be turned in 3D, and a cell stacked with configure_3d.',
    input_schema: obj({ text: STR, format: oneOf(['cif', 'mol', 'sdf', 'xyz', 'pdb']), name: STR, show: oneOf(['molecule', 'cell', 'trace'], 'When the file offers more than one.'), as: oneOf(REPR_MODES.map(r => r[0])), hydrogens: BOOL, x: say(NUM, 'Centre, mm.'), y: NUM, width: say(NUM, 'mm') }, ['text', 'format']) },
  // ── changing ──
  { name: 'combine_items', description: 'Make one shape of two or more closed ones: join them, cut the upper ones out of the lowest, keep the overlap, or take the overlap out. The lowest gives its look.', input_schema: obj({ ids: IDS, how: oneOf(['join', 'cut_out', 'overlap', 'exclude']) }, ['ids', 'how']) },
  { name: 'check_figure', description: 'Hold the figure against what a journal asks for: letters too small, lines too thin, pictures too coarse, a page too large, objects over the edge. With fix, small letters and thin lines are enlarged.', input_schema: obj({ journal: oneOf(JOURNALS.map(j => j.id)), fix: BOOL }, ['journal']) },
  { name: 'update_items', description: 'Change items: place, size, turn, colours, text, a line\'s ends. Only the fields given change. For a group, stroke, fill and fonts apply to every shape in it.',
    input_schema: obj({ updates: { type: 'array', minItems: 1, items: obj({
      id: INT, x: say(NUM, 'New left, mm.'), y: say(NUM, 'New top, mm.'), cx: say(NUM, 'New centre, mm.'), cy: NUM, dx: say(NUM, 'Move by, mm.'), dy: NUM,
      w: say(NUM, 'New width, mm; alone it keeps the proportions of groups, pictures and text.'), h: NUM, x1: NUM, y1: NUM, x2: NUM, y2: NUM, text: STR, ...LOOK,
    }, ['id']) } }, ['updates']) },
  { name: 'configure_3d', description: 'Change 3D solids, molecules and crystals: where they are seen from, a solid\'s colour and material, how a molecule is drawn, how many unit cells a crystal has.',
    input_schema: obj({ ids: IDS, view: oneOf(VIEW_NAMES), azimuth: say(NUM, 'Degrees.'), elevation: say(NUM, 'Degrees.'), color: STR, material: oneOf(Object.keys(MATERIALS)), shadow: BOOL, as: oneOf(REPRS), cells: { type: 'array', items: INT },
      tilts: say({ type: 'object', additionalProperties: { type: 'array', items: NUM } }, 'Turn single cells of a stacked crystal, {"i,j,k": [rx, ry, rz]} in degrees, cells from 0; the neighbours bend to follow. {} straightens all.') }, ['ids']) },
  { name: 'delete_items', description: 'Delete items.', input_schema: obj({ ids: IDS }, ['ids']) },
  { name: 'group_items', description: 'Make one group of two items or more.', input_schema: obj({ ids: IDS }, ['ids']) },
  { name: 'ungroup_items', description: 'Take groups apart. Library objects come apart into their shapes.', input_schema: obj({ ids: IDS }, ['ids']) },
  { name: 'order_items', description: 'Move items in the stack.', input_schema: obj({ ids: IDS, to: oneOf(['front', 'forward', 'backward', 'back']) }, ['ids', 'to']) },
  { name: 'align_items', description: 'Line items up with each other (one item: with the page), or space three or more evenly.',
    input_schema: obj({ ids: IDS, how: oneOf(['left', 'center', 'right', 'top', 'middle', 'bottom', 'space_across', 'space_down']) }, ['ids', 'how']) },
  { name: 'select_items', description: 'Pick items, so the user sees which you mean. An empty list picks nothing.', input_schema: obj({ ids: IDS }, ['ids']) },
  { name: 'set_page', description: 'The page\'s size: by name, in mm, or fitted to the drawing.',
    input_schema: obj({ preset: say(STR, 'From list_page_sizes.'), width: say(NUM, 'mm'), height: say(NUM, 'mm'), scale_content: say(BOOL, 'Let the drawing grow or shrink with the page.'), fit: say(BOOL, 'Fit the page to the drawing.') }) },
  { name: 'undo', description: 'Undo the last change (or several). Item ids change.', input_schema: obj({ steps: INT }) },
  { name: 'redo', description: 'Redo what was undone. Item ids change.', input_schema: obj({ steps: INT }) },
  { name: 'run_command', description: 'Run one of the app\'s commands by its id (list_commands). One that opens a dialog waits for the user.', input_schema: obj({ id: STR }, ['id']) },
  // ── drawings ──
  { name: 'new_drawing', description: 'A blank page, by name of size or in mm.', input_schema: obj({ preset: STR, width: NUM, height: NUM, discard_unsaved_changes: DISCARD }) },
  { name: 'open_example', description: 'Open an example as a new drawing.', input_schema: obj({ id: STR, discard_unsaved_changes: DISCARD }, ['id']) },
  { name: 'save_drawing', description: 'Save to the drawing\'s own file. A drawing without one needs save_as.', input_schema: obj({}) },
  { name: 'open_drawing', description: 'Open an .svg (or an old .kpaint) from a path.', input_schema: obj({ path: STR, discard_unsaved_changes: DISCARD }, ['path']) },
  { name: 'save_as', description: 'Save as an editable .svg at a path.', input_schema: obj({ path: STR, overwrite: BOOL }, ['path']) },
  { name: 'export_drawing', description: 'Write a picture: .png, .tif, .jpg, .pdf, .eps or a plain .svg, by the path\'s ending.', input_schema: obj({ path: STR, dpi: say(INT, '300 when left out.'), transparent: BOOL, crop: say(BOOL, 'Only as large as the drawing.'), overwrite: BOOL }, ['path']) },
  { name: 'insert_picture', description: 'Put a picture file (png, jpg, gif, webp, svg) on the page; x, y is its centre.', input_schema: obj({ path: STR, x: NUM, y: NUM, width: say(NUM, 'mm') }, ['path', 'x', 'y']) },
]

// What needs no more than looking.
export const READ_ONLY_TOOLS: ReadonlySet<string> = new Set(['get_status', 'list_items', 'render', 'find_objects', 'list_my_objects', 'list_page_sizes', 'list_examples', 'recent_files', 'list_commands'])
// What reads or writes a path the client chose.
export const PATH_TOOLS: ReadonlySet<string> = new Set(['open_drawing', 'save_as', 'export_drawing', 'insert_picture'])
// These replace the drawing or walk its history themselves.
const NO_REVERT = new Set(['undo', 'redo', 'run_command', 'new_drawing', 'open_example', 'open_drawing', 'save_drawing', 'save_as', 'export_drawing'])

export interface ToolHost {
  version: string
  documentName(): string
  // The page (or a part, in page px) as a PNG in base64.
  picture(rect: Rect, maxPixels: number, grid: boolean): Promise<string>
  newDrawing(preset: string | null, mm: { w: number, h: number } | null): Promise<void>
  openExample(id: string): Promise<void>
  open(path: string): Promise<void>
  save(path: string): Promise<boolean>
  exists(path: string): Promise<boolean>
  export(path: string, o: { dpi: number, transparent: boolean, crop: boolean }): Promise<void>
  readPicture(path: string): Promise<Item | null>
  recent(): Promise<unknown[]>
  commands(): { id: string, text: string, shortcut?: string }[]
  runCommand(id: string): Promise<void>
}

class ToolError extends Error {}
const fail = (m: string): never => { throw new ToolError(m) }

let nextId = 1
const ids = new WeakMap<Item, number>()
export const idOf = (it: Item): number => { let n = ids.get(it); if (!n) { n = nextId++; ids.set(it, n) } return n }

const r2 = (v: number) => Math.round(v * 100) / 100
const given = (v: unknown) => v !== undefined && v !== null
function num(v: unknown, what: string): number {
  const n = typeof v === 'string' && v.trim() ? Number(v) : v
  if (typeof n !== 'number' || !Number.isFinite(n) || Math.abs(n) > 1e6) return fail(`${what} must be a number, got ${JSON.stringify(v)}.`)
  return n
}
const opt = (v: unknown, what: string) => (given(v) ? num(v, what) : undefined)
function positive(v: unknown, what: string): number { const n = num(v, what); return n > 0 ? n : fail(`${what} must be more than 0.`) }
function colour(v: unknown, what: string): string {
  const c = parseColor(String(v))
  return c ? colorArgb(c) : fail(`${what}: ${JSON.stringify(v)} is not a colour. Write "#rrggbb" or a colour name.`)
}
function choice(v: unknown, list: readonly string[], what: string): string { return list.includes(String(v)) ? String(v) : fail(`${what} must be one of ${list.join(', ')}.`) }
function pair(v: unknown, what: string): [number, number] { return Array.isArray(v) && v.length === 2 ? [num(v[0], what), num(v[1], what)] : fail(`${what} must be [x, y].`) }
function cellCounts(v: unknown): number[] {
  if (!Array.isArray(v) || v.length !== 3) return fail('cells must be [nx, ny, nz].')
  const c = v.map(n => num(n, 'cells'))
  return c.every(n => Number.isInteger(n) && n >= 1 && n <= 6) ? c : fail('cells: each count is a whole number from 1 to 6.')
}
function list(v: unknown, what: string): Args[] {
  if (!Array.isArray(v) || !v.length || v.some(x => !x || typeof x !== 'object')) return fail(`${what} must be a list of objects.`)
  return v as Args[]
}

export class ToolExecutor {
  private host: ToolHost
  constructor(host: ToolHost) { this.host = host }

  async execute(name: string, input: Args): Promise<ToolResult> {
    const f = (this as unknown as Record<string, (a: Args) => ToolResult | Promise<ToolResult>>)[`t_${name}`]
    if (!TOOLS.some(t => t.name === name) || typeof f !== 'function') return { error: `Unknown tool '${name}'.` }
    const before = doc.scene().items.length
    const changes = !READ_ONLY_TOOLS.has(name)
    if (changes && getState().editing) setState({ editing: null })
    try {
      const out = await f.call(this, input ?? {})
      // Drawing goes to the page, not behind the start page.
      if (changes && getState().start) setState({ start: false })
      return out
    } catch (e) {
      // Half a change is no change.
      if (changes && !NO_REVERT.has(name) && doc.revert()) return { error: `${message(e)} Nothing was changed; item ids are new, so call list_items again.` }
      return { error: `${message(e)}${changes && doc.scene().items.length === before ? ' Nothing was changed.' : ''}` }
    }
  }

  // ── helpers ──
  private get mm() { return doc.scene().dpi / 25.4 }
  private get pt() { return doc.scene().dpi / 72 }
  private find(v: unknown): Item {
    const it = doc.scene().items.find(x => ids.get(x) === v)
    return it ?? fail(`There is no item ${JSON.stringify(v)}. Call list_items for the ids (they change after undo, redo and opening).`)
  }
  private many(v: unknown, least = 1): Item[] {
    if (!Array.isArray(v) || v.length < least) return fail(least > 1 ? `Give at least ${least} ids.` : 'ids must be a list of item ids.')
    return [...new Set(v.map(x => this.find(x)))]
  }
  private box(it: Item): Args { const r = doc.inkRect(it); return { x: r2(r.x / this.mm), y: r2(r.y / this.mm), w: r2(r.w / this.mm), h: r2(r.h / this.mm) } }
  private off(it: Item): boolean {
    const s = doc.scene()
    const r = doc.inkRect(it)
    const e = this.mm * 0.3
    return r.x < -e || r.y < -e || r.x + r.w > s.width + e || r.y + r.h > s.height + e
  }
  private brief(it: Item): Args { return { id: idOf(it), name: nameOf(it), ...this.box(it), ...(this.off(it) ? { off_page: true } : {}) } }
  private at(x: unknown, y: unknown): Pt { return { x: num(x, 'x') * this.mm, y: num(y, 'y') * this.mm } }
  private full(it: Item): Args {
    const out: Args = { id: idOf(it), type: it.type, name: nameOf(it), ...this.box(it) }
    const near = (c: string) => (c.length === 9 && c.startsWith('#ff') ? '#' + c.slice(3) : c)
    if (it.symbol) out.key = catalogItem(it.symbol)?.key ?? it.symbol
    if (it.rotation) out.rotation = r2(it.rotation)
    if (it.opacity < 1) out.opacity = r2(it.opacity)
    if (it.type === 'text') Object.assign(out, { text: it.text, size: r2(it.size * (it.scale || 1) / this.pt), color: near(it.color) })
    if (hasPen(it)) Object.assign(out, it.pen.none ? { stroke: 'none' } : { stroke: near(it.pen.color), line_width: r2(it.pen.width / this.pt) }, it.pen.dash ? { dash: it.pen.dash } : {})
    if (fillable(it)) out.fill = it.brush ? ('gradient' in it.brush ? it.brush.gradient : near(it.brush.color)) : 'none'
    if ('label' in it && it.label) out.label = it.label
    if (isLine(it)) {
      const m = itemToParent(it)
      const [a, b] = [mapPt(m, { x: it.x1, y: it.y1 }), mapPt(m, { x: it.x2, y: it.y2 })]
      Object.assign(out, { x1: r2(a.x / this.mm), y1: r2(a.y / this.mm), x2: r2(b.x / this.mm), y2: r2(b.y / this.mm) })
    }
    if (it.type === 'group') {
      const [s, m] = [solidOf(it), modelOf(it)]
      if (s) out.solid = { color: s.color, material: s.material ?? 'plastic', azimuth: r2(s.az * 180 / Math.PI), elevation: r2(s.el * 180 / Math.PI) }
      else if (m) out.model = { as: m.repr, azimuth: r2(m.az * 180 / Math.PI), elevation: r2(m.el * 180 / Math.PI), ...(m.cells ? { cells: m.cells } : {}), ...(m.tilts ? { tilts: m.tilts } : {}) }
      else if (it.reaction) out.equation = toEquation(it.reaction as unknown as Reaction)
      else if (!it.symbol) out.children = it.children.map(c => nameOf(c)).slice(0, 12)
    }
    if (this.off(it)) out.off_page = true
    return out
  }
  private done(made: Item[], extra: Args = {}): ToolResult { doc.selectNew(made); doc.capture(); return { items: made.map(it => this.brief(it)), ...extra } }

  // ── looking ──
  t_get_status(): ToolResult {
    const st = getState()
    const s = st.scene
    return { app: 'kPaint', version: this.host.version, name: this.host.documentName(), path: st.path, unsaved_changes: st.dirty, page: { width_mm: r2(s.width / this.mm), height_mm: r2(s.height / this.mm), dpi: s.dpi },
      items: s.items.length, picked: st.sel.map(idOf), can_undo: st.canUndo, can_redo: st.canRedo, ...(st.start ? { note: 'The start page is showing; drawing goes to the blank page behind it.' } : {}) }
  }
  t_list_items(a: Args): ToolResult {
    const items = a.ids ? this.many(a.ids) : a.selected_only ? getState().sel : vectorItems(doc.scene())
    return { page_mm: [r2(doc.scene().width / this.mm), r2(doc.scene().height / this.mm)], count: items.length, items: items.slice(0, 400).map(it => this.full(it)), ...(items.length > 400 ? { note: 'Only the first 400 are listed.' } : {}) }
  }
  async t_render(a: Args): Promise<ToolResult> {
    const s = doc.scene()
    let rect: Rect = { x: 0, y: 0, w: s.width, h: s.height }
    if (a.region) {
      if (!Array.isArray(a.region) || a.region.length !== 4) fail('region must be [x, y, width, height].')
      const [x, y, w, h] = (a.region as unknown[]).map((v, i) => (i > 1 ? positive(v, 'region') : num(v, 'region')) * this.mm)
      rect = { x, y, w, h }
    }
    const max = Math.max(200, Math.min(2400, opt(a.max_pixels, 'max_pixels') ?? 1200))
    const image = await this.host.picture(rect, max, !!a.grid)
    const away = s.items.filter(it => this.off(it)).map(idOf)
    return { shows_mm: [rect.x, rect.y, rect.w, rect.h].map(v => r2(v / this.mm)), ...(away.length ? { off_page: away } : {}), image_png_base64: image }
  }
  t_find_objects(a: Args): ToolResult {
    const max = Math.max(1, Math.min(200, opt(a.limit, 'limit') ?? 40))
    const page = a.library ? PAGES.find(p => p.id === a.library || p.name === a.library) ?? fail(`No library '${String(a.library)}': ${PAGES.map(p => p.id).join(', ')}.`) : null
    if (a.query) {
      const hits = searchCatalog(String(a.query), 2000).filter(c => !page || c.page === page.name)
      return { found: hits.length, objects: hits.slice(0, max).map(c => ({ key: c.key, name: c.label, library: c.page })), ...(hits.length ? {} : { note: 'Nothing. Try one general word, or list a library.' }) }
    }
    if (page) return { library: page.name, categories: page.groups.map(g => ({ name: g.name, objects: g.items.slice(0, 120).map(i => `${i.key} — ${i.label}`), ...(g.items.length > 120 ? { more: g.items.length - 120 } : {}) })) }
    return { libraries: PAGES.map(p => ({ id: p.id, name: p.name, objects: p.groups.reduce((n, g) => n + g.items.length, 0), categories: p.groups.map(g => g.name) })) }
  }
  async t_list_my_objects(): Promise<ToolResult> {
    await loadMyObjects()
    return { objects: myObjects().map(o => ({ key: `mine:${o.folder ? o.folder.replaceAll(' / ', '/') + '/' : ''}${o.name}`, name: o.name, folder: o.folder })) }
  }
  t_list_page_sizes(): ToolResult { return { sizes: PRESETS.map(p => ({ id: p.id, name: p.name, group: p.group, width_mm: r2(p.px ? p.w / p.dpi * 25.4 : p.w), height_mm: r2(p.px ? p.h / p.dpi * 25.4 : p.h) })) } }
  t_list_examples(): ToolResult { return { examples: EXAMPLES } }
  async t_recent_files(): Promise<ToolResult> { return { files: await this.host.recent() } }
  t_list_commands(a: Args): ToolResult {
    const q = String(a.query ?? '').toLowerCase()
    return { commands: this.host.commands().filter(c => !q || `${c.id} ${c.text}`.toLowerCase().includes(q)) }
  }

  // ── drawing ──
  private shape(sp: Args, i: number): Item {
    const where = `shapes[${i}]`
    const kind = choice(sp.shape, SHAPES, `${where}.shape`)
    const n = (k: string) => { const v = opt(sp[k], `${where}.${k}`); return v === undefined ? undefined : v * this.mm }
    const need = (...keys: string[]) => { for (const k of keys) if (!given(sp[k])) fail(`${where}: a ${kind} needs ${keys.join(', ')}.`) }
    const spec: SymbolSpec = { shape: kind, stroke: given(sp.stroke) && sp.stroke !== 'none' ? colour(sp.stroke, `${where}.stroke`) : sp.stroke, width: (opt(sp.line_width, `${where}.line_width`) ?? 1) * this.pt }
    if (sp.stroke === null) delete spec.stroke
    let it: Item | null
    if (kind === 'line' || kind === 'arrow' || kind === 'dimension') {
      need('x1', 'y1', 'x2', 'y2')
      it = specToItem({ ...spec, shape: kind === 'dimension' ? 'line' : kind, x1: n('x1'), y1: n('y1'), x2: n('x2'), y2: n('y2') })
      if (it?.type === 'line' && kind === 'dimension') { const d = makeLine('dimension', it.x1, it.y1, it.x2, it.y2, it.pen); centerOrigin(d); it = d }
      if (it && sp.bend && kind !== 'dimension') { const [x, y] = pair(sp.bend, `${where}.bend`); const l = it as LineItem; l.bend = [x * this.mm * 2 - (l.x1 + l.x2) / 2, y * this.mm * 2 - (l.y1 + l.y2) / 2]; centerOrigin(l) }
    } else if (kind === 'text') {
      need('text', 'x', 'y')
      if (!String(sp.text).trim()) fail(`${where}: the text is empty.`)
      it = specToItem({ shape: 'text', text: String(sp.text), x: n('x'), y: n('y'), size: (given(sp.size) ? positive(sp.size, `${where}.size`) : 8) * this.pt, color: colour(sp.color ?? '#1a1a1a', `${where}.color`), bold: sp.bold, italic: sp.italic, family: sp.family ?? 'Helvetica', anchor: sp.anchor })
    } else if (kind === 'polygon' || kind === 'polyline') {
      if (!Array.isArray(sp.points) || sp.points.length < (kind === 'polygon' ? 3 : 2)) fail(`${where}: a ${kind} needs points, [[x, y], …].`)
      const pts = (sp.points as unknown[]).map(p => pair(p, `${where}.points`).map(v => v * this.mm) as [number, number])
      if (kind === 'polygon') it = specToItem({ ...spec, points: pts })
      else { const base = specToItem({ ...spec, shape: 'line' }) as { pen: PenDict }; it = makePath(pts.map(([x, y], k) => [k ? 'L' : 'M', x, y]) as Parameters<typeof makePath>[0], base.pen); centerOrigin(it) }
    } else if (kind === 'path') {
      need('d')
      const cmds = pathFromD(String(sp.d))
      if (cmds.length < 2 || cmds.some(c => c.slice(1).some(v => !Number.isFinite(v)))) fail(`${where}.d is not SVG path data.`)
      const base = specToItem({ ...spec, shape: 'line' }) as { pen: PenDict }
      it = makePath(cmds.map(c => c.map((v, k) => (k ? (v as number) * this.mm : v))) as typeof cmds, base.pen)
      centerOrigin(it)
    } else {
      need('x', 'y', 'w')
      const w = positive(sp.w, `${where}.w`)
      const h = kind === 'circle' ? w : given(sp.h) ? positive(sp.h, `${where}.h`) : w
      it = specToItem({ ...spec, x: n('x'), y: n('y'), w: w * this.mm, h: h * this.mm, radius: n('radius') ?? 2 * this.mm })
    }
    if (!it) return fail(`${where}: could not draw it.`)
    this.look(it, { ...sp, stroke: undefined, line_width: undefined, ...(kind === 'text' ? { size: undefined, color: undefined, bold: undefined, italic: undefined, family: undefined } : {}) }, where)
    return it
  }

  // Colours, text and the like, on an item or all of a group.
  private look(it: Item, a: Args, where: string): void {
    if (given(a.opacity)) it.opacity = Math.max(0, Math.min(1, num(a.opacity, `${where}.opacity`)))
    if (given(a.rotation)) { doc.recenter(it); it.rotation = num(a.rotation, `${where}.rotation`) % 360 }
    if (it.type === 'group' && (it.solid || it.model || it.reaction) && ['stroke', 'fill', 'line_width', 'dash'].some(k => given(a[k]))) fail(`${where}: this is a 3D object, a molecule or a reaction; use configure_3d or draw_reaction.`)
    const paint = (x: Item) => {
      if (x.type === 'group') { x.children.forEach(paint); return }
      if (x.type === 'image') return
      if (x.type === 'text') {
        if (given(a.text)) x.text = String(a.text)
        if (given(a.size)) { x.size = positive(a.size, `${where}.size`) * this.pt; x.scale = 1 }
        const c = a.color ?? a.stroke
        if (given(c) && c !== 'none') x.color = colour(c, `${where}.color`)
        for (const k of ['bold', 'italic'] as const) if (given(a[k])) x[k] = !!a[k]
        if (given(a.family)) x.family = String(a.family)
        doc.recenter(x)
        return
      }
      if (['stroke', 'line_width', 'dash'].some(k => given(a[k]))) {
        const pen: PenDict = { ...x.pen }
        if (a.stroke === 'none') pen.none = true
        else if (given(a.stroke)) { delete pen.none; pen.color = colour(a.stroke, `${where}.stroke`) }
        if (given(a.line_width)) pen.width = positive(a.line_width, `${where}.line_width`) * this.pt
        if (given(a.dash)) { const d = choice(a.dash, DASHES, `${where}.dash`); if (d === 'solid') delete pen.dash; else pen.dash = d as PenDict['dash'] }
        x.pen = pen
      }
      if (isLine(x)) { if (given(a.head) && x.type === 'arrow') x.head = choice(a.head, HEADS, `${where}.head`); return }
      if (given(a.fill)) {
        const f = a.fill as Args
        if (typeof f === 'object') {
          x.brush = { gradient: { kind: choice(f.kind ?? 'linear', ['linear', 'radial', 'sun'], `${where}.fill.kind`), c1: colour(f.c1 ?? '#4aa3ff', `${where}.fill.c1`), c2: colour(f.c2 ?? '#ffffff', `${where}.fill.c2`), angle: opt(f.angle, `${where}.fill.angle`) ?? 90 } }
        } else x.brush = a.fill === 'none' ? null : { color: colour(a.fill, `${where}.fill`) }
      }
      if (x.type === 'path') return
      if (given(a.label)) { x.label = String(a.label); if (!given(a.label_size) && !x.labelSize) x.labelSize = 8 * this.pt }
      if (given(a.label_size)) x.labelSize = positive(a.label_size, `${where}.label_size`) * this.pt
      const lc = a.label_color ?? (given(a.label) || x.label ? a.color : undefined)
      if (given(lc)) x.labelColor = colour(lc, `${where}.label_color`)
      if (given(a.bold)) x.labelBold = !!a.bold
      if (given(a.italic)) x.labelItalic = !!a.italic
      if (given(a.family)) x.labelFamily = String(a.family)
    }
    paint(it)
  }

  t_draw(a: Args): ToolResult {
    const made = list(a.shapes, 'shapes').map((sp, i) => this.shape(sp, i))
    const s = doc.scene()
    s.items.push(...made)
    if (a.group && made.length > 1) { const g = groupItems(s, made); if (g) return this.done([g]) }
    return this.done(made)
  }
  async t_place_objects(a: Args): Promise<ToolResult> {
    const wanted = list(a.objects, 'objects')
    if (wanted.some(o => String(o.key).startsWith('mine:'))) await loadMyObjects()
    const s = doc.scene()
    const made: Item[] = []
    for (const [i, o] of wanted.entries()) {
      const where = `objects[${i}]`
      const key = String(o.key ?? '')
      let p: Placing | null
      if (key.startsWith('mine:')) {
        const m = myObjects().find(x => `mine:${x.folder ? x.folder.replaceAll(' / ', '/') + '/' : ''}${x.name}` === key)
        p = m ? { kind: 'object', name: m.name, svg: m.svg } : null
      } else p = catalogItem(key) ? fromKey(key) : null
      if (!p) { const near = searchCatalog(key.split(':').pop()!.replaceAll('_', ' '), 5).map(c => c.key); return fail(`${where}: no object '${key}'.${near.length ? ` Did you mean ${near.join(', ')}?` : ' Search with find_objects.'}`) }
      const at = this.at(o.x, o.y)
      const it = build(p, s, at, given(o.size) ? positive(o.size, `${where}.size`) * this.mm / (given(o.cells) ? Math.max(...cellCounts(o.cells)) : 1) : undefined) ?? fail(`${where}: could not draw ${key}.`)
      this.three(it, o, where)
      if (given(o.rotation) || given(o.opacity)) this.look(it, { rotation: o.rotation, opacity: o.opacity }, where)
      centre(it, at)
      s.items.push(it)
      made.push(it)
      if (given(o.caption) && String(o.caption).trim()) {
        const r = doc.inkRect(it)
        const t = specToItem({ shape: 'text', text: String(o.caption), size: (opt(o.caption_size, `${where}.caption_size`) ?? 8) * this.pt, family: 'Helvetica', x: 0, y: 0 })!
        centre(t, { x: r.x + r.w / 2, y: r.y + r.h + boundingRect(t).h / 2 + this.mm * 0.3 })
        s.items.push(t)
        made.push(t)
      }
    }
    return this.done(made)
  }
  // What only 3D objects have.
  private three(it: Item, a: Args, where: string): void {
    const view = given(a.view) ? VIEWS[VIEW_NAMES.indexOf(choice(a.view, VIEW_NAMES, `${where}.view`))] : null
    const turned = view || given(a.azimuth) || given(a.elevation)
    const [solid, model] = [solidOf(it), it.type === 'group' ? modelOf(it) : null]
    if (['color', 'material', 'shadow'].some(k => given(a[k]))) {
      if (!solid) fail(`${where}: only 3D solids have a colour, a material and a shadow.`)
      changeSolid(it as GroupItem, { ...(given(a.color) ? { color: '#' + colour(a.color, `${where}.color`).slice(3) } : {}), ...(given(a.material) ? { material: choice(a.material, Object.keys(MATERIALS), `${where}.material`) } : {}), ...(given(a.shadow) ? { shadow: !!a.shadow } : {}) })
    }
    if (given(a.as) || given(a.cells) || given(a.tilts)) {
      if (!model) return fail(`${where}: this is not a molecule or a crystal.`)
      if (given(a.cells)) { if (!stacks(it)) fail(`${where}: ${nameOf(it)} does not stack.`); if (!changeModel(it as GroupItem, { cells: cellCounts(a.cells) })) fail(`${where}: could not stack it.`) }
      if (given(a.tilts)) {
        const cells = modelOf(it)!.cells ?? [1, 1, 1]
        for (const [k, t] of Object.entries(a.tilts as Args)) {
          const at = k.split(',').map(Number)
          if (at.length !== 3 || at.some((n, q) => !Number.isInteger(n) || n < 0 || n >= cells[q])) fail(`${where}: no cell "${k}" in ${cells.join(' × ')} (counted from 0).`)
          if (!Array.isArray(t) || t.length !== 3) fail(`${where}: a tilt is [rx, ry, rz].`)
          for (const v of t as unknown[]) num(v, `${where}.tilts`)
        }
        changeModel(it as GroupItem, { tilts: a.tilts as Record<string, number[]> })
      }
      if (given(a.as)) { if (isLattice(it) && !['3d', 'space_filling', 'sticks'].includes(String(a.as))) fail(`${where}: a crystal has no such formula.`); changeModel(it as GroupItem, { repr: choice(a.as, REPRS, `${where}.as`) }) }
    }
    if (turned) {
      if (!canTurn(it)) return fail(`${where}: ${nameOf(it)} is flat and cannot be turned in 3D.`)
      const now = solidOf(it) ?? modelOf(it)!
      const deg = (v: unknown, k: string, was: number) => (given(v) ? num(v, `${where}.${k}`) * Math.PI / 180 : was)
      turn(it, view ? view[1] : deg(a.azimuth, 'azimuth', now.az), view ? view[2] : deg(a.elevation, 'elevation', now.el))
    }
    doc.touch(it)
  }
  t_place_molecule(a: Args): ToolResult {
    let atoms: Atom3[], bonds: Bond[], name: string
    if (given(a.atoms)) {
      if (!Array.isArray(a.atoms) || !a.atoms.length || a.atoms.length > 400) fail('atoms must be a list of 1 to 400 [element, x, y, z].')
      atoms = (a.atoms as unknown[][]).map((t, i) => (Array.isArray(t) && /^[A-Z][a-z]?$/.test(String(t[0])) ? [String(t[0]), num(t[1], `atoms[${i}]`), num(t[2], `atoms[${i}]`), num(t[3], `atoms[${i}]`)] : fail(`atoms[${i}] must be [element, x, y, z].`)))
      bonds = (Array.isArray(a.bonds) ? a.bonds as unknown[][] : []).map((b, i) => {
        const [p, q, o] = [num(b?.[0], `bonds[${i}]`), num(b?.[1], `bonds[${i}]`), given(b?.[2]) ? num(b[2], `bonds[${i}]`) : 1]
        return Number.isInteger(p) && Number.isInteger(q) && p !== q && atoms[p] && atoms[q] && [1, 2, 3].includes(o) ? [p, q, o] : fail(`bonds[${i}] must be [atom, atom, order] with atoms from 0 to ${atoms.length - 1}.`)
      })
      name = String(a.name ?? 'Molecule')
    } else {
      const r = buildMolecule(String(a.molecule ?? ''))
      if ('error' in r) return fail(`'${String(a.molecule ?? '')}': ${r.error}. Try find_objects with library "molecules", or a SMILES.`)
      atoms = r.mol.atoms; bonds = r.mol.bonds; name = String(a.name ?? (r.mol.label || a.molecule))
    }
    const at = this.at(a.x, a.y)
    const it = build({ kind: 'molecule', name, atoms, bonds, repr: given(a.as) ? choice(a.as, REPRS, 'as') : '3d' }, doc.scene(), at, given(a.size) ? positive(a.size, 'size') * this.mm : undefined) ?? fail('Could not draw it.')
    doc.scene().items.push(it)
    return this.done([it])
  }
  t_draw_reaction(a: Args): ToolResult {
    const old = given(a.id) ? this.find(a.id) : null
    if (old && !(old.type === 'group' && old.reaction)) fail(`Item ${String(a.id)} is not a reaction.`)
    let rxn: Reaction
    try { rxn = parseEquation(String(a.equation ?? '')) } catch (e) { return fail(message(e)) }
    if (!rxn.reactants.length || !rxn.products.length) fail('A reaction needs something on both sides of its arrow.')
    if (given(a.style)) rxn.style = choice(a.style, STYLES.map(s => s[0]), 'style')
    if (given(a.arrow)) rxn.arrow = choice(a.arrow, ARROWS.map(x => x[0]), 'arrow')
    if (given(a.names)) rxn.labels = !!a.names
    if (given(a.states)) rxn.states = !!a.states
    const trouble = a.balance === false ? null : autoBalance(rxn)
    const s = doc.scene()
    const where = given(a.x) || given(a.y) ? this.at(a.x ?? s.width / 2 / this.mm, a.y ?? s.height / 2 / this.mm) : undefined
    const g = placeReaction(rxn, old as GroupItem | null, where, given(a.width) ? positive(a.width, 'width') * this.mm : undefined)
    return { items: [this.brief(g)], equation: toEquation(rxn), balance: balanceText(rxn).text, ...(trouble ? { not_balanced_because: trouble } : {}) }
  }

  // ── changing ──
  t_update_items(a: Args): ToolResult {
    const ups = list(a.updates, 'updates')
    const items = ups.map(u => this.find(u.id))
    ups.forEach((u, i) => {
      const it = items[i]
      const where = `updates[${i}]`
      const mm = (k: string) => { const v = opt(u[k], `${where}.${k}`); return v === undefined ? undefined : v * this.mm }
      if (given(u.text) && it.type !== 'text') fail(`${where}: this is no text; the text of a shape is its label.`)
      if (given(u.label) && !['rect', 'ellipse', 'roundrect', 'arc', 'polygon'].includes(it.type)) fail(`${where}: a ${it.type} takes no label.`)
      if (['x1', 'y1', 'x2', 'y2'].some(k => given(u[k]))) {
        if (!isLine(it)) return fail(`${where}: only lines have ends.`)
        const m = itemToParent(it)
        const [p, q] = [mapPt(m, { x: it.x1, y: it.y1 }), mapPt(m, { x: it.x2, y: it.y2 })]
        const bend = it.bend ? mapPt(m, { x: it.bend[0], y: it.bend[1] }) : null
        Object.assign(it, { x1: mm('x1') ?? p.x, y1: mm('y1') ?? p.y, x2: mm('x2') ?? q.x, y2: mm('y2') ?? q.y, pos: { x: 0, y: 0 }, rotation: 0, scale: 1 })
        if (bend) it.bend = [bend.x, bend.y]
        delete it.matrix
        centerOrigin(it)
      }
      this.look(it, u, where)
      const r = doc.inkRect(it)
      if (given(u.w) || given(u.h)) {
        const whole = it.type === 'group' || it.type === 'image' || it.type === 'text'
        const w = given(u.w) ? positive(u.w, `${where}.w`) * this.mm : undefined
        const h = given(u.h) ? positive(u.h, `${where}.h`) * this.mm : undefined
        const [kx, ky] = [w === undefined ? undefined : w / Math.max(r.w, 1e-6), h === undefined ? undefined : h / Math.max(r.h, 1e-6)]
        doc.scaleItem(it, kx ?? (whole ? ky! : 1), ky ?? (whole ? kx! : 1), { x: r.x, y: r.y })
      }
      const n = doc.inkRect(it)
      const [cx, cy] = [mm('cx'), mm('cy')]
      const x = cx !== undefined ? cx - n.w / 2 : (mm('x') ?? n.x) + (mm('dx') ?? 0)
      const y = cy !== undefined ? cy - n.h / 2 : (mm('y') ?? n.y) + (mm('dy') ?? 0)
      it.pos = { x: it.pos.x + x - n.x, y: it.pos.y + y - n.y }
      doc.touch(it)
    })
    doc.capture()
    return { items: [...new Set(items)].map(it => this.brief(it)) }
  }
  t_configure_3d(a: Args): ToolResult {
    const items = this.many(a.ids)
    for (const it of items) this.three(it, a, `item ${idOf(it)}`)
    doc.capture()
    return { items: items.map(it => this.brief(it)) }
  }
  t_delete_items(a: Args): ToolResult { const items = this.many(a.ids); removeItems(doc.scene(), items); doc.select([]); doc.capture(); return { deleted: items.length } }
  async t_draw_equation(a: Args): Promise<ToolResult> {
    const old = given(a.id) ? this.find(a.id) : null
    if (old && !(old.type === 'group' && old.equation)) fail(`Item ${String(a.id)} is not an equation.`)
    const tex = cleanTex(String(a.tex ?? ''))
    if (!tex.trim()) fail('The equation is empty.')
    const bad = unknownTex(tex)
    const was = old?.type === 'group' ? (old.equation as EquationTag).size : 0
    const size = given(a.size) ? positive(a.size, 'size') * doc.scene().dpi / 72 : was || 10 * doc.scene().dpi / 72
    const g = await placeEquation(tex, size, old as GroupItem | null, this.spot(a)) ?? fail('There is nothing to draw in it.')
    return { items: [this.brief(g)], ...(bad.length ? { not_known: bad } : {}) }
  }
  t_draw_graph(a: Args): ToolResult {
    const old = given(a.id) ? this.find(a.id) : null
    if (old && !(old.type === 'group' && old.plot)) fail(`Item ${String(a.id)} is not a graph.`)
    const cols = readTable(String(a.table ?? ''))
    if (!cols.some(c => c.v.some(v => typeof v === 'number'))) fail('There are no numbers in the table.')
    const p = firstPlot(cols)
    const k = this.mm
    if (given(a.width)) { p.w = positive(a.width, 'width') * k; if (!given(a.height)) p.h = p.w * 0.72 }
    if (given(a.height)) p.h = positive(a.height, 'height') * k
    if (given(a.font_size)) p.size = positive(a.font_size, 'font_size') * doc.scene().dpi / 72
    if (given(a.kind)) { const kind = choice(a.kind, ['line', 'points', 'both', 'bars', 'area'], 'kind') as CurveKind; p.curves.forEach(c => { c.kind = kind }) }
    if (given(a.x_label)) p.x.label = String(a.x_label)
    if (given(a.y_label)) p.y.label = String(a.y_label)
    if (given(a.title)) p.title = String(a.title)
    for (const [axis, side] of [[p.x, 'x'], [p.y, 'y']] as const) { axis.min = opt(a[`${side}_min`], `${side}_min`) ?? axis.min; axis.max = opt(a[`${side}_max`], `${side}_max`) ?? axis.max; if (given(a[`log_${side}`])) axis.log = !!a[`log_${side}`] }
    if (given(a.reverse_x)) p.x.flip = !!a.reverse_x
    if (given(a.grid)) p.grid = !!a.grid
    if (given(a.legend)) p.legend = choice(a.legend, ['none', 'tr', 'tl', 'br', 'bl'], 'legend') as Plot['legend']
    const g = placePlot(p, old as GroupItem | null, this.spot(a)) ?? fail('There is nothing to draw in it.')
    return { items: [this.brief(g)], columns: cols.map(c => c.name) }
  }
  t_draw_structure(a: Args): ToolResult {
    let f: ReturnType<typeof readStructure>
    try { f = readStructure(`structure.${choice(a.format, ['cif', 'mol', 'sdf', 'xyz', 'pdb'], 'format')}`, String(a.text ?? '')) } catch (e) { return fail(message(e)) }
    const kinds = f.shapes.map(q => q.kind)
    const q = given(a.show) ? f.shapes.find(x => x.kind === a.show) ?? fail(`This file can be shown as: ${kinds.join(', ')}.`) : f.shapes[0]
    const shape = a.hydrogens === false ? withoutHydrogens(q.shape) : q.shape
    const repr = given(a.as) ? choice(a.as, REPR_MODES.map(r => r[0]), 'as') : q.kind === 'trace' ? 'sticks' : '3d'
    const g = placeStructure({ name: String(a.name ?? f.name), atoms: shape.atoms, bonds: shape.bonds, edges: shape.edges, repr, ...(given(a.width) ? { box: positive(a.width, 'width') * this.mm } : {}) }, this.spot(a)) ?? fail('It could not be drawn.')
    return { items: [this.brief(g)], atoms: shape.atoms.length, can_show: kinds, ...(f.notes.length ? { notes: f.notes } : {}) }
  }
  t_combine_items(a: Args): ToolResult {
    const op = ({ join: 'unite', cut_out: 'cutout', overlap: 'intersect', exclude: 'exclude' } as const)[choice(a.how, ['join', 'cut_out', 'overlap', 'exclude'], 'how') as 'join']
    const made = combineItems(this.many(a.ids, 2), op)
    return typeof made === 'string' ? fail(made) : { items: [this.brief(made)] }
  }
  t_check_figure(a: Args): ToolResult {
    const j = journalOf(String(a.journal)) ?? fail(`journal is one of ${JOURNALS.map(x => x.id).join(', ')}.`)
    const s = doc.scene()
    if (a.fix) { repair(s, j); doc.capture() }
    return { asked: { letters_pt: j.text, lines_pt: j.line, pictures_dpi: j.photo, widths_mm: j.widths, height_mm: j.height }, found: checkFigure(s, j).map(i => ({ problem: i.kind, worst: r2(i.worst), items: i.items.map(idOf) })), note: 'General values of the publisher; the journal\'s own page has the last word.' }
  }
  private spot(a: Args) { const s = doc.scene(); return given(a.x) || given(a.y) ? this.at(a.x ?? s.width / 2 / this.mm, a.y ?? s.height / 2 / this.mm) : { x: s.width / 2, y: s.height / 2 } }
  t_group_items(a: Args): ToolResult { const g = groupItems(doc.scene(), this.many(a.ids, 2)) ?? fail('Give two items or more.'); return this.done([g]) }
  t_ungroup_items(a: Args): ToolResult {
    const items = this.many(a.ids)
    const flat = items.find(it => it.type !== 'group')
    if (flat) fail(`Item ${idOf(flat)} is not a group.`)
    return this.done(ungroupItems(doc.scene(), items as GroupItem[]))
  }
  t_order_items(a: Args): ToolResult {
    const to = choice(a.to, ['front', 'forward', 'backward', 'back'], 'to')
    const s = doc.scene()
    const order = vectorItems(s)
    const items = this.many(a.ids).sort((p, q) => order.indexOf(p) - order.indexOf(q))
    if (to === 'forward' || to === 'back') items.reverse()
    for (const it of items) reorder(s, it, to)
    doc.capture()
    return { bottom_to_top: vectorItems(s).map(idOf) }
  }
  t_align_items(a: Args): ToolResult {
    const how = choice(a.how, ['left', 'center', 'right', 'top', 'middle', 'bottom', 'space_across', 'space_down'], 'how')
    const items = this.many(a.ids, how.startsWith('space') ? 3 : 1)
    doc.select(items)
    if (how.startsWith('space')) doc.distribute(how === 'space_across')
    else doc.align(how)
    return { items: items.map(it => this.brief(it)) }
  }
  t_select_items(a: Args): ToolResult { const items = Array.isArray(a.ids) && !a.ids.length ? [] : this.many(a.ids); doc.selectNew(items); return { picked: items.map(idOf) } }
  private pageSize(a: Args): { w: number, h: number } | null {
    if (given(a.preset)) {
      const p = PRESETS.find(x => x.id === a.preset || x.name === a.preset) ?? fail(`No page size '${String(a.preset)}': see list_page_sizes.`)
      const k = p.px ? 25.4 / p.dpi : 1
      return { w: p.w * k, h: p.h * k }
    }
    if (!given(a.width) && !given(a.height)) return null
    const s = doc.scene()
    const size = { w: given(a.width) ? positive(a.width, 'width') : s.width / this.mm, h: given(a.height) ? positive(a.height, 'height') : s.height / this.mm }
    return size.w <= 1500 && size.h <= 1500 ? size : fail('A page is at most 1500 mm on a side.')
  }
  t_set_page(a: Args): ToolResult {
    const size = this.pageSize(a)
    if (!size && !a.fit) fail('Give preset, width and height, or fit.')
    if (size) doc.resizePage(Math.round(size.w * this.mm), Math.round(size.h * this.mm), doc.scene().dpi, !!a.scale_content)
    else { if (!(contentRect(doc.scene()).w > 0)) fail('There is nothing to fit the page to.'); doc.fitPage() }
    const s = doc.scene()
    return { page_mm: [r2(s.width / this.mm), r2(s.height / this.mm)], off_page: s.items.filter(it => this.off(it)).map(idOf) }
  }
  private steps(a: Args, can: () => boolean, go: () => void): ToolResult {
    let n = 0
    for (const max = Math.max(1, Math.min(50, opt(a.steps, 'steps') ?? 1)); n < max && can(); n++) go()
    return { steps: n, items: doc.scene().items.length, ...(n ? { note: 'Item ids are new: call list_items.' } : {}) }
  }
  t_undo(a: Args): ToolResult { return this.steps(a, () => getState().canUndo, doc.undo) }
  t_redo(a: Args): ToolResult { return this.steps(a, () => getState().canRedo, doc.redo) }
  async t_run_command(a: Args): Promise<ToolResult> {
    const id = String(a.id ?? '')
    if (!this.host.commands().some(c => c.id === id)) return fail(`No command '${id}': see list_commands.`)
    // A command that asks the user something ends when they answer.
    const over = await Promise.race([this.host.runCommand(id).then(() => true), new Promise<boolean>(r => setTimeout(() => r(false), 2500))])
    return over ? { ran: id } : { ran: id, note: 'It is waiting for the user in the app.' }
  }

  // ── drawings ──
  private mayReplace(a: Args): void {
    if (getState().dirty && !a.discard_unsaved_changes) fail(`“${this.host.documentName()}” has unsaved changes. Save it first, or ask the user before passing discard_unsaved_changes.`)
  }
  async t_new_drawing(a: Args): Promise<ToolResult> {
    const size = given(a.width) || given(a.height) ? this.pageSize({ width: a.width, height: a.height }) : null
    if (given(a.preset)) this.pageSize(a)
    this.mayReplace(a)
    const p = given(a.preset) ? PRESETS.find(x => x.id === a.preset || x.name === a.preset)!.id : null
    await this.host.newDrawing(p, size)
    return this.t_get_status()
  }
  async t_open_example(a: Args): Promise<ToolResult> {
    if (!EXAMPLES.some(e => e.id === a.id)) fail(`No example '${String(a.id)}': see list_examples.`)
    this.mayReplace(a)
    await this.host.openExample(String(a.id))
    return this.t_get_status()
  }
  async t_save_drawing(): Promise<ToolResult> {
    const { path } = getState()
    if (!path) return fail('This drawing has no file yet. Use save_as with a path, or ask the user where to keep it.')
    if (!(await this.host.save(path))) fail(`Could not write ${path}.`)
    return { saved: path }
  }
  private async mayWrite(a: Args, endings: string[]): Promise<string> {
    const path = String(a.path ?? '')
    if (!/^(\/|[A-Za-z]:[\\/]|\\\\)/.test(path)) fail('path must be absolute.')
    if (!endings.some(e => path.toLowerCase().endsWith('.' + e))) fail(`path must end in ${endings.map(e => '.' + e).join(', ')}.`)
    if (!a.overwrite && path !== getState().path && await this.host.exists(path)) fail(`${path} exists already. Choose another name, or pass overwrite if the user agrees.`)
    return path
  }
  async t_open_drawing(a: Args): Promise<ToolResult> {
    const path = String(a.path ?? '')
    if (!/\.(svg|kpaint)$/i.test(path)) fail('path must end in .svg or .kpaint.')
    this.mayReplace(a)
    await this.host.open(path)
    return this.t_get_status()
  }
  async t_save_as(a: Args): Promise<ToolResult> { const path = await this.mayWrite(a, ['svg']); if (!(await this.host.save(path))) fail(`Could not write ${path}.`); return { saved: path } }
  async t_export_drawing(a: Args): Promise<ToolResult> {
    const path = await this.mayWrite(a, ['png', 'tif', 'jpg', 'pdf', 'eps', 'svg'])
    if (path === getState().path) fail('That is the drawing\'s own file: a plain picture would replace it. Choose another name.')
    const dpi = opt(a.dpi, 'dpi') ?? 300
    if (dpi < 36 || dpi > 1200) fail('dpi goes from 36 to 1200.')
    await this.host.export(path, { dpi, transparent: !!a.transparent, crop: !!a.crop })
    return { exported: path }
  }
  async t_insert_picture(a: Args): Promise<ToolResult> {
    const at = this.at(a.x, a.y)
    const it = await this.host.readPicture(String(a.path ?? '')) ?? fail('That is not a picture kPaint can read.')
    const s = doc.scene()
    const r = doc.inkRect(it)
    const k = given(a.width) ? positive(a.width, 'width') * this.mm / r.w : Math.min(1, s.width * 0.7 / r.w, s.height * 0.7 / r.h)
    doc.scaleItem(it, k, k, { x: 0, y: 0 })
    centre(it, at)
    s.items.push(it)
    return this.done([it])
  }
}
const message = (e: unknown) => (e instanceof Error ? e.message : String(e))
