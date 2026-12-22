// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// React's JSX runtime with the interface's language in it (vite.config.ts
// points every component here): the text and the labels of an element are
// looked up as it is made. What the user wrote (a file name, an object's
// name) is marked translate='no'.
import * as R from 'react/jsx-runtime'
import { language, t } from './index.ts'

const LABELS = ['title', 'aria-label', 'placeholder', 'alt', 'label'] as const
// Drawn letters, not words.
const NOT = new Set(['text', 'tspan', 'pre', 'textarea', 'style', 'script'])
type Props = Record<string, unknown>

const plain = (c: unknown) => typeof c === 'string' || typeof c === 'number' || c == null || typeof c === 'boolean'
const said = (c: unknown) => (typeof c === 'string' || typeof c === 'number' ? String(c) : '')
function words(c: unknown): unknown {
  if (typeof c === 'string') return t(c)
  if (!Array.isArray(c)) return c
  // "Layer " + 3 is one sentence, when nothing but text is in it.
  if (c.length > 1 && c.every(plain)) { const whole = c.map(said).join(''); const out = t(whole); if (out !== whole) return out }
  // So is the text between a check box and what comes after.
  const from = c.findIndex(plain), end = c.findLastIndex(plain) + 1
  if (end - from > 1 && end - from < c.length && c.slice(from, end).every(plain)) {
    const whole = c.slice(from, end).map(said).join(''), out = t(whole)
    if (out !== whole) return [...c.slice(0, from), out, ...c.slice(end)]
  }
  return c.map(x => (typeof x === 'string' ? t(x) : x))
}
export function inLanguage(type: unknown, props: Props): Props {
  if (language() === 'en' || (typeof type !== 'string' && type !== R.Fragment) || props.translate === 'no') return props
  const out: Props = { ...props }
  // A choice without a value is known by its English words.
  if (type === 'option' && out.value === undefined && plain(out.children)) out.value = said(out.children)
  if (out.children !== undefined && !NOT.has(type as string)) out.children = words(out.children)
  for (const k of LABELS) if (typeof out[k] === 'string') out[k] = t(out[k])
  return out
}
export const Fragment = R.Fragment
export const jsx = (type: never, props: Props, key?: string) => R.jsx(type, inLanguage(type, props), key)
export const jsxs = (type: never, props: Props, key?: string) => R.jsxs(type, inLanguage(type, props), key)
