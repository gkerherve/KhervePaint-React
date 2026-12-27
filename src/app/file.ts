// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// New, Open, Save, the exports, and the recent drawings. Drawings are
// KhervePaint's SVG: a standard file any program shows, opened again here
// with every object editable. Old .kpaint files open too.
import { t } from '../i18n/index.ts'
import { contentRect, newScene, type Rect, type Scene } from '../core/paint/paintModel.ts'
import { sceneToPdf } from '../core/paint/paintPdf.ts'
import { tiff } from '../core/paint/tiff.ts'
import { sceneToSvg } from '../core/paint/paintRender.ts'
import { dictToScene, loadSvg, saveSvg } from '../core/paint/paintSvg.ts'
import { svgToCanvas } from '../canvas/editorHelpers.ts'
import { baseName, download, DRAWINGS, isTauri, pickFiles, pickSavePath, readText, setWindowTitle, writeBinary, writeText } from '../platform/tauri.ts'
import { APP_NAME, SHORT_NAME } from '../version.ts'
import { askChoice } from '../ui/Dialogs.tsx'
import { markSaved, resetHistory } from './doc.ts'
import { makeEps } from './epsParts.ts'
import { hostOf, noteFile, writeBeside } from './linked.ts'
import { pdfParts } from './pdfParts.ts'
import { presetOf, presetPx } from './page.ts'
import { getState, setSettings, setState, subscribe, toast } from './store.ts'

export const FIT_EVENT = 'kpaint-fit'
const fitView = () => { requestAnimationFrame(() => window.dispatchEvent(new Event(FIT_EVENT))) }

export const documentName = () => { const s = getState(); return s.path ? baseName(s.path) : s.name === 'Untitled' ? t(s.name) : s.name }

export function show(scene: Scene, path: string | null, name: string, clean = true): void {
  setState({ scene, path, name, start: false, tool: 'pointer', placing: null })
  // A 1 pt pen and 9 pt letters, whatever the page's resolution.
  const pt = scene.dpi / 72
  setState({ style: { ...getState().style, pen: { color: '#ff1a1a1a', width: pt }, size: 9 * pt, fillEnabled: false } })
  resetHistory(clean)
  fitView()
}

export function blankScene(presetId = getState().settings.preset): Scene {
  const p = presetOf(presetId)
  const { w, h } = presetPx(p)
  return Object.assign(newScene(w, h), { dpi: p.dpi, gridMm: 5, showGrid: false, snap: false, infinite: false })
}

export async function confirmDiscard(): Promise<boolean> {
  if (!getState().dirty) return true
  const k = await askChoice(SHORT_NAME, `Save the changes to “${documentName()}”?`, ['Save', 'Don’t Save', 'Cancel'])
  if (k === 2) return false
  return k === 1 || await save()
}
export async function newDrawing(presetId?: string): Promise<void> {
  if (!(await confirmDiscard())) return
  if (presetId) setSettings({ preset: presetId })
  show(blankScene(presetId), null, 'Untitled')
}
export async function openScene(scene: Scene, name: string): Promise<void> {
  if (!(await confirmDiscard())) return
  show(scene, null, name)
}

export function parseDrawing(text: string): Scene {
  return text.trimStart().startsWith('{') ? dictToScene(JSON.parse(text)) : loadSvg(text)
}
export async function openFile(path?: string): Promise<boolean> {
  if (!(await confirmDiscard())) return false
  let name: string, text: string
  let from: string | null = path ?? null
  try {
    if (path) { name = baseName(path); text = await readText(path) }
    else {
      const [f] = await pickFiles(DRAWINGS)
      if (!f) return false
      name = f.name; from = f.path; text = new TextDecoder().decode(f.bytes)
    }
    openText(text, name, from)
    await noteFile(from)
    return true
  } catch (e) {
    toast(`Could not open ${path ? baseName(path) : 'the file'}: ${e instanceof Error ? e.message : e}`, 7000)
    return false
  }
}
export function openText(text: string, name: string, path: string | null): void {
  const scene = parseDrawing(text)
  // An old .kpaint file saves as SVG from now on, beside it.
  const old = /\.kpaint$/i.test(name)
  show(scene, old ? null : path, old ? name.replace(/\.kpaint$/i, '') : name)
  if (path) remember(path)
}
function remember(path: string): void {
  // A cell's own file is gone tomorrow.
  if (hostOf(path)) return
  setSettings({ recent: [path, ...getState().settings.recent.filter(p => p !== path)].slice(0, 20) })
}
export const clearRecent = () => setSettings({ recent: [] })

const stem = () => documentName().replace(/\.(svg|kpaint)$/i, '')
export async function save(): Promise<boolean> {
  const { path } = getState()
  if (!path) return saveAs()
  return writeDrawing(path)
}
export async function writeDrawing(path: string): Promise<boolean> {
  try { await writeText(path, saveSvg(getState().scene)) } catch (e) { toast(`Could not save: ${e instanceof Error ? e.message : e}`, 8000); return false }
  setState({ path })
  remember(path)
  markSaved()
  const host = hostOf(path)
  toast(host ? `Sent to ${host}` : `Saved ${baseName(path)}`)
  await noteFile(path)
  await writeBeside(path)
  return true
}
export async function saveAs(): Promise<boolean> {
  const path = await pickSavePath(stem() + '.svg', { name: 'SVG drawing', extensions: ['svg'] })
  if (path === null) return false
  if (path) return writeDrawing(path)
  download(stem() + '.svg', saveSvg(getState().scene), 'image/svg+xml')
  markSaved()
  return true
}

// ── exports ──
export type ExportKind = 'png' | 'jpg' | 'tif' | 'pdf' | 'eps' | 'svg'
export interface ExportOptions { kind: ExportKind, dpi: number, transparent: boolean, crop: boolean }

export function exportRect(s: Scene, crop: boolean): Rect {
  const page = { x: 0, y: 0, w: s.width, h: s.height }
  if (!crop) return page
  const r = contentRect(s)
  return r.w > 0 && r.h > 0 ? { x: Math.floor(r.x), y: Math.floor(r.y), w: Math.ceil(r.w) + 1, h: Math.ceil(r.h) + 1 } : page
}

async function pixels(s: Scene, r: Rect, k: number, transparent: boolean): Promise<HTMLCanvasElement | null> {
  const [w, h] = [Math.max(1, Math.round(r.w * k)), Math.max(1, Math.round(r.h * k))]
  return svgToCanvas(sceneToSvg(s, r, w, h, { background: transparent ? null : '#ffffff' }), w, h, !transparent)
}
// A part of the page as PNG in base64, at most `max` pixels long; `grid`
// rules it every 10 mm (for an assistant to read positions from).
export async function pagePicture(r: Rect, max: number, grid = false): Promise<string> {
  const s = getState().scene
  const k = Math.min(max / Math.max(r.w, r.h), 600 / s.dpi)
  const c = await pixels(s, r, k, false)
  if (!c) throw new Error('the picture could not be drawn')
  if (grid) {
    const g = c.getContext('2d')!
    const mm = s.dpi / 25.4
    const step = [10, 20, 50, 100].find(n => n * mm * k >= 24) ?? 200
    g.strokeStyle = 'rgba(224,33,138,.35)'; g.fillStyle = 'rgb(190,20,110)'; g.lineWidth = 1; g.font = '11px Helvetica, Arial'
    const lines = (from: number, len: number, draw: (at: number, n: number) => void) => { for (let n = Math.ceil(from / mm / step) * step; n * mm <= from + len; n += step) draw(Math.round((n * mm - from) * k) + 0.5, n) }
    lines(r.x, r.w, (x, n) => { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, c.height); g.stroke(); g.fillText(String(n), x + 2, 10) })
    lines(r.y, r.h, (y, n) => { g.beginPath(); g.moveTo(0, y); g.lineTo(c.width, y); g.stroke(); g.fillText(String(n), 2, y - 2) })
  }
  return c.toDataURL('image/png').split(',')[1]
}
// PNG's pHYs chunk: how many pixels a metre, so it prints at its real size.
export function withDpi(png: Uint8Array, dpi: number): Uint8Array {
  const crcOf = (b: Uint8Array) => {
    let c = ~0
    for (const v of b) { c ^= v; for (let i = 0; i < 8; i++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1 }
    return ~c >>> 0
  }
  const body = new Uint8Array(13)
  const v = new DataView(body.buffer)
  body.set([0x70, 0x48, 0x59, 0x73])
  const ppm = Math.round(dpi / 0.0254)
  v.setUint32(4, ppm)
  v.setUint32(8, ppm)
  body[12] = 1
  const out = new Uint8Array(png.length + 21)
  out.set(png.subarray(0, 33))
  const d = new DataView(out.buffer)
  d.setUint32(33, 9)
  out.set(body, 37)
  d.setUint32(50, crcOf(body))
  out.set(png.subarray(33), 54)
  return out
}
export async function exportBytes(o: ExportOptions): Promise<Uint8Array> {
  const s = getState().scene
  const r = exportRect(s, o.crop)
  if (o.kind === 'pdf') {
    const { fonts, pictures, missing } = await pdfParts(s)
    if (missing) throw new Error(`no font on this computer can put these in a PDF: ${missing}`)
    return sceneToPdf(s, r, fonts, pictures)
  }
  if (o.kind === 'svg') {
    const inch = (v: number) => `${+(v / s.dpi).toFixed(4)}in`
    const svg = sceneToSvg(s, r, r.w, r.h, { background: o.transparent ? null : '#ffffff' })
    return new TextEncoder().encode(svg.replace(/width="[^"]*" height="[^"]*"/, `width="${inch(r.w)}" height="${inch(r.h)}"`))
  }
  if (o.kind === 'eps') return makeEps(s, r, (part, at, k) => pixels(part, at, k, false))
  const clear = o.transparent && o.kind !== 'jpg'
  const canvas = await pixels(s, r, o.dpi / s.dpi, clear)
  if (o.kind === 'tif') {
    if (!canvas) throw new Error('the picture is too large to draw; try a lower resolution')
    return tiff(canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, o.dpi, clear)
  }
  const blob = await new Promise<Blob | null>(done => { if (canvas) canvas.toBlob(done, o.kind === 'png' ? 'image/png' : 'image/jpeg', 0.94); else done(null) })
  if (!blob) throw new Error('the picture is too large to draw; try a lower resolution')
  const bytes = new Uint8Array(await blob.arrayBuffer())
  return o.kind === 'png' ? withDpi(bytes, o.dpi) : bytes
}
export async function exportDrawing(o: ExportOptions): Promise<boolean> {
  try {
    const bytes = await exportBytes(o)
    const name = `${stem()}${o.kind === 'svg' ? '-plain' : ''}.${o.kind}`
    const path = await pickSavePath(name, { name: o.kind === 'tif' ? 'TIFF' : o.kind.toUpperCase(), extensions: o.kind === 'tif' ? ['tif', 'tiff'] : [o.kind] })
    if (path === null) return false
    if (path) await writeBinary(path, bytes)
    else download(name, bytes)
    toast(`Exported ${path ? baseName(path) : name}`)
    return true
  } catch (e) { toast(`Could not export: ${e instanceof Error ? e.message : e}`, 8000); return false }
}
export async function copyPicture(): Promise<void> {
  const s = getState().scene
  const { sel } = getState()
  const only: Scene = sel.length ? { ...s, items: s.items.filter(it => sel.includes(it)), raster: null } : s
  try {
    const make = pixels(only, exportRect(only, true), Math.max(1, 300 / s.dpi), true).then(c => new Promise<Blob>((ok, no) => { if (c) c.toBlob(b => (b ? ok(b) : no(new Error('no picture')))); else no(new Error('no picture')) }))
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': make })])
    toast('Copied as a picture: paste it in kTeX, kSlide, Word…')
  } catch (e) { toast(`Could not copy the picture: ${e instanceof Error ? e.message : e}`) }
}

// The window's title follows the drawing.
export function startTitleService(): void {
  let last = ''
  const update = () => {
    const s = getState()
    const t = s.start ? APP_NAME : `${documentName()} — ${SHORT_NAME}${s.dirty ? ' •' : ''}`
    if (t !== last) { last = t; void setWindowTitle(t) }
  }
  subscribe(update)
  update()
}
export { isTauri }
