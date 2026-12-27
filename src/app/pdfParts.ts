// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// What a PDF needs from the computer: the letters it uses, cut out of the
// fonts (src-tauri/src/fonts.rs), and its pictures as plain PNG.
import type { FontSpec, Scene } from '../core/paint/paintModel.ts'
import { decodePng, pdfNeeds, type PdfFace, type PdfFonts } from '../core/paint/paintPdf.ts'
import { findFonts } from '../platform/tauri.ts'

export interface PdfParts { fonts?: PdfFonts, pictures: Map<string, string>, missing: string }

const keyOf = (f: FontSpec) => `${f.family}|${f.bold}|${f.italic}`

// The letters the drawing uses, by font.
export function wantsOf(s: Scene): Map<string, { family: string, bold: boolean, italic: boolean, text: string }> {
  const wants = new Map<string, { family: string, bold: boolean, italic: boolean, text: string }>()
  for (const { font, text } of pdfNeeds(s).texts) {
    const w = wants.get(keyOf(font)) ?? { family: font.family, bold: font.bold, italic: font.italic, text: '' }
    w.text = [...new Set(w.text + text)].join('')
    wants.set(keyOf(font), w)
  }
  return wants
}
// The pictures decodePng cannot read, as plain PNG.
export async function pdfPictures(s: Scene): Promise<Map<string, string>> {
  const pictures = new Map<string, string>()
  for (const b64 of pdfNeeds(s).images) if (!decodePng(b64)) { const png = await asPng(b64); if (png) pictures.set(b64, png) }
  return pictures
}
export async function pdfParts(s: Scene): Promise<PdfParts> {
  const wants = wantsOf(s)
  const pictures = await pdfPictures(s)
  const found = wants.size ? await findFonts([...wants.values()]) : null
  if (!found) return { pictures, missing: '' }
  const maps = new Map([...wants.keys()].map((k, i) => [k, found.glyphs[i]]))
  const faces: PdfFace[] = found.faces.map(f => ({ ...f, data: Uint8Array.from(f.data) }))
  const missing = [...wants].flatMap(([k, w]) => [...w.text].filter(c => c.trim() && !maps.get(k)![c]))
  return { fonts: { faces, glyph: (font, ch) => maps.get(keyOf(font))?.[ch] }, pictures, missing: [...new Set(missing)].join(' ') }
}

// A JPEG, or a PNG of a kind the PDF writer does not read, drawn again.
async function asPng(b64: string): Promise<string | null> {
  try {
    const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0))
    const img = await createImageBitmap(new Blob([bytes]))
    const c = document.createElement('canvas')
    c.width = img.width
    c.height = img.height
    c.getContext('2d')!.drawImage(img, 0, 0)
    return c.toDataURL('image/png').split(',')[1]
  } catch { return null }
}
