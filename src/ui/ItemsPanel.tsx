// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// Everything on the page, front first, under the layer it is on. The eye
// hides, the padlock keeps in place; a double-click on a name changes it.
import { useState } from 'react'
import { vectorItems, type Item } from '../core/paint/paintModel.ts'
import { isHidden, isLocked, layerOf, layersOf, type LayerInfo } from '../core/paint/paintTags.ts'
import { editItem } from '../app/context.ts'
import { inkRect, select } from '../app/doc.ts'
import { addLayer, changeLayer, currentLayer, layerName, moveLayer, removeLayer, rename, setHidden, setLocked, toLayer } from '../app/layers.ts'
import { nameOf } from '../app/names.ts'
import { setState, useStore } from '../app/store.ts'
import { pictureOf } from './Thumb.tsx'

const Glyph = ({ d, off }: { d: string, off?: boolean }) => <svg width={15} height={15} viewBox='0 0 16 16' fill='none' stroke='currentColor' strokeWidth={1.4} strokeLinecap='round' strokeLinejoin='round' aria-hidden><path d={d} />{off && <path d='M2.5 13.5 L13.5 2.5' />}</svg>
const EYE = 'M1.5 8 C3.5 4.6 5.6 3.4 8 3.4 S12.5 4.6 14.5 8 C12.5 11.4 10.4 12.6 8 12.6 S3.5 11.4 1.5 8 Z M8 6 A2 2 0 1 0 8 10 A2 2 0 1 0 8 6'
const SHUT = 'M3.5 7.5 H12.5 V13.5 H3.5 Z M5.5 7.5 V5 A2.5 2.5 0 0 1 10.5 5 V7.5'
const OPEN = 'M3.5 7.5 H12.5 V13.5 H3.5 Z M5.5 7.5 V5 A2.5 2.5 0 0 1 10.2 4'

function Toggles({ hidden, locked, hide, lock }: { hidden: boolean, locked: boolean, hide: (v: boolean) => void, lock: (v: boolean) => void }) {
  return <span className='it-tog'>
    <button type='button' className={hidden ? 'set' : ''} aria-pressed={hidden} title={hidden ? 'Show' : 'Hide'} aria-label={hidden ? 'Show' : 'Hide'} onClick={e => { e.stopPropagation(); hide(!hidden) }}><Glyph d={EYE} off={hidden} /></button>
    <button type='button' className={locked ? 'set' : ''} aria-pressed={locked} title={locked ? 'Unlock' : 'Lock'} aria-label={locked ? 'Unlock' : 'Lock'} onClick={e => { e.stopPropagation(); lock(!locked) }}><Glyph d={locked ? SHUT : OPEN} /></button>
  </span>
}
const NameBox = ({ value, done }: { value: string, done: (v: string | null) => void }) => <input className='it-name' autoFocus defaultValue={value} aria-label='Name' onFocus={e => e.target.select()} onClick={e => e.stopPropagation()}
  onBlur={e => done(e.target.value)} onKeyDown={e => { e.stopPropagation(); if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') done(null) }} />

export function Items() {
  const scene = useStore(s => s.scene)
  useStore(s => s.tick)
  useStore(s => s.layer)
  const sel = useStore(s => s.sel)
  const [naming, setNaming] = useState<Item | string | null>(null)
  const items = vectorItems(scene).slice().reverse()
  const layers = layersOf(scene)
  const many = !!scene.layers
  const cur = currentLayer()
  const mm = 25.4 / scene.dpi
  const row = (it: Item, i: number) => {
    const r = inkRect(it)
    const off = isHidden(scene, it)
    const shut = isLocked(scene, it)
    const pick = (e: React.MouseEvent) => {
      if (off || shut) return
      if (e.shiftKey || e.metaKey || e.ctrlKey) select(sel.includes(it) ? sel.filter(x => x !== it) : [...sel, it])
      else { setState({ tool: 'pointer', placing: null, ...(it.layer ? { layer: it.layer } : {}) }); select([it]) }
    }
    return <div role='option' tabIndex={0} aria-selected={sel.includes(it)} key={i} className={'it-row' + (sel.includes(it) ? ' on' : '') + (off ? ' off' : '')} title='Click to pick, double-click to edit'
      onClick={pick} onKeyDown={e => { if (e.key === 'Enter' && e.target === e.currentTarget) { e.preventDefault(); select([it]) } if (e.key === 'F2') setNaming(it) }} onDoubleClick={() => { if (!off && !shut) editItem(it) }}>
      {items.length <= 150 && <img src={pictureOf(it, scene.dpi)} width={26} height={26} alt='' />}
      {naming === it ? <NameBox value={it.name ?? ''} done={v => { setNaming(null); if (v !== null && v !== (it.name ?? '')) rename(it, v) }} />
        : <span translate={it.name || it.type === 'text' ? 'no' : undefined} onDoubleClick={e => { e.stopPropagation(); setNaming(it) }}>{nameOf(it)}</span>}
      <small>{(r.x * mm).toFixed(0)}, {(r.y * mm).toFixed(0)}</small>
      <Toggles hidden={!!it.hidden} locked={!!it.locked} hide={v => setHidden([it], v)} lock={v => setLocked([it], v)} />
    </div>
  }
  const shown = items.slice(0, 500)
  const head = (l: LayerInfo, i: number) => <div key={l.id} className={'it-layer' + (l === cur ? ' on' : '') + (l.hidden ? ' off' : '')} onClick={() => setState({ layer: l.id })} title='New objects go on the marked layer'>
    <i aria-hidden />
    {naming === l.id ? <NameBox value={layerName(l, i)} done={v => { setNaming(null); if (v !== null && v !== l.name) changeLayer(l.id, { name: v.trim() }) }} />
      : <b translate={l.name ? 'no' : undefined} onDoubleClick={() => setNaming(l.id)}>{layerName(l, i)}</b>}
    <span className='it-tog'>
      <button type='button' title='Layer up' aria-label='Layer up' disabled={i === layers.length - 1} onClick={e => { e.stopPropagation(); moveLayer(l.id, 1) }}><Glyph d='M8 12.5 V4 M4.5 7.5 L8 4 L11.5 7.5' /></button>
      <button type='button' title='Layer down' aria-label='Layer down' disabled={i === 0} onClick={e => { e.stopPropagation(); moveLayer(l.id, -1) }}><Glyph d='M8 3.5 V12 M4.5 8.5 L8 12 L11.5 8.5' /></button>
      <button type='button' title='Delete the layer; its objects go to the next one' aria-label='Delete the layer' disabled={layers.length < 2} onClick={e => { e.stopPropagation(); removeLayer(l.id) }}><Glyph d='M4 4 L12 12 M12 4 L4 12' /></button>
    </span>
    <Toggles hidden={!!l.hidden} locked={!!l.locked} hide={v => changeLayer(l.id, { hidden: v })} lock={v => changeLayer(l.id, { locked: v })} />
  </div>
  return <>
    <div className='it-bar'>
      <button type='button' className='pp-btn' onClick={() => addLayer()}>New layer</button>
      {many && sel.length > 0 && <select aria-label='Move to layer' value={layerOf(scene, sel[0]).id} onChange={e => toLayer(e.target.value)}>{layers.map((l, i) => <option key={l.id} value={l.id}>{layerName(l, i)}</option>).reverse()}</select>}
    </div>
    {!items.length && !many && <p className='ob-note'>The page is empty. Draw something, or take an object from the left.</p>}
    <div className='it-list' role='listbox' aria-label='Items, front first' aria-multiselectable>
      {many ? layers.map((l, i) => ({ l, i })).reverse().map(({ l, i }) => [head(l, i), ...shown.map((it, k) => (layerOf(scene, it) === l ? row(it, k) : null))]) : shown.map(row)}
      {items.length > 500 && <p className='ob-note'>…and {items.length - 500} more behind.</p>}
    </div>
  </>
}
