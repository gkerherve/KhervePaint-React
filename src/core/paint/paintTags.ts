// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// What an object carries beside its shape: its name, its lock, its layer,
// what an arrow is attached to, and the formula, graph or scale a drawing
// is made of. One table says how each is kept, so all of it goes through
// undo, the clipboard and the SVG file alike. Only what is set is written:
// a drawing without any of it stays the file it always was.
import type { Item, Scene } from './paintModel.ts'

export interface LayerInfo { id: string; name: string; hidden?: boolean; locked?: boolean }
// An end held by an object: `at` is a place on its box (0…1 across and
// down); without it the end meets the outline on the way to the other end.
// `was` is where the object's end of the line was looked for last: a bend
// goes along by how far that moved.
export interface LinkEnd { id: string; at?: [number, number]; was?: [number, number] }
// How much one pixel (of a picture, or of the page for a measurement) is.
export interface Calib { per: number; unit: string }

export interface Tags {
  id?: string
  name?: string
  locked?: boolean
  hidden?: boolean
  layer?: string
  from?: LinkEnd
  to?: LinkEnd
  calib?: Calib
  measure?: { kind: 'area'; decimals?: number }
  // A panel letter: whose it is, and where that stood.
  panel?: { of: string; b: [number, number] }
}

type Kind = 'text' | 'flag' | 'json'
// field, SVG attribute (kp:…), how it is written
const FIELDS: [string, string, Kind][] = [
  ['id', 'id', 'text'], ['name', 'name', 'text'], ['locked', 'locked', 'flag'], ['hidden', 'hidden', 'flag'],
  ['layer', 'layer', 'text'], ['from', 'from', 'json'], ['to', 'to', 'json'], ['calib', 'calib', 'json'], ['measure', 'measure', 'json'],
  ['panel', 'panel', 'json'],
]
// On groups: what the group is drawn from.
const GROUP_FIELDS: [string, string, Kind][] = [
  ['equation', 'equation', 'json'], ['plot', 'plot', 'json'], ['scalebar', 'scalebar', 'json'],
  ['model_edges', 'model-edges', 'json'],
]
const fieldsOf = (group: boolean) => (group ? [...FIELDS, ...GROUP_FIELDS] : FIELDS)
const bag = (it: Item) => it as unknown as Record<string, unknown>
const clean = (v: unknown, kind: Kind): unknown => (kind === 'flag' ? (v === true || v === '1' ? true : undefined)
  : kind === 'text' ? (typeof v === 'string' && v ? v : undefined)
    : v && typeof v === 'object' ? v : undefined)

export function tagDict(it: Item): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, , kind] of fieldsOf(it.type === 'group')) {
    const v = clean(bag(it)[k], kind)
    if (v !== undefined) out[k] = kind === 'json' ? structuredClone(v) : v
  }
  return out
}
export function readTagDict(it: Item, d: Record<string, unknown>): void {
  for (const [k, , kind] of fieldsOf(it.type === 'group')) {
    const v = clean(d[k], kind)
    if (v !== undefined) bag(it)[k] = kind === 'json' ? structuredClone(v) : v
  }
}
export function writeTags(it: Item, set: (attr: string, value: string) => void): void {
  for (const [k, attr, kind] of fieldsOf(it.type === 'group')) {
    const v = clean(bag(it)[k], kind)
    if (v !== undefined) set(attr, kind === 'flag' ? '1' : kind === 'text' ? v as string : JSON.stringify(v))
  }
}
export function readTags(it: Item, get: (attr: string) => string | null): void {
  for (const [k, attr, kind] of fieldsOf(it.type === 'group')) {
    const raw = get(attr)
    if (raw === null) continue
    let v: unknown = raw
    if (kind === 'json') { try { v = JSON.parse(raw) } catch { continue } }
    v = clean(v, kind)
    if (v !== undefined) bag(it)[k] = v
  }
}

// ── layers ──
// The first layer is always there; a drawing without a list has only it.
export const BASE_LAYER = 'base'
export const layersOf = (s: Scene): LayerInfo[] => s.layers ?? [{ id: BASE_LAYER, name: '' }]
export const layerOf = (s: Scene, it: Item): LayerInfo => {
  const all = layersOf(s)
  return all.find(l => l.id === (it as Tags).layer) ?? all[0]
}
export const cleanBeside = (v: unknown): ('pdf' | 'png')[] | null => { const l = (Array.isArray(v) ? v : []).filter((k): k is 'pdf' | 'png' => k === 'pdf' || k === 'png'); return l.length ? [...new Set(l)] : null }
export const isHidden = (s: Scene, it: Item): boolean => !!((it as Tags).hidden || layerOf(s, it).hidden)
export const isLocked = (s: Scene, it: Item): boolean => !!((it as Tags).locked || layerOf(s, it).locked)
export const cleanLayers = (v: unknown): LayerInfo[] | undefined => {
  if (!Array.isArray(v)) return undefined
  const out = v.filter((l): l is LayerInfo => !!l && typeof l === 'object' && typeof (l as LayerInfo).id === 'string')
    .map(l => ({ id: l.id, name: String(l.name ?? ''), ...(l.hidden ? { hidden: true } : {}), ...(l.locked ? { locked: true } : {}) }))
  return out.length ? out : undefined
}
// Every object on a layer of the list, a new one on `current`, and the
// stack in the order of the layers.
export function sortLayers(s: Scene, items: Item[], current: string): Item[] {
  if (!s.layers) { for (const it of items) delete (it as Tags).layer; return items }
  const order = new Map(s.layers.map((l, i) => [l.id, i]))
  const home = order.has(current) ? current : s.layers[0].id
  for (const it of items) if (!order.has((it as Tags).layer ?? '')) (it as Tags).layer = home
  return items.map((it, i) => ({ it, i, l: order.get((it as Tags).layer!)! })).sort((a, b) => a.l - b.l || a.i - b.i).map(x => x.it)
}

// ── identity ──
export const newId = (): string => Math.random().toString(36).slice(2, 10)
export function eachItem(items: Item[], fn: (it: Item) => void): void {
  for (const it of items) { fn(it); if (it.type === 'group') eachItem(it.children, fn) }
}
// Copies get names of their own: an arrow copied with its objects holds the
// copies; copied alone it holds nothing.
export function freshIds(items: Item[]): void {
  const map = new Map<string, string>()
  eachItem(items, it => { const t = it as Tags; if (t.id) { const n = newId(); map.set(t.id, n); t.id = n } })
  eachItem(items, it => {
    const t = it as Tags
    for (const k of ['from', 'to'] as const) {
      const l = t[k]
      if (!l) continue
      if (map.has(l.id)) t[k] = { ...l, id: map.get(l.id)! }
      else delete t[k]
    }
    if (t.panel) { if (map.has(t.panel.of)) t.panel = { ...t.panel, of: map.get(t.panel.of)! }; else delete t.panel }
    const bar = bag(it).scalebar as { image?: string } | undefined
    if (bar?.image) { if (map.has(bar.image)) bag(it).scalebar = { ...bar, image: map.get(bar.image) }; else { const { image: _, ...rest } = bar; bag(it).scalebar = rest } }
  })
}
