// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// Every icon is drawn here, in code, as inline SVG on a 24-unit canvas, in
// the style of kTeX's icons.tsx (whose drawing helpers these are): Office
// ink with Word blue. Colours are CSS variables so a dark theme only has to
// redefine them.
import type { ReactElement, ReactNode } from 'react'
import { PaintIcon } from '../canvas/paintIcons.tsx'
import { Thumb } from './Thumb.tsx'

export interface IconProps {
  size?: number
  width?: number
  height?: number
  arg?: string
}

const INK = 'var(--icon-ink)'
const BLUE = 'var(--icon-blue)'
const PAPER = 'var(--icon-paper)'
const TINT = 'var(--icon-tint)'
const GREEN = '#107c10'
const RED = '#c42b1c'
const ORANGE = '#d96b00'
const SANS = "'Segoe UI', 'Helvetica Neue', Arial, sans-serif"
const SERIF = 'Georgia, serif'
const MONO = "Menlo, Consolas, 'Courier New', monospace"

type Pt = [number, number]

function Svg({ size = 24, width, height, children }: { size?: number, width?: number, height?: number, children: ReactNode }) {
  return (
    <svg className='kicon' width={width ?? size} height={height ?? size} viewBox='0 0 24 24' aria-hidden='true'
      strokeLinecap='round' strokeLinejoin='round'>{children}</svg>
  )
}

function L(x1: number, y1: number, x2: number, y2: number, color = INK, w = 1.5, dash?: string): ReactElement {
  return <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={w} strokeDasharray={dash} />
}

function R(x: number, y: number, w: number, h: number, o: { color?: string, fill?: string, r?: number, lw?: number, dash?: string } = {}): ReactElement {
  const r = o.r ?? 1.5
  return <rect x={x} y={y} width={w} height={h} rx={r} ry={r} stroke={o.color ?? INK} strokeWidth={o.lw ?? 1.5}
    fill={o.fill ?? 'none'} strokeDasharray={o.dash} />
}

function P(pts: Pt[], o: { color?: string, fill?: string, lw?: number, closed?: boolean } = {}): ReactElement {
  const d = pts.map(([x, y]) => `${x},${y}`).join(' ')
  return o.closed === false
    ? <polyline points={d} stroke={o.color ?? INK} strokeWidth={o.lw ?? 1.5} fill='none' />
    : <polygon points={d} stroke={o.color ?? INK} strokeWidth={o.lw ?? 1.5} fill={o.fill ?? 'none'} />
}

function D(x: number, y: number, r = 1.4, color = INK) {
  return <circle cx={x} cy={y} r={r} fill={color} />
}

function C(x: number, y: number, r: number, color = INK, w = 1.5, fill = 'none') {
  return <circle cx={x} cy={y} r={r} stroke={color} strokeWidth={w} fill={fill} />
}

function T(rect: [number, number, number, number], s: string, o: {
  size?: number, bold?: boolean, italic?: boolean, color?: string, family?: string,
} = {}): ReactElement {
  const [x, y, w, h] = rect
  return (
    <text x={x + w / 2} y={y + h / 2} textAnchor='middle' dominantBaseline='central'
      fontFamily={o.family ?? SANS} fontSize={o.size ?? 15} fontWeight={o.bold ? 700 : 400}
      fontStyle={o.italic ? 'italic' : 'normal'} fill={o.color ?? INK} stroke='none'>{s}</text>
  )
}

// A document sheet with a folded corner.
function Page(x = 5, y = 2.5, w = 14, h = 19, fold = 4): ReactElement {
  return <g>
    {P([[x, y], [x + w - fold, y], [x + w, y + fold], [x + w, y + h], [x, y + h]], { fill: PAPER })}
    {P([[x + w - fold, y], [x + w - fold, y + fold], [x + w, y + fold]], { closed: false })}
  </g>
}

function Letter({ s, fs = 19, bold, italic, family, color, ...p }: IconProps & {
  s: string, fs?: number, bold?: boolean, italic?: boolean, family?: string, color?: string,
}) {
  return <Svg {...p}>{T([0, 0, 24, 23], s, { size: fs, bold, italic, family, color })}</Svg>
}

function UndoArrow({ mirror, ...p }: IconProps & { mirror: boolean }) {
  const x = (v: number) => (mirror ? 24 - v : v)
  return <Svg {...p}>
    <path d={`M${x(9)},9.5 L${x(13)},9.5 C${x(21.5)},9.5 ${x(21.5)},20 ${x(13)},20 L${x(10)},20`} stroke={BLUE} strokeWidth={2} fill='none' />
    {P([[x(9.5), 4], [x(3.5), 9.5], [x(9.5), 15]], { color: BLUE, fill: BLUE, lw: 1 })}
  </Svg>
}

const ICONS: Record<string, (p: IconProps) => ReactElement> = {
  new: p => <Svg {...p}>{Page()}{L(16, 15, 16, 21, BLUE, 1.8)}{L(13, 18, 19, 18, BLUE, 1.8)}</Svg>,
  open: p => <Svg {...p}>
    {P([[2.5, 6], [8.5, 6], [10.5, 8], [20, 8], [20, 19.5], [2.5, 19.5]], { fill: 'var(--icon-folder)' })}
    {P([[2.5, 19.5], [5.5, 11.5], [22, 11.5], [19.5, 19.5]], { fill: 'var(--icon-folder-front)' })}</Svg>,
  save: p => <Svg {...p}>
    {P([[3.5, 3.5], [17, 3.5], [20.5, 7], [20.5, 20.5], [3.5, 20.5]], { fill: BLUE, color: BLUE })}
    <rect x={7} y={4.5} width={9} height={5.5} fill={PAPER} /><rect x={13} y={5.3} width={1.8} height={3.6} fill={BLUE} />
    {R(6.5, 13, 11, 7, { color: PAPER, fill: PAPER, r: 0.6, lw: 0.8 })}</Svg>,
  save_as: p => <Svg {...p}>
    {P([[2.5, 3.5], [14, 3.5], [17, 6.5], [17, 18.5], [2.5, 18.5]], { fill: BLUE, color: BLUE })}
    <rect x={5.5} y={4.5} width={7.5} height={4.5} fill={PAPER} />{R(5, 11.5, 9.5, 6, { color: PAPER, fill: PAPER, r: 0.6, lw: 0.8 })}
    <path d='M14,21.5 L15,18 L21,12 L23,14 L17,20 Z' fill={ORANGE} stroke={INK} strokeWidth={0.8} /></Svg>,
  recent: p => <Svg {...p}>{C(12, 12, 8.5)}{L(12, 12, 12, 6.5, BLUE, 1.6)}{L(12, 12, 16, 14, BLUE, 1.6)}</Svg>,
  image: p => <Svg {...p}>{R(3, 4, 18, 16, { r: 2 })}<polygon points='4.5,18.5 10,11 14,15.5 16,13.5 19.5,18.5' fill={BLUE} />{D(16, 8.5, 2, ORANGE)}</Svg>,
  template: p => <Svg {...p}>{Page()}{R(7.5, 6, 9, 4, { fill: TINT, lw: 0.9, r: 0.5 })}{L(7.5, 13, 16.5, 13, INK, 1)}{L(7.5, 16, 14, 16, INK, 1)}</Svg>,
  examples: p => <Svg {...p}>{R(2.5, 3.5, 9, 7.5, { r: 1, fill: PAPER })}{R(12.5, 3.5, 9, 7.5, { r: 1, fill: TINT, color: BLUE })}{R(2.5, 13, 9, 7.5, { r: 1, fill: TINT, color: BLUE })}{R(12.5, 13, 9, 7.5, { r: 1, fill: PAPER })}
    <polyline points='4,9 6,6.5 8,8 10,5' fill='none' stroke={ORANGE} strokeWidth={1.3} />{L(14.5, 17, 19.5, 17, INK, 1.1)}{L(14.5, 15.2, 18, 15.2, INK, 1.1)}{L(14.5, 18.8, 17, 18.8, INK, 1.1)}</Svg>,
  start_page: p => <Svg {...p}>{R(3.5, 4, 7.5, 7, { r: 1, fill: TINT, color: BLUE })}{R(13, 4, 7.5, 7, { r: 1 })}{R(3.5, 13, 7.5, 7, { r: 1 })}{R(13, 13, 7.5, 7, { r: 1 })}{L(5.5, 7.5, 9, 7.5, BLUE, 1.4)}{L(7.25, 5.75, 7.25, 9.25, BLUE, 1.4)}</Svg>,
  undo: p => <UndoArrow {...p} mirror={false} />,
  redo: p => <UndoArrow {...p} mirror />,
  cut: p => <Svg {...p}>{C(7, 17.5, 3)}{C(17, 17.5, 3)}{L(9, 15, 17, 3, INK, 1.4)}{L(15, 15, 7, 3, INK, 1.4)}</Svg>,
  copy: p => <Svg {...p}>{R(4, 3, 11, 13, { r: 1.5, lw: 1.4 })}{R(9, 8, 11, 13, { r: 1.5, lw: 1.4, fill: PAPER })}</Svg>,
  paste: p => <Svg {...p}>{R(4, 4, 16, 18, { r: 2, lw: 1.4, fill: 'var(--icon-clipboard)' })}{R(8.5, 2, 7, 4, { r: 1, lw: 1.4, fill: INK })}
    {R(7.5, 9, 9, 10, { fill: PAPER, lw: 1, r: 0.5 })}</Svg>,
  delete: p => <Svg {...p}>{L(4, 6, 20, 6, INK, 1.4)}{R(9.5, 3, 5, 3, { lw: 1.4, r: 0.5 })}
    {P([[6, 6], [18, 6], [17, 21], [7, 21]], { lw: 1.4 })}{L(10, 9.5, 10, 18, INK, 1.4)}{L(14, 9.5, 14, 18, INK, 1.4)}</Svg>,
  duplicate: p => <Svg {...p}>{R(3, 3, 12, 9, { r: 1.5, fill: TINT })}{R(9, 12, 12, 9, { r: 1.5, fill: PAPER })}{L(15, 14.5, 15, 18.5, BLUE, 1.5)}{L(13, 16.5, 17, 16.5, BLUE, 1.5)}</Svg>,
  info: p => <Svg {...p}>{C(12, 12, 9, BLUE, 1.6, TINT)}{D(12, 7.5, 1.3, BLUE)}{L(12, 11, 12, 17, BLUE, 2)}</Svg>,
  zoom_in: p => <Svg {...p}>{C(10, 10, 6.5)}{L(15, 15, 21, 21, INK, 2)}{L(7, 10, 13, 10, BLUE, 1.6)}{L(10, 7, 10, 13, BLUE, 1.6)}</Svg>,
  zoom_out: p => <Svg {...p}>{C(10, 10, 6.5)}{L(15, 15, 21, 21, INK, 2)}{L(7, 10, 13, 10, BLUE, 1.6)}</Svg>,
  zoom_reset: p => <Svg {...p}>{C(10, 10, 6.5)}{L(15, 15, 21, 21, INK, 2)}{T([3.5, 3.5, 13, 13], '1:1', { size: 5.5, bold: true, color: BLUE })}</Svg>,
  theme: p => <Svg {...p}>{C(12, 12, 8.5)}<path d='M12,3.5 A8.5,8.5 0 0 1 12,20.5 Z' fill={INK} /></Svg>,
  help: p => <Svg {...p}>{C(12, 12, 9, BLUE, 1.6, TINT)}{T([3, 3, 18, 18], '?', { size: 13, bold: true, color: BLUE })}</Svg>,
  shortcuts: p => <Svg {...p}>{R(2, 6, 20, 13, { r: 2, fill: TINT, color: INK, lw: 1.3 })}
    {R(4.5, 8.5, 3, 2.5, { fill: BLUE, color: BLUE, lw: 0.5 })}{R(8.5, 8.5, 3, 2.5, { fill: BLUE, color: BLUE, lw: 0.5 })}
    {R(12.5, 8.5, 3, 2.5, { fill: BLUE, color: BLUE, lw: 0.5 })}{R(16.5, 8.5, 3, 2.5, { fill: BLUE, color: BLUE, lw: 0.5 })}
    {R(7, 14, 10, 2.5, { fill: INK, color: INK, lw: 0.5 })}</Svg>,
  about: p => <Svg {...p}>{R(3.5, 3.5, 17, 17, { r: 3, fill: '#5b6770', color: '#5b6770' })}{T([3.5, 3.5, 17, 17], 'kB', { size: 8.5, bold: true, color: '#fff' })}</Svg>,
  search: p => <Svg {...p}>{C(10, 10, 6)}{L(14.5, 14.5, 20, 20, INK, 2)}</Svg>,
  bold: p => <Letter {...p} s='B' bold />,
  italic: p => <Letter {...p} s='I' italic family={SERIF} />,
  // kPaint's own
  tilt: p => <Svg {...p}>{R(2.5, 11, 8.5, 9, { fill: TINT, r: 0.5, lw: 1.3 })}<g transform='rotate(18 16 13)'>{R(12.2, 8.8, 8.5, 9, { fill: '#f3cf63', r: 0.5, lw: 1.3 })}</g><path d='M10 6 C12.5 2.8 17 2.6 19.5 5' stroke={BLUE} strokeWidth={1.6} fill='none' />{P([[16.6, 5.6], [20, 5.6], [20, 2.2]], { closed: false, color: BLUE, lw: 1.6 })}</Svg>,
  connect_ai: p => <Svg {...p}><path d='M4 4.5 h16 v11 h-9 l-4.5 4 v-4 h-2.5 Z' fill={PAPER} stroke={INK} strokeWidth={1.4} /><path d='M12 6.2 l1.1 2.7 2.7 1.1 -2.7 1.1 -1.1 2.7 -1.1 -2.7 -2.7 -1.1 2.7 -1.1 Z' fill={ORANGE} /></Svg>,
  paint_file: p => <Svg {...p}>{Page()}<path d='M7 18 C9 12 11 20 13.5 14 S16.5 12 17 11' stroke='#c58f12' strokeWidth={2} fill='none' /></Svg>,
  export: p => <Svg {...p}>{P([[3, 4], [14, 4], [14, 9], [14, 20], [3, 20]], { fill: PAPER })}{L(9, 12, 21, 12, BLUE, 2)}{P([[17, 8], [21.4, 12], [17, 16]], { closed: false, color: BLUE, lw: 2 })}</Svg>,
  copy_picture: p => <Svg {...p}>{R(3, 3, 13, 11, { fill: PAPER })}{R(8, 9, 13, 12, { fill: PAPER })}<path d='M9.5 19.5 L13 14.5 L15.5 17.5 L17 16 L19.5 19.5 Z' fill={BLUE} />{D(17.5, 12.5, 1.3, ORANGE)}</Svg>,
  hand: p => <Svg {...p}><path d='M7 13 V6.5 a1.4 1.4 0 0 1 2.8 0 V11 V4.6 a1.4 1.4 0 0 1 2.8 0 V11 V5.4 a1.4 1.4 0 0 1 2.8 0 V12 V8 a1.4 1.4 0 0 1 2.8 0 V15 C18.2 19 16 21 13 21 C10 21 8.8 20 7.4 17.6 L4.6 13.6 a1.4 1.4 0 0 1 2.2 -1.7 Z' fill={PAPER} stroke={INK} strokeWidth={1.3} /></Svg>,
  brush: p => <Svg {...p}><path d='M20.5 3.5 C15 6 10.5 10.5 9 13 L11.5 15.5 C14 13.5 18.5 9 20.5 3.5 Z' fill='#e2b13a' stroke={INK} strokeWidth={1.1} /><path d='M8.7 13.2 C5.5 13 5.5 17 3 19.5 C7 21 11.5 19.5 11.3 15.8 Z' fill={BLUE} stroke={INK} strokeWidth={1} /></Svg>,
  marker: p => <Svg {...p}><path d='M3 20.5 H21' stroke='#ffd84d' strokeWidth={4} opacity={0.85} />{P([[14.5, 3], [20, 8.5], [12.5, 15.5], [7.5, 10.5]], { fill: '#ffd84d', lw: 1.2 })}{P([[7.5, 10.5], [12.5, 15.5], [9, 17.5], [5.5, 17.5], [5.5, 14]], { fill: PAPER, lw: 1.2 })}</Svg>,
  curve: p => <Svg {...p}><path d='M3.5 17 C7 3 12 5 12 12 S17 21 20.5 7' stroke={INK} strokeWidth={1.8} fill='none' />{[[3.5, 17], [12, 12], [20.5, 7]].map(([x, y]) => <g key={x}>{R(x - 1.8, y - 1.8, 3.6, 3.6, { r: 0.6, fill: PAPER, color: BLUE, lw: 1.4 })}</g>)}</Svg>,
  polyline: p => <Svg {...p}>{P([[3.5, 18], [9, 6], [14.5, 15], [20.5, 5]], { closed: false, lw: 1.8 })}{[[3.5, 18], [9, 6], [14.5, 15], [20.5, 5]].map(([x, y]) => <g key={x}>{R(x - 1.7, y - 1.7, 3.4, 3.4, { r: 0.6, fill: PAPER, color: BLUE, lw: 1.3 })}</g>)}</Svg>,
  points: p => <Svg {...p}><path d='M4 18 C5 8 12 5 20 6' stroke={INK} strokeWidth={1.7} fill='none' />{L(12, 7.3, 6, 3.5, BLUE, 1)}{D(6, 3.5, 1.6, BLUE)}{R(10, 5.5, 4, 4, { fill: PAPER, color: BLUE, r: 0.5 })}{R(2, 16, 4, 4, { fill: PAPER, color: BLUE, r: 0.5 })}</Svg>,
  crop: p => <Svg {...p}>{P([[7, 2.5], [7, 17], [21.5, 17]], { closed: false, lw: 2 })}{P([[2.5, 7], [17, 7], [17, 21.5]], { closed: false, lw: 2, color: BLUE })}</Svg>,
  remove_bg: p => <Svg {...p}>{[0, 1, 2, 3].map(i => [0, 1, 2, 3].map(j => (i + j) % 2 === 0 && <rect key={`${i}${j}`} x={3 + i * 4.5} y={3 + j * 4.5} width={4.5} height={4.5} fill={INK} opacity={0.22} />))}{R(3, 3, 18, 18, { lw: 1.2 })}{C(12, 10, 3.2, ORANGE, 1.2, ORANGE)}<path d='M6.5 20 C7 14.5 17 14.5 17.5 20 Z' fill={ORANGE} /></Svg>,
  cube: p => <Svg {...p}>{P([[12, 2.5], [20.5, 7], [12, 11.5], [3.5, 7]], { fill: '#f3cf63', lw: 1.2 })}{P([[3.5, 7], [12, 11.5], [12, 21.5], [3.5, 17]], { fill: '#d9a524', lw: 1.2 })}{P([[20.5, 7], [12, 11.5], [12, 21.5], [20.5, 17]], { fill: '#a87a12', lw: 1.2 })}</Svg>,
  orbit: p => <Svg {...p}>{C(12, 12, 4.2, INK, 1.3, TINT)}<path d='M21 12 C21 15 17 17 12 17 C7 17 3 15 3 12 C3 9.5 6 7.6 9.5 7.1' stroke={BLUE} strokeWidth={1.8} fill='none' />{P([[8, 4.3], [11.2, 7], [8.3, 9.8]], { closed: false, color: BLUE, lw: 1.8 })}</Svg>,
  extrude: p => <Svg {...p}>{P([[3, 12], [11, 12], [11, 20], [3, 20]], { fill: '#f3cf63', lw: 1.2 })}{P([[3, 12], [9, 6], [17, 6], [11, 12]], { fill: '#d9a524', lw: 1.2 })}{P([[11, 12], [17, 6], [17, 14], [11, 20]], { fill: '#a87a12', lw: 1.2 })}{L(16.5, 7.5, 21, 3, BLUE, 1.8)}{P([[17.5, 2.8], [21.2, 2.8], [21.2, 6.5]], { closed: false, color: BLUE, lw: 1.6 })}</Svg>,
  revolve: p => <Svg {...p}><path d='M8 5 C8 9 5 10 5 14 C5 18 8 20.5 12 20.5 C16 20.5 19 18 19 14 C19 10 16 9 16 5 Z' fill='#f3cf63' stroke={INK} strokeWidth={1.2} /><ellipse cx={12} cy={5} rx={4} ry={1.5} fill='#a87a12' stroke={INK} strokeWidth={1.1} />{L(12, 1, 12, 23, BLUE, 1.1, '2.5 2')}</Svg>,
  skeletal: p => <Svg {...p}>{P([[9, 6], [15, 9.5], [15, 16.5], [9, 20], [3, 16.5], [3, 9.5]], { lw: 1.5 })}{L(5, 10.7, 5, 15.3, INK, 1.3)}{L(9.5, 8.5, 13, 10.5, INK, 1.3)}{L(9.5, 17.6, 13, 15.5, INK, 1.3)}{L(15, 9.5, 19, 7, INK, 1.5)}{T([16.5, 0.5, 7, 8], 'O', { size: 7.5, bold: true, color: RED })}</Svg>,
  reaction: p => <Svg {...p}>{T([0, 6, 7, 12], 'A', { size: 10, bold: true })}{L(8, 12, 15, 12, BLUE, 1.7)}{P([[12.7, 9], [16, 12], [12.7, 15]], { closed: false, color: BLUE, lw: 1.7 })}{T([16.5, 6, 7, 12], 'B', { size: 10, bold: true, color: ORANGE })}</Svg>,
  builder: p => <Svg {...p}><path d='M7 15 L12 8.5 L17 13' stroke='#6b6f76' strokeWidth={2} fill='none' /><circle cx={6.5} cy={15.5} r={3.6} fill='#e0554a' /><circle cx={12} cy={8} r={4} fill='#5c6068' /><path d='M18 11 V19 M14 15 H22' stroke={BLUE} strokeWidth={2.4} /></Svg>,
  language: p => <Svg {...p}><circle cx={12} cy={12} r={8.7} fill={PAPER} stroke={BLUE} strokeWidth={1.7} /><path d='M3.3 12 H20.7 M12 3.3 C7.5 8 7.5 16 12 20.7 C16.5 16 16.5 8 12 3.3' stroke={BLUE} strokeWidth={1.5} fill='none' /></Svg>,
  update: p => <Svg {...p}><path d='M19.5 12 A7.5 7.5 0 1 1 17 6.4' stroke={BLUE} strokeWidth={2.2} fill='none' />{P([[14.6, 7], [20, 8], [19, 2.6]], { closed: true, fill: BLUE, color: BLUE, lw: 1 })}<path d='M12 7.5 V15 M8.8 12 L12 15.2 L15.2 12' stroke='#c99700' strokeWidth={2.2} fill='none' /></Svg>,
  update_auto: p => <Svg {...p}><circle cx={12} cy={12} r={8.5} fill={PAPER} stroke={BLUE} strokeWidth={2} /><path d='M12 7 V12.3 L15.6 14.4' stroke='#c99700' strokeWidth={2.2} fill='none' /></Svg>,
  smiles: p => <Svg {...p}>{R(2.5, 5, 19, 14, { fill: PAPER })}{T([2.5, 5, 19, 14], 'C=O', { size: 8.5, family: MONO, bold: true, color: BLUE })}</Svg>,
  atom: ({ arg = 'O', ...p }) => <Svg {...p}>{T([0, 0, 24, 24], arg, { size: arg.length > 2 ? 10 : 15, bold: true, color: ({ O: RED, OH: RED, N: '#2f55d4', NH2: '#2f55d4', S: '#b08b00', F: GREEN, Cl: GREEN, Br: '#8a3a1a', I: '#6a2a8a', P: ORANGE } as Record<string, string>)[arg] ?? INK })}</Svg>,
  bond: ({ arg = 'single', ...p }) => <Svg {...p}>{arg === 'single' || arg === 'chain' ? (arg === 'chain' ? P([[2.5, 15], [7.5, 9], [12.5, 15], [17, 9], [21.5, 15]], { closed: false, lw: 1.8 }) : L(4, 18, 20, 6, INK, 2))
    : arg === 'wedge' ? P([[4, 19], [18, 4], [21, 8]], { fill: INK, lw: 1 })
      : arg === 'hash' ? <>{[0, 1, 2, 3, 4, 5].map(i => <g key={i}>{L(5.5 + i * 2.6 - i * 0.250, 17.5 - i * 2.3 - i * 0.3, 5.5 + i * 2.6 + i * 0.450, 17.5 - i * 2.3 + i * 0.550, INK, 1.3)}</g>)}</>
        : arg === 'hbond' ? L(4, 18, 20, 6, INK, 1.8, '2 3')
          : <>{(arg === 'triple' ? [-3, 0, 3] : [-1.7, 1.7]).map(d => <g key={d}>{L(4 + d * 0.6, 18 + d * 0.8, 20 + d * 0.6, 6 + d * 0.8, INK, 1.6)}</g>)}</>}</Svg>,
  ring: ({ arg = 'benzene', ...p }) => <Svg {...p}>{arg === 'cyclopentane' ? P([[12, 3], [21, 9.6], [17.5, 20], [6.5, 20], [3, 9.6]], { lw: 1.6 }) : P([[12, 2.5], [20.2, 7.250], [20.2, 16.750], [12, 21.5], [3.8, 16.750], [3.8, 7.250]], { lw: 1.6 })}{arg === 'benzene' && C(12, 12, 5.2, INK, 1.4)}</Svg>,
  align_l: p => <Svg {...p}>{L(3, 2.5, 3, 21.5, BLUE, 1.7)}{R(5.5, 5, 14, 5, { fill: TINT, r: 0.8 })}{R(5.5, 14, 8.5, 5, { fill: TINT, r: 0.8 })}</Svg>,
  align_c: p => <Svg {...p}>{L(12, 2.5, 12, 21.5, BLUE, 1.7)}{R(4, 5, 16, 5, { fill: TINT, r: 0.8 })}{R(7.5, 14, 9, 5, { fill: TINT, r: 0.8 })}</Svg>,
  align_r: p => <Svg {...p}>{L(21, 2.5, 21, 21.5, BLUE, 1.7)}{R(4.5, 5, 14, 5, { fill: TINT, r: 0.8 })}{R(10, 14, 8.5, 5, { fill: TINT, r: 0.8 })}</Svg>,
  align_t: p => <Svg {...p}>{L(2.5, 3, 21.5, 3, BLUE, 1.7)}{R(5, 5.5, 5, 14, { fill: TINT, r: 0.8 })}{R(14, 5.5, 5, 8.5, { fill: TINT, r: 0.8 })}</Svg>,
  align_m: p => <Svg {...p}>{L(2.5, 12, 21.5, 12, BLUE, 1.7)}{R(5, 4, 5, 16, { fill: TINT, r: 0.8 })}{R(14, 7.5, 5, 9, { fill: TINT, r: 0.8 })}</Svg>,
  align_b: p => <Svg {...p}>{L(2.5, 21, 21.5, 21, BLUE, 1.7)}{R(5, 4.5, 5, 14, { fill: TINT, r: 0.8 })}{R(14, 10, 5, 8.5, { fill: TINT, r: 0.8 })}</Svg>,
  spread_h: p => <Svg {...p}>{L(2.5, 3, 2.5, 21, BLUE, 1.5)}{L(21.5, 3, 21.5, 21, BLUE, 1.5)}{R(9, 6, 6, 12, { fill: TINT, r: 0.8 })}{L(4, 12, 7.5, 12, INK, 1.2)}{L(16.5, 12, 20, 12, INK, 1.2)}</Svg>,
  spread_v: p => <Svg {...p}>{L(3, 2.5, 21, 2.5, BLUE, 1.5)}{L(3, 21.5, 21, 21.5, BLUE, 1.5)}{R(6, 9, 12, 6, { fill: TINT, r: 0.8 })}{L(12, 4, 12, 7.5, INK, 1.2)}{L(12, 16.5, 12, 20, INK, 1.2)}</Svg>,
  rotate_r: p => <Svg {...p}>{R(3, 12, 11, 9, { fill: TINT, r: 0.8 })}<path d='M8 8 C10 3.5 17 3.5 19 9.5' stroke={BLUE} strokeWidth={1.8} fill='none' />{P([[15.5, 8.5], [19.4, 11], [21.5, 7]], { closed: false, color: BLUE, lw: 1.7 })}</Svg>,
  rotate_l: p => <Svg {...p}>{R(10, 12, 11, 9, { fill: TINT, r: 0.8 })}<path d='M16 8 C14 3.5 7 3.5 5 9.5' stroke={BLUE} strokeWidth={1.8} fill='none' />{P([[8.5, 8.5], [4.6, 11], [2.5, 7]], { closed: false, color: BLUE, lw: 1.7 })}</Svg>,
  page_size: p => <Svg {...p}>{R(3, 3, 13, 16, { fill: PAPER })}{L(19.5, 3, 19.5, 19, BLUE, 1.3)}{L(17.8, 3, 21.2, 3, BLUE, 1.3)}{L(17.8, 19, 21.2, 19, BLUE, 1.3)}{L(3, 22, 16, 22, BLUE, 1.3)}{L(3, 20.5, 3, 23.5, BLUE, 1.3)}{L(16, 20.5, 16, 23.5, BLUE, 1.3)}</Svg>,
  grid: p => <Svg {...p}>{R(3, 3, 18, 18, { lw: 1.2, fill: PAPER })}{[7.5, 12, 16.5].map(v => <g key={v}>{L(v, 3, v, 21, BLUE, 0.9)}{L(3, v, 21, v, BLUE, 0.9)}</g>)}</Svg>,
  snap: p => <Svg {...p}><path d='M5 3 V12 a7 7 0 0 0 14 0 V3 H14.5 V12 a2.5 2.5 0 0 1 -5 0 V3 Z' fill={RED} stroke={INK} strokeWidth={1.2} /><path d='M5 3 h4.5 v4 h-4.5 Z M14.5 3 h4.5 v4 h-4.5 Z' fill={PAPER} stroke={INK} strokeWidth={1.2} /></Svg>,
  guides: p => <Svg {...p}>{R(3.5, 5, 7, 6, { fill: TINT, r: 0.8 })}{R(13.5, 13, 7, 6, { fill: TINT, r: 0.8 })}{L(12, 1.5, 12, 22.5, '#e0218a', 1.4, '3 2')}{L(1.5, 12, 22.5, 12, '#e0218a', 1.4, '3 2')}</Svg>,
  rulers: p => <Svg {...p}>{R(2.5, 7.5, 19, 9, { fill: '#f3cf63', r: 1 })}{[5.5, 8.5, 11.5, 14.5, 17.5].map((x, i) => <g key={x}>{L(x, 7.5, x, i % 2 ? 13 : 11, INK, 1.1)}</g>)}</Svg>,
  infinite: p => <Svg {...p}><path d='M12 12 C9 7 3 7 3 12 S9 17 12 12 S21 7 21 12 S15 17 12 12' stroke={BLUE} strokeWidth={2} fill='none' /></Svg>,
  my_objects: p => <Svg {...p}>{P([[2.5, 6], [8.5, 6], [10.5, 8], [21, 8], [21, 20], [2.5, 20]], { fill: 'var(--icon-folder)', lw: 1.2 })}<path d='M12 10 l1.5 2.9 3.2 .5 -2.3 2.3 .5 3.2 -2.9 -1.5 -2.9 1.5 .5 -3.2 -2.3 -2.3 3.2 -.5 Z' fill={PAPER} stroke={INK} strokeWidth={0.9} /></Svg>,
  objects: p => <Svg {...p}>{R(2.5, 3, 19, 18, { fill: PAPER })}{R(2.5, 3, 8.5, 18, { fill: TINT })}{C(6.7, 8, 2.2, ORANGE, 1.3)}{R(4.7, 13, 4, 4, { color: BLUE, lw: 1.3, r: 0.5 })}</Svg>,
  props: p => <Svg {...p}>{R(2.5, 3, 19, 18, { fill: PAPER })}{R(13, 3, 8.5, 18, { fill: TINT })}{[7.5, 12, 16.5].map((y, i) => <g key={y}>{L(15, y, 19.5, y, INK, 1.1)}{D(16.2 + i, y, 1.3, BLUE)}</g>)}</Svg>,
  items: p => <Svg {...p}>{P([[12, 3], [21, 7.5], [12, 12], [3, 7.5]], { fill: TINT, lw: 1.3 })}{P([[3, 12], [12, 16.5], [21, 12]], { closed: false, lw: 1.4 })}{P([[3, 16.5], [12, 21], [21, 16.5]], { closed: false, lw: 1.4 })}</Svg>,
  light: p => <Svg {...p}>{C(12, 12, 4.2, ORANGE, 1.3, '#ffc94d')}{[0, 1, 2, 3, 4, 5, 6, 7].map(i => { const a = i * Math.PI / 4; return <g key={i}>{L(12 + 6.8 * Math.cos(a), 12 + 6.8 * Math.sin(a), 12 + 9.5 * Math.cos(a), 12 + 9.5 * Math.sin(a), ORANGE, 1.7)}</g> })}</Svg>,
  dark: p => <Svg {...p}><path d='M19.5 14.5 A8.5 8.5 0 1 1 10 3.6 A7 7 0 0 0 19.5 14.5 Z' fill='#7b8fc4' stroke={INK} strokeWidth={1.2} /></Svg>,
  head: ({ arg = 'filled', ...p }) => <Svg {...p}>{L(arg === 'double' ? 7 : 2.5, 12, arg === 'open' ? 20.5 : 16, 12, INK, 1.7)}{arg === 'open' ? P([[15.5, 7.5], [21, 12], [15.5, 16.5]], { closed: false, lw: 1.7 }) : P(arg === 'stealth' ? [[13, 7.5], [21.5, 12], [13, 16.5], [15.5, 12]] : [[14, 7.5], [21.5, 12], [14, 16.5]], { fill: INK, lw: 1 })}{arg === 'double' && P([[10, 7.5], [2.5, 12], [10, 16.5]], { fill: INK, lw: 1 })}</Svg>,
  dash: ({ arg = 'solid', ...p }) => <Svg {...p}>{L(2, 12, 22, 12, INK, 2, ({ dash: '5 3.5', dot: '0.1 4', dashdot: '6 3.5 0.1 3.5' } as Record<string, string>)[arg])}</Svg>,
  material: ({ arg = 'plastic', ...p }) => <Svg {...p}><defs><radialGradient id={'mt-' + arg} cx='35%' cy='30%' r='75%'><stop offset='0' stopColor={({ matte: '#a9c6ee', glass: '#ffffff', ceramic: '#ffffff' } as Record<string, string>)[arg] ?? '#f2f8ff'} />
    <stop offset={arg === 'metal' ? '.35' : '.5'} stopColor={({ metal: '#9aa9bd', ceramic: '#cfe0f4', glass: '#cfe6f8' } as Record<string, string>)[arg] ?? '#5b8fd9'} /><stop offset='1' stopColor={({ metal: '#2c3645', ceramic: '#84a5cc', glass: '#7fb4d9' } as Record<string, string>)[arg] ?? '#28528f'} /></radialGradient></defs>
    <circle cx={12} cy={12} r={9} fill={`url(#mt-${arg})`} opacity={arg === 'glass' ? 0.7 : 1} stroke={INK} strokeWidth={0.8} /></Svg>,
  room: p => <Svg {...p}>{R(3, 4, 18, 16, { lw: 2.6, r: 0 })}<path d='M9 20 v-6 a6 6 0 0 1 6 6' fill={PAPER} stroke={BLUE} strokeWidth={1.2} /></Svg>,
  // Figures: joining, layers, data, measuring, combining, publishing
  connect: p => <Svg {...p}>{R(2.5, 3, 7.5, 6.5, { fill: TINT })}{R(14, 14.5, 7.5, 6.5, { fill: TINT })}<path d='M10 6.3 H15.5 Q17.7 6.3 17.7 8.5 V12' stroke={BLUE} strokeWidth={1.8} fill='none' />{P([[15, 10.2], [17.7, 13.4], [20.4, 10.2]], { closed: false, color: BLUE, lw: 1.8 })}</Svg>,
  detach: p => <Svg {...p}>{R(2.5, 3, 7.5, 6.5, { fill: TINT })}{R(14, 14.5, 7.5, 6.5, { fill: TINT })}<path d='M12 6.3 H15.5 Q17.7 6.3 17.7 8.5 V10' stroke={BLUE} strokeWidth={1.8} fill='none' strokeDasharray='2 3' />{L(3, 21, 9, 15, RED, 2)}{L(3, 15, 9, 21, RED, 2)}</Svg>,
  attach: p => <Svg {...p}>{R(12.5, 6, 9, 12, { fill: TINT })}{L(2, 12, 9.5, 12, BLUE, 2)}{C(12.5, 12, 2.8, GREEN, 1.8, PAPER)}</Svg>,
  layers: p => <Svg {...p}>{P([[12, 9.5], [21, 14], [12, 18.5], [3, 14]], { fill: PAPER, lw: 1.3 })}{P([[12, 3], [21, 7.5], [12, 12], [3, 7.5]], { fill: '#f3cf63', lw: 1.3 })}{L(19, 17, 19, 23, BLUE, 2)}{L(16, 20, 22, 20, BLUE, 2)}</Svg>,
  lock: p => <Svg {...p}><path d='M7.5 11 V7.5 a4.5 4.5 0 0 1 9 0 V11' stroke={INK} strokeWidth={1.8} fill='none' />{R(4.5, 11, 15, 10, { fill: '#f3cf63', lw: 1.4 })}{D(12, 15.2, 1.6)}{L(12, 15.5, 12, 18, INK, 1.5)}</Svg>,
  unlock: p => <Svg {...p}><path d='M7.5 11 V7 a4.5 4.5 0 0 1 8.8 -1.4' stroke={INK} strokeWidth={1.8} fill='none' />{R(4.5, 11, 15, 10, { fill: TINT, lw: 1.4 })}{D(12, 15.2, 1.6)}{L(12, 15.5, 12, 18, INK, 1.5)}</Svg>,
  hide: p => <Svg {...p}><path d='M2.5 12 C5.5 7 8.6 5.2 12 5.2 S18.5 7 21.5 12 C18.5 17 15.4 18.8 12 18.8 S5.5 17 2.5 12 Z' fill={PAPER} stroke={INK} strokeWidth={1.4} />{C(12, 12, 3, BLUE, 1.6, TINT)}{L(4, 20.5, 20, 3.5, RED, 2)}</Svg>,
  equation: p => <Svg {...p}><path d='M2.5 13 L4.5 12 L7.5 19.5 L11 4.5 H21.5' stroke={INK} strokeWidth={1.6} fill='none' />{T([10.5, 6, 11, 14], 'x', { size: 13, italic: true, family: SERIF, color: BLUE })}</Svg>,
  plot: p => <Svg {...p}>{P([[4, 3], [4, 20], [21, 20]], { closed: false, lw: 1.7 })}<path d='M5.5 17 C8 16.5 8.5 6 11 6 S14 15 16 15 S18.5 11.5 20 11' stroke={BLUE} strokeWidth={1.9} fill='none' />{[[7, 15], [11, 6], [16, 15]].map(([x, y]) => <g key={x}>{D(x, y, 1.6, ORANGE)}</g>)}</Svg>,
  panels: p => <Svg {...p}>{[[2.5, 3], [13, 3], [2.5, 13], [13, 13]].map(([x, y], i) => <g key={i}>{R(x, y, 8.5, 8, { fill: i === 0 ? '#f3cf63' : TINT, lw: 1.1 })}{T([x, y, 8.5, 8], 'abcd'[i], { size: 7, bold: true })}</g>)}</Svg>,
  scalebar: p => <Svg {...p}>{R(2.5, 4, 19, 16, { fill: '#5c6068', lw: 1.2 })}{L(11, 16.5, 19, 16.5, '#ffffff', 2.6)}{T([10, 8, 10, 6], 'µm', { size: 6.5, bold: true, color: '#ffffff' })}</Svg>,
  set_scale: p => <Svg {...p}>{R(2.5, 3, 19, 13, { fill: TINT, lw: 1.2 })}{C(9, 9, 3, INK, 1.1, PAPER)}{L(4, 20, 20, 20, BLUE, 1.8)}{L(4, 17.8, 4, 22.2, BLUE, 1.8)}{L(20, 17.8, 20, 22.2, BLUE, 1.8)}</Svg>,
  area: p => <Svg {...p}>{P([[4, 8], [12, 3], [20.5, 9], [17, 19], [6, 20]], { fill: '#f3cf63', lw: 1.3 })}{T([4, 6, 16, 12], 'A', { size: 10, bold: true })}{[[4, 8], [12, 3], [20.5, 9], [17, 19], [6, 20]].map(([x, y]) => <g key={x}>{D(x, y, 1.7, BLUE)}</g>)}</Svg>,
  unite: p => <Svg {...p}><path d='M3 3 H15 V9 H21 V21 H9 V15 H3 Z' fill='#f3cf63' stroke={INK} strokeWidth={1.4} /></Svg>,
  cutout: p => <Svg {...p}><path d='M3 3 H15 V9 H9 V15 H3 Z' fill='#f3cf63' stroke={INK} strokeWidth={1.4} />{R(9, 9, 12, 12, { r: 0, color: BLUE, lw: 1.2, dash: '2.5 2' })}</Svg>,
  intersect: p => <Svg {...p}>{R(3, 3, 12, 12, { r: 0, color: BLUE, lw: 1.2, dash: '2.5 2' })}{R(9, 9, 12, 12, { r: 0, color: BLUE, lw: 1.2, dash: '2.5 2' })}{R(9, 9, 6, 6, { r: 0, fill: '#f3cf63', lw: 1.4 })}</Svg>,
  exclude: p => <Svg {...p}><path d='M3 3 H15 V9 H9 V15 H3 Z M15 9 H21 V21 H9 V15 H15 Z' fill='#f3cf63' stroke={INK} strokeWidth={1.4} /></Svg>,
  print: p => <Svg {...p}>{R(6, 2.5, 12, 7, { fill: PAPER, lw: 1.3 })}{R(2.5, 8.5, 19, 9, { fill: TINT, lw: 1.4 })}{R(6, 14, 12, 7.5, { fill: PAPER, lw: 1.3 })}{L(8.5, 17, 15.5, 17, BLUE, 1.3)}{L(8.5, 19.2, 13, 19.2, BLUE, 1.3)}{D(18.3, 11.3, 1, GREEN)}</Svg>,
  check: p => <Svg {...p}>{R(3.5, 2.5, 13, 18, { fill: PAPER, lw: 1.3 })}{L(6.5, 7, 13.5, 7, INK, 1.2)}{L(6.5, 10.5, 13.5, 10.5, INK, 1.2)}{L(6.5, 14, 10, 14, INK, 1.2)}{C(16.5, 16.5, 5, GREEN, 1.4, PAPER)}{P([[14, 16.7], [16, 18.7], [19.3, 14.6]], { closed: false, color: GREEN, lw: 1.9 })}</Svg>,
  structure: p => <Svg {...p}>{P([[3, 6], [8.5, 6], [10.5, 8], [21, 8], [21, 20], [3, 20]], { fill: 'var(--icon-folder)', lw: 1.2 })}{L(8, 16.5, 12.5, 12.5, INK, 1.6)}{L(12.5, 12.5, 17, 16, INK, 1.6)}<circle cx={8} cy={16.5} r={2} fill='#e0554a' /><circle cx={12.5} cy={12.5} r={2.4} fill='#5c6068' /><circle cx={17} cy={16} r={2} fill={BLUE} /></Svg>,
  wait: p => <Svg {...p}>{C(12, 12, 8)}</Svg>,
  thumb: ({ arg = '', size = 24 }) => <Thumb of={arg} size={size} />,
}

export function Icon({ name, ...p }: IconProps & { name: string }) {
  const Draw = ICONS[name]
  return Draw ? <Draw {...p} /> : <PaintIcon name={name} size={p.size ?? 24} />
}

export function hasIcon(name: string): boolean {
  return name in ICONS
}
