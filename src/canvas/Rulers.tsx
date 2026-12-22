// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// The rulers along the top and the left, in millimetres.
import type { Scene } from '../core/paint/paintModel.ts'
import { useStore } from '../app/store.ts'
import type { View } from './Canvas.tsx'

export const RULER = 18
const STEPS = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500]

export function Rulers({ view, size, scene }: { view: View, size: { w: number, h: number }, scene: Scene }) {
  const cursor = useStore(s => s.cursor)
  const mm = scene.dpi / 25.4 * view.z
  const step = STEPS.find(s => s * mm >= 45) ?? 1000
  const sub = step * mm >= 90 ? 10 : 5
  const marks = (from: number, len: number, w: number) => {
    const out: { at: number, label: string | null, half: boolean }[] = []
    const first = Math.floor(from / w * sub)
    for (let i = first; i <= (from + len) / w * sub + 1 && out.length < 800; i++) out.push({ at: i * w / sub, label: i % sub === 0 ? String(+(i / sub * step).toFixed(2)) : null, half: i % (sub / (sub === 10 ? 2 : 5)) === 0 && sub === 10 })
    return out
  }
  const w = step * scene.dpi / 25.4
  const X = (v: number) => (v - view.x) * view.z
  const Y = (v: number) => (v - view.y) * view.z
  return (
    <>
      <svg className='ruler' width={size.w} height={RULER} style={{ left: 0, top: 0 }}>
        <rect className='ruler-page' x={X(0)} width={scene.width * view.z} height={RULER} />
        {marks(view.x, size.w / view.z, w).map(m => <g key={m.at}><line x1={X(m.at)} x2={X(m.at)} y1={m.label ? 3 : m.half ? 9 : 12} y2={RULER} />{m.label && <text x={X(m.at) + 3} y={10}>{m.label}</text>}</g>)}
        {cursor && <line className='ruler-now' x1={X(cursor.x)} x2={X(cursor.x)} y1={0} y2={RULER} />}
      </svg>
      <svg className='ruler' width={RULER} height={size.h} style={{ left: 0, top: 0 }}>
        <rect className='ruler-page' y={Y(0)} height={scene.height * view.z} width={RULER} />
        {marks(view.y, size.h / view.z, w).map(m => <g key={m.at}><line y1={Y(m.at)} y2={Y(m.at)} x1={m.label ? 3 : m.half ? 9 : 12} x2={RULER} />{m.label && <text transform={`translate(10 ${Y(m.at) - 3}) rotate(-90)`}>{m.label}</text>}</g>)}
        {cursor && <line className='ruler-now' y1={Y(cursor.y)} y2={Y(cursor.y)} x1={0} x2={RULER} />}
      </svg>
      <div className='ruler-corner'>mm</div>
    </>
  )
}
