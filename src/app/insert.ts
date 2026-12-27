// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// Putting objects on the page: library symbols, 3D solids, crystals,
// molecules, the user's own objects, pictures and reactions.
import {
  boundingRect, centerOrigin, flatten, itemToParent, leaves, mapPt, outlinePath, type GroupItem, type Item, type Pt, type Rect, type Scene, newScene, vectorItems, makeGroup, contentRect,
} from '../core/paint/paintModel.ts'
import { removeItems, specToItem } from '../core/paint/paintOps.ts'
import { itemFromDict, itemToDict, loadSvg, saveSvg } from '../core/paint/paintSvg.ts'
import { freshIds } from '../core/paint/paintTags.ts'
import { LIBRARIES, type Symbol } from '../core/symbols/index.ts'
import { MESHES } from '../core/three/mesh.ts'
import { extrudeTag, groupFrom, placeSolid, redraw as redrawGroup, revolveTag, solidOf, solidSpecs, DEFAULT_AZ, DEFAULT_EL } from '../core/three/solids.ts'
import { changeModel, crystalLabel, placeModel, type ModelTag } from '../core/three/models.ts'
import { reactionSpecs, type Reaction } from '../core/mol/reaction.ts'
import { compoundModel } from '../core/mol/chem.ts'
import { capture, scene, selection, selectNew, touch } from './doc.ts'
import { getState, setSettings, setState, toast, type Placing } from './store.ts'

export const libraryOf = (id: string) => LIBRARIES.find(l => l.id === id)

export function labelOf(p: Placing): string {
  if (p.kind === 'symbol') return libraryOf(p.lib)?.get(p.name).label ?? p.name
  if (p.kind === 'solid') return MESHES[p.name]?.[0] ?? p.name
  if (p.kind === 'crystal') return crystalLabel(p.name)
  return p.name
}

// The object as an item centred on `at`, on no page yet: `size` is the
// longer side wanted, else its natural size on this page.
export function build(p: Placing, s: Scene, at: Pt, size?: number): Item | null {
  const tmp: Scene = { ...newScene(s.width, s.height), dpi: s.dpi }
  const st = getState().settings
  // Portrait or landscape, objects look the same size.
  const page = Math.min(Math.max(s.width, s.height), Math.min(s.width, s.height) * 1.6)
  let it: Item | null = null
  if (p.kind === 'symbol') {
    const lib = libraryOf(p.lib)
    if (!lib) return null
    const sym = lib.get(p.name)
    it = symbolItem(sym)
    if (!it) return null
    it.symbol = `${p.lib}:${p.name}`
    fit(it, size ? size / Math.max(sym.w, sym.h) : page / lib.span)
  } else if (p.kind === 'solid') {
    it = placeSolid(tmp, { name: p.name, color: st.solidColor, material: st.solidMaterial, shadow: false, ...(size ? { box: size } : {}) }, { x: 0, y: 0 })
  } else if (p.kind === 'crystal') {
    it = placeModel(tmp, { name: p.name, ...(size ? { box: size } : {}) }, { x: 0, y: 0 })
  } else if (p.kind === 'molecule') {
    it = placeModel(tmp, { name: p.name, atoms: p.atoms ?? null, bonds: p.bonds ?? null, repr: p.repr ?? st.repr, ...(p.az === undefined ? {} : { az: p.az, el: p.el }), ...(size ? { box: size } : {}) }, { x: 0, y: 0 })
  } else {
    it = objectItem(p.svg)
    if (it && size) { const r = boundingRect(it); fit(it, size / Math.max(r.w, r.h, 1)) }
  }
  if (!it) return null
  centre(it, at)
  return it
}

export function symbolItem(sym: Symbol): Item | null {
  const items = sym.build().map(sp => specToItem(sp)).filter((x): x is Item => x !== null)
  if (!items.length) return null
  if (items.length === 1) return items[0]
  const g = makeGroup(items)
  items.forEach((c, i) => { c.z = i })
  centerOrigin(g)
  return g
}
// A saved drawing as one object.
function objectItem(svg: string): Item | null {
  const s = loadSvg(svg)
  const items = vectorItems(s)
  if (!items.length) return null
  // Put down twice, its arrows hold their own objects.
  freshIds(items)
  for (const x of items) delete x.layer
  if (items.length === 1) { items[0].z = 0; return items[0] }
  const g = makeGroup(items)
  items.forEach((c, i) => { c.z = i })
  centerOrigin(g)
  return g
}
function fit(it: Item, k: number): void {
  if (it.type === 'group') it.matrix = [k, 0, 0, k, 0, 0]
  else it.scale = (it.scale || 1) * k
}
export function centre(it: Item, at: Pt): void {
  const r = boundsIn(it)
  it.pos = { x: it.pos.x + at.x - r.x - r.w / 2, y: it.pos.y + at.y - r.y - r.h / 2 }
}
function boundsIn(it: Item): Rect {
  const m = itemToParent(it)
  const b = boundingRect(it)
  const c = [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]].map(([x, y]) => mapPt(m, { x, y }))
  const xs = c.map(q => q.x)
  const ys = c.map(q => q.y)
  return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }
}

const keyOf = (p: Placing) => (p.kind === 'symbol' ? `${p.lib}:${p.name}` : `${p.kind}:${p.name}`)
export function fromKey(key: string): Placing | null {
  const i = key.indexOf(':')
  const [a, name] = [key.slice(0, i), key.slice(i + 1)]
  if (a === 'solid' || a === 'crystal' || a === 'molecule') return { kind: a, name }
  return libraryOf(a) ? { kind: 'symbol', lib: a, name } : null
}

// Take an object in hand: the next click on the page puts it down.
export function take(p: Placing): void { setState({ placing: p, tool: 'place', sel: [], mode: null }) }

export function put(p: Placing, at: Pt, size?: number, keep = false): Item | null {
  let it: Item | null = null
  try { it = build(p, scene(), at, size) } catch (e) { toast(e instanceof Error ? e.message : String(e)); return null }
  if (!it) { toast(`Could not draw ${labelOf(p)}.`); return null }
  scene().items.push(it)
  if (p.kind !== 'object' && !(p.kind === 'molecule' && p.atoms)) {
    const k = keyOf(p)
    setSettings({ lately: [k, ...getState().settings.lately.filter(x => x !== k)].slice(0, 24) })
  }
  if (keep) setState({ sel: [] })
  else selectNew([it])
  capture()
  return it
}
let viewCentre: () => Pt = () => ({ x: scene().width / 2, y: scene().height / 2 })
export const setViewCentre = (f: () => Pt) => { viewCentre = f }
export const centreOfView = () => viewCentre()
export const putInView = (p: Placing) => put(p, viewCentre())

export function placeMolecule(name: string, repr?: string): void {
  const m = compoundModel(name)
  take({ kind: 'molecule', name: m.label || name, atoms: m.atoms, bonds: m.bonds, repr })
}

// ── reactions ──
// A molecule or a crystal read from a file, in the middle of the view.
export function placeStructure(tag: Partial<ModelTag> & { name: string }, at = viewCentre()): GroupItem | null {
  const it = placeModel(scene(), tag, at)
  if (!it) return null
  selectNew([it])
  capture()
  return it
}
export function placeReaction(rxn: Reaction, replace: GroupItem | null = null, where?: Pt, widest?: number): GroupItem {
  const s = scene()
  const unit = rxn.unit ?? Math.max(16, Math.min(s.width, s.height) / 16)
  const full = { ...rxn, unit }
  const { w } = reactionSpecs(full, unit)
  // A long scheme shrinks to the page.
  const room = widest ?? s.width * 0.94
  const drawn = w > room && !rxn.unit ? { ...full, unit: unit * room / w } : full
  const items = reactionSpecs(drawn, drawn.unit).specs
  let made = replace as GroupItem
  if (replace) {
    const m = itemToParent(replace)
    const c = mapPt(m, centreOf(replace))
    replace.children = groupFrom(items, 0, { x: 0, y: 0 }).children
    centerOrigin(replace)
    replace.reaction = drawn
    centre(replace, where ?? c)
    touch(replace)
    selectNew([replace])
  } else {
    const g = groupFrom(items, 0, { x: 0, y: 0 })
    g.reaction = drawn
    centre(g, where ?? viewCentre())
    s.items.push(g)
    selectNew([g])
    made = g
  }
  capture()
  return made
}
const centreOf = (it: Item): Pt => { const r = boundingRect(it); return { x: r.x + r.w / 2, y: r.y + r.h / 2 } }

// ── 3D from a flat shape ──
function polysOf(it: Item): Pt[][] {
  const out: Pt[][] = []
  const walk = (x: Item, to: (p: Pt) => Pt) => {
    const m = itemToParent(x)
    const map = (p: Pt) => to(mapPt(m, p))
    if (x.type === 'group') { for (const c of x.children) walk(c, map); return }
    const path = outlinePath(x)
    if (path) for (const poly of flatten(path)) if (poly.length > 2) out.push(poly.map(map))
  }
  walk(it, p => p)
  return out
}
export function makeSolid(kind: 'extrude' | 'revolve', depth = 0.35): void {
  const it = selection()[0]
  if (!it || selection().length !== 1 || (it.type === 'group' && it.solid)) { toast('Pick one flat shape (a rectangle, a polygon, a closed curve…) first.'); return }
  const polys = polysOf(it)
  const first = leaves([it])[0] as { brush?: { color?: string, gradient?: { c1: string } } | null }
  const c = first.brush?.color ?? first.brush?.gradient?.c1 ?? getState().settings.solidColor
  const color = c.length === 9 ? '#' + c.slice(3) : c
  const made = kind === 'extrude' ? extrudeTag(polys, depth, color) : revolveTag(polys, color)
  const s = scene()
  const g = made && placeSolid(s, { az: DEFAULT_AZ, el: DEFAULT_EL, material: getState().settings.solidMaterial, ...made.tag }, made.center)
  if (!g) { toast('That shape has no outline to make a solid from.'); return }
  removeItems(s, [it])
  g.z = it.z
  selectNew([g])
  setState({ mode: 'orbit' })
  capture()
}

// ── turning ──
export function turn(it: GroupItem, az: number, el: number): void {
  if (it.solid) {
    const old = solidOf(it)!
    const t = { ...old, az, el }
    redrawGroup(it, solidSpecs(old), old.box, solidSpecs(t), t.box)
    it.solid = t
  } else changeModel(it, { az, el })
  touch(it)
}
export const canTurn = (it: Item | null | undefined): it is GroupItem => it?.type === 'group' && (!!it.solid || (!!it.model && modelSpecs3d(it)))
const modelSpecs3d = (it: GroupItem) => ['3d', 'space_filling', 'sticks'].includes(String(it.model_repr ?? '3d'))
export const VIEWS: [string, number, number][] = [['Isometric', -0.785, 0.615], ['Front', 0, 0], ['Back', Math.PI, 0], ['Left', Math.PI / 2, 0], ['Right', -Math.PI / 2, 0],
  ['Top', 0, Math.PI / 2], ['Bottom', 0, -Math.PI / 2]]
export function viewFrom(name: string): void {
  const v = VIEWS.find(x => x[0] === name)
  const items = selection().filter(canTurn)
  if (!v || !items.length) return
  for (const it of items) turn(it, v[1], v[2])
  capture()
}

// ── pictures ──
export async function pictureItem(bytes: Uint8Array | Blob): Promise<Item | null> {
  const url = URL.createObjectURL(bytes instanceof Blob ? bytes : new Blob([bytes as BlobPart]))
  const img = new Image()
  img.src = url
  await img.decode().catch(() => null)
  URL.revokeObjectURL(url)
  if (!img.naturalWidth) return null
  const k = Math.min(1, 4000 / Math.max(img.naturalWidth, img.naturalHeight))
  const w = Math.round(img.naturalWidth * k)
  const h = Math.round(img.naturalHeight * k)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  canvas.getContext('2d')!.drawImage(img, 0, 0, w, h)
  return imageItem(canvas)
}
export function imageItem(canvas: HTMLCanvasElement): Item {
  const it: Item = { type: 'image', image: canvas.toDataURL('image/png').split(',')[1], _w: canvas.width, _h: canvas.height, pos: { x: 0, y: 0 }, opacity: 1, rotation: 0, z: 0, scale: 1 }
  centerOrigin(it)
  return it
}
export async function putPicture(name: string, bytes: Uint8Array | Blob, at = viewCentre()): Promise<void> {
  if (/\.svg$/i.test(name) || (bytes instanceof Blob && bytes.type === 'image/svg+xml')) {
    const text = bytes instanceof Blob ? await bytes.text() : new TextDecoder().decode(bytes)
    try { put({ kind: 'object', name, svg: text }, at) } catch (e) { toast(`${name}: ${e instanceof Error ? e.message : e}`) }
    return
  }
  const it = await pictureItem(bytes)
  if (!it) { toast(`${name} is not a picture kPaint can read.`); return }
  const s = scene()
  const r = boundsIn(it)
  const k = Math.min(1, s.width * 0.7 / r.w, s.height * 0.7 / r.h)
  it.matrix = [k, 0, 0, k, 0, 0]
  const own = name.replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '')
  if (own && !/^(picture|image|pasted|clipboard)\b/i.test(own)) it.name = own
  centre(it, at)
  s.items.push(it)
  selectNew([it])
  capture()
}

// The picked items as a drawing of their own (My objects).
export function selectionSvg(): string | null {
  const items = selection()
  if (!items.length) return null
  const s: Scene = { ...newScene(100, 100), dpi: scene().dpi, items: items.map(it => itemFromDict(structuredClone(itemToDict(it)))) }
  const r = contentRect(s)
  for (const it of s.items) it.pos = { x: it.pos.x - r.x + 4, y: it.pos.y - r.y + 4 }
  Object.assign(s, { width: Math.ceil(r.w) + 8, height: Math.ceil(r.h) + 8 })
  return saveSvg(s)
}
