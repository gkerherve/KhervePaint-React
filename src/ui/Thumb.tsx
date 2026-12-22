// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// A small picture of a library object, drawn by the object itself: what
// is shown is what is placed. Kept as an image, once per object.
import { newScene, type Item } from '../core/paint/paintModel.ts'
import { sceneToSvg } from '../core/paint/paintRender.ts'
import { loadSvg } from '../core/paint/paintSvg.ts'
import { contentRect } from '../core/paint/paintModel.ts'
import { build, fromKey } from '../app/insert.ts'
import { inkRect } from '../app/doc.ts'

const cache = new Map<string, string>()

export function pictureOf(it: Item, dpi = 96, pad = 0.04): string {
  const s = Object.assign(newScene(400, 400), { items: [it], dpi })
  return dataUrl(s, inkRect(it), pad)
}
function dataUrl(s: ReturnType<typeof newScene>, r: { x: number, y: number, w: number, h: number }, pad: number): string {
  const side = Math.max(r.w, r.h, 1) * (1 + 2 * pad)
  const box = { x: r.x + r.w / 2 - side / 2, y: r.y + r.h / 2 - side / 2, w: side, h: side }
  return 'data:image/svg+xml,' + encodeURIComponent(sceneToSvg(s, box, 160, 160, { background: null }))
}
export function thumbUrl(key: string): string {
  let url = cache.get(key)
  if (url === undefined) {
    url = ''
    try {
      const p = fromKey(key)
      const s = newScene(400, 400)
      const it = p && build(p.kind === 'molecule' ? { ...p, repr: '3d' } : p, s, { x: 200, y: 200 })
      if (it) url = pictureOf(it)
    } catch { /* no picture: the name says it */ }
    cache.set(key, url)
  }
  return url
}
const svgs = new Map<string, string>()
export function svgThumb(key: string, svg: string): string {
  const k = key + svg.length
  let url = svgs.get(k)
  if (url === undefined) {
    try { const s = loadSvg(svg); url = dataUrl(s, contentRect(s), 0.04) } catch { url = '' }
    svgs.set(k, url)
  }
  return url
}
export function Thumb({ of, size }: { of: string, size: number }) {
  const url = thumbUrl(of)
  return url ? <img src={url} width={size} height={size} alt='' draggable={false} /> : <svg width={size} height={size} />
}
