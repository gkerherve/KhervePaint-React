// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// The desktop calls (src-tauri/src/*.rs), each with a browser fallback so
// the UI also runs under `npm run dev` in a plain browser.
export const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window

async function invoke<T>(cmd: string, args?: Record<string, unknown> | Uint8Array, options?: { headers: Record<string, string> }): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core')
  return invoke<T>(cmd, args, options)
}

export interface Filter { name: string, extensions: string[] }
export const DRAWINGS: Filter[] = [{ name: 'Drawing', extensions: ['svg', 'kpaint'] }]
export const TABLES: Filter[] = [{ name: 'Data', extensions: ['csv', 'tsv', 'txt', 'dat', 'xy', 'asc'] }]
export const STRUCTURES: Filter[] = [{ name: 'Structure', extensions: ['cif', 'mmcif', 'mol', 'sdf', 'xyz', 'pdb', 'ent'] }]
export const PICTURES: Filter[] = [{ name: 'Picture', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg'] }]

export interface PickedFile { path: string | null, name: string, bytes: Uint8Array }

export async function pickFiles(filters: Filter[], multiple = false): Promise<PickedFile[]> {
  if (isTauri) {
    const { open } = await import('@tauri-apps/plugin-dialog')
    const picked = await open({ multiple, directory: false, filters })
    const paths = Array.isArray(picked) ? picked : typeof picked === 'string' ? [picked] : []
    return Promise.all(paths.map(async path => ({ path, name: baseName(path), bytes: await readBinary(path) })))
  }
  return new Promise(resolve => {
    const input = document.createElement('input')
    input.type = 'file'
    input.multiple = multiple
    input.accept = filters.flatMap(f => f.extensions.map(e => '.' + e)).join(',')
    input.onchange = async () => resolve(await Promise.all([...input.files ?? []].map(async f =>
      ({ path: null, name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) }))))
    input.oncancel = () => resolve([])
    input.click()
  })
}

// Where to save: a path, null when cancelled, '' in a browser (the caller
// downloads the file instead).
export async function pickSavePath(suggested: string, filter: Filter): Promise<string | null> {
  if (!isTauri) return ''
  const { save } = await import('@tauri-apps/plugin-dialog')
  const path = await save({ defaultPath: suggested, filters: [filter] })
  if (!path) return null
  return filter.extensions.some(e => path.toLowerCase().endsWith('.' + e)) ? path : `${path}.${filter.extensions[0]}`
}

export function download(name: string, data: string | Uint8Array, type = 'application/octet-stream'): void {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([data as BlobPart], { type }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

export const readText = (path: string) => invoke<string>('read_text', { path })
export const readBinary = async (path: string) => new Uint8Array(await invoke<ArrayBuffer>('read_binary', { path }))
export async function writeText(path: string, text: string): Promise<void> { await invoke('write_text', { path, text }) }
export async function writeBinary(path: string, data: Uint8Array): Promise<void> {
  await invoke('write_binary', data, { headers: { path: encodeURIComponent(path) } })
}
export const exists = async (path: string) => (isTauri ? invoke<boolean>('exists', { path }) : false)

export async function fileInfo(path: string): Promise<{ exists: boolean, modified: number | null }> {
  if (!isTauri) return { exists: false, modified: null }
  try { return await invoke('file_info', { path }) } catch { return { exists: false, modified: null } }
}

// The user's reusable objects: the old KhervePaint's folder, shared.
export async function paintObjects(): Promise<{ dir: string, files: string[] }> {
  return isTauri ? invoke('paint_objects') : { dir: '', files: [] }
}
export async function removeObject(path: string): Promise<void> { await invoke('remove_object', { path }) }

// The letters of a PDF, cut out of the computer's fonts (fonts.rs): for each
// text its characters as [face, glyph, advance]. A browser has none to give.
export interface FoundFonts {
  faces: { name: string, bold: boolean, italic: boolean, cff: boolean, ascent: number, descent: number, cap: number, angle: number, bbox: number[], data: number[] }[]
  glyphs: Record<string, [number, number, number]>[]
}
export async function findFonts(wants: { family: string, bold: boolean, italic: boolean, text: string }[]): Promise<FoundFonts | null> {
  return isTauri ? invoke('pdf_fonts', { wants }) : null
}

export type LetterMap = Record<string, { w: number, d: string, bold: boolean, italic: boolean }>
export async function letterOutlines(wants: { family: string, bold: boolean, italic: boolean, text: string }[]): Promise<LetterMap[] | null> { return isTauri ? invoke('letter_outlines', { wants }) : null }
// The Mac's own print panel for a one-page PDF; false: print from the page.
export async function printPdf(name: string, pdf: Uint8Array): Promise<boolean> { return isTauri && /Mac/i.test(navigator.platform) ? invoke('print_pdf', pdf, { headers: { name: encodeURIComponent(name) } }) : false }

// The copy of an unsaved drawing (recovery.rs). A browser keeps one.
const COPY = 'kpaint.recovery'
export async function keepCopy(text: string): Promise<void> { if (isTauri) await invoke('recovery_keep', { text }); else localStorage.setItem(COPY, text) }
export async function clearCopy(): Promise<void> { if (isTauri) await invoke('recovery_clear'); else localStorage.removeItem(COPY) }
export async function leftCopies(): Promise<[string, string][]> {
  if (isTauri) return invoke('recovery_left')
  const text = localStorage.getItem(COPY)
  return text ? [[COPY, text]] : []
}
export async function removeCopy(name: string): Promise<void> { if (isTauri) await invoke('recovery_remove', { name }); else localStorage.removeItem(name) }

export async function openExternal(url: string): Promise<void> {
  if (!isTauri) { window.open(url, '_blank'); return }
  const { openUrl } = await import('@tauri-apps/plugin-opener')
  await openUrl(url)
}

// A line in the page log (kpaint-page.log in the temp folder).
export function pageLog(...parts: unknown[]): void {
  const line = parts.map(p => p instanceof Error ? `${p.message}\n${p.stack ?? ''}` : typeof p === 'string' ? p : (() => { try { return JSON.stringify(p) } catch { return String(p) } })()).join(' ')
  if (isTauri) void invoke('page_log', { line }).catch(() => {})
}

export async function setWindowTitle(title: string): Promise<void> {
  document.title = title
  if (!isTauri) return
  const { getCurrentWindow } = await import('@tauri-apps/api/window')
  await getCurrentWindow().setTitle(title)
}
// Files macOS asked kPaint to open (a double-click in Finder), each once.
export const openedFiles = async () => (isTauri ? invoke<string[]>('opened_files') : [])
export async function onOpenFiles(cb: () => void): Promise<void> {
  if (isTauri) await (await import('@tauri-apps/api/event')).listen('open-files', cb)
}
export const launchArgs = async () => (isTauri ? invoke<string[]>('launch_args') : [])

export const baseName = (path: string) => path.split(/[\\/]/).pop() ?? path
export function dirName(path: string | null): string | null {
  if (!path) return null
  const i = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'))
  return i > 0 ? path.slice(0, i) : null
}
