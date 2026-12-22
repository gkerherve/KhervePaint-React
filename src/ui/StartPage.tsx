// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// The start page, the family's (kSlide, kSheet, kBook) in kPaint's gold: a
// rail at the left (Home, New, Examples, Open; Back below), cards for the
// page sizes and the examples, and the recent drawings. A click picks a
// card and Create makes it; a double-click makes it at once.
import { useEffect, useState, type ReactNode } from 'react'
import { EXAMPLES, exampleThumb, openExample, type Example } from '../app/examples.ts'
import { newDrawing, openFile } from '../app/file.ts'
import { PRESETS, presetOf, type Preset } from '../app/page.ts'
import { openedText, recentEntries, type RecentEntry } from '../app/recent.ts'
import { setSettings, setState, useStore, type State } from '../app/store.ts'
import { APP_NAME, SHORT_NAME } from '../version.ts'
import { Icon } from './icons.tsx'
import './start.css'

type Section = State['startSection']
interface Card { key: string, label: string, note?: string, picture: ReactNode, make: () => void }

function PagePicture({ p }: { p: Preset }) {
  const k = 76 / Math.max(p.w, p.h)
  return <span className='sp-page'><i style={{ width: p.w * k, height: p.h * k }} /></span>
}
const sizeOf = (p: Preset) => (p.px ? `${p.w} × ${p.h} px` : `${p.w} × ${p.h} mm`)
const presetCard = (p: Preset): Card => ({ key: p.id, label: p.name, note: sizeOf(p), picture: <PagePicture p={p} />, make: () => void newDrawing(p.id) })
function ExamplePicture({ id }: { id: string }) {
  const [url, setUrl] = useState('')
  useEffect(() => { let live = true; void exampleThumb(id).then(u => { if (live) setUrl(u) }); return () => { live = false } }, [id])
  return <span className='sp-page'>{url && <img src={url} alt='' />}</span>
}
const exampleCard = (e: Example): Card => ({ key: 'ex:' + e.id, label: e.name, picture: <ExamplePicture id={e.id} />, make: () => void openExample(e.id) })

const HomeIcon = () => <svg width={22} height={22} viewBox='0 0 22 22' aria-hidden fill='none' stroke='#fff' strokeWidth={1.6}><polyline points='3,11 11,4 19,11' /><rect x={5.5} y={10} width={11} height={9} /><rect x={9.5} y={13.5} width={3} height={5.5} /></svg>
const BackIcon = () => <svg width={22} height={22} viewBox='0 0 22 22' aria-hidden fill='none' stroke='#fff' strokeWidth={1.6} strokeLinecap='round'><path d='M7 4.5 L3.5 8 L7 11.5' /><path d='M3.5 8 H12.5 a5 5 0 0 1 0 10 H8' /></svg>

function Recents({ entries, query }: { entries: RecentEntry[] | null, query: string }) {
  const q = query.trim().toLowerCase()
  const shown = (entries ?? []).filter(e => !q || e.name.toLowerCase().includes(q) || e.folder.toLowerCase().includes(q))
  return (
    <div className='sp-recents' role='table' aria-label='Recent drawings'>
      <div className='sp-rrow sp-rhead' role='row'><span role='columnheader'>Name</span><span role='columnheader'>Last opened</span></div>
      {entries && !shown.length && <div className='sp-rrow sp-none' role='row'>{q ? 'Nothing matches the search' : 'No recent drawings yet'}</div>}
      {shown.map(e => (
        <button type='button' role='row' key={e.path} className={'sp-rrow' + (e.exists ? '' : ' missing')} disabled={!e.exists} title={e.exists ? e.path : `${e.path} — not found`} onClick={() => void openFile(e.path)}>
          <span className='sp-rname'><Icon name='paint_file' size={28} /><span><b translate='no'>{e.name.replace(/\.(svg|kpaint)$/i, '')}</b><small translate='no'>{e.folder}</small></span></span>
          <span className='sp-rwhen'>{e.exists ? openedText(e.modified) : 'Not found'}</span>
        </button>))}
    </div>
  )
}

export function StartPage() {
  const recent = useStore(s => s.settings.recent)
  const showStart = useStore(s => s.settings.showStart)
  const preset = useStore(s => s.settings.preset)
  const section = useStore(s => s.startSection)
  const go = (startSection: Section) => setState({ startSection })
  const [entries, setEntries] = useState<RecentEntry[] | null>(null)
  const [query, setQuery] = useState('')
  const last = presetOf(preset)
  const [picked, setPicked] = useState<Card>(() => presetCard(last))
  useEffect(() => { let live = true; void recentEntries(recent).then(e => { if (live) setEntries(e) }); return () => { live = false } }, [recent])
  const leave = () => setState({ start: false })
  const q = query.trim().toLowerCase()
  const cards = (list: Card[]) => <div className='sp-cards'>{list.map(c => (
    <button type='button' key={c.key} className={'sp-card' + (picked.key === c.key ? ' picked' : '')} title={c.label} aria-pressed={picked.key === c.key} onClick={() => setPicked(c)} onDoubleClick={() => c.make()}>
      {c.picture}<span className='sp-card-label'>{c.label}{c.note && <small>{c.note}</small>}</span></button>))}</div>
  const rail = (key: Section, label: string, icon: ReactNode) => <button type='button' className={'sp-rail-btn' + (section === key ? ' on' : '')} aria-pressed={section === key} onClick={() => go(key)}>{icon}<span>{label}</span></button>
  const starters = [last, ...['acs1', 'acs2', 'nature2', 'a4l', 's169'].map(presetOf)].filter((p, i, l) => l.indexOf(p) === i).slice(0, 5)
  const groups = [...new Set(EXAMPLES.map(e => e.category))]
  const hits = EXAMPLES.filter(e => !q || `${e.name} ${e.category}`.toLowerCase().includes(q))
  const search = (what: string) => <label className='sp-search'><Icon name='search' size={16} /><input type='search' placeholder={what} aria-label={what} value={query} autoComplete='off' spellCheck={false} onChange={e => setQuery(e.target.value)} /></label>
  return (
    <div className='start-page' tabIndex={-1} onKeyDown={e => { if (e.key === 'Escape' && !(e.target instanceof HTMLInputElement && e.target.value)) leave() }}>
      <nav className='sp-rail' aria-label='Start'>
        <img className='sp-logo' src='icon.png' width={40} height={40} alt={SHORT_NAME} />
        {rail('home', 'Home', <HomeIcon />)}{rail('new', 'New', <Icon name='new' size={22} />)}{rail('examples', 'Examples', <Icon name='examples' size={22} />)}{rail('open', 'Open', <Icon name='open' size={22} />)}
        <span className='sp-fill' />
        <button type='button' className='sp-rail-btn' title='Back to the drawing (Esc)' onClick={leave}><BackIcon /><span>Back</span></button>
      </nav>
      <div className='sp-body'>
        <div className='sp-scroll'>
          {section === 'home' && <>
            <div className='sp-title-row'><h1>{SHORT_NAME}</h1>{search('Search examples and recent drawings')}</div>
            {!q && <><div className='sp-head-row'><h2>New drawing</h2><button type='button' className='sp-link' onClick={() => go('new')}>All sizes  →</button></div>{cards(starters.map(presetCard))}</>}
            <div className='sp-head-row'><h2>Examples</h2><button type='button' className='sp-link' onClick={() => go('examples')}>All {EXAMPLES.length} examples  →</button></div>
            {cards((q ? hits : [...EXAMPLES.filter(e => e.category === 'Figures'), ...EXAMPLES.filter(e => ['xps', 'tem'].includes(e.id))]).slice(0, 10).map(exampleCard))}
            <h2 className='sp-gap'>Recents</h2><Recents entries={entries} query={query} />
          </>}
          {section === 'new' && <>
            <div className='sp-title-row'><h1>New</h1></div>
            <p className='sp-hint'>Pick the size it will be printed at: line widths and letters are then right without scaling. Page ▸ Drawing Size changes it later.</p>
            {['Journals', 'Paper', 'Screen'].map(g => <section key={g}><h2>{g === 'Journals' ? 'Journal figures' : g}</h2>{cards(PRESETS.filter(p => p.group === g).map(presetCard))}</section>)}
          </>}
          {section === 'examples' && <>
            <div className='sp-title-row'><h1>Examples</h1>{search('Search the examples')}</div>
            <p className='sp-hint'>Each opens as a new drawing, every part of it editable: change it, take pieces, save it anywhere.</p>
            {groups.map(g => { const l = hits.filter(e => e.category === g); return l.length > 0 && <section key={g}><h2>{g}</h2>{cards(l.map(exampleCard))}</section> })}
            {!hits.length && <p className='sp-hint'>Nothing matches “{query}”.</p>}
          </>}
          {section === 'open' && <>
            <div className='sp-title-row'><h1>Open</h1></div>
            <div className='sp-open-row'><button type='button' className='sp-plain' onClick={() => void openFile()}>Browse…</button></div>
            <p className='sp-hint'>SVG drawings, from kPaint or any other program, and the .kpaint files of the older {APP_NAME}.</p>
            <h2>Recents</h2><Recents entries={entries} query='' />
          </>}
        </div>
        <div className='sp-bar'>
          <label><input type='checkbox' checked={showStart} onChange={e => setSettings({ showStart: e.target.checked })} /> Show this page when {SHORT_NAME} starts</label>
          <span className='sp-fill' />
          <button type='button' className='sp-plain' onClick={leave}>Cancel</button><button type='button' className='sp-create' title={picked.label} onClick={() => picked.make()}>Create</button>
        </div>
      </div>
    </div>
  )
}
