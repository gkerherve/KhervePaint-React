// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// A picture as TIFF: RGB, or RGB with transparency, packed with LZW and the
// horizontal predictor, which every journal's system and Photoshop read.

// TIFF's LZW: codes from the top bit down, widened one code early.
export function lzw(data: Uint8Array): Uint8Array {
  let out = new Uint8Array(Math.max(64, data.length >> 1))
  let at = 0, acc = 0, bits = 0, width = 9
  const put = (code: number) => {
    acc = (acc << width) | code
    bits += width
    while (bits >= 8) {
      if (at === out.length) { const o = new Uint8Array(out.length * 2); o.set(out); out = o }
      bits -= 8
      out[at++] = (acc >>> bits) & 255
      acc &= (1 << bits) - 1
    }
  }
  // The table: (code, next byte) → code, in open addressing.
  const SIZE = 1 << 14
  const keys = new Int32Array(SIZE), vals = new Uint16Array(SIZE)
  let next = 258
  const clear = () => { put(256); keys.fill(-1); next = 258; width = 9 }
  keys.fill(-1)
  put(256)
  if (data.length) {
    let w = data[0]
    for (let i = 1; i < data.length; i++) {
      const key = (w << 8) | data[i]
      let h = (key * 40503 >>> 4) & (SIZE - 1)
      while (keys[h] !== -1 && keys[h] !== key) h = (h + 1) & (SIZE - 1)
      if (keys[h] === key) { w = vals[h]; continue }
      put(w)
      keys[h] = key
      vals[h] = next++
      if (next === 512) width = 10
      else if (next === 1024) width = 11
      else if (next === 2048) width = 12
      else if (next === 4094) clear()
      w = data[i]
    }
    put(w)
    // The reader adds an entry for that last code too.
    next++
    if (next === 512) width = 10; else if (next === 1024) width = 11; else if (next === 2048) width = 12
  }
  put(257)
  if (bits) put(0)
  return out.slice(0, at)
}

// `rgba` as a canvas gives it.
export function tiff(rgba: Uint8Array | Uint8ClampedArray, w: number, h: number, dpi: number, alpha: boolean): Uint8Array {
  const n = alpha ? 4 : 3
  const rows = Math.max(1, Math.min(h, Math.floor(262144 / (w * n)) || 1))
  const strips: Uint8Array[] = []
  for (let y0 = 0; y0 < h; y0 += rows) {
    const k = Math.min(rows, h - y0)
    const raw = new Uint8Array(w * n * k)
    for (let y = 0; y < k; y++) for (let x = 0; x < w; x++) {
      const s = ((y0 + y) * w + x) * 4, d = (y * w + x) * n
      for (let c = 0; c < n; c++) raw[d + c] = rgba[s + c] - (x ? rgba[s - 4 + c] : 0)
    }
    strips.push(lzw(raw))
  }
  const [SHORT, LONG, RATIO, ASCII] = [3, 4, 5, 2]
  const soft = 'kPaint\0'
  const tags: [number, number, number[]][] = [
    [256, LONG, [w]], [257, LONG, [h]], [258, SHORT, Array(n).fill(8)], [259, SHORT, [5]], [262, SHORT, [2]],
    [273, LONG, strips.map(() => 0)], [274, SHORT, [1]], [277, SHORT, [n]], [278, LONG, [rows]], [279, LONG, strips.map(s => s.length)],
    [282, RATIO, [dpi]], [283, RATIO, [dpi]], [284, SHORT, [1]], [296, SHORT, [2]], [305, ASCII, [...soft].map(c => c.charCodeAt(0))], [317, SHORT, [2]],
    ...(alpha ? [[338, SHORT, [2]] as [number, number, number[]]] : []),
  ]
  const size = (t: number, k: number) => k * ({ 2: 1, 3: 2, 4: 4, 5: 8 } as Record<number, number>)[t]
  let extra = 8 + 2 + tags.length * 12 + 4
  const where = tags.map(([, t, v]) => { const s = size(t, v.length); if (s <= 4) return 0; const p = extra; extra += s + (s & 1); return p })
  let p = extra
  const at = tags.findIndex(t => t[0] === 273)
  tags[at][2] = strips.map(s => { const q = p; p += s.length + (s.length & 1); return q })
  const out = new Uint8Array(p)
  const d = new DataView(out.buffer)
  out.set([0x49, 0x49, 42, 0])
  d.setUint32(4, 8, true)
  d.setUint16(8, tags.length, true)
  tags.forEach(([tag, t, v], i) => {
    const e = 10 + i * 12
    d.setUint16(e, tag, true); d.setUint16(e + 2, t, true); d.setUint32(e + 4, v.length, true)
    let q = where[i]
    if (q) d.setUint32(e + 8, q, true); else q = e + 8
    for (const x of v) {
      if (t === ASCII) out[q++] = x
      else if (t === SHORT) { d.setUint16(q, x, true); q += 2 } else if (t === LONG) { d.setUint32(q, x, true); q += 4 } else { d.setUint32(q, Math.round(x * 100), true); d.setUint32(q + 4, 100, true); q += 8 }
    }
  })
  strips.forEach((s, i) => out.set(s, tags[at][2][i]))
  return out
}
