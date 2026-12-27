// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// Layers, and the lock and eye of single objects: what is locked stays put
// under the pointer, what is hidden is on neither the page nor the exports.
import { join } from '../core/paint/links.ts'
import { centerOrigin, isLine, makeLine, type Item } from '../core/paint/paintModel.ts'
import { BASE_LAYER, isHidden, isLocked, layersOf, newId, type LayerInfo } from '../core/paint/paintTags.ts'
import { t } from '../i18n/index.ts'
import { capture, scene, selection, selectNew } from './doc.ts'
import { getState, setState, toast } from './store.ts'

const list = (): LayerInfo[] => {
  const s = scene()
  if (!s.layers) {
    s.layers = [{ id: BASE_LAYER, name: '' }]
    for (const it of s.items) it.layer = BASE_LAYER
  }
  return s.layers
}
export const layerName = (l: LayerInfo, i: number): string => l.name || t('Layer {0}').replace('{0}', String(i + 1))
export const currentLayer = (): LayerInfo => { const all = layersOf(scene()); return all.find(l => l.id === getState().layer) ?? all[0] }

export function addLayer(name = ''): LayerInfo {
  const all = list()
  const l: LayerInfo = { id: newId(), name }
  // Above the one in use.
  all.splice(all.indexOf(currentLayer()) + 1, 0, l)
  setState({ layer: l.id, sel: [] })
  capture()
  return l
}
export function changeLayer(id: string, patch: Partial<LayerInfo>): void {
  const all = list()
  const l = all.find(x => x.id === id)
  if (!l) return
  Object.assign(l, patch)
  if (!l.hidden) delete l.hidden
  if (!l.locked) delete l.locked
  // New objects go on a layer that takes them.
  if ((l.hidden || l.locked) && l.id === currentLayer().id) {
    const open = all.filter(x => !x.hidden && !x.locked)
    if (open.length) setState({ layer: open[open.length - 1].id })
  }
  drop()
  capture()
}
export function moveLayer(id: string, by: number): void {
  const all = list()
  const i = all.findIndex(l => l.id === id)
  const j = i + by
  if (i < 0 || j < 0 || j >= all.length) return
  all.splice(j, 0, ...all.splice(i, 1))
  capture()
}
// The objects of a deleted layer go to the one below it.
export function removeLayer(id: string): void {
  const all = list()
  const i = all.findIndex(l => l.id === id)
  if (i < 0 || all.length < 2) return
  const to = all[i ? i - 1 : 1].id
  for (const it of scene().items) if (it.layer === id) it.layer = to
  all.splice(i, 1)
  if (getState().layer === id) setState({ layer: to })
  if (all.length === 1 && !all[0].name && !all[0].hidden && !all[0].locked) delete scene().layers
  drop()
  capture()
}
export function toLayer(id: string, items = selection()): void {
  if (!items.length || !layersOf(scene()).some(l => l.id === id)) return
  for (const it of items) it.layer = id
  setState({ layer: id })
  drop()
  capture()
}

// ── single objects ──
export function setLocked(items: Item[], on: boolean): void { for (const it of items) { if (on) it.locked = true; else delete it.locked } drop(); capture() }
export function setHidden(items: Item[], on: boolean): void { for (const it of items) { if (on) it.hidden = true; else delete it.hidden } drop(); capture() }
export function rename(it: Item, name: string): void { if (name.trim()) it.name = name.trim(); else delete it.name; capture() }
export function lockPicked(): void {
  const items = selection()
  if (!items.length) { toast('Pick what to lock first.'); return }
  setLocked(items, true)
  toast('Locked. Unlock it in the Items list.')
}
export function hidePicked(): void {
  const items = selection()
  if (!items.length) { toast('Pick what to hide first.'); return }
  setHidden(items, true)
  toast('Hidden. Show it again in the Items list.')
}
export function freeAll(): void {
  const s = scene()
  const held = s.items.filter(it => isLocked(s, it) || isHidden(s, it))
  if (!held.length) { toast('Nothing is locked or hidden.'); return }
  for (const it of held) { delete it.locked; delete it.hidden }
  for (const l of s.layers ?? []) { delete l.locked; delete l.hidden }
  selectNew(held)
  capture()
}
// Nothing picked that cannot be.
function drop(): void {
  const s = scene()
  setState({ sel: selection().filter(it => !isLocked(s, it) && !isHidden(s, it)), mode: null })
}
// False, and said, when the layer in use takes nothing.
export function canDraw(): boolean {
  const l = currentLayer()
  if (!l.hidden && !l.locked) return true
  toast(l.locked ? 'This layer is locked. Unlock it, or pick another, in the Items list.' : 'This layer is hidden. Show it, or pick another, in the Items list.')
  return false
}

// ── arrows between objects ──
export function connect(): void {
  const items = selection().filter(it => !isLine(it))
  if (items.length < 2) { toast('Pick two objects or more to join them with arrows.'); return }
  const st = getState().style
  const made: Item[] = []
  for (let i = 1; i < items.length; i++) {
    const li = makeLine('arrow', 0, 0, 1, 1, { ...st.pen })
    li.head = st.arrowHead
    centerOrigin(li)
    join(li, items[i - 1], items[i])
    scene().items.push(li)
    made.push(li)
  }
  selectNew(made)
  capture()
}
export function detach(): void {
  const lines = selection().filter(it => it.from || it.to)
  if (!lines.length) { toast('Pick an attached line or arrow first.'); return }
  for (const it of lines) { delete it.from; delete it.to }
  capture()
}
