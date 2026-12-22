// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// 3D solids drawn as ordinary vector art (after khervepaint/solids.py): a
// mesh turned to a view, its hidden faces dropped, the rest sorted far to
// near and lit by one lamp at the upper left. A placed solid is a group
// tagged `solid` with everything needed to draw it again from another
// side, so it can be turned for ever and still explodes into shapes.
import {
  boundingRect, centerOrigin, itemToParent, makeGroup, mapPt, rectCenter, type Cmd, type GroupItem, type Item, type Pt, type Scene,
} from '../paint/paintModel.ts'
import { specToItem } from '../paint/paintOps.ts'
import type { SymbolSpec } from '../paint/paintSymbols.ts'
import { dot, extrude, MESHES, type Mesh, normal, type P2, revolve, unit, type V3 } from './mesh.ts'

export const DEFAULT_AZ = -32 * Math.PI / 180
export const DEFAULT_EL = 25 * Math.PI / 180
export const DEFAULT_COLOR = '#5b8fd9'

export interface SolidTag {
  name: string
  az: number
  el: number
  color: string
  box: number
  material?: string
  shadow?: boolean
  // Drawn edges on flat-sided solids (default yes).
  edges?: boolean
  // 'extrude' / 'revolve': the shape it was made from, in the unit box.
  loops?: P2[][]
  depth?: number
}

// ambient + diffuse·cos + specular·cos^shine; `glass` is the group opacity.
interface Material { label: string, amb: number, dif: number, spec: number, shine: number, opacity: number, tint: number }
export const MATERIALS: Record<string, Material> = {
  plastic: { label: 'Plastic', amb: 0.46, dif: 0.58, spec: 0.42, shine: 18, opacity: 1, tint: 0 },
  matte: { label: 'Matte', amb: 0.52, dif: 0.52, spec: 0, shine: 1, opacity: 1, tint: 0 },
  metal: { label: 'Metal', amb: 0.44, dif: 0.6, spec: 0.8, shine: 9, opacity: 1, tint: 0.16 },
  ceramic: { label: 'Ceramic', amb: 0.62, dif: 0.44, spec: 0.5, shine: 40, opacity: 1, tint: 0.2 },
  glass: { label: 'Glass', amb: 0.6, dif: 0.5, spec: 0.95, shine: 14, opacity: 0.52, tint: 0.25 },
}
export const SOLID_COLORS: [string, string][] = [['Blue', '#5b8fd9'], ['Red', '#d9534f'], ['Green', '#4caf6a'], ['Orange', '#ee9a3a'], ['Yellow', '#e6c229'],
  ['Purple', '#8e6bc9'], ['Grey', '#9aa0a8'], ['Gold', '#d4a73a'], ['Copper', '#c77b4a'], ['Glass', '#a8d4ee'], ['White', '#eeeeee'], ['Black', '#3a3a3a']]

const LIGHT = unit([-0.45, 0.65, 0.62])
const HALFWAY = unit([LIGHT[0], LIGHT[1], LIGHT[2] + 1])

// World → view: spin about the vertical, then tilt.
export function rotate([x, y, z]: V3, az: number, el: number): V3 {
  const [ca, sa, ce, se] = [Math.cos(az), Math.sin(az), Math.cos(el), Math.sin(el)]
  const zr = -x * sa + z * ca
  return [x * ca + z * sa, y * ce - zr * se, y * se + zr * ce]
}

const rgb = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
function shade(color: string, k: number, white: number): string {
  return '#' + rgb(/^#[0-9a-f]{6}$/i.test(color) ? color : DEFAULT_COLOR).map(c => {
    const v = c * Math.min(1, k)
    const w = Math.min(1, white + Math.max(0, k - 1) * 0.6)
    return Math.max(0, Math.min(255, Math.round(v + (255 - v) * w))).toString(16).padStart(2, '0')
  }).join('')
}

const cache = new Map<string, Mesh>()
export function meshOf(t: SolidTag): Mesh | null {
  if (t.name === 'extrude' && t.loops) return extrude(t.loops, t.depth ?? 0.4)
  if (t.name === 'revolve' && t.loops) return revolve(t.loops[0], 56)
  if (!cache.has(t.name)) { const m = MESHES[t.name]; if (!m) return null; cache.set(t.name, m[1]()) }
  return cache.get(t.name)!
}

const r2 = (v: number) => Math.round(v * 100) / 100

// The solid's shapes in a box × box square, its centre in the middle.
export function solidSpecs(t: SolidTag): SymbolSpec[] {
  const mesh = meshOf(t)
  if (!mesh) return []
  const mat = MATERIALS[t.material ?? 'plastic'] ?? MATERIALS.plastic
  const radius = Math.max(...mesh.v.map(p => Math.hypot(...p))) || 0.5
  const s = t.box / (2 * radius)
  const c = t.box / 2
  const out: SymbolSpec[] = []
  if (t.shadow) {
    // The floor under the solid, darkest in the middle.
    const low = Math.min(...mesh.v.map(p => p[1]))
    const rf = Math.max(...mesh.v.map(p => Math.hypot(p[0], p[2]))) * 1.12
    const ry = Math.max(0.1, Math.abs(Math.sin(t.el)))
    const y = -low * Math.cos(t.el)
    out.push({ shape: 'ellipse', x: r2(c - rf * s + 0.04 * t.box), y: r2(c + (y - rf * ry) * s), w: r2(2 * rf * s), h: r2(2 * rf * ry * s), stroke: 'none',
      fill: { kind: 'radial', c1: '#70101820', c2: '#00101820' } } as unknown as SymbolSpec)
  }
  const lineW = Math.max(0.5, Math.min(1.6, t.box / 130))
  if (t.name === 'sphere') {
    // Seen the same from everywhere: a smooth lit disc, and on all but matte
    // the lamp's reflection over it.
    const [dark, light, shine] = ({ metal: [0.36, 0.3, 1], matte: [0.62, 0.3, 0], ceramic: [0.74, 0.5, 0.8], glass: [0.7, 0.6, 0.95] } as Record<string, number[]>)[t.material ?? ''] ?? [0.54, 0.22, 0.8]
    out.push({ shape: 'circle', x: 0, y: 0, w: t.box, h: t.box, stroke: shade(t.color, 0.42, 0), width: r2(lineW * 0.8), fill: { kind: 'sun', c1: shade(t.color, dark, 0), c2: shade(t.color, 1, light) } } as unknown as SymbolSpec)
    for (let i = 0, n = 8; shine && i < n; i++) {
      const k = 1 - i / n
      const [w, h] = [t.box * 0.42 * k, t.box * 0.34 * k]
      out.push({ shape: 'ellipse', x: r2(t.box * 0.35 - w / 2), y: r2(t.box * 0.28 - h / 2), w: r2(w), h: r2(h), stroke: 'none', fill: '#' + Math.round(shine * 46).toString(16).padStart(2, '0') + 'ffffff' } as unknown as SymbolSpec)
    }
    return out
  }
  const view = mesh.v.map(p => rotate(p, t.az, t.el))
  const drawn: [number, number, SymbolSpec][] = []
  for (const f of mesh.f) {
    const pts = f.loops[0].map(i => view[i])
    let n = normal(pts)
    if (n[2] <= 1e-6) {
      if (!f.both) continue
      n = [-n[0], -n[1], -n[2]]
    }
    const lam = Math.max(0, dot(n, LIGHT))
    // Polished metal mirrors the room: bright and dark bands round a curve.
    const k = mat.amb + mat.dif * lam + (t.material === 'metal' && mesh.smooth ? 0.24 * Math.cos(n[0] * 7 + 0.6) : 0)
    const spec = mat.spec * Math.pow(Math.max(0, dot(n, HALFWAY)), mat.shine) * (mesh.smooth ? 0.85 : 0.35)
    const base = f.tint ?? t.color
    const fill = shade(base, k, Math.min(0.9, spec + mat.tint * lam * 0.6))
    const seamless = mesh.smooth || t.edges === false
    const stroke = seamless ? fill : shade(base, f.both ? k * 0.72 : 0.42, 0)
    const at = (i: number): P2 => [r2(c + view[i][0] * s), r2(c - view[i][1] * s)]
    const depth = pts.reduce((a, p) => a + p[2], 0) / pts.length
    const common = { fill, stroke, width: seamless ? 1.2 : f.both ? r2(lineW * 0.5) : r2(lineW) }
    const spec2 = f.loops.length === 1
      ? { shape: 'polygon', points: f.loops[0].map(at), ...common }
      : { shape: 'path', cmds: f.loops.flatMap(l => [...l, l[0]].map((i, q): Cmd => [q ? 'L' : 'M', ...at(i)])), ...common }
    drawn.push([f.top ?? 0, depth, spec2 as unknown as SymbolSpec])
  }
  // A cap closes only its own part: ranked over walls in single extrusions.
  const single = t.name === 'extrude' || mesh.f.filter(f => f.top).length === 2
  drawn.sort((a, b) => (single ? a[0] - b[0] : 0) || a[1] - b[1])
  out.push(...drawn.map(d => d[2]))
  return out
}

const itemsOf = (specs: SymbolSpec[]): Item[] => specs.map(specToItem).filter((x): x is Item => x !== null)

// A tagged group whose box centre is at `at` (group-local = scene).
export function groupFrom(specs: SymbolSpec[], box: number, at: Pt): GroupItem {
  const g = makeGroup(itemsOf(specs))
  g.children.forEach((it, z) => { it.z = z; it.pos = { x: it.pos.x + at.x - box / 2, y: it.pos.y + at.y - box / 2 } })
  centerOrigin(g)
  return g
}

// Draw `g` again from new specs, the box centre staying where it is on the
// page (the outline's own centre moves as the thing turns), and the group
// keeping its position, turn, size and stacking.
export function redraw(g: GroupItem, oldSpecs: SymbolSpec[], oldBox: number, specs: SymbolSpec[], box: number): void {
  const was = groupFrom(oldSpecs, oldBox, { x: 0, y: 0 })
  const off = rectCenter(boundingRect(was))
  const now = rectCenter(boundingRect(g))
  const local = { x: now.x - off.x, y: now.y - off.y }
  const scenePt = mapPt(itemToParent(g), local)
  g.children = groupFrom(specs, box, local).children
  centerOrigin(g)
  const moved = mapPt(itemToParent(g), local)
  g.pos = { x: g.pos.x + scenePt.x - moved.x, y: g.pos.y + scenePt.y - moved.y }
}

export const solidOf = (it: Item | null | undefined): SolidTag | null =>
  it?.type === 'group' && it.solid ? it.solid as SolidTag : null

export function placeSolid(s: Scene, tag: Partial<SolidTag> & { name: string }, at: Pt): GroupItem | null {
  const t: SolidTag = { az: DEFAULT_AZ, el: DEFAULT_EL, color: DEFAULT_COLOR, box: Math.min(s.width, s.height) * 0.26, ...tag }
  const specs = solidSpecs(t)
  if (!specs.length) return null
  const g = groupFrom(specs, t.box, at)
  g.solid = t
  g.opacity = (MATERIALS[t.material ?? 'plastic'] ?? MATERIALS.plastic).opacity
  g.symbol = `solids:${t.name}`
  s.items.push(g)
  return g
}

export function changeSolid(g: GroupItem, change: Partial<SolidTag>): void {
  const old = solidOf(g)
  if (!old) return
  const t = { ...old, ...change }
  redraw(g, solidSpecs(old), old.box, solidSpecs(t), t.box)
  if (change.material) g.opacity = MATERIALS[change.material].opacity
  g.solid = t
}

// The flat shape's outline in scene coordinates, as loops.
export function loopsInUnitBox(polys: Pt[][]): { loops: P2[][], size: number, center: Pt } | null {
  const clean = polys.map(p => p.filter((q, i) => { const r = p[(i + p.length - 1) % p.length]; return p.length < 2 || Math.hypot(q.x - r.x, q.y - r.y) > 1e-6 })).filter(p => p.length >= 3)
  if (!clean.length) return null
  const all = clean.flat()
  const [x0, x1, y0, y1] = [Math.min(...all.map(p => p.x)), Math.max(...all.map(p => p.x)), Math.min(...all.map(p => p.y)), Math.max(...all.map(p => p.y))]
  const size = Math.max(x1 - x0, y1 - y0)
  if (size < 1) return null
  const center = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 }
  const area = (p: Pt[]) => Math.abs(p.reduce((a, q, i) => a + q.x * p[(i + 1) % p.length].y - p[(i + 1) % p.length].x * q.y, 0))
  clean.sort((a, b) => area(b) - area(a))
  return { size, center, loops: clean.map(p => p.map((q): P2 => [+((q.x - center.x) / size).toFixed(4), +(-(q.y - center.y) / size).toFixed(4)])) }
}

// Extrude: the outline with a depth (a share of its size).
export function extrudeTag(polys: Pt[][], depth: number, color: string): { tag: Partial<SolidTag> & { name: string }, center: Pt } | null {
  const u = loopsInUnitBox(polys)
  if (!u) return null
  const mesh = extrude(u.loops, depth)
  const radius = Math.max(...mesh.v.map(p => Math.hypot(...p)))
  return { center: u.center, tag: { name: 'extrude', loops: u.loops, depth, color, box: u.size * 2 * radius } }
}

// Revolve: the outline's left edge is the axis; the widest reach at each
// height is the profile.
export function revolveTag(polys: Pt[][], color: string): { tag: Partial<SolidTag> & { name: string }, center: Pt } | null {
  const u = loopsInUnitBox(polys)
  if (!u) return null
  const p = u.loops[0]
  const x0 = Math.min(...p.map(q => q[0]))
  const [y0, y1] = [Math.min(...p.map(q => q[1])), Math.max(...p.map(q => q[1]))]
  const N = 40
  const prof: P2[] = []
  for (let k = 0; k <= N; k++) {
    const y = y0 + (y1 - y0) * Math.max(1e-4, Math.min(1 - 1e-4, k / N))
    let reach = 0
    p.forEach((a, i) => {
      const b = p[(i + 1) % p.length]
      if ((a[1] - y) * (b[1] - y) <= 0 && a[1] !== b[1]) reach = Math.max(reach, a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) - x0)
    })
    prof.push([+reach.toFixed(4), +y.toFixed(4)])
  }
  const radius = Math.max(...prof.map(q => Math.hypot(...q)))
  return { center: { x: u.center.x + (x0 * u.size), y: u.center.y }, tag: { name: 'revolve', loops: [prof], color, box: u.size * 2 * radius } }
}
