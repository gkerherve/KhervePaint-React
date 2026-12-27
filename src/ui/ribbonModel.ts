// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// The ribbon as plain data, in the family's shape (kTeX's and kBook's
// ribbonModel.ts): COMMANDS says what there is, RIBBON_TABS lays it out,
// app/actions.tsx does it. `&` marks the menu mnemonic.
import { LANGUAGES } from '../i18n/index.ts'
import { REPR_MODES } from '../core/mol/repr.ts'
import { MATERIALS } from '../core/three/solids.ts'
import { SOLID_CATEGORIES, MESHES } from '../core/three/mesh.ts'
import { CRYSTAL_CATEGORIES, crystalLabel } from '../core/three/models.ts'
import { PAGES } from '../app/catalog.ts'

export interface MenuItem {
  text: string
  detail?: string
  icon?: string
  iconArg?: string
  command?: string
  checkable?: boolean
  checked?: boolean
  disabled?: boolean
  items?: MenuEntry[]
}

// A string is '-' (separator) or a command id.
export type MenuEntry = MenuItem | string

export interface Command {
  id: string
  text: string
  // A shorter name for the ribbon, where its group says the rest.
  ribbon?: string
  icon?: string
  iconArg?: string
  shortcut?: string
  tooltip?: string
  checkable?: boolean
  checked?: boolean
  // Exclusive group (QActionGroup).
  group?: string
  // 'split': the button runs the command, its arrow opens the menu;
  // 'instant': the button only opens the menu.
  popup?: 'split' | 'instant'
  menu?: MenuEntry[]
}

// The controls that are more than a button (ui/StyleTools.tsx).
export type Widget = { widget: 'line' | 'fill' | 'font' | 'solidcolor' | 'pagesize' }
export type RibbonItem = string | Widget

export interface RibbonGroup {
  label: string
  large?: RibbonItem[]
  rows?: RibbonItem[][]
  // Labels beside the small icons.
  text?: boolean
  // Never shrunk when the window is narrow.
  keep?: boolean
}

// A contextual tab belongs to what is picked.
export type ContextKind = 'solid' | 'molecule' | 'crystal' | 'reaction' | 'image' | 'shape'

export interface RibbonTab {
  name: string
  context?: ContextKind
  groups: RibbonGroup[]
}

const SHAPES: [string, string][] = [['rect', 'Rectangle'], ['roundrect', 'Rounded rectangle'], ['circle', 'Circle'], ['ellipse', 'Ellipse'], ['triangle', 'Triangle'],
  ['right_triangle', 'Right triangle'], ['diamond', 'Diamond shape'], ['parallelogram', 'Parallelogram'], ['trapezoid', 'Trapezoid'], ['pentagon', 'Pentagon'], ['hexagon', 'Hexagon'],
  ['heptagon', 'Heptagon'], ['octagon', 'Octagon'], ['star', 'Star, 5 points'], ['star6', 'Star, 6 points'], ['plus', 'Cross'], ['chevron', 'Chevron'], ['arrow_right', 'Block arrow'],
  ['lightning', 'Lightning bolt'], ['house', 'House'], ['halfcircle', 'Half circle'], ['quartercircle', 'Quarter circle']]
const ATOMS: [string, string][] = [['C', 'Carbon'], ['H', 'Hydrogen'], ['O', 'Oxygen'], ['N', 'Nitrogen'], ['S', 'Sulfur'], ['P', 'Phosphorus'], ['F', 'Fluorine'], ['Cl', 'Chlorine'], ['Br', 'Bromine'],
  ['I', 'Iodine'], ['OH', 'Hydroxyl'], ['NH2', 'Amine'], ['CH3', 'Methyl'], ['COOH', 'Carboxylic acid'], ['NO2', 'Nitro'], ['Si', 'Silicon'], ['B', 'Boron'], ['Na', 'Sodium'], ['Li', 'Lithium'], ['R', 'R group']]
const BONDS: [string, string, string][] = [['chem_single', 'single', 'Single bond'], ['chem_double', 'double', 'Double bond'], ['chem_triple', 'triple', 'Triple bond'], ['chem_wedge', 'wedge', 'Wedge bond (towards you)'],
  ['chem_hash', 'hash', 'Hash bond (away from you)'], ['chem_hbond', 'hbond', 'Hydrogen bond'], ['chem_chain', 'chain', 'Chain of bonds, click by click']]
const HEADS: [string, string][] = [['filled', 'Filled'], ['open', 'Open'], ['stealth', 'Stealth'], ['double', 'Both ends']]
const DASHES: [string, string][] = [['solid', 'Solid'], ['dash', 'Dashed'], ['dot', 'Dotted'], ['dashdot', 'Dash-dot']]
export const VIEW_NAMES = ['Isometric', 'Front', 'Back', 'Left', 'Right', 'Top', 'Bottom']

const tool = (id: string, text: string, icon: string, tooltip = '', shortcut?: string, ribbon?: string): Command =>
  ({ id: `tool:${id}`, text, icon, tooltip, shortcut, ribbon, checkable: true, group: 'tool' })
const item = (text: string, command: string, icon?: string, iconArg?: string): MenuItem => ({ text, command, icon, iconArg })

const cmds: Command[] = [
  // File
  { id: 'new', text: '&New drawing', ribbon: 'New', icon: 'new', shortcut: 'Ctrl+N', popup: 'split', menu: [], tooltip: 'A blank page of the size used last; the arrow offers the others' },
  { id: 'open', text: '&Open…', ribbon: 'Open', icon: 'open', shortcut: 'Ctrl+O', popup: 'split', menu: [], tooltip: 'Open an SVG or an old .kpaint drawing' },
  { id: 'save', text: '&Save', icon: 'save', shortcut: 'Ctrl+S', tooltip: 'Save as SVG: any program shows it, and kPaint opens it with every object editable' },
  { id: 'save_as', text: 'Save &As…', ribbon: 'Save As', icon: 'save_as', shortcut: 'Ctrl+Shift+S' },
  { id: 'export', text: 'Export…', ribbon: 'Export', icon: 'export', shortcut: 'Ctrl+E', tooltip: 'PNG, TIFF, JPEG, PDF, EPS or SVG at the resolution your journal asks for' },
  { id: 'beside_menu', text: 'Picture beside the drawing', ribbon: 'Keep Beside', icon: 'image', popup: 'instant', tooltip: 'For a document that shows this drawing: a PDF or PNG of the same name, written again at each save', menu: [item('PDF', 'beside:pdf'), item('PNG', 'beside:png')] },
  { id: 'print', text: 'Print…', ribbon: 'Print', icon: 'print', shortcut: 'Ctrl+P', tooltip: 'Print the drawing at its real size' },
  { id: 'check', text: 'Check for a journal…', ribbon: 'Journal Check', icon: 'check', tooltip: 'Letters too small, lines too thin or pictures too coarse for the journal' },
  { id: 'copy_picture', text: 'Copy as picture', ribbon: 'Copy Picture', icon: 'copy_picture', shortcut: 'Ctrl+Shift+C', tooltip: 'Put the picked objects, or the whole page, on the clipboard as a picture' },
  { id: 'start_page', text: 'Start page', icon: 'start_page' },
  { id: 'examples', text: 'Example drawings', ribbon: 'Example Drawings', icon: 'examples' },
  // Edit
  { id: 'undo', text: '&Undo', icon: 'undo', shortcut: 'Ctrl+Z' }, { id: 'redo', text: '&Redo', icon: 'redo', shortcut: 'Ctrl+Shift+Z' },
  { id: 'paste', text: 'Paste', icon: 'paste', tooltip: 'Paste objects or a picture' }, { id: 'cut', text: 'Cut', icon: 'cut' }, { id: 'copy', text: 'Copy', icon: 'copy' },
  { id: 'duplicate', text: 'Duplicate', icon: 'duplicate', shortcut: 'Ctrl+D' }, { id: 'delete', text: 'Delete', icon: 'delete', tooltip: 'Delete what is picked (Delete or Backspace)' },
  { id: 'select_all', text: 'Select all', icon: 'pointer', shortcut: 'Ctrl+A' },
  // Tools
  tool('pointer', 'Select', 'pointer', 'Pick, move, resize and turn objects. Double-click edits one', 'V'),
  tool('hand', 'Move the view', 'hand', 'Drag the page about. Holding Space does it with any tool', 'H', 'Pan'),
  tool('pencil', 'Pencil', 'pencil', 'Draw by hand; the line is smoothed and stays editable', 'P'),
  tool('brush', 'Brush', 'brush', 'A stroke that swells and thins with speed or pen pressure', 'B'),
  tool('marker', 'Highlighter', 'marker', 'A broad see-through stroke', 'Shift+H'),
  tool('eraser', 'Eraser', 'eraser', 'Rub out whole objects', 'E'),
  tool('bucket', 'Fill bucket', 'bucket', 'Fill a shape, or the area several lines enclose. Shift makes a new shape of the area', 'G', 'Fill'),
  tool('picker', 'Colour picker', 'picker', 'Take a colour from the page for fills; Shift takes it for lines', 'I', 'Pick Colour'),
  tool('line', 'Line', 'line', 'Shift keeps it to 15° steps', 'L'), tool('arrow', 'Arrow', 'arrow', 'Shift keeps it to 15° steps', 'A'),
  tool('curve', 'Curve', 'curve', 'Click point after point; the curve passes through them', 'C'), tool('polyline', 'Polyline', 'polyline', 'Click corner after corner', 'Shift+L'),
  tool('dimension', 'Dimension', 'dimension', 'A measured length, in mm, cm or inches', 'M'), tool('protractor', 'Angle', 'protractor', 'Click the corner, then a point on each arm'),
  tool('text', 'Text', 'text', 'Click and type. A shape takes text too: double-click it', 'T'),
  ...SHAPES.map(([id, text]) => tool(id, text, id, 'Drag to draw; Shift keeps it regular', ({ rect: 'R', ellipse: 'O' } as Record<string, string>)[id])),
  { id: 'more_shapes', text: 'Shapes', icon: 'star', popup: 'instant', menu: SHAPES.map(([id, text]) => item(text, `tool:${id}`, id)) },
  { id: 'points', text: 'Edit points', ribbon: 'Edit Points', icon: 'points', checkable: true, tooltip: 'Move the points of a curve or the corners of a polygon' },
  { id: 'image', text: 'Picture from a file…', ribbon: 'Picture', icon: 'image', tooltip: 'Or drop it on the page, or paste it' },
  // Arrange
  { id: 'group', text: 'Group', icon: 'group', shortcut: 'Ctrl+G' }, { id: 'ungroup', text: 'Ungroup', icon: 'ungroup', shortcut: 'Ctrl+Shift+G' },
  { id: 'unite', text: 'Join shapes', ribbon: 'Merge', icon: 'unite', tooltip: 'Make one shape of the shapes picked' },
  { id: 'cutout', text: 'Cut out', icon: 'cutout', tooltip: 'Cut the upper shapes out of the lowest one' },
  { id: 'intersect', text: 'Keep the overlap', ribbon: 'Overlap', icon: 'intersect', tooltip: 'Keep only what all the shapes picked have in common' },
  { id: 'exclude', text: 'Take out the overlap', ribbon: 'Exclude', icon: 'exclude', tooltip: 'Join the shapes picked, with a hole where they overlap' },
  { id: 'explode', text: 'Explode into shapes', ribbon: 'Explode', icon: 'explode', shortcut: 'Ctrl+Shift+E', tooltip: 'Break objects into the shapes and lines they are made of' },
  { id: 'front', text: 'Bring to front', ribbon: 'To Front', icon: 'front', shortcut: 'Ctrl+Shift+]' }, { id: 'forward', text: 'Bring forward', ribbon: 'Forward', icon: 'forward', shortcut: 'Ctrl+]' },
  { id: 'backward', text: 'Send backward', ribbon: 'Backward', icon: 'backward', shortcut: 'Ctrl+[' }, { id: 'back', text: 'Send to back', ribbon: 'To Back', icon: 'back', shortcut: 'Ctrl+Shift+[' },
  { id: 'align:left', text: 'Align left', ribbon: 'Left', icon: 'align_l' }, { id: 'align:center', text: 'Align centres', ribbon: 'Centre', icon: 'align_c' }, { id: 'align:right', text: 'Align right', ribbon: 'Right', icon: 'align_r' },
  { id: 'align:top', text: 'Align top', ribbon: 'Top', icon: 'align_t' }, { id: 'align:middle', text: 'Align middles', ribbon: 'Middle', icon: 'align_m' }, { id: 'align:bottom', text: 'Align bottom', ribbon: 'Bottom', icon: 'align_b' },
  { id: 'spread_h', text: 'Space evenly across', ribbon: 'Across', icon: 'spread_h' }, { id: 'spread_v', text: 'Space evenly down', ribbon: 'Down', icon: 'spread_v' },
  { id: 'rotate_l', text: 'Rotate left 90°', ribbon: 'Rotate Left', icon: 'rotate_l' }, { id: 'rotate_r', text: 'Rotate right 90°', ribbon: 'Rotate Right', icon: 'rotate_r', shortcut: 'Ctrl+R' },
  { id: 'flip_h', text: 'Flip horizontal', ribbon: 'Flip Across', icon: 'flip_h', shortcut: 'Ctrl+Shift+H' }, { id: 'flip_v', text: 'Flip vertical', ribbon: 'Flip Down', icon: 'flip_v', shortcut: 'Ctrl+Shift+J' },
  { id: 'connect', text: 'Join with arrows', ribbon: 'Join', icon: 'connect', tooltip: 'Draw an arrow from each picked object to the next. It stays attached when they move' },
  { id: 'detach', text: 'Detach the arrow', ribbon: 'Detach', icon: 'detach', tooltip: 'The picked lines let go of their objects' },
  { id: 'attach', text: 'Attach arrows to objects', ribbon: 'Attach Arrows', icon: 'attach', checkable: true, tooltip: 'Lines and arrows drawn to an object hold on to it. Ctrl or Cmd draws a free one' },
  { id: 'new_layer', text: 'New layer', ribbon: 'New Layer', icon: 'layers', tooltip: 'Draw above a picture without touching it. The Items list shows the layers' },
  { id: 'lock', text: 'Lock', icon: 'lock', tooltip: 'What is locked stays in place and cannot be picked', shortcut: 'Ctrl+L' }, { id: 'hide', text: 'Hide', icon: 'hide', tooltip: 'Hidden objects are not exported either' },
  { id: 'free_all', text: 'Unlock and show all', ribbon: 'Free All', icon: 'unlock' },
  { id: 'order_menu', text: 'Order', icon: 'front', popup: 'instant', menu: ['front', 'forward', 'backward', 'back'] },
  { id: 'align_menu', text: 'Align', icon: 'align_l', popup: 'instant', menu: ['align:left', 'align:center', 'align:right', '-', 'align:top', 'align:middle', 'align:bottom', '-', 'spread_h', 'spread_v'] },
  // Lines
  { id: 'dash_menu', text: 'Line style', ribbon: 'Dashes', icon: 'dash', iconArg: 'dash', popup: 'instant', menu: DASHES.map(([id, t]): MenuItem => ({ ...item(t, `dash:${id}`, 'dash', id) })) },
  { id: 'head_menu', text: 'Arrowhead', ribbon: 'Arrowhead', icon: 'head', popup: 'instant', menu: HEADS.map(([id, t]): MenuItem => ({ ...item(t, `head:${id}`, 'head', id) })) },
  // Objects
  ...PAGES.map((p): Command => ({ id: `browse:${p.id}`, text: p.name.replace('&', '&&'), icon: 'thumb', iconArg: p.icon, checkable: true, group: 'browse', tooltip: `${p.groups.reduce((n, g) => n + g.items.length, 0)} objects, in the panel at the left`,
    ribbon: ({ labware: 'Lab Ware', vacuum: 'Vacuum', optics: 'Optics', materials: 'Materials', biology: 'Biology', electrical: 'Circuits', pid: 'Process Plant', flowchart: 'Flowchart', arrows: 'Arrows', maths: 'Maths', floorplan: 'Rooms && Labs', computing: 'Network' } as Record<string, string>)[p.id] })),
  { id: 'browse:mine', text: 'My objects', ribbon: 'My Objects', icon: 'my_objects', checkable: true, group: 'browse', tooltip: 'The objects you have kept' },
  { id: 'save_object', text: 'Keep as my object…', ribbon: 'Keep Selection', icon: 'save_as', tooltip: 'Keep what is picked in My objects, to use in any drawing' },
  { id: 'objects_menu', text: 'Objects', icon: 'objects', popup: 'instant', tooltip: 'Every library', menu: [...PAGES.map(p => item(p.name.replace('&', '&&'), `browse:${p.id}`, 'thumb', p.icon)), '-', item('My objects', 'browse:mine', 'my_objects')] },
  tool('room', 'Room', 'room', 'Drag the walls of a room, then place doors and furniture'),
  // 3D
  ...SOLID_CATEGORIES.map(([name, names], i): Command => ({ id: `solids_${i}`, text: name.replace('&', '&&'), icon: 'thumb', iconArg: `solid:${names[0]}`, popup: 'instant', menu: names.map(n => item(MESHES[n][0], `place:solid:${n}`, 'thumb', `solid:${n}`)) })),
  { id: 'extrude', text: 'Extrude a flat shape', ribbon: 'Extrude', icon: 'extrude', tooltip: 'Give the picked shape a thickness' },
  { id: 'revolve', text: 'Revolve a flat shape', ribbon: 'Revolve', icon: 'revolve', tooltip: 'Spin the picked shape round its left edge, as on a lathe' },
  { id: 'orbit', text: 'Turn in 3D', ribbon: 'Turn', icon: 'orbit', checkable: true, tooltip: 'Drag the object to turn it. A double-click on it does the same' },
  { id: 'views', text: 'View from', ribbon: 'View From', icon: 'cube', popup: 'instant', menu: VIEW_NAMES.map(v => item(v, `view3d:${v}`)) },
  { id: 'materials', text: 'Material', icon: 'material', iconArg: 'metal', popup: 'instant', menu: Object.entries(MATERIALS).map(([id, m]) => item(m.label, `material:${id}`, 'material', id)) },
  // Chemistry
  { id: 'molecule', text: 'Molecule…', ribbon: 'Molecule', icon: 'thumb', iconArg: 'molecule:caffeine', tooltip: 'By name, formula or SMILES, drawn in 3D or as a structural formula' },
  { id: 'build_molecule', text: 'Molecule builder…', ribbon: 'Molecule Builder', icon: 'builder', tooltip: 'Make a molecule in 3D atom by atom, or change the picked one' },
  { id: 'smiles', text: 'Molecule from SMILES…', ribbon: 'From SMILES', icon: 'smiles' },
  { id: 'reaction', text: 'Reaction…', ribbon: 'Reaction', icon: 'reaction', tooltip: 'Type an equation; kPaint balances it and draws every compound' },
  { id: 'edit_reaction', text: 'Edit reaction…', ribbon: 'Edit Reaction', icon: 'reaction' },
  ...BONDS.map(([id, arg, text]): Command => ({ ...tool(id, text, 'bond', 'Bonds keep one length and 30° steps', undefined, text.replace(/ \(.*| of bonds.*/g, '')), iconArg: arg })),
  ...[['benzene', 'Benzene ring'], ['cyclohexane', 'Cyclohexane ring'], ['cyclopentane', 'Cyclopentane ring']].map(([r, t]): Command => ({ ...tool(`chem_${r}`, t, 'ring', 'Click to place it', undefined, t.replace(' ring', '')), iconArg: r })),
  ...ATOMS.map(([a, t]): Command => ({ id: `atom:${a}`, text: t, ribbon: a, icon: 'atom', iconArg: a, checkable: true, group: 'tool', tooltip: 'Click a bond’s end to label it' })),
  { id: 'more_atoms', text: 'More atoms and groups', ribbon: 'More', icon: 'atom', iconArg: 'R', popup: 'instant', menu: ATOMS.map(([a, t]) => item(t, `atom:${a}`, 'atom', a)) },
  { id: 'repr_menu', text: 'Draw molecules as', ribbon: 'Draw As', icon: 'skeletal', popup: 'instant', tooltip: 'How the picked molecules, and new ones, are drawn', menu: REPR_MODES.map(([id, t]) => item(t, `repr:${id}`)) },
  ...CRYSTAL_CATEGORIES.map(([name, names], i): Command => ({ id: `crystals_${i}`, text: name, icon: 'thumb', iconArg: `crystal:${names[i ? 2 : 5]}`, popup: 'instant', menu: names.map((n: string) => item(crystalLabel(n), `place:crystal:${n}`, 'thumb', `crystal:${n}`)) })),
  { id: 'cells_menu', text: 'Unit cells', ribbon: 'Unit Cells', icon: 'thumb', iconArg: 'crystal:simple_cubic', popup: 'instant', tooltip: 'Stack several cells', menu: ['1x1x1', '2x1x1', '2x2x1', '2x2x2', '3x2x1', '3x3x1', '3x3x3'].map(c => item(c.replace(/x/g, ' × '), `cells:${c}`)) },
  { id: 'tilt_cells', text: 'Tilt cells…', ribbon: 'Tilt Cells', icon: 'tilt', tooltip: 'Turn single cells of the picked crystal; their neighbours bend to follow' },
  // Pictures
  { id: 'crop', text: 'Crop', icon: 'crop', checkable: true }, { id: 'remove_bg', text: 'Remove background', ribbon: 'Remove Background', icon: 'remove_bg', tooltip: 'Clear the plain colour round the subject' },
  { id: 'edit_label', text: 'Edit text', ribbon: 'Edit Text', icon: 'text', shortcut: 'F2', tooltip: 'Type in the shape' },
  // Figures
  { id: 'set_scale', text: 'Set the scale of a picture…', ribbon: 'Set Scale', icon: 'set_scale', tooltip: 'Say what a length on the picture is; dimensions, areas and scale bars then show real sizes' },
  { id: 'structure', text: 'Structure file…', ribbon: 'Structure File', icon: 'structure', tooltip: 'Open a CIF, MOL, SDF, XYZ or PDB file as a molecule or a unit cell' },
  { id: 'equation', text: 'Equation…', icon: 'equation', tooltip: 'Type a formula; double-click it to change it' },
  { id: 'plot', text: 'Graph from data…', ribbon: 'Graph', icon: 'plot', tooltip: 'Paste columns or open a CSV file; double-click the graph to change it' },
  { id: 'scalebar', text: 'Scale bar…', ribbon: 'Scale Bar', icon: 'scalebar', tooltip: 'A true bar from the scale of the picture. It stays right when the picture is resized' },
  { id: 'panels', text: 'Panel letters…', ribbon: 'Panel Letters', icon: 'panels', tooltip: 'Put a, b, c on the pictures and graphs of the figure, or on what is picked' },
  { id: 'measure_area', text: 'Show the area of a shape', ribbon: 'Area of Shape', icon: 'area' },
  tool('area', 'Area', 'area', 'Click round an area; it is written inside, in real units when the picture has a scale'),
  // Page
  { id: 'page_size', text: 'Drawing size…', ribbon: 'Drawing Size', icon: 'page_size', tooltip: 'Journal columns, paper, slides, or your own size and resolution' },
  { id: 'fit_page', text: 'Fit page to drawing', ribbon: 'Fit to Drawing', icon: 'fit' },
  { id: 'grid', text: 'Show grid', ribbon: 'Grid', icon: 'grid', checkable: true, shortcut: "Ctrl+'" }, { id: 'snap', text: 'Snap to grid', ribbon: 'Snap to Grid', icon: 'snap', checkable: true, shortcut: "Ctrl+Shift+'" },
  { id: 'guides', text: 'Smart guides', ribbon: 'Smart Guides', icon: 'guides', checkable: true, tooltip: 'Lines that show when edges or middles line up' },
  { id: 'infinite', text: 'Endless page', ribbon: 'Endless Page', icon: 'infinite', checkable: true, tooltip: 'Draw past the page’s edge; Fit to Drawing sets the page afterwards' },
  { id: 'rulers', text: 'Rulers', icon: 'rulers', checkable: true },
  // View
  { id: 'zoom_in', text: 'Zoom in', ribbon: 'Zoom In', icon: 'zoom_in', shortcut: 'Ctrl+=' }, { id: 'zoom_out', text: 'Zoom out', ribbon: 'Zoom Out', icon: 'zoom_out', shortcut: 'Ctrl+-' },
  { id: 'zoom_fit', text: 'Whole page', ribbon: 'Whole Page', icon: 'fit', shortcut: 'Ctrl+0' }, { id: 'zoom_real', text: 'Printed size', ribbon: 'Printed Size', icon: 'zoom_reset', tooltip: 'As large as it prints, on a 96 dpi screen' },
  { id: 'zoom_sel', text: 'Zoom to what is picked', ribbon: 'Zoom to Selection', icon: 'zoom_in', shortcut: 'Ctrl+Shift+0' },
  { id: 'objects_panel', text: 'Objects panel', ribbon: 'Objects', icon: 'objects', checkable: true, shortcut: 'Ctrl+Shift+O' }, { id: 'props_panel', text: 'Properties panel', ribbon: 'Properties', icon: 'props', checkable: true, shortcut: 'Ctrl+Shift+P' },
  { id: 'items_panel', text: 'List of items', ribbon: 'Items', icon: 'items', checkable: true, shortcut: 'Ctrl+Shift+I' },
  { id: 'check_updates', text: 'Check for updates…', ribbon: 'Check for Updates', icon: 'update', tooltip: 'Look for a newer kPaint and see what changed' },
  { id: 'auto_updates', text: 'Look for updates by itself', ribbon: 'Look by Itself', icon: 'update_auto', checkable: true, tooltip: 'Look after the start and every few hours; it asks before it changes anything' },
  { id: 'language_menu', text: 'Language', icon: 'language', popup: 'instant', tooltip: 'The language of kPaint: English, Français, Español, 简体中文', menu: LANGUAGES.map(([id, name]) => item(name, `language:${id}`)) },
  { id: 'light', text: 'Light theme', ribbon: 'Light', icon: 'light', checkable: true }, { id: 'dark', text: 'Dark theme', ribbon: 'Dark', icon: 'dark', checkable: true },
  // Help
  { id: 'user_guide', text: 'User guide', ribbon: 'User Guide', icon: 'help', shortcut: 'F1' }, { id: 'shortcuts', text: 'Keyboard shortcuts', ribbon: 'Keyboard Shortcuts', icon: 'shortcuts' },
  { id: 'connect_ai', text: 'Connect to Claude…', ribbon: 'Connect to Claude', icon: 'connect_ai', tooltip: 'Let Claude, ChatGPT or Gemini draw in kPaint' },
  { id: 'about', text: 'About kPaint', ribbon: 'About', icon: 'about' },
]

export const COMMANDS: Record<string, Command> = Object.fromEntries(cmds.map(c => [c.id, c]))

// Menu text without the & mnemonic or a trailing ellipsis.
export function shortText(text: string): string {
  return text.split('&&').map(part => part.replace(/&/g, '')).join('&').replace(/[.…]+$/, '').trim()
}

// Two-line labels of big buttons, as Word's: a long label breaks at the
// space nearest its middle; a short one gets a blank second line.
export function bigLabel(text: string): [string, string] {
  if (text.length <= 9 || !text.includes(' ')) return [text, '']
  const mid = text.length / 2
  let at = -1
  for (let i = 0; i < text.length; i++) {
    if (text[i] === ' ' && (at < 0 || Math.abs(i - mid) < Math.abs(at - mid))) at = i
  }
  return [text.slice(0, at), text.slice(at + 1)]
}

// The ends of the tab row where there is no title bar (null: a divider).
export const CORNER_LEFT: (string | null)[] = ['new', 'open', 'save', null, 'undo', 'redo']
export const CORNER_RIGHT: (string | null)[] = ['user_guide']

const t = (...ids: string[]) => ids.map(i => `tool:${i}`)
const a = (...ids: string[]) => ids.map(i => `atom:${i}`)
const TURN: RibbonGroup = { label: 'Turn', large: ['orbit', 'views'] }

export const RIBBON_TABS: RibbonTab[] = [
  { name: 'Home', groups: [
    { label: 'Clipboard', large: ['paste'], rows: [['cut'], ['copy'], ['duplicate']], text: true },
    { label: 'Tools', large: ['tool:pointer'], rows: [t('pencil', 'brush', 'marker', 'eraser'), t('line', 'arrow', 'curve', 'polyline'), t('text', 'bucket', 'picker', 'hand')], keep: true },
    { label: 'Shapes', large: ['more_shapes'], rows: [t('rect', 'roundrect', 'circle', 'ellipse'), t('triangle', 'diamond', 'hexagon', 'pentagon'), t('star', 'arrow_right', 'chevron', 'plus')] },
    { label: 'Line', large: [{ widget: 'line' }], keep: true },
    { label: 'Fill', large: [{ widget: 'fill' }], keep: true },
    { label: 'Text', large: [{ widget: 'font' }] },
    { label: 'Arrange', large: ['order_menu', 'align_menu'], rows: [['group'], ['ungroup'], ['delete']], text: true },
    { label: 'Insert', large: ['objects_menu', 'image', 'plot'] },
  ] },
  { name: 'Draw', groups: [
    { label: 'Select', large: t('pointer', 'hand') },
    { label: 'Freehand', large: t('pencil', 'brush', 'marker', 'eraser') },
    { label: 'Lines', large: t('line', 'arrow', 'curve', 'polyline'), rows: [['dash_menu'], ['head_menu'], ['points']], text: true },
    { label: 'Shapes', rows: [t('rect', 'roundrect', 'circle', 'ellipse', 'halfcircle', 'quartercircle', 'triangle', 'right_triangle'),
      t('diamond', 'parallelogram', 'trapezoid', 'pentagon', 'hexagon', 'heptagon', 'octagon', 'plus'), t('star', 'star6', 'chevron', 'arrow_right', 'lightning', 'house')] },
    { label: 'Measure', large: t('dimension', 'protractor', 'area') },
    { label: 'Colour', large: t('bucket', 'picker') },
    { label: 'Text & Pictures', large: ['tool:text', 'equation', 'image'] },
  ] },
  { name: 'Objects', groups: [
    { label: 'Science', large: ['labware', 'vacuum', 'optics', 'materials', 'biology'].map(i => `browse:${i}`) },
    { label: 'Engineering', large: ['electrical', 'pid', 'computing', 'floorplan'].map(i => `browse:${i}`).concat('tool:room') },
    { label: 'Diagrams', large: ['flowchart', 'arrows', 'maths'].map(i => `browse:${i}`) },
    { label: '3D & Molecules', large: ['solids', 'crystals', 'molecules'].map(i => `browse:${i}`) },
    { label: 'Yours', large: ['browse:mine', 'save_object'] },
  ] },
  { name: 'Figure', groups: [
    { label: 'Insert', large: ['plot', 'equation', 'image'] },
    { label: 'Panels', large: ['panels', 'scalebar'] },
    { label: 'Measure on Pictures', large: ['set_scale', ...t('dimension', 'protractor', 'area'), 'measure_area'] },
    { label: 'Arrows', large: ['connect', 'attach'] },
    { label: 'Send', large: ['check', 'export'] },
  ] },
  { name: '3D', groups: [
    { label: 'Solids', large: SOLID_CATEGORIES.map((_, i) => `solids_${i}`) },
    { label: 'Make 3D', large: ['extrude', 'revolve'] },
    TURN,
    { label: 'Look', large: ['materials', { widget: 'solidcolor' }] },
    { label: 'Browse', large: ['browse:solids'] },
  ] },
  { name: 'Chemistry', groups: [
    { label: 'Build', large: ['molecule', 'structure', 'build_molecule', 'smiles', 'reaction'] },
    { label: 'Show', large: ['repr_menu'] },
    { label: 'Bonds', rows: [t('chem_single', 'chem_double', 'chem_triple'), t('chem_wedge', 'chem_hash', 'chem_hbond'), t('chem_chain')] },
    { label: 'Rings', rows: [t('chem_benzene'), t('chem_cyclohexane'), t('chem_cyclopentane')], text: true },
    { label: 'Atoms', large: ['more_atoms'], rows: [a('C', 'H', 'O', 'N'), a('S', 'P', 'F', 'Cl'), a('Br', 'I', 'OH', 'NH2')] },
    { label: 'Crystals', large: [...CRYSTAL_CATEGORIES.map((_, i) => `crystals_${i}`), 'cells_menu', 'structure'] },
    { label: 'Browse', large: ['browse:molecules', 'browse:crystals'] },
  ] },
  { name: 'Arrange', groups: [
    { label: 'Order', large: ['front', 'forward', 'backward', 'back'] },
    { label: 'Align', rows: [['align:left', 'align:top'], ['align:center', 'align:middle'], ['align:right', 'align:bottom']], text: true },
    { label: 'Space Evenly', large: ['spread_h', 'spread_v'] },
    { label: 'Group', large: ['group', 'ungroup', 'explode'] },
    { label: 'Combine', large: ['unite', 'cutout', 'intersect', 'exclude'] },
    { label: 'Arrows', large: ['connect', 'attach'] },
    { label: 'Layers', large: ['new_layer'], rows: [['lock'], ['hide'], ['free_all']], text: true },
    { label: 'Turn & Flip', large: ['rotate_l', 'rotate_r', 'flip_h', 'flip_v'] },
    { label: 'Edit', large: ['duplicate', 'delete'] },
  ] },
  { name: 'Page', groups: [
    { label: 'Size', large: [{ widget: 'pagesize' }, 'page_size', 'fit_page', 'infinite'] },
    { label: 'Grid & Guides', large: ['grid', 'snap', 'guides', 'rulers'] },
    { label: 'Export', large: ['check', 'export', 'print', 'beside_menu', 'copy_picture', 'save_as'] },
  ] },
  { name: 'View', groups: [
    { label: 'Zoom', large: ['zoom_in', 'zoom_out', 'zoom_fit', 'zoom_real', 'zoom_sel'] },
    { label: 'Panels', large: ['objects_panel', 'props_panel', 'items_panel'] },
    { label: 'Show', large: ['rulers', 'grid', 'guides'] },
    { label: 'Theme', large: ['light', 'dark'] },
    { label: 'Language', large: ['language_menu'] },
  ] },
  { name: 'Help', groups: [
    { label: 'Learn', large: ['user_guide', 'shortcuts', 'examples'] },
    { label: 'Assistants', large: ['connect_ai'] },
    { label: 'Updates', large: ['check_updates', 'auto_updates'] },
    { label: 'kPaint', large: ['start_page', 'about'] },
  ] },
  // Shown while one such object is picked.
  { name: '3D Object', context: 'solid', groups: [TURN, { label: 'Look', large: ['materials', { widget: 'solidcolor' }] }, { label: 'Edit', large: ['explode', 'save_object', 'export'] }] },
  { name: 'Molecule', context: 'molecule', groups: [{ label: 'Show', large: ['repr_menu'] }, { label: 'Atoms', large: ['build_molecule'] }, TURN, { label: 'Edit', large: ['explode', 'save_object'] }] },
  { name: 'Crystal', context: 'crystal', groups: [{ label: 'Lattice', large: ['cells_menu', 'tilt_cells'] }, TURN, { label: 'Edit', large: ['explode', 'save_object'] }] },
  { name: 'Reaction', context: 'reaction', groups: [{ label: 'Reaction', large: ['edit_reaction'] }, { label: 'Edit', large: ['explode', 'save_object'] }] },
  { name: 'Picture', context: 'image', groups: [{ label: 'Picture', large: ['crop', 'remove_bg'] }, { label: 'Scale', large: ['set_scale', 'scalebar'] }, { label: 'Turn & Flip', large: ['rotate_l', 'rotate_r', 'flip_h', 'flip_v'] }] },
  { name: 'Shape', context: 'shape', groups: [{ label: 'Shape', large: ['points', 'edit_label'] }, { label: 'Line', large: [{ widget: 'line' }] }, { label: 'Fill', large: [{ widget: 'fill' }] }, { label: 'Make 3D', large: ['extrude', 'revolve'] }] },
]

// The command ids a tab or group refers to (strings only).
export function groupCommands(g: RibbonGroup): string[] {
  return [...(g.large ?? []), ...(g.rows ?? []).flat()].filter((it): it is string => typeof it === 'string')
}

