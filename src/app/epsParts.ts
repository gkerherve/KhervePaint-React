// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// What an EPS needs besides the drawing: its letters as outlines, and, where
// an object is see-through, a picture of the page there at 600 dpi.
import { contentRect, vectorItems, type FontSpec, type Item, type Rect, type Scene } from '../core/paint/paintModel.ts'
import { isHidden } from '../core/paint/paintTags.ts'
import { sceneToEps, seesThrough, type EpsLetters, type Patch } from '../core/paint/paintEps.ts'
import { letterOutlines } from '../platform/tauri.ts'
import { pdfPictures, wantsOf } from './pdfParts.ts'

const keyOf = (f: FontSpec) => `${f.family}|${f.bold}|${f.italic}`

export async function makeEps(s: Scene, rect: Rect, draw: (part: Scene, r: Rect, k: number) => Promise<HTMLCanvasElement | null>): Promise<Uint8Array> {
  const wants = wantsOf(s)
  const maps = wants.size ? await letterOutlines([...wants.values()]) : null
  let letters: EpsLetters | null = null
  if (maps) {
    const by = new Map([...wants.keys()].map((k, i) => [k, maps[i]]))
    const missing = [...wants].flatMap(([k, w]) => [...w.text].filter(c => c.trim() && !by.get(k)![c]))
    if (missing.length) throw new Error(`no font on this computer has these letters: ${[...new Set(missing)].join(' ')}`)
    letters = { letter: (font, ch) => by.get(keyOf(font))?.[ch] }
  }
  const patches = new Map<Item, Patch>()
  const items = vectorItems(s)
  for (const [i, it] of items.entries()) {
    if (isHidden(s, it) || !seesThrough(it, s.dpi)) continue
    // The page up to this object, over the object's own place.
    const own = contentRect({ ...s, raster: null, items: [it] })
    const x = Math.max(rect.x, Math.floor(own.x) - 2), y = Math.max(rect.y, Math.floor(own.y) - 2)
    const r = { x, y, w: Math.min(rect.x + rect.w, Math.ceil(own.x + own.w) + 2) - x, h: Math.min(rect.y + rect.h, Math.ceil(own.y + own.h) + 2) - y }
    if (r.w <= 0 || r.h <= 0) continue
    const k = Math.min(Math.max(1, 600 / s.dpi), 6000 / Math.max(r.w, r.h))
    const c = await draw({ ...s, items: items.slice(0, i + 1) }, r, k)
    if (!c) throw new Error('the picture is too large to draw')
    const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data
    const rgb = new Uint8Array(c.width * c.height * 3)
    for (let q = 0, p = 0; p < d.length; p += 4) { rgb[q++] = d[p]; rgb[q++] = d[p + 1]; rgb[q++] = d[p + 2] }
    patches.set(it, { rect: r, w: c.width, h: c.height, rgb })
  }
  return sceneToEps(s, rect, letters, patches, await pdfPictures(s))
}
