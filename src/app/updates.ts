// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// Updates: a quiet look for a newer version soon after the start and every
// few hours, and Help ▸ Check for Updates. Nothing is changed before a yes.
// The git side is src-tauri/src/updater.rs; an installed copy looks at the
// published releases.
import { createElement } from 'react'
import { isTauri, openExternal } from '../platform/tauri.ts'
import { askChoice, showInfo } from '../ui/Dialogs.tsx'
import { SHORT_NAME, VERSION } from '../version.ts'
import { confirmDiscard } from './file.ts'
import { getState, setSettings, setState, toast } from './store.ts'

const RELEASES = 'https://api.github.com/repos/gkerherve/KhervePaint-React/releases?per_page=20'
const FIRST = 6000
const AGAIN = 4 * 3600 * 1000
const TITLE = 'Updates'
export interface Release { tag_name: string, html_url: string, body: string | null, draft: boolean, prerelease: boolean }
interface Found { kind: 'source' | 'release' | 'off', version: number, changes: string[], page?: string }

export const here = Number(VERSION.slice(1))
export const versionOf = (tag: string): number => Number(/^v?(\d+)/.exec(tag)?.[1] ?? 0)

// The newest published release that is newer than `have`.
export function newest(all: Release[], have: number): Found | null {
  const [r] = all.filter(x => !x.draft && !x.prerelease && versionOf(x.tag_name) > have).sort((a, b) => versionOf(b.tag_name) - versionOf(a.tag_name))
  return r ? { kind: 'release', version: versionOf(r.tag_name), page: r.html_url, changes: (r.body ?? '').split(/\r?\n/).map(l => l.trim().replace(/^[-*]\s+/, '')).filter(Boolean).slice(0, 40) } : null
}
// "v197: feat: build a molecule" → "Build a molecule".
export function changeText(subject: string): string {
  const t = subject.replace(/^v\d+:\s*/, '').replace(/^(feat|fix|refactor|style|docs|perf)(\([^)]*\))?:\s*/, '')
  return t.charAt(0).toUpperCase() + t.slice(1)
}
const why = (e: unknown) => (e instanceof Error ? e.message : String(e))

async function look(): Promise<Found | null> {
  const { invoke } = await import('@tauri-apps/api/core')
  const f = await invoke<Found>('update_check', { have: here })
  if (f.kind === 'off') return f
  if (f.kind === 'source') return f.version > here ? f : null
  const r = await fetch(RELEASES, { headers: { Accept: 'application/vnd.github+json' } })
  if (r.status === 404) return null // nothing published yet
  if (!r.ok) throw new Error(`GitHub answered ${r.status}.`)
  return newest(await r.json() as Release[], here)
}

let busy = false
let built = 0
export async function checkUpdates(asked = true): Promise<void> {
  if (busy) { if (asked) toast('Already looking for updates.'); return }
  if (!isTauri) { if (asked) await showInfo(TITLE, `${SHORT_NAME} ${VERSION} runs in the browser: reload the page for the newest version.`); return }
  busy = true
  try {
    if (asked) toast('Looking for a newer version…')
    let f: Found | null
    try { f = await look() } catch (e) { if (asked) await showInfo(TITLE, `Could not look for updates.\n\n${why(e)}`); return }
    if (!f || f.kind === 'off') { if (asked) await showInfo(TITLE, f ? 'Updates are turned off for this copy.' : `${SHORT_NAME} ${VERSION} is the newest version.`); return }
    // A drawing in hand or an open window is not interrupted.
    if (!asked && (f.version === getState().settings.updateSkip || getState().dialog || document.querySelector('.dlg'))) return
    await offer(f)
  } finally { busy = false }
}

async function offer(f: Found): Promise<void> {
  if (built === f.version) { await restart(f.version); return }
  const list = createElement('div', { className: 'upd' }, createElement('p', null, `${SHORT_NAME} v${f.version} is ready; you have ${VERSION}. What is new:`),
    createElement('ul', null, f.changes.map((c, i) => createElement('li', { key: i }, changeText(c)))))
  const k = await askChoice('A new version', list, [f.kind === 'source' ? 'Update' : 'Download', 'Skip this version', 'Later'])
  if (k === 1) setSettings({ updateSkip: f.version })
  if (k !== 0) return
  if (f.page) { await openExternal(f.page); return }
  const [{ invoke }, { listen }] = await Promise.all([import('@tauri-apps/api/core'), import('@tauri-apps/api/event')])
  const off = await listen<string>('update-progress', e => setState({ updating: e.payload }))
  setState({ updating: 'Getting the new version…' })
  try { await invoke('update_build') } catch (e) { setState({ updating: '' }); await showInfo('The update did not work', `${SHORT_NAME} ${VERSION} is unchanged.\n\n${why(e)}`); return } finally { off(); setState({ updating: '' }) }
  built = f.version
  await restart(f.version)
}
async function restart(version: number): Promise<void> {
  if (await askChoice('Updated', `${SHORT_NAME} v${version} is ready. Restart to use it.`, ['Restart now', 'Later']) !== 0) return
  if (!(await confirmDiscard())) return
  const { invoke } = await import('@tauri-apps/api/core')
  await invoke('update_restart')
}

export function scheduleUpdates(): void {
  if (!isTauri) return
  const quiet = () => { if (getState().settings.updateCheck) void checkUpdates(false) }
  setTimeout(quiet, FIRST)
  setInterval(quiet, AGAIN)
}
