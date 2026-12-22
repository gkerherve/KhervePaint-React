// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// Pictures: crop to a frame, and clear a plain background (the colour of
// the border, flooded in from the edges, so the same colour inside stays).
import { itemToParent, mapPt, type ImageItem, type Rect } from '../core/paint/paintModel.ts'
import { capture, recenter, touch } from './doc.ts'
import { setState, toast } from './store.ts'

async function canvasOf(it: ImageItem): Promise<HTMLCanvasElement> {
  const img = new Image()
  img.src = 'data:image/png;base64,' + it.image
  await img.decode()
  const c = document.createElement('canvas')
  c.width = img.naturalWidth
  c.height = img.naturalHeight
  c.getContext('2d')!.drawImage(img, 0, 0)
  return c
}
const png = (c: HTMLCanvasElement) => c.toDataURL('image/png').split(',')[1]

export async function cropTo(it: ImageItem, r: Rect): Promise<void> {
  const src = await canvasOf(it)
  const x = Math.max(0, Math.round(r.x))
  const y = Math.max(0, Math.round(r.y))
  const w = Math.min(src.width - x, Math.round(r.w))
  const h = Math.min(src.height - y, Math.round(r.h))
  setState({ mode: null })
  if (w < 2 || h < 2 || (w === src.width && h === src.height)) return
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  c.getContext('2d')!.drawImage(src, x, y, w, h, 0, 0, w, h)
  // What is kept stays where it is on the page.
  const was = mapPt(itemToParent(it), { x, y })
  Object.assign(it, { image: png(c), _w: w, _h: h })
  const now = mapPt(itemToParent(it), { x: 0, y: 0 })
  it.pos = { x: it.pos.x + was.x - now.x, y: it.pos.y + was.y - now.y }
  recenter(it)
  touch(it)
  capture()
}

export async function removeBackground(it: ImageItem, tol = 36): Promise<void> {
  const c = await canvasOf(it)
  const { width: w, height: h } = c
  const ctx = c.getContext('2d')!
  const img = ctx.getImageData(0, 0, w, h)
  const d = img.data
  const edge: number[] = []
  for (let x = 0; x < w; x++) edge.push(x, (h - 1) * w + x)
  for (let y = 0; y < h; y++) edge.push(y * w, y * w + w - 1)
  const count = new Map<number, number>()
  for (const i of edge) if (d[i * 4 + 3] > 8) { const k = (d[i * 4] >> 4 << 8) | (d[i * 4 + 1] >> 4 << 4) | d[i * 4 + 2] >> 4; count.set(k, (count.get(k) ?? 0) + 1) }
  if (!count.size) { toast('This picture’s border is clear already.'); return }
  const key = [...count].sort((a, b) => b[1] - a[1])[0][0]
  const same = edge.filter(i => ((d[i * 4] >> 4 << 8) | (d[i * 4 + 1] >> 4 << 4) | d[i * 4 + 2] >> 4) === key)
  const bg = [0, 1, 2].map(k => same.reduce((n, i) => n + d[i * 4 + k], 0) / same.length)
  const dist = (i: number) => Math.max(...[0, 1, 2].map(k => Math.abs(d[i * 4 + k] - bg[k])))
  const seen = new Uint8Array(w * h)
  const stack = edge.filter(i => dist(i) <= tol)
  for (const i of stack) seen[i] = 1
  while (stack.length) {
    const i = stack.pop()!
    const x = i % w
    for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
      if (j < 0 || j >= w * h || seen[j]) continue
      if (dist(j) <= tol) { seen[j] = 1; stack.push(j) }
    }
  }
  for (let i = 0; i < w * h; i++) {
    if (seen[i]) d[i * 4 + 3] = 0
    else if (seen[i - 1] || seen[i + 1] || seen[i - w] || seen[i + w]) d[i * 4 + 3] = Math.min(d[i * 4 + 3], Math.round(255 * Math.min(1, dist(i) / (tol * 2.2))))
  }
  ctx.putImageData(img, 0, 0)
  it.image = png(c)
  touch(it)
  capture()
}
