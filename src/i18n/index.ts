// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// The interface in French, Spanish and Chinese. English is the source: a
// dictionary (<lang>.json) maps it to the translation, and what it lacks
// stays English. The JSX runtime beside this file looks up every text and
// label as it is drawn, so components are written in plain English; `t` is
// for what is not drawn, such as the search. A key has {0}, {1}… for the
// parts that change and no "…" at the end; its capitals do not matter.
import { useSyncExternalStore } from 'react'

export type Lang = 'en' | 'fr' | 'es' | 'zh'
export const LANGUAGES: [Lang, string][] = [['en', 'English'], ['fr', 'Français'], ['es', 'Español'], ['zh', '简体中文']]

type Words = Record<string, string>
let lang: Lang = 'en'
let words: Map<string, string> | null = null
let patterns: { re: RegExp, out: string, order: number[] }[] = []
const seen = new Map<string, string>()
const listeners = new Set<() => void>()

export const keyOf = (text: string): string => text.replace(/\s*(…|\.\.\.)$/, '')

export function setWords(to: Lang, dict: Words | null): void {
  lang = to
  words = dict && new Map(Object.entries(dict).map(([k, v]) => [k.toLowerCase(), v]))
  seen.clear()
  // The longest first: the pattern that says the most wins.
  patterns = Object.entries(dict ?? {}).filter(([k]) => /\{\d\}/.test(k)).sort((a, b) => b[0].replace(/\{\d\}/g, '').length - a[0].replace(/\{\d\}/g, '').length).map(([k, out]) => {
    const order: number[] = []
    const re = k.split(/(\{\d\})/).map(p => { const m = /^\{(\d)\}$/.exec(p); if (!m) return p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); order.push(+m[1]); return '(.+?)' }).join('')
    return { re: new RegExp(`^${re}$`, 's'), out, order }
  })
  if (typeof document !== 'undefined') document.documentElement.lang = to === 'zh' ? 'zh-CN' : to
  for (const l of listeners) l()
}

export async function setLanguage(to: string): Promise<void> {
  const id = LANGUAGES.some(l => l[0] === to) ? to as Lang : 'en'
  const load: Record<Exclude<Lang, 'en'>, () => Promise<{ default: Words }>> = {
    fr: () => import('./fr.json'), es: () => import('./es.json'), zh: () => import('./zh.json'),
  }
  setWords(id, id === 'en' ? null : (await load[id]()).default)
}

const lookup = (key: string): string | undefined => words?.get(key.toLowerCase())
// Whether the dictionary says this text (perhaps with the same word).
export const has = (text: string): boolean => lookup(keyOf(text)) !== undefined || patterns.some(p => p.re.test(keyOf(text)))

function find(text: string): string {
  const key = keyOf(text)
  const end = text.slice(key.length)
  const hit = lookup(key)
  if (hit !== undefined) return hit + end
  if (key.includes(' ▸ ')) return key.split(' ▸ ').map(t).join(' ▸ ') + end
  for (const p of patterns) {
    const m = p.re.exec(key)
    if (!m) continue
    const parts: Record<number, string> = {}
    p.order.forEach((n, i) => { parts[n] = t(m[i + 1]) })
    return p.out.replace(/\{(\d)\}/g, (_, n) => parts[+n] ?? '') + end
  }
  return text
}

export function t(text: string): string {
  if (!words) return text
  if (text.includes('\n')) { const lines = text.split('\n').map(t).join('\n'); if (lines !== text) return lines }
  let out = seen.get(text)
  if (out === undefined) {
    const [, before, body, after] = /^(\s*)(.*?)(\s*)$/s.exec(text)!
    out = body ? before + find(body.replace(/\s+/g, ' ')) + after : text
    if (out.trim() === body.replace(/\s+/g, ' ')) out = text
    if (seen.size > 5000) seen.clear()
    seen.set(text, out)
  }
  return out
}

export const language = () => lang
export const useLanguage = (): Lang => useSyncExternalStore(l => { listeners.add(l); return () => { listeners.delete(l) } }, language)
