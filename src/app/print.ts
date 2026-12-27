// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// Printing at the real size. The Mac prints the PDF through its own panel;
// elsewhere the page is laid out for paper and the webview prints it.
import { sceneToSvg } from '../core/paint/paintRender.ts'
import { printPdf } from '../platform/tauri.ts'
import { documentName, exportBytes, exportRect } from './file.ts'
import { getState, toast } from './store.ts'

export async function printDrawing(): Promise<void> {
  try {
    const pdf = await exportBytes({ kind: 'pdf', dpi: 300, transparent: false, crop: false })
    if (await printPdf(documentName(), pdf)) return
    printPage()
  } catch (e) { toast(`Could not print: ${e instanceof Error ? e.message : e}`, 8000) }
}
function printPage(): void {
  const s = getState().scene
  const r = exportRect(s, false)
  const [w, h] = [r.w / s.dpi * 25.4, r.h / s.dpi * 25.4]
  const page = document.createElement('div')
  page.id = 'print-page'
  page.innerHTML = sceneToSvg(s, r, r.w, r.h, { background: '#ffffff' }).replace(/^<\?xml[^>]*>\s*/, '')
  const svg = page.querySelector('svg')!
  svg.setAttribute('width', `${w}mm`)
  svg.setAttribute('height', `${h}mm`)
  // On its side when the drawing is wide; never larger than the paper.
  const rule = document.createElement('style')
  rule.textContent = `@page { size: ${w > h && w > 190 ? 'landscape' : 'portrait'}; margin: 10mm } @media print { html, body { height: auto !important; background: #fff !important; overflow: visible !important } body > :not(#print-page) { display: none !important } #print-page svg { display: block; margin: 0 auto; max-width: 100%; max-height: 100vh } } @media screen { #print-page { display: none } }`
  document.head.append(rule)
  document.body.append(page)
  const done = () => { page.remove(); rule.remove(); window.removeEventListener('afterprint', done) }
  window.addEventListener('afterprint', done)
  window.print()
}
