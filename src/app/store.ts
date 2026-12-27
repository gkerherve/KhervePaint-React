// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// The app's state: what is open, what is picked, the tool in hand, and the
// settings kept between runs. The drawing itself (`scene`) is changed in
// place by app/doc.ts, which bumps `tick` so the views draw it again.
import { useRef, useSyncExternalStore } from 'react'
import { newScene, type Item, type Pt, type Scene } from '../core/paint/paintModel.ts'
import type { Atom3, Bond } from '../core/mol/model.ts'
import { DEFAULT_FONT_FAMILY } from '../core/paint/paintModel.ts'
import type { Style } from '../canvas/editorTools.ts'

// What the next click on the page puts down.
export type Placing =
  | { kind: 'symbol', lib: string, name: string }
  | { kind: 'solid', name: string }
  | { kind: 'crystal', name: string }
  | { kind: 'molecule', name: string, atoms?: Atom3[], bonds?: Bond[], repr?: string, az?: number, el?: number }
  | { kind: 'object', name: string, svg: string }

export interface Settings {
  recent: string[]
  theme: 'light' | 'dark'
  showStart: boolean
  objectsPanel: boolean
  propsPanel: boolean
  rulers: boolean
  guides: boolean
  // Lines and arrows hold on to the objects they are drawn to.
  attach: boolean
  // Panel letters as they were put last.
  eqSize?: number
  // The journal the figures are for; 'none' when not wanted.
  journal?: string
  exportKind?: 'png' | 'jpg' | 'tif' | 'pdf' | 'eps' | 'svg'
  panels: { style: string, size: number, bold: boolean, inside: boolean, color: string }
  preset: string
  colors: string[]
  // Objects used lately, "lib:name", newest first.
  lately: string[]
  repr: string
  solidColor: string
  solidMaterial: string
  // The connection to Claude (src/mcp).
  mcpEnabled: boolean
  mcpPort: number
  mcpAccess: string
  // Look for a new version now and then; the one the user said no to.
  updateCheck: boolean
  language: string
  updateSkip: number
}
const SETTINGS: Settings = { recent: [], theme: 'light', showStart: true, objectsPanel: true, propsPanel: true, rulers: true, guides: true, attach: true, panels: { style: 'a', size: 8, bold: true, inside: false, color: '#ff000000' },
  preset: 'acs1', colors: [], lately: [], repr: '3d', solidColor: '#5b8fd9', solidMaterial: 'plastic', mcpEnabled: false, mcpPort: 0, mcpAccess: 'full', updateCheck: true, language: 'en', updateSkip: 0 }
const KEY = 'kpaint.settings'

export interface State {
  scene: Scene
  tick: number
  path: string | null
  name: string
  dirty: boolean
  // What the update is doing, '' when nothing (the status bar shows it).
  updating: string
  start: boolean
  startBack: boolean
  startSection: 'home' | 'new' | 'examples' | 'open'
  tool: string
  placing: Placing | null
  atom: string
  sel: Item[]
  // The layer new objects go on (when the drawing has layers).
  layer: string
  editing: Item | null
  // Special handles on the one selected item.
  mode: 'rotate' | 'orbit' | 'points' | 'crop' | null
  zoom: number
  cursor: Pt | null
  canUndo: boolean
  canRedo: boolean
  style: Style
  // The Objects panel's page and search.
  browse: string
  query: string
  sideTab: 'properties' | 'items'
  dialog: { kind: string, data?: unknown } | null
  toast: string
  settings: Settings
}

function loadSettings(): Settings {
  try { return { ...SETTINGS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } } catch { return { ...SETTINGS } }
}

let state: State = {
  scene: newScene(975, 750), tick: 0, path: null, name: 'Untitled', dirty: false, updating: '', start: false, startBack: false, startSection: 'home',
  tool: 'pointer', placing: null, atom: 'O', sel: [], layer: 'base', editing: null, mode: null, zoom: 1, cursor: null, canUndo: false, canRedo: false,
  style: { pen: { color: '#ff1a1a1a', width: 2 }, arrowHead: 'filled', fillEnabled: false, fillColor: '#5b8fd9', fillColor2: '#ffffff',
    fillStyle: 'solid', fillAngle: 90, family: DEFAULT_FONT_FAMILY, size: 32, bold: false, italic: false },
  browse: 'labware', query: '', sideTab: 'properties', dialog: null, toast: '', settings: loadSettings(),
}
const listeners = new Set<() => void>()

export const getState = (): State => state
export function setState(patch: Partial<State>): void {
  state = { ...state, ...patch }
  for (const l of [...listeners]) l()
}
export function subscribe(l: () => void): () => void {
  listeners.add(l)
  return () => { listeners.delete(l) }
}
export function setSettings(patch: Partial<Settings>): void {
  const settings = { ...state.settings, ...patch }
  setState({ settings })
  if (patch.theme) document.documentElement.dataset.theme = settings.theme
  try { localStorage.setItem(KEY, JSON.stringify(settings)) } catch { /* private window */ }
}

export function useStore<T>(pick: (s: State) => T): T {
  const ref = useRef(pick)
  ref.current = pick
  return useSyncExternalStore(subscribe, () => ref.current(state))
}

let toastTimer: ReturnType<typeof setTimeout> | undefined
export function toast(text: string, ms = 3500): void {
  setState({ toast: text })
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => setState({ toast: '' }), ms)
}
