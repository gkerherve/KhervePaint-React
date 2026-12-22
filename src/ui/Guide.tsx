// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// The user guide in the app: docs/user-guide/*.md, the pages the
// repository shows, drawn by a reader for the Markdown they use.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { SHORT_NAME } from '../version.ts'

const FILES = import.meta.glob<string>('../../docs/user-guide/[0-9]*.md', { query: '?raw', import: 'default', eager: true })
const IMAGES = import.meta.glob<string>('../../docs/user-guide/images/*.{png,jpg}', { query: '?url', import: 'default', eager: true })
export interface GuidePage { id: string, title: string, text: string }
export const GUIDE: GuidePage[] = Object.keys(FILES).sort().map(f => ({ id: f.split('/').pop()!.replace(/^\d+-|\.md$/g, ''), title: /^# (.+)$/m.exec(FILES[f])?.[1] ?? f, text: FILES[f] }))

function inline(t: string, go: (id: string) => void): ReactNode[] {
  const out: ReactNode[] = []
  const re = /\*\*(.+?)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)]+)\)|\*([^*]+)\*|<kbd>(.+?)<\/kbd>/g
  let at = 0
  for (let m = re.exec(t); m; m = re.exec(t)) {
    if (m.index > at) out.push(t.slice(at, m.index))
    const k = m.index
    if (m[1]) out.push(<b key={k}>{inline(m[1], go)}</b>)
    else if (m[2]) out.push(<code key={k}>{m[2]}</code>)
    else if (m[3]) { const id = m[4].replace(/^\d+-|\.md.*$/g, ''); out.push(<a key={k} href={'#' + id} onClick={e => { e.preventDefault(); go(id) }}>{m[3]}</a>) }
    else if (m[5]) out.push(<i key={k}>{m[5]}</i>)
    else out.push(<kbd key={k}>{m[6]}</kbd>)
    at = m.index + m[0].length
  }
  if (at < t.length) out.push(t.slice(at))
  return out
}
function render(text: string, go: (id: string) => void): ReactNode[] {
  const lines = text.split('\n')
  const out: ReactNode[] = []
  for (let i = 0; i < lines.length;) {
    const l = lines[i]
    const k = i
    let m: RegExpExecArray | null
    if (!l.trim()) { i++; continue }
    if ((m = /^(#{1,3}) (.+)$/.exec(l))) { const H = `h${m[1].length}` as 'h1'; out.push(<H key={k}>{inline(m[2], go)}</H>); i++; continue }
    if ((m = /^!\[(.*?)\]\((.+?)\)/.exec(l))) { const name = m[2].split('/').pop(); const src = IMAGES[Object.keys(IMAGES).find(f => f.endsWith('/' + name)) ?? '']; if (src) out.push(<img key={k} src={src} alt={m[1]} />); i++; continue }
    if (l.startsWith('|')) {
      const rows: string[][] = []
      while (lines[i]?.startsWith('|')) rows.push(lines[i++].split('|').slice(1, -1).map(c => c.trim()))
      out.push(<table key={k}><thead><tr>{rows[0].map((c, j) => <th key={j}>{inline(c, go)}</th>)}</tr></thead><tbody>{rows.slice(2).map((r, j) => <tr key={j}>{r.map((c, n) => <td key={n}>{inline(c, go)}</td>)}</tr>)}</tbody></table>)
      continue
    }
    const list = /^(\d+\.|-) /.exec(l)
    if (list) {
      const items: string[] = []
      while (i < lines.length && (/^(\d+\.|-) /.test(lines[i]) || /^ {2,}\S/.test(lines[i]))) { if (/^(\d+\.|-) /.test(lines[i])) items.push(lines[i].replace(/^(\d+\.|-) /, '')); else items[items.length - 1] += ' ' + lines[i].trim(); i++ }
      const li = items.map((t, j) => <li key={j}>{inline(t, go)}</li>)
      out.push(list[1] === '-' ? <ul key={k}>{li}</ul> : <ol key={k}>{li}</ol>)
      continue
    }
    const para: string[] = []
    while (i < lines.length && lines[i].trim() && !/^(#{1,3} |\||!\[|- |\d+\. )/.test(lines[i])) para.push(lines[i++].trim())
    if (!para.length) para.push(lines[i++])
    out.push(<p key={k}>{inline(para.join(' '), go)}</p>)
  }
  return out
}

export function Guide({ page, onClose }: { page?: string, onClose: () => void }) {
  const [id, setId] = useState(page ?? GUIDE[0]?.id)
  const [q, setQ] = useState('')
  const art = useRef<HTMLElement>(null)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { art.current?.scrollTo(0, 0) }, [id])
  useEffect(() => { box.current?.focus() }, [])
  const list = useMemo(() => { const t = q.trim().toLowerCase(); return t ? GUIDE.filter(p => p.text.toLowerCase().includes(t)) : GUIDE }, [q])
  const now = list.find(p => p.id === id) ?? list[0]
  return (
    <div className='dlg-backdrop dim' onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className='guide' role='dialog' aria-modal='true' aria-label='User guide' ref={box} tabIndex={-1} onKeyDown={e => { e.stopPropagation(); if (e.key === 'Escape') onClose() }}>
        <header><b>{SHORT_NAME} user guide</b><input type='search' placeholder='Search the guide' aria-label='Search the guide' value={q} onChange={e => setQ(e.target.value)} /><button type='button' aria-label='Close' title='Close (Esc)' onClick={onClose}>×</button></header>
        <div className='guide-main'>
          <nav>{list.map(p => <button type='button' key={p.id} className={p === now ? 'on' : ''} onClick={() => setId(p.id)}>{p.title}</button>)}{!list.length && <p className='kdlg-note'>Nothing found.</p>}</nav>
          <article ref={art}>{now && render(now.text, setId)}</article>
        </div>
      </div>
    </div>
  )
}
