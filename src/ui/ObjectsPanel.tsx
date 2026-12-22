// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// The Objects panel at the left: every library as pictures of what it
// places. A click takes an object in hand, a double-click puts it in the
// middle of the view, a drag drops it where you let go.
import { useEffect, useState, useSyncExternalStore } from 'react'
import { CATALOG, catalogItem, PAGES, pageOf, searchCatalog, type CatalogItem } from '../app/catalog.ts'
import { fromKey, placeMolecule, putInView, take } from '../app/insert.ts'
import { deleteObject, loadMyObjects, myObjects, onMyObjects, saveObject } from '../app/objects.ts'
import { setSettings, setState, useStore, type Placing } from '../app/store.ts'
import { Icon } from './icons.tsx'
import { svgThumb, Thumb } from './Thumb.tsx'
import './panels.css'

const keyOf = (p: Placing | null) => (!p ? '' : p.kind === 'symbol' ? `${p.lib}:${p.name}` : `${p.kind}:${p.name}`)

function Tile({ it, on }: { it: CatalogItem, on: boolean }) {
  const pick = () => { const p = fromKey(it.key); if (p?.kind === 'molecule') placeMolecule(p.name); else if (p) take(p) }
  return (
    <button type='button' className={'ob-tile' + (on ? ' on' : '')} title={it.label} draggable onClick={pick}
      onDoubleClick={() => { const p = fromKey(it.key); if (p) putInView(p) }}
      onDragStart={e => { e.dataTransfer.setData('application/x-kpaint', it.key); e.dataTransfer.effectAllowed = 'copy' }}>
      <Thumb of={it.key} size={56} /><span>{it.label}</span>
    </button>
  )
}
const Grid = ({ items, now }: { items: CatalogItem[], now: string }) => <div className='ob-grid'>{items.map(it => <Tile key={it.key} it={it} on={it.key === now || it.label === now} />)}</div>

function Mine() {
  const list = useSyncExternalStore(onMyObjects, myObjects)
  const placing = useStore(s => s.placing)
  useEffect(() => { void loadMyObjects() }, [])
  const folders = [...new Set(list.map(o => o.folder))].sort()
  return <>
    <button type='button' className='ob-keep' onClick={() => void saveObject()}><Icon name='my_objects' size={18} /> Keep what is picked…</button>
    {!list.length && <p className='ob-note'>Nothing kept yet. Pick something on the page and keep it here, to use it in any drawing.</p>}
    {folders.map(f => <section key={f}>{f && <h3 translate='no'>{f}</h3>}<div className='ob-grid'>
      {list.filter(o => o.folder === f).map(o => {
        const p: Placing = { kind: 'object', name: o.name, svg: o.svg }
        return <div key={o.path} className='ob-mine'><button type='button' className={'ob-tile' + (placing?.kind === 'object' && placing.name === o.name ? ' on' : '')} title={o.name} draggable
          onClick={() => take(p)} onDoubleClick={() => putInView(p)} onDragStart={e => e.dataTransfer.setData('application/x-kpaint', JSON.stringify(p))}>
          <img src={svgThumb(o.path, o.svg)} width={56} height={56} alt='' draggable={false} /><span translate='no'>{o.name}</span></button>
          <button type='button' className='ob-del' title={`Remove ${o.name}`} aria-label={`Remove ${o.name}`} onClick={() => void deleteObject(o)}>×</button></div>
      })}</div></section>)}
  </>
}

export function ObjectsPanel() {
  const browse = useStore(s => s.browse)
  const query = useStore(s => s.query)
  const placing = useStore(s => s.placing)
  const lately = useStore(s => s.settings.lately)
  const [shut, setShut] = useState<Record<string, boolean>>({})
  const page = pageOf(browse)
  const now = keyOf(placing)
  const hits = query.trim() ? searchCatalog(query) : null
  const recent = lately.map(catalogItem).filter((c): c is CatalogItem => !!c).slice(0, 8)
  return (
    <aside className='panel ob' aria-label='Objects'>
      <header><b>Objects</b><button type='button' className='panel-x' title='Close the panel' aria-label='Close the panel' onClick={() => setSettings({ objectsPanel: false })}>×</button></header>
      <label className='ob-search'><Icon name='search' size={15} /><input type='search' placeholder={`Search ${CATALOG.length} objects`} aria-label='Search objects' value={query} spellCheck={false} autoComplete='off' onChange={e => setState({ query: e.target.value })} /></label>
      <select className='ob-page' aria-label='Library' value={browse} onChange={e => setState({ browse: e.target.value, query: '' })}>
        {PAGES.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}<option value='mine'>My objects</option>
      </select>
      <div className='ob-body' key={browse}>
        {hits ? (hits.length ? <Grid items={hits} now={now} /> : <p className='ob-note'>Nothing matches “{query}”.</p>)
          : browse === 'mine' ? <Mine />
            : <>{recent.length > 0 && <section><h3>Used lately</h3><Grid items={recent} now='' /></section>}
              {page?.groups.map(g => { const k = browse + g.name; return <section key={g.name}><h3><button type='button' aria-expanded={!shut[k]} onClick={() => setShut({ ...shut, [k]: !shut[k] })}><i>{shut[k] ? '▸' : '▾'}</i>{g.name}<em>{g.items.length}</em></button></h3>{!shut[k] && <Grid items={g.items} now={now} />}</section> })}</>}
      </div>
    </aside>
  )
}
