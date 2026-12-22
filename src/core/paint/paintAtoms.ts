// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
// Atom labels of a hand-drawn structure. A label snaps onto the end of a
// bond, turns so its binding atom sits on that end (OH on the right of a
// bond, HO on its left), and the bonds stop short of the letters.
import {
  APP_FONT_FAMILY, centerOrigin, isLine, itemToParent, makeText, mapPt, matInvert, textBounds, vectorItems,
  type Cmd, type Item, type PenDict, type Pt, type Rect, type Scene, type TextItem,
} from './paintModel.ts'

// label: [read forwards, read backwards, letters before the binding atom in each].
const TURNED: Record<string, [string, string, string]> = {
  OH: ['OH', 'HO', 'H'], NH2: ['NH₂', 'H₂N', 'H₂'], CH3: ['CH₃', 'H₃C', 'H₃'], CH2: ['CH₂', 'H₂C', 'H₂'],
  COOH: ['COOH', 'HOOC', 'HOO'], NO2: ['NO₂', 'O₂N', 'O₂'],
}
type End = { at: Pt, far: Pt, it: Item }

const mean = (l: Pt[]): Pt => ({ x: l.reduce((a, q) => a + q.x, 0) / l.length, y: l.reduce((a, q) => a + q.y, 0) / l.length })
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y)

// Both ends of a bond: a double bond ends between its two lines. A chemist's
// wedge is a triangle, from its point to the middle of its wide side.
function endsOf(it: Item): [Pt, Pt] | null {
  const m = itemToParent(it)
  if (isLine(it)) return [mapPt(m, { x: it.x1, y: it.y1 }), mapPt(m, { x: it.x2, y: it.y2 })]
  if (it.type === 'polygon' && it.points.length === 3 && it.kind === 'polygon') {
    const p = it.points.map(([x, y]) => mapPt(m, { x, y }))
    return [p[0], mean([p[1], p[2]])]
  }
  if (it.type !== 'path' || it.cmds.length < 2 || it.cmds.length % 2 || it.cmds.some((c, i) => c[0] !== (i % 2 ? 'L' : 'M'))) return null
  const p = it.cmds.map(c => mapPt(m, { x: c[1], y: c[2] }))
  const starts = p.filter((_, i) => i % 2 === 0), stops = p.filter((_, i) => i % 2 === 1)
  // Lines side by side (single, double, triple), or one after the other
  // (the rungs of a hashed bond, the dashes of a hydrogen bond).
  const side = starts.length < 2 || dist(starts[0], starts[starts.length - 1]) < 0.6 * dist(starts[0], stops[0])
  if (side) return [mean(starts), mean(stops)]
  const rungs = Math.abs((stops[0].x - starts[0].x) * (starts[1].x - starts[0].x) + (stops[0].y - starts[0].y) * (starts[1].y - starts[0].y)) < 0.5 * dist(stops[0], starts[0]) * dist(starts[1], starts[0])
  const n = p.length
  return rungs ? [mean(p.slice(0, 2)), mean(p.slice(n - 2))] : [p[0], p[n - 1]]
}

function endsNear(s: Scene, p: Pt, tol: number): End[] {
  const out: End[] = []
  for (const it of vectorItems(s)) {
    const e = endsOf(it)
    if (!e) continue
    for (const k of [0, 1]) if (dist(e[k], p) < tol) out.push({ at: e[k], far: e[1 - k], it })
  }
  return out.sort((a, b) => dist(a.at, p) - dist(b.at, p))
}

// The parts of a → b outside the box, as fractions.
function outside(a: Pt, b: Pt, r: Rect): [number, number][] {
  let t0 = 0, t1 = 1
  for (const [d, lo, hi] of [[b.x - a.x, r.x - a.x, r.x + r.w - a.x], [b.y - a.y, r.y - a.y, r.y + r.h - a.y]]) {
    if (Math.abs(d) < 1e-9) { if (lo > 0 || hi < 0) return [[0, 1]]; continue }
    t0 = Math.max(t0, Math.min(lo / d, hi / d)); t1 = Math.min(t1, Math.max(lo / d, hi / d))
  }
  return t0 >= t1 ? [[0, 1]] : ([[0, t0], [t1, 1]] as [number, number][]).filter(([u, v]) => v - u > 1e-6)
}

function cut(it: Item, r: Rect): void {
  const m = itemToParent(it), back = matInvert(m)
  const between = (a: Pt, b: Pt, t: number): Pt => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
  if (isLine(it)) {
    const a = mapPt(m, { x: it.x1, y: it.y1 }), b = mapPt(m, { x: it.x2, y: it.y2 })
    const k = outside(a, b, r)[0]
    if (!k || it.bend) return
    const p = mapPt(back, between(a, b, k[0])), q = mapPt(back, between(a, b, k[1]))
    Object.assign(it, { x1: p.x, y1: p.y, x2: q.x, y2: q.y })
  } else if (it.type === 'polygon') {
    const [a, b, c] = it.points.map(([x, y]) => mapPt(m, { x, y }))
    const wide = mean([b, c]), k = outside(a, wide, r)[0]
    if (!k) return
    const n = k[1] < 1 ? [a, between(a, b, k[1]), between(a, c, k[1])] : [between(a, wide, k[0]), b, c]
    it.points = n.map(q => { const l = mapPt(back, q); return [l.x, l.y] as [number, number] })
  } else if (it.type === 'path') {
    const cmds: Cmd[] = []
    for (let i = 0; i + 1 < it.cmds.length; i += 2) {
      const a = mapPt(m, { x: it.cmds[i][1], y: it.cmds[i][2] }), b = mapPt(m, { x: it.cmds[i + 1][1], y: it.cmds[i + 1][2] })
      for (const [u, v] of outside(a, b, r)) {
        const p = mapPt(back, between(a, b, u)), q = mapPt(back, between(a, b, v))
        cmds.push(['M', p.x, p.y], ['L', q.x, q.y])
      }
    }
    if (cmds.length) it.cmds = cmds
  }
}

export function placeChemAtom(s: Scene, text: string, center: Pt, pen: PenDict, bondMm = 6.0): Item {
  const near = endsNear(s, center, bondMm / 25.4 * s.dpi * 0.4)
  const at = near[0]?.at ?? center
  const size = 14 * Math.max(1, s.dpi / 96)
  const [fore, back, lead] = TURNED[text] ?? [text || 'C', text || 'C', '']
  // Bonds from the right only: the label reads towards the left.
  const bonds = near.filter(e => dist(e.at, at) < size * 0.35)
  const turn = bonds.length > 0 && bonds.every(e => e.far.x - e.at.x > 0.2 * dist(e.far, e.at))
  const it: TextItem = makeText(turn ? back : fore, { family: APP_FONT_FAMILY, color: pen.color, size })
  const wide = (t: string) => textBounds({ ...it, text: t } as TextItem).w
  const box = textBounds(it), pad = wide('') / 2
  const before = turn && lead ? wide(lead) - 2 * pad : 0
  const whole = wide(it.text) - 2 * pad
  const atom = turn ? whole - before : /^[A-Z][a-z]/.test(text) || !TURNED[text] ? whole : wide(fore[0]) - 2 * pad
  it.pos = { x: at.x - box.x - pad - before - atom / 2, y: at.y - box.y - box.h / 2 }
  const gap = size * 0.12 + pen.width / 2
  const ink = { x: at.x - before - atom / 2 - gap, y: at.y - size * 0.38 - gap, w: whole + 2 * gap, h: size * 0.76 + 2 * gap }
  for (const e of bonds) cut(e.it, ink)
  s.items.push(it)
  centerOrigin(it)
  return it
}
