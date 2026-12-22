// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// The user's own objects: SVG drawings in KhervePaint's objects folder (the
// old app's too), with folders. In a browser they stay in its storage.
import { exists, isTauri, paintObjects, readText, removeObject, writeText } from '../platform/tauri.ts'
import { askChoice, askText } from '../ui/Dialogs.tsx'
import { selectionSvg } from './insert.ts'
import { setSettings, setState, toast } from './store.ts'

export interface MyObject { path: string, name: string, folder: string, svg: string }
let list: MyObject[] = []
const listeners = new Set<() => void>()
export const myObjects = () => list
export const onMyObjects = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f) } }
let dir = ''
const KEY = 'kpaint.objects'

export async function loadMyObjects(): Promise<void> {
  if (isTauri) {
    const got = await paintObjects()
    dir = got.dir
    const all = await Promise.all(got.files.map(async (path): Promise<MyObject | null> => {
      const rel = path.slice(got.dir.length + 1).split(/[\\/]/)
      try { return { path, name: rel.pop()!.replace(/\.svg$/i, ''), folder: rel.join(' / '), svg: await readText(path) } } catch { return null }
    }))
    list = all.filter((o): o is MyObject => o !== null)
  } else { try { list = JSON.parse(localStorage.getItem(KEY) ?? '[]') } catch { list = [] } }
  for (const f of listeners) f()
}
export async function saveObject(): Promise<void> {
  const svg = selectionSvg()
  if (!svg) { toast('Pick what to keep first.'); return }
  const name = (await askText('Save to My Objects', 'Name (use Folder/Name to file it in a folder)', 'My object'))?.trim()
  if (!name) return
  const parts = name.split('/').map(p => p.replace(/[<>:"\\|?*]/g, '').replace(/^\.+/, '').trim()).filter(Boolean)
  if (!parts.length) return
  if (isTauri) {
    if (!dir) await loadMyObjects()
    const path = [dir, ...parts].join('/') + '.svg'
    if (await exists(path) && await askChoice('Save to My Objects', `“${parts.join('/')}” is there already.`, ['Replace', 'Cancel']) !== 0) return
    try {
      // write_binary makes the folders.
      if (parts.length > 1 || !(await exists(dir))) { const { writeBinary } = await import('../platform/tauri.ts'); await writeBinary(path, new TextEncoder().encode(svg)) }
      else await writeText(path, svg)
    } catch (e) { toast(`Could not save it: ${e instanceof Error ? e.message : e}`); return }
  } else {
    const key = parts.join('/')
    localStorage.setItem(KEY, JSON.stringify([...list.filter(o => o.path !== key), { path: key, name: parts.pop(), folder: parts.join(' / '), svg }]))
  }
  await loadMyObjects()
  setSettings({ objectsPanel: true })
  setState({ browse: 'mine', query: '' })
  toast(`“${name}” is in My objects`)
}
export async function deleteObject(o: MyObject): Promise<void> {
  if (await askChoice('My Objects', `Remove “${o.name}” from My objects?`, ['Remove', 'Cancel'], 1) !== 0) return
  try {
    if (isTauri) await removeObject(o.path)
    else localStorage.setItem(KEY, JSON.stringify(list.filter(x => x.path !== o.path)))
  } catch (e) { toast(String(e)) }
  await loadMyObjects()
}
