// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// The status bar: Recent at the left, the tool in hand and where the
// pointer is, then the zoom and the light / dark switch.
import { useStore } from '../app/store.ts'
import { MAX_ZOOM, MIN_ZOOM, zoomTo } from '../canvas/Canvas.tsx'
import { inkRect } from '../app/doc.ts'
import { labelOf } from '../app/insert.ts'
import { nameOf } from '../app/names.ts'
import { RecentButton } from './RecentButton.tsx'
import { COMMANDS } from './ribbonModel.ts'
import { ThemeSwitch } from './ThemeSwitch.tsx'

export function StatusBar() {
  const start = useStore(s => s.start)
  const cursor = useStore(s => s.cursor)
  const scene = useStore(s => s.scene)
  useStore(s => s.tick)
  const sel = useStore(s => s.sel)
  const tool = useStore(s => s.tool)
  const placing = useStore(s => s.placing)
  const updating = useStore(s => s.updating)
  const zoom = useStore(s => s.zoom)
  const mm = (v: number) => (v / scene.dpi * 25.4).toFixed(1)
  // 100 % is the printed size on a 96 dpi screen.
  const real = zoom * scene.dpi / 96
  const at = Math.round(1000 * Math.log(zoom / MIN_ZOOM) / Math.log(MAX_ZOOM / MIN_ZOOM))
  const r = sel.length === 1 ? inkRect(sel[0]) : null
  return (
    <footer className='statusbar'>
      <RecentButton />
      {!start && <>
        <span className='sb-tool' translate={!placing && sel.length === 1 && sel[0].type === 'text' ? 'no' : undefined}>{placing ? `Placing: ${labelOf(placing)}` : sel.length > 1 ? `${sel.length} objects` : sel.length ? nameOf(sel[0]) : COMMANDS['tool:' + tool]?.text ?? (tool === 'chem_atom' ? 'Atom label' : '')}</span>
        {r && <span className='sb-num'>{mm(r.w)} × {mm(r.h)} mm</span>}
      </>}
      {updating && <span className='sb-tool sb-update' role='status'>{updating}</span>}
      <span className='sb-path' />
      {!start && <>
        <span className='sb-num sb-pos'>{cursor ? `${mm(cursor.x)}, ${mm(cursor.y)} mm` : ''}</span>
        <span className='sb-num' title='The page'>{mm(scene.width)} × {mm(scene.height)} mm · {Math.round(scene.dpi)} dpi</span>
        <span className='sb-zoom'>
          <button type='button' aria-label='Zoom out' title='Zoom out' onClick={() => zoomTo('out')}>−</button>
          <input type='range' min={0} max={1000} value={at} aria-label='Zoom' onChange={e => zoomTo(MIN_ZOOM * (MAX_ZOOM / MIN_ZOOM) ** (+e.target.value / 1000))} />
          <button type='button' aria-label='Zoom in' title='Zoom in' onClick={() => zoomTo('in')}>+</button>
          <button type='button' className='sb-pct' title='Show the whole page' onClick={() => zoomTo('fit')}>{Math.round(real * 100)} %</button>
        </span>
      </>}
      <ThemeSwitch />
    </footer>
  )
}
