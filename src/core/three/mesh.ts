// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// The 3D solids' meshes (after khervepaint/solids.py): vertices with x to
// the right, y up and z towards the viewer at az = el = 0, faces wound
// counter-clockwise seen from outside. `extrude` gives any flat outline
// (holes allowed) a thickness, `revolve` turns a half-profile about the
// vertical axis, `sweep` runs a round section along a curve.
export type V3 = [number, number, number]
export type P2 = [number, number]
export interface Face {
  // Outer loop first, then holes (a cap of an extruded outline).
  loops: number[][]
  // 1: a cap, drawn after the walls it closes.
  top?: number
  // Its own colour, over the solid's.
  tint?: string
  // Seen from both sides (a surface plot).
  both?: boolean
}
export interface Mesh { v: V3[], f: Face[], smooth: boolean }

export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const unit = (a: V3): V3 => { const n = Math.hypot(...a) || 1; return [a[0] / n, a[1] / n, a[2] / n] }

// Newell's normal: right for any planar polygon.
export function normal(p: V3[]): V3 {
  const n: V3 = [0, 0, 0]
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length]
    n[0] += (a[1] - b[1]) * (a[2] + b[2])
    n[1] += (a[2] - b[2]) * (a[0] + b[0])
    n[2] += (a[0] - b[0]) * (a[1] + b[1])
  })
  return unit(n)
}

const face = (...l: number[]): Face => ({ loops: [l] })
const TAU = 2 * Math.PI

export function box(sx = 1, sy = 1, sz = 1, at: V3 = [0, 0, 0], tint?: string): Mesh {
  const [x, y, z] = [sx / 2, sy / 2, sz / 2]
  const v: V3[] = [[-x, -y, -z], [x, -y, -z], [x, y, -z], [-x, y, -z], [-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]]
  const f = [[4, 5, 6, 7], [1, 0, 3, 2], [0, 4, 7, 3], [5, 1, 2, 6], [7, 6, 2, 3], [0, 1, 5, 4]]
  return { v: v.map(p => [p[0] + at[0], p[1] + at[1], p[2] + at[2]]), f: f.map(l => ({ ...face(...l), tint })), smooth: false }
}

export function join(...parts: Mesh[]): Mesh {
  const out: Mesh = { v: [], f: [], smooth: parts.some(p => p.smooth) }
  for (const p of parts) {
    const n = out.v.length
    out.v.push(...p.v)
    out.f.push(...p.f.map(q => ({ ...q, loops: q.loops.map(l => l.map(i => i + n)) })))
  }
  return out
}

// A half-profile [r, y][] from the bottom up, turned about the y axis. An
// end off the axis is closed with a flat cap.
export function revolve(prof: P2[], n = 64, rot = 0, smooth = true, tints?: (string | undefined)[]): Mesh {
  const v: V3[] = []
  const f: Face[] = []
  const rings = prof.map(([r, y]) => {
    if (Math.abs(r) < 1e-9) { v.push([0, y, 0]); return [v.length - 1] }
    return Array.from({ length: n }, (_, i) => {
      const a = rot + TAU * i / n
      v.push([r * Math.cos(a), y, -r * Math.sin(a)])
      return v.length - 1
    })
  })
  for (let k = 0; k + 1 < rings.length; k++) {
    const [a, b] = [rings[k], rings[k + 1]]
    if (a.length === 1 && b.length === 1) continue
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      const l = a.length === 1 ? [a[0], b[j], b[i]] : b.length === 1 ? [a[i], a[j], b[0]] : [a[i], a[j], b[j], b[i]]
      f.push({ loops: [l], tint: tints?.[k] })
    }
  }
  if (rings[0].length > 1) f.push({ loops: [[...rings[0]].reverse()], tint: tints?.[0] })
  const last = rings[rings.length - 1]
  if (last.length > 1) f.push({ loops: [last], tint: tints?.[rings.length - 2] })
  return { v, f, smooth }
}

const prism = (n: number, r0: number, r1: number, h: number, smooth = false, rot = 0) => revolve([[r0, -h / 2], [r1, h / 2]], n, rot, smooth)
const arc = (r: number, a0: number, a1: number, n = 24, cr = 0, cy = 0): P2[] => Array.from({ length: n + 1 }, (_, i) => {
  const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180
  return [Math.max(0, cr + r * Math.cos(a)), cy + r * Math.sin(a)]
})

// A round section of radius r along `path`; closed joins its ends.
export function sweep(path: V3[], r: number, m = 12, closed = false): Mesh {
  const v: V3[] = []
  const f: Face[] = []
  const n = path.length
  let up: V3 = [0.13, 0.98, 0.15]
  path.forEach((p, i) => {
    const t = unit(sub(path[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], path[closed ? (i - 1 + n) % n : Math.max(0, i - 1)]))
    if (closed) up = [0, 1, 0]
    const s = unit(cross(t, up))
    up = unit(cross(s, t))
    for (let k = 0; k < m; k++) {
      const a = TAU * k / m
      v.push([0, 1, 2].map(q => p[q] + r * (Math.cos(a) * s[q] + Math.sin(a) * up[q])) as V3)
    }
  })
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    for (let k = 0; k < m; k++) {
      const [a, b, c] = [i * m, ((i + 1) % n) * m, (k + 1) % m]
      f.push(face(b + k, b + c, a + c, a + k))
    }
  }
  if (!closed) {
    f.push(face(...Array.from({ length: m }, (_, k) => k)), face(...Array.from({ length: m }, (_, k) => n * m - 1 - k)))
  }
  return { v, f, smooth: true }
}

const area = (p: P2[]) => p.reduce((s, [x, y], i) => { const [u, w] = p[(i + 1) % p.length]; return s + x * w - u * y }, 0) / 2

// A flat outline (loops[0]) with holes, given a depth along z.
export function extrude(loops: P2[][], depth: number, smooth = false): Mesh {
  const d = depth / 2
  const v: V3[] = []
  const f: Face[] = []
  const front: number[][] = []
  const back: number[][] = []
  loops.forEach((raw, k) => {
    // The outer loop counter-clockwise, holes clockwise.
    const p = (area(raw) > 0) === (k === 0) ? raw : [...raw].reverse()
    const o = v.length
    const n = p.length
    p.forEach(([x, y]) => v.push([x, y, d]))
    p.forEach(([x, y]) => v.push([x, y, -d]))
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; f.push(face(o + j, o + i, o + n + i, o + n + j)) }
    front.push(p.map((_, i) => o + i))
    back.push(p.map((_, i) => o + n + i).reverse())
  })
  f.push({ loops: front, top: 1 }, { loops: back, top: 1 })
  return { v, f, smooth }
}

// A polyhedron fitted to the unit box, every face turned outwards.
function poly(verts: V3[], faces: number[][]): Mesh {
  const span = Math.max(...verts.flat().map(Math.abs)) * 2
  const v = verts.map(p => p.map(c => c / span) as V3)
  return { v, smooth: false, f: faces.map(l => {
    const m = [0, 1, 2].map(k => l.reduce((s, i) => s + v[i][k], 0)) as V3
    return face(...(dot(normal(l.map(i => v[i])), m) >= 0 ? l : [...l].reverse()))
  }) }
}
const T = (1 + Math.sqrt(5)) / 2
const icosa = () => poly([[-1, T, 0], [1, T, 0], [-1, -T, 0], [1, -T, 0], [0, -1, T], [0, 1, T], [0, -1, -T], [0, 1, -T], [T, 0, -1], [T, 0, 1], [-T, 0, -1], [-T, 0, 1]],
  [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]])
function dodeca(): Mesh {
  const ico = icosa()
  const tri = ico.f.map(q => q.loops[0])
  const c = tri.map(l => [0, 1, 2].map(k => l.reduce((s, i) => s + ico.v[i][k], 0) / 3) as V3)
  return poly(c, ico.v.map((p, vi) => {
    const ring = tri.map((l, i) => (l.includes(vi) ? i : -1)).filter(i => i >= 0)
    const ref = unit(sub(c[ring[0]], p))
    const side = cross(unit(p), ref)
    const ang = (i: number) => Math.atan2(dot(sub(c[i], p), side), dot(sub(c[i], p), ref))
    return ring.sort((a, b) => ang(a) - ang(b))
  }))
}

const ngon = (n: number, r: number, rot = 0): P2[] => Array.from({ length: n }, (_, i) => [r * Math.cos(rot + TAU * i / n), r * Math.sin(rot + TAU * i / n)])
function gear(teeth = 14): Mesh {
  const p: P2[] = []
  for (let i = 0; i < teeth; i++) {
    for (const [t, r] of [[-0.3, 0.4], [-0.17, 0.5], [0.17, 0.5], [0.3, 0.4]]) { const a = TAU * (i + t) / teeth; p.push([r * Math.cos(a), r * Math.sin(a)]) }
  }
  return extrude([p, ngon(28, 0.14)], 0.2)
}
function stairs(n = 5): Mesh {
  const p: P2[] = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5]]
  for (let i = n - 1; i > 0; i--) p.push([i / n - 0.5, (i + 1) / n - 0.5], [i / n - 0.5, i / n - 0.5])
  p.push([-0.5, 1 / n - 0.5])
  return extrude([p], 0.7)
}
// z = f(x, y) over a square, coloured by height.
function surface(fn: (x: number, y: number) => number, n = 26): Mesh {
  const v: V3[] = []
  const f: Face[] = []
  const map = ['#3b4cc0', '#4f9bd9', '#59c3a6', '#c9d64f', '#f2a83b', '#d6432f']
  const at = (t: number) => {
    const x = Math.max(0, Math.min(0.9999, t)) * (map.length - 1)
    const [a, b] = [map[Math.floor(x)], map[Math.floor(x) + 1]]
    return '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - x % 1) + parseInt(b.slice(i, i + 2), 16) * (x % 1)).toString(16).padStart(2, '0')).join('')
  }
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const [x, y] = [i / n - 0.5, j / n - 0.5]; v.push([x, fn(x, y) - 0.22, y]) }
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const l = [i * (n + 1) + j, i * (n + 1) + j + 1, (i + 1) * (n + 1) + j + 1, (i + 1) * (n + 1) + j]
      f.push({ loops: [l], both: true, tint: at((l.reduce((s, k) => s + v[k][1], 0) / 4 + 0.22) / 0.55) })
    }
  }
  return { v, f, smooth: false }
}
const helix = (turns: number, R: number, h: number, per = 26): V3[] => Array.from({ length: turns * per + 1 }, (_, i) => {
  const a = TAU * i / per
  return [R * Math.cos(a), h * (i / (turns * per) - 0.5), -R * Math.sin(a)]
})
const ring = (R: number, n = 60): V3[] => Array.from({ length: n }, (_, i) => [R * Math.cos(TAU * i / n), 0, -R * Math.sin(TAU * i / n)])
const layers = (n: number, cols: string[], h = 0.5) => join(...Array.from({ length: n }, (_, i) => box(1, h / n, 0.8, [0, h * ((i + 0.5) / n - 0.5), 0], cols[i % cols.length])))
const wheel = (p: P2[]): Mesh => revolve(p)
const rounded = (w: number, h: number, r: number): P2[] => {
  const q = (cx: number, cy: number, a0: number): P2[] => Array.from({ length: 7 }, (_, i) => { const a = (a0 + 15 * i) * Math.PI / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)] })
  return [...q(w / 2 - r, h / 2 - r, 0), ...q(r - w / 2, h / 2 - r, 90), ...q(r - w / 2, r - h / 2, 180), ...q(w / 2 - r, r - h / 2, 270)]
}

export const MESHES: Record<string, [string, () => Mesh]> = {
  cube: ['Cube', () => box()],
  cuboid: ['Box', () => box(1, 0.55, 0.7)],
  plate: ['Plate / slab', () => box(1, 0.12, 0.7)],
  rounded_plate: ['Rounded plate', () => { const m = extrude([rounded(1, 0.72, 0.14)], 0.14); return { ...m, v: m.v.map(([x, y, z]) => [x, z, -y] as V3) } }],
  open_box: ['Open box', () => { const m = extrude([[[-0.5, -0.4], [0.5, -0.4], [0.5, 0.4], [-0.5, 0.4]], [[-0.42, -0.32], [0.42, -0.32], [0.42, 0.32], [-0.42, 0.32]]], 0.5); return join({ ...m, v: m.v.map(([x, y, z]) => [x, z, -y] as V3) }, box(0.84, 0.03, 0.64, [0, -0.23, 0])) }],
  wedge: ['Wedge', () => extrude([[[-0.5, -0.3], [0.5, -0.3], [0.5, 0.3]]], 0.7)],
  stairs: ['Stairs', () => stairs()],
  l_bracket: ['L bracket', () => extrude([[[-0.5, -0.5], [0.5, -0.5], [0.5, -0.32], [-0.32, -0.32], [-0.32, 0.5], [-0.5, 0.5]]], 0.6)],
  cylinder: ['Cylinder', () => prism(72, 0.35, 0.35, 1, true)],
  disc: ['Disc / wafer', () => prism(64, 0.5, 0.5, 0.1, true)],
  tube: ['Tube / pipe', () => { const p = wheel([[0.38, -0.5], [0.38, 0.5]]); return join({ ...p, f: p.f.slice(0, 64) }, ringCap(0.38, 0.27, 0.5), inner(0.27, 0.5), ringCap(0.38, 0.27, -0.5)) }],
  cone: ['Cone', () => prism(72, 0.45, 0, 1, true)],
  frustum: ['Truncated cone', () => prism(72, 0.45, 0.25, 0.8, true)],
  sphere: ['Sphere', () => wheel(arc(0.5, -90, 90, 32))],
  hemisphere: ['Hemisphere', () => wheel(arc(0.5, 0, 90, 20))],
  ellipsoid: ['Ellipsoid', () => wheel(arc(1, -90, 90, 36).map(([r, y]) => [r * 0.5, y * 0.32]))],
  capsule: ['Capsule', () => wheel([...arc(0.25, -90, 0, 9, 0, -0.25), ...arc(0.25, 0, 90, 9, 0, 0.25)])],
  torus: ['Ring (torus)', () => sweep(ring(0.35, 60), 0.14, 26, true)],
  oring: ['O-ring', () => sweep(ring(0.44), 0.05, 12, true)],
  bowl: ['Bowl', () => wheel([...arc(0.5, -90, 0, 14), ...arc(0.44, 0, -90, 14)])],
  half_cylinder: ['Half cylinder', () => extrude([Array.from({ length: 25 }, (_, i): P2 => [0.45 * Math.cos(Math.PI * i / 24), 0.45 * Math.sin(Math.PI * i / 24) - 0.2])], 0.9, true)],
  pyramid: ['Pyramid', () => prism(4, 0.62, 0, 0.9, false, Math.PI / 4)],
  tri_prism: ['Triangular prism', () => extrude([ngon(3, 0.5, Math.PI / 2)], 0.9)],
  hex_prism: ['Hexagonal prism', () => prism(6, 0.5, 0.5, 0.9)],
  star_prism: ['Star prism', () => extrude([Array.from({ length: 10 }, (_, i): P2 => { const r = i % 2 ? 0.22 : 0.52; const a = Math.PI / 2 + Math.PI * i / 5; return [r * Math.cos(a), r * Math.sin(a)] })], 0.25)],
  tetrahedron: ['Tetrahedron', () => prism(3, 0.55, 0, 0.78, false, -2.7)],
  octahedron: ['Octahedron', () => poly([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], [[0, 2, 4], [2, 1, 4], [1, 3, 4], [3, 0, 4], [2, 0, 5], [1, 2, 5], [3, 1, 5], [0, 3, 5]])],
  dodecahedron: ['Dodecahedron', dodeca],
  icosahedron: ['Icosahedron', icosa],
  layer_stack: ['Layer stack', () => layers(4, ['#8d99a8', '#4a86cf', '#e8b53a', '#58b07a'])],
  superlattice: ['Superlattice', () => layers(10, ['#4a86cf', '#e8963a'], 0.7)],
  cantilever: ['Cantilever beam', () => join(box(0.3, 0.34, 0.6, [-0.36, -0.08, 0], '#8d99a8'), box(0.85, 0.05, 0.3, [0.215, 0.065, 0]))],
  trench: ['Etched trenches', () => extrude([[[-0.5, -0.25], [0.5, -0.25], [0.5, 0.15], [0.34, 0.15], [0.34, -0.08], [0.18, -0.08], [0.18, 0.15], [0.02, 0.15], [0.02, -0.08], [-0.14, -0.08], [-0.14, 0.15], [-0.3, 0.15], [-0.3, -0.08], [-0.4, -0.08], [-0.4, 0.15], [-0.5, 0.15]]], 0.8)],
  pillars: ['Pillar array', () => join(box(1, 0.1, 1, [0, -0.3, 0], '#8d99a8'), ...[-0.33, 0, 0.33].flatMap(x => [-0.33, 0, 0.33].map(z => { const p = prism(20, 0.09, 0.09, 0.42, true); return { ...p, v: p.v.map(q => [q[0] + x, q[1] - 0.04, q[2] + z] as V3) } })))],
  gaussian: ['Surface plot: peak', () => surface((x, y) => 0.55 * Math.exp(-(x * x + y * y) / 0.035))],
  ripple: ['Surface plot: ripple', () => surface((x, y) => { const r = Math.hypot(x, y) * 26; return 0.12 + 0.43 * (r < 1e-6 ? 1 : Math.sin(r) / r) }, 34)],
  saddle: ['Surface plot: saddle', () => surface((x, y) => 0.27 + 1.05 * (x * x - y * y))],
  gear: ['Gear', () => gear()],
  nut: ['Hexagon nut', () => extrude([ngon(6, 0.5), ngon(32, 0.26)], 0.36)],
  bolt: ['Bolt', () => join((() => { const h = prism(6, 0.3, 0.3, 0.2); return { ...h, v: h.v.map(q => [q[0], q[1] + 0.4, q[2]] as V3) } })(), wheel([[0.12, -0.5], ...Array.from({ length: 13 }, (_, i): P2[] => [[0.145, -0.46 + i * 0.058], [0.118, -0.431 + i * 0.058]]).flat(), [0.14, 0.3]]))],
  washer: ['Washer', () => extrude([ngon(48, 0.5), ngon(40, 0.25)], 0.08)],
  spring: ['Spring', () => sweep(helix(6, 0.28, 0.95), 0.045, 9)],
  coil: ['Coil (solenoid)', () => sweep(helix(11, 0.3, 0.95), 0.04, 8)],
  flask_3d: ['Vessel', () => wheel([[0, -0.5], ...arc(0.3, -90, 62, 18, 0, -0.2), [0.12, 0.12], [0.12, 0.44], [0.16, 0.5]])],
  arrow_3d: ['3D arrow', () => extrude([[[-0.5, -0.12], [0.1, -0.12], [0.1, -0.3], [0.5, 0], [0.1, 0.3], [0.1, 0.12], [-0.5, 0.12]]], 0.2)],
  round_arrow: ['Round arrow', () => wheel([[0.09, -0.5], [0.09, 0.12], [0.22, 0.12], [0, 0.5]])],
  axes_3d: ['3D axes', () => join(...([[0, '#d2504a'], [1, '#4fa66a'], [2, '#4a86cf']] as [number, string][]).map(([k, c]) => { const p = revolve([[0.02, 0], [0.02, 0.78], [0.055, 0.78], [0, 0.95]], 16, 0, true, [c, c, c]); return { ...p, v: p.v.map(([x, y, z]) => (k === 0 ? [y - 0.35, -x - 0.35, z - 0.35] : k === 1 ? [x - 0.35, y - 0.35, z - 0.35] : [x - 0.35, -z - 0.35, y - 0.35]) as V3) } }), { ...wheel(arc(0.05, -90, 90, 10)), v: wheel(arc(0.05, -90, 90, 10)).v.map(q => [q[0] - 0.35, q[1] - 0.35, q[2] - 0.35] as V3) })],
}
function ringCap(ro: number, ri: number, y: number): Mesh {
  const n = 64
  const c = (r: number): V3[] => Array.from({ length: n }, (_, i) => [r * Math.cos(TAU * i / n), y, -r * Math.sin(TAU * i / n)])
  const o = Array.from({ length: n }, (_, i) => i)
  const l = [o, o.map(i => i + n).reverse()]
  return { v: [...c(ro), ...c(ri)], f: [{ loops: y > 0 ? l : [[...o].reverse(), o.map(i => i + n)], top: 1 }], smooth: true }
}
function inner(r: number, h: number): Mesh {
  const m = prism(64, r, r, 2 * h, true)
  return { ...m, f: m.f.slice(0, 64).map(q => ({ loops: q.loops.map(l => [...l].reverse()) })) }
}

export const SOLID_CATEGORIES: [string, string[]][] = [
  ['Boxes & plates', ['cube', 'cuboid', 'plate', 'rounded_plate', 'open_box', 'wedge', 'stairs', 'l_bracket']],
  ['Round solids', ['sphere', 'hemisphere', 'ellipsoid', 'capsule', 'cylinder', 'disc', 'tube', 'cone', 'frustum', 'torus', 'oring', 'bowl', 'half_cylinder', 'flask_3d']],
  ['Prisms & polyhedra', ['pyramid', 'tri_prism', 'hex_prism', 'star_prism', 'tetrahedron', 'octahedron', 'dodecahedron', 'icosahedron']],
  ['Films & microstructures', ['layer_stack', 'superlattice', 'trench', 'pillars', 'cantilever']],
  ['Machine parts', ['gear', 'nut', 'bolt', 'washer', 'spring', 'coil']],
  ['Plots & arrows', ['gaussian', 'ripple', 'saddle', 'axes_3d', 'arrow_3d', 'round_arrow']],
]
