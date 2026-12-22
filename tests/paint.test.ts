// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// The drawing engine (src/core/paint/, ported from KherveTeX-React), tested
// as kTeX tests it — against the Python engine's own output
// (tests/fixtures/paint): scenes save to the same SVG bytes, load back to
// the same items, have the same bounds; Qt's arcs, ellipses and rounded
// rects; the chemistry geometry. Then the engine on its own (round trips,
// grouping, shape specs).
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  addEllipse, addRoundedRect, arcMoveTo, arcPath, arcTo, brushFor, centerOrigin, contentRect, DIAMOND, HEXAGON,
  makeBox, makeLine, makeText, newScene, pen, polygonForKind, sceneBoundingRect, vectorItems,
  type Cmd, type Item, type Scene,
} from '../src/core/paint/paintModel.ts'
import {
  copyDicts, explodeItems, finishAngle, groupItems, placeChemRing, removeItems, spawn, specToItem,
  ungroupItems,
} from '../src/core/paint/paintOps.ts'
import { build as buildObject, fromKey } from '../src/app/insert.ts'
import { sceneToSvg } from '../src/core/paint/paintRender.ts'
import { itemFromDict, itemToDict, loadLegacyJson, loadSvg, saveSvg } from '../src/core/paint/paintSvg.ts'
import {
  ATOMS, bondPath, isAromatic, RING_SIDES, ringPolygon, wedgePolygon,
} from '../src/core/paint/paintChemistry.ts'

const fixture = (name: string): unknown =>
  JSON.parse(readFileSync(new URL(`./fixtures/paint/${name}`, import.meta.url), 'utf-8'))

// ================================================================ parity
interface SceneCase {
  items: Record<string, unknown>[]
  grid: [number, boolean, boolean, boolean]
  svg: string
  reloaded: Record<string, unknown>[]
  reloaded_svg: string
  content_rect: number[] | null
  bounds: (number[] | null)[]
}
interface DrawingGolden {
  scenes: Record<string, SceneCase>
  geometry: { polygons: Record<string, number[][]>; arcs: Record<string, Cmd[]>; paths: Record<string, Cmd[]> }
}
const drawing = fixture('drawing.json') as DrawingGolden

function close(actual: unknown, expected: unknown, path = '$'): void {
  if (typeof expected === 'number') {
    expect(typeof actual, path).toBe('number')
    const tol = 1e-9 * Math.max(1, Math.abs(expected))
    if (Math.abs((actual as number) - expected) > tol) expect(actual, path).toBe(expected)
    return
  }
  if (Array.isArray(expected)) {
    expect(Array.isArray(actual), path).toBe(true)
    expect((actual as unknown[]).length, path).toBe(expected.length)
    expected.forEach((e, i) => close((actual as unknown[])[i], e, `${path}[${i}]`))
    return
  }
  if (expected && typeof expected === 'object') {
    expect(Object.keys(actual as object), path).toEqual(Object.keys(expected))
    for (const [k, v] of Object.entries(expected)) close((actual as Record<string, unknown>)[k], v, `${path}.${k}`)
    return
  }
  expect(actual, path).toEqual(expected)
}

// Qt sizes a stroked polygon / path by its QPainterPathStroker outline,
// whose round joins and offset curves stick out a fraction of a pixel past
// the pen's half width; the port adds the half width. That moves a
// labelled polygon's label by < 0.2 px and a path's box by < 2.5 px.
const STROKER_SLACK: Record<string, number> = { polygon: 0.2, path: 2.5 }
const LOOSE_SVG: Record<string, number> = { labels: 0.2 }

// The same SVG text, numbers within `tol`.
function svgClose(a: string, b: string, tol: number): void {
  const num = /-?\d+(?:\.\d+)?(?:e[-+]\d+)?/g
  expect(a.replace(num, '#')).toBe(b.replace(num, '#'))
  const na = a.match(num) ?? []
  const nb = b.match(num) ?? []
  na.forEach((x, i) => expect(Math.abs(Number(x) - Number(nb[i]))).toBeLessThanOrEqual(tol))
}

function build(c: SceneCase): Scene {
  const s = newScene(900, 600)
  ;[s.gridMm, s.showGrid, s.snap, s.infinite] = c.grid
  for (const d of c.items) s.items.push(itemFromDict(structuredClone(d)))
  return s
}

describe('drawing SVG parity with KhervePaint', () => {
  for (const [name, c] of Object.entries(drawing.scenes)) {
    const loose = LOOSE_SVG[name.split(' ')[0]]
    it(`${name} saves the same SVG`, () => {
      if (loose) svgClose(saveSvg(build(c)), c.svg, loose)
      else expect(saveSvg(build(c)).replace(/ kp:turn="[^"]*"/g, '')).toBe(c.svg)
    })
    // kPaint keeps a resized shape as the shape it was, with its line width;
    // the Python app baked it into an outline.
    if (name.startsWith('transforms')) it(`${name} loads back to the same types`, () => {
      expect(vectorItems(loadSvg(saveSvg(build(c)))).map(i => i.type)).toEqual(c.items.map(i => i.type))
    })
    else it(`${name} loads back to the same items`, () => {
      const back = loadSvg(c.svg)
      close(vectorItems(back).map(itemToDict), c.reloaded)
      if (loose) svgClose(saveSvg(back), c.reloaded_svg, loose)
      else expect(saveSvg(back)).toBe(c.reloaded_svg)
    })
    it(`${name} has the same bounds`, () => {
      const s = build(c)
      vectorItems(s).forEach((it, i) => {
        const want = c.bounds[i]
        if (want === null) return
        const r = sceneBoundingRect(it)
        const slack = STROKER_SLACK[it.type]
        if (slack) [r.x, r.y, r.w, r.h].forEach((v, k) => expect(Math.abs(v - want[k])).toBeLessThanOrEqual(slack))
        else close([r.x, r.y, r.w, r.h], want)
      })
      if (c.content_rect) {
        const r = contentRect(s)
        const slack = Math.max(0, ...vectorItems(s).map(it => STROKER_SLACK[it.type] ?? 0))
        const want = c.content_rect
        if (slack) [r.x, r.y, r.w, r.h].forEach((v, k) => expect(Math.abs(v - want[k])).toBeLessThanOrEqual(slack))
        else close([r.x, r.y, r.w, r.h], want)
      }
    })
  }
})

describe('drawing geometry parity with Qt', () => {
  it('inscribes the parametric polygons as Qt does', () => {
    for (const [key, pts] of Object.entries(drawing.geometry.polygons)) {
      const [kind, ...rest] = key.split(' ')
      const r = JSON.parse(rest.join(' ').replace('(', '[').replace(')', ']')) as number[]
      close(polygonForKind(kind, { x: r[0], y: r[1], w: r[2], h: r[3] }), pts, key)
    }
  })
  it('draws half and quarter discs with Qt arcs', () => {
    for (const [key, cmds] of Object.entries(drawing.geometry.arcs)) {
      const m = /^(\w+) \(([^)]*)\) (True|False) (True|False)$/.exec(key)!
      const r = m[2].split(',').map(Number)
      close(arcPath(m[1], { x: r[0], y: r[1], w: r[2], h: r[3] }, m[3] === 'True', m[4] === 'True'), cmds, key)
    }
  })
  it('builds ellipses, rounded rects and arcs as QPainterPath does', () => {
    for (const [key, cmds] of Object.entries(drawing.geometry.paths)) {
      let got: Cmd[]
      const m = /^(\w+) (?:\(([^)]*)\))?\s*(.*)$/.exec(key)!
      if (m[1] === 'ellipse') {
        const r = m[2].split(',').map(Number)
        got = addEllipse([], { x: r[0], y: r[1], w: r[2], h: r[3] })
      } else if (m[1] === 'roundrect') {
        const r = m[2].split(',').map(Number)
        const rad = Math.min(Number(m[3]), r[2] / 2, r[3] / 2)
        got = addRoundedRect([], { x: r[0], y: r[1], w: r[2], h: r[3] }, rad, rad)
      } else {
        const [sa, sw] = key.split(' ').slice(1).map(Number)
        const rect = { x: 5, y: 5, w: 14, h: 14 }
        got = arcTo(arcMoveTo([], rect, sa), rect, sa, sw)
      }
      close(got, cmds, key)
    }
  })
})

// ================================================================ chemistry
interface ChemGolden {
  atoms: string[]
  ring_sides: Record<string, number>
  bonds: { kind: string; p1: [number, number]; p2: [number, number]; gap: number; cmds: unknown[] }[]
  wedges: { p1: [number, number]; p2: [number, number]; gap: number; poly: unknown[] }[]
  rings: { kind: string; center: [number, number]; r: number; poly: unknown[]; aromatic: boolean }[]
}
// The first difference between `actual` and `expected` as a path, or null:
// same keys in the same order, same strings, numbers to 1e-9 relative (V8
// and libm may differ in the last ulp of sin/cos/atan2/hypot).
function diff(actual: unknown, expected: unknown, path = '$'): string | null {
  if (typeof expected === 'number') {
    if (typeof actual !== 'number') return `${path}: ${JSON.stringify(actual)} is not the number ${expected}`
    const tol = 1e-9 * Math.max(1, Math.abs(expected), Math.abs(actual))
    return Math.abs(actual - expected) <= tol ? null : `${path}: ${actual} != ${expected}`
  }
  if (typeof expected === 'string' || typeof expected === 'boolean' || expected === null) {
    return actual === expected ? null : `${path}: ${JSON.stringify(actual)} != ${JSON.stringify(expected)}`
  }
  if (Array.isArray(expected)) {
    if (!Array.isArray(actual)) return `${path}: not an array`
    if (actual.length !== expected.length) return `${path}: length ${actual.length} != ${expected.length}`
    for (let i = 0; i < expected.length; i++) {
      const d = diff(actual[i], expected[i], `${path}[${i}]`)
      if (d) return d
    }
    return null
  }
  if (typeof expected === 'object') {
    if (actual === null || typeof actual !== 'object' || Array.isArray(actual)) return `${path}: not an object`
    const ka = Object.keys(actual)
    const ke = Object.keys(expected)
    if (ka.join(',') !== ke.join(',')) return `${path}: keys [${ka}] != [${ke}]`
    for (const k of ke) {
      const d = diff((actual as Record<string, unknown>)[k], (expected as Record<string, unknown>)[k], `${path}.${k}`)
      if (d) return d
    }
    return null
  }
  return `${path}: unexpected golden value ${JSON.stringify(expected)}`
}

describe('chemistry geometry', () => {
  const ch = fixture('chemistry.json') as ChemGolden
  const P = (p: [number, number]) => ({ x: p[0], y: p[1] })

  it('atoms and ring sides', () => {
    expect(ATOMS).toEqual(ch.atoms)
    expect(diff(RING_SIDES, ch.ring_sides)).toBeNull()
  })

  it('bonds', () => {
    for (const b of ch.bonds) {
      expect(diff(bondPath(b.kind, P(b.p1), P(b.p2), b.gap), b.cmds), `${b.kind} ${b.p1}->${b.p2}`).toBeNull()
    }
  })

  it('wedges', () => {
    for (const wdg of ch.wedges) expect(diff(wedgePolygon(P(wdg.p1), P(wdg.p2), wdg.gap), wdg.poly)).toBeNull()
  })

  it('rings', () => {
    for (const r of ch.rings) {
      expect(diff(ringPolygon(r.kind, P(r.center), r.r), r.poly)).toBeNull()
      expect(isAromatic(r.kind)).toBe(r.aromatic)
    }
  })
})

// ================================================================ the engine
// From kTeX's tests/drawing.test.ts (the engine tests, not the figure-file
// ones: kBook keeps a drawing as SVG text in its cell).
function populate(s: Scene): Item[] {
  const r = makeBox('roundrect', { x: 10, y: 20, w: 120, h: 60 }, pen(), brushFor('linear', '#ffffff', '#1a6dd8', 90))
  r.radius = 10
  const a = makeLine('arrow', 140, 50, 260, 50, pen('#d8000c', 3, 'dash'))
  a.head = 'double'
  const hex = { type: 'polygon' as const, pen: pen(), brush: null, kind: HEXAGON,
    points: polygonForKind(HEXAGON, { x: 280, y: 10, w: 90, h: 80 }), pos: { x: 0, y: 0 }, opacity: 1, rotation: 0, z: 0, scale: 1 }
  const dim = makeLine('dimension', 10, 120, 130, 120)
  const t = makeText('Label')
  t.pos = { x: 30, y: 150 }
  const items: Item[] = [r, a, hex, dim, t]
  for (const it of items) { centerOrigin(it); s.items.push(it) }
  const sym = buildObject(fromKey('flowchart:process')!, s, { x: 200, y: 200 }, 90)!
  sym.z = 1
  s.items.push(sym)
  items.push(sym)
  return items
}

describe('the drawing engine', () => {
  it('test_svg_round_trip_preserves_items', () => {
    const s = newScene(900, 600)
    populate(s)
    const before = vectorItems(s)
    const after = vectorItems(loadSvg(saveSvg(s)))
    expect(after.map(i => i.type)).toEqual(before.map(i => i.type))
    before.forEach((x, i) => {
      if (x.type === 'text' || x.type === 'group') return     // font-metric boxes
      const bx = sceneBoundingRect(x)
      const by = sceneBoundingRect(after[i])
      for (const [u, v] of [[bx.x, by.x], [bx.y, by.y], [bx.w, by.w], [bx.h, by.h]]) expect(Math.abs(u - v)).toBeLessThan(1.5)
    })
    const arrow = after[1] as { head: string; pen: { dash?: string } }
    expect(arrow.head).toBe('double')
    expect(arrow.pen.dash).toBe('dash')
    expect('gradient' in ((after[0] as { brush: object }).brush)).toBe(true)
    expect((after[4] as { text: string }).text).toBe('Label')
  })

  it('leaves a blank raster page out of the SVG and renders the content', () => {
    const s = newScene(900, 600)
    populate(s)
    const rect = contentRect(s)
    expect(rect.w).toBeGreaterThan(0)
    expect(saveSvg(s)).not.toContain('<image')
    expect(sceneToSvg(s, rect, 200, 100)).toMatch(/^<svg/)
  })

  it('test_empty_drawing_saves_nothing', () => {
    const r = contentRect(newScene())
    expect(r.w <= 0 || r.h <= 0).toBe(true)
  })

  it('keeps the page and grid settings through SVG', () => {
    const s = newScene(800, 500)
    Object.assign(s, { showGrid: true, snap: false, gridMm: 5, infinite: true })
    const back = loadSvg(saveSvg(s))
    expect([back.width, back.height, back.showGrid, back.snap, back.gridMm, back.infinite]).toEqual([800, 500, true, false, 5, true])
  })

  it('test_legacy_json_drawing_loads', () => {
    const legacy = { version: 1, items: [
      { type: 'rect', x: 10, y: 10, w: 50, h: 40, color: '#000000', width: 2 },
      { type: 'ellipse', x: 70, y: 10, w: 50, h: 40, color: '#1a6dd8', width: 2 },
      { type: 'line', x1: 0, y1: 0, x2: 30, y2: 30, color: '#000000', width: 2 },
      { type: 'text', x: 5, y: 60, text: 'hi', color: '#000000', font_size: 12 },
      { type: 'arrow', color: '#000000', width: 2, elements: [
        { t: 'M', x: 0, y: 100 }, { t: 'L', x: 80, y: 100 }, { t: 'M', x: 80, y: 100 }, { t: 'L', x: 72, y: 96 }] },
      { type: 'path', color: '#000000', width: 2, elements: [{ t: 'M', x: 0, y: 0 }, { t: 'L', x: 5, y: 8 }] },
    ] }
    const s = newScene(900, 600)
    loadLegacyJson(s, legacy)
    expect(vectorItems(s).map(i => i.type)).toEqual(['rect', 'ellipse', 'line', 'text', 'arrow', 'path'])
  })

  it('test_group_copy_paste_delete', () => {
    const s = newScene(900, 600)
    s.items.push(makeBox('rect', { x: 50, y: 50, w: 100, h: 100 }), makeBox('ellipse', { x: 200, y: 50, w: 100, h: 100 }))
    const g = groupItems(s, vectorItems(s))!
    expect(vectorItems(s).map(i => i.type)).toEqual(['group'])
    const copies = spawn(s, copyDicts([g]), 20)
    expect(vectorItems(s).length).toBe(2)
    removeItems(s, copies)
    expect(vectorItems(s).length).toBe(1)
    const freed = ungroupItems(s, [g])
    expect(freed.map(i => i.type)).toEqual(['rect', 'ellipse'])
    expect(sceneBoundingRect(freed[0]).x).toBe(49)
  })

  it('test_bucket_eraser_protractor', () => {
    const s = newScene(900, 600)
    const g = finishAngle(s, { x: 400, y: 300 }, { x: 500, y: 300 }, { x: 400, y: 200 }, pen())
    expect(g?.type).toBe('group')
    const label = (g as { children: Item[] }).children.find(c => c.type === 'text') as { text: string }
    expect(label.text).toBe('90.0°')
    placeChemRing(s, 'benzene', { x: 100, y: 100 }, pen(), null)
    expect(vectorItems(s)[1].type).toBe('group')
  })

  it('explodes a shape into its edges', () => {
    const s = newScene(900, 600)
    s.items.push({ type: 'polygon', pen: pen(), brush: null, kind: DIAMOND, points: polygonForKind(DIAMOND, { x: 0, y: 0, w: 40, h: 40 }),
      pos: { x: 0, y: 0 }, opacity: 1, rotation: 0, z: 0, scale: 1 })
    const segs = explodeItems(s, vectorItems(s))
    expect(segs.map(i => i.type)).toEqual(['line', 'line', 'line', 'line'])
  })

  it('builds items from shape specs', () => {
    expect(specToItem({ shape: 'rounded_rectangle', x: 1, y: 2, w: 3, h: 4, radius: 1 })?.type).toBe('roundrect')
    expect(specToItem({ shape: 'half-circle', x: 1, y: 2, w: 3, h: 4 })?.type).toBe('arc')
    expect(specToItem({ shape: 'unknown' })).toBeNull()
  })

  it('rejects text that is not SVG', () => {
    expect(() => loadSvg('not svg at all')).toThrow()
  })
})
