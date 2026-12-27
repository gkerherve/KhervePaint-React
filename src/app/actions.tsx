// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// What every command does, by its id (ribbonModel.ts names them). Ids with
// a colon carry a value: "align:left", "browse:labware", "place:optics:laser".
import { setLanguage } from '../i18n/index.ts'
import { combineShapes } from './combine.ts'
import { printDrawing } from './print.ts'
import { openStructure } from './incoming.ts'
import { showMcpDialog } from '../mcp/McpDialog.tsx'
import type { GroupItem } from '../core/paint/paintModel.ts'
import { MATERIALS, changeSolid, solidOf } from '../core/three/solids.ts'
import { changeModel, isLattice, modelOf, molOf, stacks } from '../core/three/models.ts'
import { zoomTo } from '../canvas/Canvas.tsx'
import { APP_NAME, SHORT_NAME, VERSION } from '../version.ts'
import { showInfo } from '../ui/Dialogs.tsx'
import { pickFiles, PICTURES, STRUCTURES } from '../platform/tauri.ts'
import * as doc from './doc.ts'
import { editItem } from './context.ts'
import { clearRecent, copyPicture, newDrawing, openFile, save, saveAs } from './file.ts'
import { canTurn, fromKey, makeSolid, placeMolecule, putPicture, take, viewFrom } from './insert.ts'
import { connect, detach, freeAll, hidePicked, lockPicked, addLayer } from './layers.ts'
import { measureArea, startScale } from './figureTools.ts'
import { saveObject } from './objects.ts'
import { getState, setSettings, setState, toast } from './store.ts'

// The dialog of an object that keeps what it was made from: the picked one, or a new one.
const tagged = (kind: 'equation' | 'plot' | 'scalebar') => () => { const it = one(); setState({ dialog: { kind, data: it?.type === 'group' && it[kind] ? it : null } }) }
const dialog = (kind: string, data?: unknown) => () => setState({ dialog: { kind, data } })
const flip = (key: 'objectsPanel' | 'propsPanel' | 'rulers' | 'guides' | 'attach') => () => setSettings({ [key]: !getState().settings[key] })
const one = () => { const { sel } = getState(); return sel.length === 1 ? sel[0] : null }

const DO: Record<string, () => unknown> = {
  new: () => newDrawing(), open: () => openFile(), save, save_as: saveAs, clear_recent: clearRecent,
  start_page: () => setState({ start: true, startBack: true, startSection: 'home' }),
  templates: () => setState({ start: true, startBack: true, startSection: 'new' }),
  examples: () => setState({ start: true, startBack: true, startSection: 'examples' }),
  export: dialog('export'), copy_picture: copyPicture,
  undo: doc.undo, redo: doc.redo, cut: doc.cut, copy: doc.copy, duplicate: doc.duplicate, delete: () => doc.remove(), select_all: doc.selectAll,
  paste: async () => { if (!doc.pasteItems()) toast('Nothing to paste yet. A picture on the clipboard is pasted with the keyboard shortcut.') },
  group: doc.group, ungroup: doc.ungroup, explode: doc.explode, unite: () => combineShapes('unite'), cutout: () => combineShapes('cutout'), intersect: () => combineShapes('intersect'), exclude: () => combineShapes('exclude'), flip_h: () => doc.mirror(true), flip_v: () => doc.mirror(false),
  front: () => doc.arrange('front'), back: () => doc.arrange('back'), forward: () => doc.arrange('forward'), backward: () => doc.arrange('backward'),
  spread_h: () => doc.distribute(true), spread_v: () => doc.distribute(false),
  rotate_r: () => rotateBy(90), rotate_l: () => rotateBy(-90),
  points: () => { const it = one(); if (it?.type === 'path' || it?.type === 'polygon') setState({ mode: 'points' }); else toast('Pick one curve or polygon to edit its points.') },
  edit_label: () => { const it = one(); if (it) editItem(it) },
  orbit: () => { if (canTurn(one())) setState({ mode: 'orbit' }); else toast('Pick one 3D object, molecule or crystal to turn it.') },
  extrude: () => makeSolid('extrude'), revolve: () => makeSolid('revolve'),
  image: async () => { const [f] = await pickFiles(PICTURES); if (f) await putPicture(f.name, f.bytes) },
  crop: () => { if (one()?.type === 'image') setState({ mode: 'crop' }); else toast('Pick a picture first.') },
  remove_bg: async () => { const it = one(); if (it?.type === 'image') await (await import('./imageops.ts')).removeBackground(it); else toast('Pick a picture first.') },
  structure: async () => { const [f] = await pickFiles(STRUCTURES); if (f) openStructure(f.name, f.bytes) },
  check: dialog('check'), print: () => void printDrawing(),
  molecule: dialog('molecule'), smiles: dialog('molecule', 'smiles'), reaction: dialog('reaction'),
  edit_reaction: () => { const it = one(); if (it?.type === 'group' && it.reaction) setState({ dialog: { kind: 'reaction', data: it } }) },
  save_object: saveObject, page_size: dialog('page'), fit_page: doc.fitPage,
  grid: () => doc.setPage({ showGrid: !doc.scene().showGrid }), snap: () => doc.setPage({ snap: !doc.scene().snap }), infinite: () => doc.setPage({ infinite: !doc.scene().infinite }),
  equation: tagged('equation'), plot: tagged('plot'),
  set_scale: startScale, scalebar: tagged('scalebar'), panels: dialog('panels'), measure_area: () => measureArea(),
  connect, detach, attach: flip('attach'), lock: lockPicked, hide: hidePicked, free_all: freeAll, new_layer: () => { addLayer(); setSettings({ propsPanel: true }); setState({ sideTab: 'items' }) },
  guides: flip('guides'), rulers: flip('rulers'), objects_panel: flip('objectsPanel'), props_panel: flip('propsPanel'),
  show_props: () => { setSettings({ propsPanel: true }); setState({ sideTab: 'properties' }) },
  items_panel: () => { const s = getState(); const on = s.settings.propsPanel && s.sideTab === 'items'; setSettings({ propsPanel: !on }); setState({ sideTab: on ? 'properties' : 'items' }) },
  zoom_in: () => zoomTo('in'), zoom_out: () => zoomTo('out'), zoom_100: () => zoomTo(1), zoom_real: () => zoomTo(96 / doc.scene().dpi), zoom_fit: () => zoomTo('fit'), zoom_sel: () => zoomTo('selection'),
  light: () => setSettings({ theme: 'light' }), dark: () => setSettings({ theme: 'dark' }),
  user_guide: dialog('guide'), shortcuts: dialog('guide', 'shortcuts'), about: about,
  connect_ai: () => showMcpDialog(),
  check_updates: async () => (await import('./updates.tsx')).checkUpdates(), auto_updates: () => setSettings({ updateCheck: !getState().settings.updateCheck }),
  build_molecule: () => {
    const it = one()
    const mine = it?.type === 'group' && it.model && !isLattice(it) && molOf(modelOf(it)!)
    setState({ dialog: { kind: 'builder', data: mine ? it : null } })
  },
  tilt_cells: () => {
    const it = doc.selection()[0]
    if (stacks(it)) setState({ dialog: { kind: 'tilt', data: it } })
    else toast('Pick a crystal that stacks first.')
  },
}
function rotateBy(deg: number): void {
  const items = doc.selection()
  if (!items.length) return
  const b = doc.boundsOf(items)!
  const c = { x: b.x + b.w / 2, y: b.y + b.h / 2 }
  for (const it of items) {
    doc.recenter(it)
    const r = doc.inkRect(it)
    const [x, y] = [r.x + r.w / 2 - c.x, r.y + r.h / 2 - c.y]
    it.rotation = (it.rotation + deg + 540) % 360 - 180
    const [nx, ny] = deg > 0 ? [-y, x] : [y, -x]
    it.pos = { x: it.pos.x + nx - x, y: it.pos.y + ny - y }
  }
  doc.capture()
}

const WITH: Record<string, (v: string) => unknown> = {
  tool: v => setState({ tool: v, placing: null, mode: null, ...(v === 'pointer' ? {} : { sel: [] }) }),
  atom: v => setState({ atom: v, tool: 'chem_atom', placing: null, sel: [] }),
  align: v => doc.align(v), dash: v => doc.setPen({ dash: v as 'solid' }), width: v => doc.setPen({ width: Number(v) * doc.scene().dpi / 72 }), head: v => doc.setHead(v),
  recent: v => openFile(v), new: v => newDrawing(v), browse: v => { setSettings({ objectsPanel: true }); setState({ browse: v, query: '' }) },
  place: v => { const p = fromKey(v); if (p) { if (p.kind === 'molecule') placeMolecule(p.name); else take(p) } },
  example: async v => (await import('./examples.ts')).openExample(v),
  view3d: v => viewFrom(v),
  language: v => { setSettings({ language: v }); return setLanguage(v) },
  repr: v => {
    const items = doc.selection().filter((it): it is GroupItem => it.type === 'group' && !!it.model)
    if (!items.length) { setSettings({ repr: v }); toast('New molecules are drawn this way.'); return }
    if (items.map(it => changeModel(it, { repr: v })).some(Boolean)) doc.capture()
  },
  beside: v => {
    const k = v as 'pdf' | 'png'
    const was = doc.scene().beside ?? []
    doc.setPage({ beside: was.includes(k) ? was.filter(q => q !== k) : [...was, k] })
    toast(was.includes(k) ? `No ${v.toUpperCase()} beside the drawing any more.` : `Each save now writes a ${v.toUpperCase()} beside the drawing.`)
  },
  cells: v => { const it = one(); if (it?.type === 'group' && it.model && changeModel(it, { cells: v.split('x').map(Number) })) doc.capture() },
  material: v => {
    setSettings({ solidMaterial: v })
    const items = doc.selection().filter((it): it is GroupItem => !!solidOf(it))
    for (const it of items) changeSolid(it, { material: v })
    if (items.length) doc.capture()
  },
}

export async function runAction(id: string): Promise<void> {
  if (getState().editing && id !== 'tool:pointer') (document.activeElement as HTMLElement | null)?.blur()
  const i = id.indexOf(':')
  const f = DO[id]
  if (f) await f()
  else if (i > 0) await WITH[id.slice(0, i)]?.(id.slice(i + 1))
}

// The checked state of a command that follows the drawing or the settings.
export function liveChecked(id: string): boolean | null {
  const s = getState()
  switch (id) {
    case 'grid': return s.scene.showGrid
    case 'snap': return s.scene.snap
    case 'infinite': return s.scene.infinite
    case 'auto_updates': return s.settings.updateCheck
    case 'guides': case 'rulers': case 'attach': return s.settings[id]
    case 'objects_panel': return s.settings.objectsPanel
    case 'props_panel': return s.settings.propsPanel
    case 'items_panel': return s.settings.propsPanel && s.sideTab === 'items'
    case 'light': case 'dark': return s.settings.theme === id
    case 'orbit': return s.mode === 'orbit'
    case 'points': return s.mode === 'points'
    case 'crop': return s.mode === 'crop'
  }
  if (id.startsWith('tool:')) return s.tool === id.slice(5)
  if (id.startsWith('atom:')) return s.tool === 'chem_atom' && s.atom === id.slice(5)
  if (id.startsWith('beside:')) return !!s.scene.beside?.includes(id.slice(7) as 'pdf')
  if (id.startsWith('dash:')) return (s.style.pen.dash ?? 'solid') === id.slice(5)
  if (id.startsWith('head:')) return s.style.arrowHead === id.slice(5)
  if (id.startsWith('width:')) return Math.abs(s.style.pen.width - Number(id.slice(6)) * s.scene.dpi / 72) < 0.05
  if (id.startsWith('browse:')) return s.settings.objectsPanel && s.browse === id.slice(7)
  if (id.startsWith('material:')) return ((s.sel.length === 1 && solidOf(s.sel[0])?.material) || s.settings.solidMaterial) === id.slice(9)
  if (id.startsWith('repr:')) return ((s.sel.length === 1 && modelOf(s.sel[0])?.repr) || s.settings.repr) === id.slice(5)
  return null
}
export const MATERIAL_LIST = Object.entries(MATERIALS).map(([id, m]) => [id, m.label] as [string, string])

function about(): Promise<void> {
  return showInfo(`About ${SHORT_NAME}`, <div className='about'>
    <img src='icon.png' width={72} height={72} alt='' />
    <div><b className='about-name'>{SHORT_NAME}</b> {VERSION}<p>{APP_NAME}: scientific drawing. Figures, apparatus, molecules, crystals and 3D objects, at the size your journal prints them.</p>
      <p>Part of the Kherve office: kBook, kTeX, kSheet, kSlide, kCAD and kPaint.</p><p className='muted'>© 2026 Gwilherm Kerherve · GPL-3.0-or-later</p></div>
  </div>)
}
