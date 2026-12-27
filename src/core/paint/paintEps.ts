// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// The drawing as Encapsulated PostScript (level 3). Letters are outlines, so
// no font is needed to print it. PostScript knows no transparency: what is
// see-through comes as a picture of that part of the page (src/app/epsParts.ts).
import { zlibSync } from 'fflate'
import { isHidden } from './paintTags.ts'
import { alphaF, color, textMetrics, vectorItems, type Cmd, type Color, type FontSpec, type Item, type Rect, type Scene } from './paintModel.ts'
import { itemPrims, type Prim } from './paintRender.ts'
import { decodePng } from './paintPdf.ts'

const f = (v: number) => (Number.isFinite(v) ? String(+v.toFixed(3)) : '0')
export interface Letter { w: number; d: string }     // thousandths of the letter size, y up; d: "x y m x y l … c h"
export interface EpsLetters { letter(font: FontSpec, ch: string): (Letter & { bold: boolean, italic: boolean }) | undefined }
export interface Patch { rect: Rect; w: number; h: number; rgb: Uint8Array }

// Whether an item needs what is under it to be drawn.
export function seesThrough(it: Item, dpi: number): boolean {
  const go = (p: Prim): boolean => {
    switch (p.k) {
      case 'g': return p.opacity < 0.999 || p.children.some(go)
      case 'path': return (!!p.fill && ('grad' in p.fill ? [color(p.fill.grad.c1), color(p.fill.grad.c2)] : [p.fill.color]).some(half)) || (!!p.stroke && half(p.stroke.color))
      case 'text': return half(p.color)
      case 'image': { const a = decodePng(p.b64)?.alpha; return !!a && a.some(v => v < 255) }
    }
  }
  return go(itemPrims(it, dpi))
}
// Quite clear is as good as not there.
const half = (c: Color) => alphaF(c) < 0.999 && alphaF(c) > 0.001
const gone = (c: Color) => alphaF(c) <= 0.001

function ascii85(b: Uint8Array): string {
  const out: string[] = []
  let line = ''
  for (let i = 0; i < b.length; i += 4) {
    const n = Math.min(4, b.length - i)
    let v = 0
    for (let k = 0; k < 4; k++) v = v * 256 + (k < n ? b[i + k] : 0)
    let s = ''
    if (n === 4 && v === 0) s = 'z'
    else { for (let k = 0; k < 5; k++) { s = String.fromCharCode(33 + v % 85) + s; v = Math.floor(v / 85) } s = s.slice(0, n + 1) }
    line += s
    if (line.length > 74) { out.push(line); line = '' }
  }
  out.push(line + '~>')
  // A line may not begin with %.
  return out.map(l => (l[0] === '%' ? ' ' + l : l)).join('\n')
}
const picture = (w: number, h: number, rgb: Uint8Array) => ['/DeviceRGB setcolorspace', `<< /ImageType 1 /Width ${w} /Height ${h} /BitsPerComponent 8 /Decode [0 1 0 1 0 1] /ImageMatrix [${w} 0 0 ${h} 0 0]`,
  '/DataSource currentfile /ASCII85Decode filter /FlateDecode filter >> image', ascii85(zlibSync(rgb))]

const rgb = (c: Color) => `${f(c.r / 255)} ${f(c.g / 255)} ${f(c.b / 255)} rg`
const path = (cmds: Cmd[]) => cmds.map(c => c.slice(1).map(v => f(v as number)).join(' ') + (c[0] === 'M' ? ' m' : c[0] === 'L' ? ' l' : ' c')).reduce((lines, s) => { const l = lines.at(-1)!; if (l.length + s.length > 200) lines.push(s); else lines[lines.length - 1] = l ? l + ' ' + s : s; return lines }, ['']).join('\n')

// `patches`: for an item that is see-through, the page there with it on top.
export function sceneToEps(s: Scene, rect: Rect, letters: EpsLetters | null, patches: Map<Item, Patch>, pictures?: Map<string, string>): Uint8Array {
  const k = 72 / (s.dpi || 96)
  const [W, H] = [rect.w * k, rect.h * k]
  const o: string[] = []
  const emit = (p: Prim) => {
    switch (p.k) {
      case 'g': o.push('gsave', `[${p.m.map(v => String(+v.toFixed(6))).join(' ')}] concat`); p.children.forEach(emit); o.push('grestore'); break
      case 'path': {
        if (!p.cmds.length) break
        const d = path(p.cmds)
        if (p.fill && 'grad' in p.fill) {
          const g = p.fill.grad
          let [a, b] = [color(g.c1), color(g.c2)]
          let type = 3, at = '0.5 0.5 0 0.5 0.5 0.7071'
          if (g.kind === 'sun') { at = '0.25 0.25 0 0.35 0.35 0.95'; [a, b] = [b, a] }
          else if (g.kind !== 'radial') { const r = (g.angle ?? 90) * Math.PI / 180; const [x, y] = [Math.cos(r) / 2, Math.sin(r) / 2]; type = 2; at = `${f(0.5 - x)} ${f(0.5 - y)} ${f(0.5 + x)} ${f(0.5 + y)}` }
          const c = (q: Color) => `[${f(q.r / 255)} ${f(q.g / 255)} ${f(q.b / 255)}]`
          const bb = p.fill.bbox
          o.push('gsave newpath', d, p.evenOdd ? 'eoclip' : 'clip', `newpath [${f(bb.w || 1)} 0 0 ${f(bb.h || 1)} ${f(bb.x)} ${f(bb.y)}] concat`,
            `<< /ShadingType ${type} /ColorSpace /DeviceRGB /Coords [${at}] /Extend [true true]`, `/Function << /FunctionType 2 /Domain [0 1] /C0 ${c(a)} /C1 ${c(b)} /N 1 >> >> shfill`, 'grestore')
        } else if (p.fill && !gone(p.fill.color)) o.push(rgb(p.fill.color), 'newpath', d, p.evenOdd ? 'eofill' : 'fill')
        if (p.stroke && !gone(p.stroke.color)) {
          const q = p.stroke
          o.push(rgb(q.color), `${f(q.width)} setlinewidth ${({ butt: 0, round: 1, square: 2 })[q.cap]} setlinecap ${({ miter: 0, round: 1, bevel: 2 })[q.join]} setlinejoin [${q.dash.map(f).join(' ')}] 0 setdash`, 'newpath', d, 'stroke')
        }
        break
      }
      case 'text': {
        if (!p.text || gone(p.color)) break
        const run = letters && [...p.text].map(ch => letters.letter(p.font, ch) ?? (ch.trim() ? null : { w: 280, d: '', bold: true, italic: true }))
        o.push('gsave', rgb(p.color))
        if (run && run.every(l => l)) {
          const px = p.font.px / 1000
          let x = p.x - (p.anchor === 'middle' ? run.reduce((t, l) => t + l!.w, 0) * px / 2 : 0)
          for (const l of run) {
            if (l!.d) {
              const thick = p.font.bold && !l!.bold
              o.push(`gsave [${String(+px.toFixed(6))} 0 ${f(p.font.italic && !l!.italic ? 0.21 * px : 0)} ${String(-px.toFixed(6))} ${f(x)} ${f(p.y)}] concat newpath`, l!.d, thick ? 'gsave 30 setlinewidth [] 0 setdash 1 setlinejoin stroke grestore fill' : 'fill', 'grestore')
            }
            x += l!.w * px
          }
        } else {
          const x = p.x - (p.anchor === 'middle' ? textMetrics().width(p.text, p.font) / 2 : 0)
          const serif = /times|georgia|garamond|palatino|serif/i.test(p.font.family) && !/sans/i.test(p.font.family), mono = /courier|mono|menlo|consol/i.test(p.font.family)
          const cut = p.font.bold ? (p.font.italic ? 2 : 1) : p.font.italic ? 3 : 0
          const name = (serif ? ['Times-Roman', 'Times-Bold', 'Times-BoldItalic', 'Times-Italic'] : (mono ? 'Courier' : 'Helvetica') + ['', '-Bold', '-BoldOblique', '-Oblique'][cut])
          const said = [...p.text].map(c => { const v = c.codePointAt(0)!; return v > 126 || v < 32 ? (v < 256 && v > 159 ? '\\' + v.toString(8).padStart(3, '0') : '?') : '()\\'.includes(c) ? '\\' + c : c }).join('')
          o.push(`/${Array.isArray(name) ? name[cut] : name} latin ${f(p.font.px)} scalefont setfont [1 0 0 -1 ${f(x)} ${f(p.y)}] concat 0 0 moveto (${said}) show`)
        }
        o.push('grestore')
        break
      }
      case 'image': {
        const img = decodePng(pictures?.get(p.b64) ?? p.b64)
        if (!img) break
        const c = img.rgb
        if (img.alpha) img.alpha.forEach((a, i) => { for (let q = 0; q < 3; q++) c[i * 3 + q] = Math.round(255 + (c[i * 3 + q] - 255) * a / 255) })
        o.push('gsave', `[${f(p.w)} 0 0 ${f(p.h)} 0 0] concat`, ...picture(img.w, img.h, c), 'grestore')
        break
      }
    }
  }
  if (s.raster) emit({ k: 'image', b64: s.raster, w: s.rasterW ?? s.width, h: s.rasterH ?? s.height })
  for (const it of vectorItems(s)) {
    if (isHidden(s, it)) continue
    const p = patches.get(it)
    if (p) o.push('gsave', `[${f(p.rect.w)} 0 0 ${f(p.rect.h)} ${f(p.rect.x)} ${f(p.rect.y)}] concat`, ...picture(p.w, p.h, p.rgb), 'grestore')
    else emit(itemPrims(it, s.dpi))
  }
  const text = ['%!PS-Adobe-3.0 EPSF-3.0', '%%Creator: kPaint', '%%Title: (Drawing)', `%%BoundingBox: 0 0 ${Math.ceil(W - 1e-6)} ${Math.ceil(H - 1e-6)}`, `%%HiResBoundingBox: 0 0 ${f(W)} ${f(H)}`, '%%LanguageLevel: 3', '%%Pages: 1', '%%EndComments',
    '%%Page: 1 1', '20 dict begin', '/m /moveto load def /l /lineto load def /c /curveto load def /h /closepath load def /rg /setrgbcolor load def',
    '/latin { findfont dup length dict begin { 1 index /FID ne { def } { pop pop } ifelse } forall /Encoding ISOLatin1Encoding def currentdict end /L exch definefont } bind def',
    'gsave', `0 0 ${f(W)} ${f(H)} rectclip`, `1 1 1 rg 0 0 ${f(W)} ${f(H)} rectfill`, `[${String(+k.toFixed(6))} 0 0 ${String(-k.toFixed(6))} ${f(-rect.x * k)} ${f(H + rect.y * k)}] concat`,
    ...o, 'grestore end', 'showpage', '%%EOF', ''].join('\n')
  return Uint8Array.from(text, c => { const v = c.charCodeAt(0); return v < 256 ? v : 63 })
}
