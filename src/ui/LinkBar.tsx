// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// Above the page of a drawing another app gave: where its saves go.
import { giveBack, hostOf } from '../app/linked.ts'
import { useStore } from '../app/store.ts'
import { Icon } from './icons.tsx'

export function LinkBar() {
  const host = useStore(s => hostOf(s.path))
  const dirty = useStore(s => s.dirty)
  if (!host) return null
  return <div className='linkbar' role='note'><Icon name='connect' size={16} /><span>{`This drawing is in ${host}: each save updates it there.`}</span>
    <button type='button' disabled={!dirty} onClick={() => void giveBack(false)}>{`Update ${host}`}</button><button type='button' className='primary' onClick={() => void giveBack(true)}>Update and Close</button></div>
}
