// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// A file dropped on the page: a picture is put there, a table of numbers
// opens as a graph.
import { isTable } from '../core/figure/plot.ts'
import type { Pt } from '../core/paint/paintModel.ts'
import { putPicture } from './insert.ts'
import { setState, toast } from './store.ts'

// Text as instruments write it: UTF-8, UTF-16 or Latin-1.
export function decode(b: Uint8Array): string {
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b)
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b) } catch { return new TextDecoder('latin1').decode(b) }
}
export async function dropFile(f: File, at?: Pt): Promise<void> {
  if (/\.(csv|tsv|txt|dat|xy|asc)$/i.test(f.name)) {
    const text = decode(new Uint8Array(await f.arrayBuffer()))
    if (isTable(text)) setState({ dialog: { kind: 'plot', data: text } })
    else toast(`No columns of numbers were found in ${f.name}.`)
    return
  }
  await putPicture(f.name, f, at)
}
