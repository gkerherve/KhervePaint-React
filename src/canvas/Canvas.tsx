// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// The page and everything done on it with the pointer: drawing, picking,
// moving (with guides that line things up), the handles, turning 3D
// objects, placing library objects, typing. The page scrolls and zooms by
// changing what the view looks at, so it stays sharp at any size.
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as RPointer } from 'react'
import {
  ARC_KINDS, ARROW, boundingRect, BUCKET, centerOrigin, CHEM_ATOM, CHEM_BOND_TOOLS, CHEM_CHAIN, CHEM_PLACE_TOOLS, CHEM_TOOLS, CIRCLE, color, DIMENSION, colorArgb,
  colorName, ERASER, gridSize, isLine, LINE, itemToParent, makeBox, makeLine, makePath, makePolygon, makeText, PENCIL, PICKER, POINTER, POLYGON_KINDS,
  PROTRACTOR, RECT, RECT_TOOLS, ROOM, ROUNDRECT, snap, TEXT, textBounds, TWO_POINT_TOOLS, vectorItems, withAlphaF, contentRect,
  type BoxItem, type Cmd, type GroupItem, type Item, type PathItem, type PenDict, type Pt, type Rect, type Scene, type TextItem,
} from '../core/paint/paintModel.ts'
import {
  applyRect, chemBond, chemConstrain, finishAngle, finishRoom, placeChemAtom, placeChemRing, removeItems, shapeRect,
} from '../core/paint/paintOps.ts'
import { cssFamily, dimensionLabel, itemPrims, primsToSvg, sceneToSvg } from '../core/paint/paintRender.ts'
import { labelOf } from '../core/paint/paintSvg.ts'
import { hold, holdAt, letGo, placesOf, placeOf, type Held } from '../core/paint/links.ts'
import { freshIds, isHidden } from '../core/paint/paintTags.ts'
import { canDraw } from '../app/layers.ts'
import { areaStyle } from '../app/figureTools.ts'
import { areaLabel, pictureAt, stamp } from '../core/figure/measure.ts'
import { FIT_EVENT } from '../app/file.ts'
import { dropFile } from '../app/incoming.ts'
import { build, canTurn, fromKey, put, setViewCentre, turn } from '../app/insert.ts'
import { boundsOf, capture, followLinks, inkRect, liveItems, recenter, redraw, select, selectNew, setFill, setPen, touch, versionOf } from '../app/doc.ts'
import { getState, setSettings, setState, toast, useStore, type Placing } from '../app/store.ts'
import { Popup } from '../ui/Menu.tsx'
import { contextEntries, editItem } from '../app/context.ts'
import { useCommandState } from '../ui/commands.ts'
import { floodRuns, hitItem, installBrowserTextMetrics, mergeRuns, rectsMeet, svgToCanvas } from './editorHelpers.ts'
import { currentBrush } from './editorTools.ts'
import { beginDrag, drag, handlesOf, lineUp, straight, type Drag, type Guide } from './drag.ts'
import { brushPath, pencilPath, polyline, speedPressure, through, type Dot } from './freehand.ts'
import { Rulers, RULER } from './Rulers.tsx'
import './canvas.css'

export interface View { x: number, y: number, z: number }
export const MIN_ZOOM = 0.03
export const MAX_ZOOM = 40
export const ZOOM_EVENT = 'kpaint-zoom'
export const zoomTo = (z: number | 'fit' | 'in' | 'out' | 'selection') => window.dispatchEvent(new CustomEvent(ZOOM_EVENT, { detail: z }))

type Gesture =
  | { k: 'pan', x: number, y: number, view: View }
  | { k: 'move', start: Pt, orig: Map<Item, Pt>, box: Rect, others: Rect[], moved: boolean, copy: boolean }
  | { k: 'band', start: Pt, rect: Rect, base: Item[] }
  | { k: 'handle', d: Drag, end?: 'from' | 'to', on?: Held | null }
  | { k: 'draw', item: Item, start: Pt, from?: Held | null, to?: Held | null }
  | { k: 'free', item: PathItem, dots: Dot[], t: number, press: number }
  | { k: 'erase', any: boolean }
  | { k: 'orbit', item: GroupItem, x: number, y: number, az: number, el: number }
  | { k: 'place', p: Placing, start: Pt, size: number }
  | { k: 'crop', start: Pt }

const FREE = [PENCIL, 'brush', 'marker']
const CLICKS = ['curve', 'polyline', 'polygon_free', CHEM_CHAIN, PROTRACTOR, 'area']
let lastId = 0
const ids = new WeakMap<Item, number>()
const idOf = (it: Item) => { let i = ids.get(it); if (!i) { i = ++lastId; ids.set(it, i) } return i }

// One item's picture, kept until the item changes: moving only shifts it.
const ItemView = memo(function ItemView({ item, x, y, version, dpi, hidden }: { item: Item, x: number, y: number, version: string, dpi: number, hidden: boolean }) {
  const html = useMemo(() => primsToSvg([itemPrims({ ...item, pos: { x: 0, y: 0 } } as Item, dpi)], `i${idOf(item)}-`), [item, version, dpi]) // eslint-disable-line react-hooks/exhaustive-deps
  return <g transform={`translate(${x} ${y})`} style={hidden ? { display: 'none' } : undefined} dangerouslySetInnerHTML={{ __html: html }} />
})

export function Canvas() {
  installBrowserTextMetrics()
  const scene = useStore(s => s.scene)
  useStore(s => s.tick)
  const { sel, tool, mode, editing, placing } = useStore(s => s)
  const settings = useStore(s => s.settings)
  const cmd = useCommandState()
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 800, h: 600 })
  const [view, setViewState] = useState<View>({ x: -20, y: -20, z: 1 })
  const viewRef = useRef(view)
  const setView = (v: View) => { viewRef.current = v; setViewState(v); if (v.z !== getState().zoom) setState({ zoom: v.z }) }
  const gesture = useRef<Gesture | null>(null)
  const clicks = useRef<Pt[]>([])
  const [preview, setPreview] = useState<Item[]>([])
  const [ghost, setGhost] = useState<Item | null>(null)
  const [band, setBand] = useState<Rect | null>(null)
  const [guides, setGuides] = useState<Guide[]>([])
  const [note, setNote] = useState<{ p: Pt, text: string } | null>(null)
  const [cursor, setCursor] = useState('default')
  const [menu, setMenu] = useState<{ rect: DOMRect, at: Pt } | null>(null)
  const [crop, setCrop] = useState<Rect | null>(null)
  const [held, setHeld] = useState<Held | null>(null)
  const space = useRef(false)

  // ── the view ──
  useLayoutEffect(() => {
    const el = box.current!
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    setSize({ w: el.clientWidth, h: el.clientHeight })
    return () => ro.disconnect()
  }, [])
  const fit = (r?: Rect | null) => {
    const el = box.current
    if (!el) return
    const s = getState().scene
    const t = r ?? { x: 0, y: 0, w: s.width, h: s.height }
    const m = settings.rulers ? RULER : 0
    const [w, h] = [el.clientWidth - m, el.clientHeight - m]
    const z = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.min((w - 48) / t.w, (h - 48) / t.h)))
    setView({ x: t.x + t.w / 2 - (w / 2 + m) / z, y: t.y + t.h / 2 - (h / 2 + m) / z, z })
  }
  const zoomAt = (z: number, cx = size.w / 2, cy = size.h / 2) => {
    const v = viewRef.current
    const n = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z))
    setView({ x: v.x + cx / v.z - cx / n, y: v.y + cy / v.z - cy / n, z: n })
  }
  const live = useRef({ fit, zoomAt })
  live.current = { fit, zoomAt }
  useEffect(() => {
    const onFit = () => live.current.fit()
    const onZoom = (e: Event) => {
      const d = (e as CustomEvent).detail
      if (d === 'fit') live.current.fit()
      else if (d === 'selection') live.current.fit(boundsOf(getState().sel) ?? contentRect(getState().scene))
      else live.current.zoomAt(d === 'in' ? viewRef.current.z * 1.25 : d === 'out' ? viewRef.current.z / 1.25 : d)
    }
    window.addEventListener(FIT_EVENT, onFit)
    window.addEventListener(ZOOM_EVENT, onZoom)
    setViewCentre(() => {
      const v = viewRef.current
      const el = box.current!
      const s = getState().scene
      const p = { x: v.x + el.clientWidth / 2 / v.z, y: v.y + el.clientHeight / 2 / v.z }
      return { x: Math.max(0, Math.min(s.width, p.x)), y: Math.max(0, Math.min(s.height, p.y)) }
    })
    live.current.fit()
    const el = box.current!
    // Not passive: the page itself must not scroll or zoom.
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      const v = viewRef.current
      const r = el.getBoundingClientRect()
      if (e.ctrlKey || e.metaKey) { live.current.zoomAt(v.z * Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0045)), e.clientX - r.left, e.clientY - r.top); return }
      const k = e.deltaMode ? 20 : 1
      const [dx, dy] = e.shiftKey && !e.deltaX ? [e.deltaY, 0] : [e.deltaX, e.deltaY]
      setView({ ...v, x: v.x + dx * k / v.z, y: v.y + dy * k / v.z })
    }
    // The macOS WebView tells a trackpad pinch this way.
    let z0 = 1
    const g0 = (e: Event) => { e.preventDefault(); z0 = viewRef.current.z }
    const g1 = (e: Event) => { e.preventDefault(); const g = e as Event & { scale: number, clientX: number, clientY: number }; const r = el.getBoundingClientRect(); live.current.zoomAt(z0 * g.scale, g.clientX - r.left, g.clientY - r.top) }
    el.addEventListener('wheel', wheel, { passive: false })
    el.addEventListener('gesturestart', g0)
    el.addEventListener('gesturechange', g1)
    return () => {
      window.removeEventListener(FIT_EVENT, onFit); window.removeEventListener(ZOOM_EVENT, onZoom)
      el.removeEventListener('wheel', wheel); el.removeEventListener('gesturestart', g0); el.removeEventListener('gesturechange', g1)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const z = view.z
  const toScene = (e: { clientX: number, clientY: number }): Pt => {
    const r = box.current!.getBoundingClientRect()
    const v = viewRef.current
    return { x: v.x + (e.clientX - r.left) / v.z, y: v.y + (e.clientY - r.top) / v.z }
  }
  const sx = (x: number) => (x - view.x) * z
  const sy = (y: number) => (y - view.y) * z

  // ── tools ──
  const toolPt = (p: Pt) => (scene.snap ? snap(scene, p) : p)
  const topAt = (p: Pt): Item | null => {
    const items = liveItems(scene)
    for (let i = items.length - 1; i >= 0; i--) if (hitItem(items[i], p, 4 / z)) return items[i]
    return null
  }
  // What an end of a line put here would hold on to (not with Cmd or Ctrl).
  const grip = (p: Pt, e: { metaKey: boolean, ctrlKey: boolean }, not?: Item): Held | null => (settings.attach && !e.metaKey && !e.ctrlKey
    ? holdAt(vectorItems(scene).filter(it => !isHidden(scene, it)), p, 9 / z, scene.width * scene.height * 0.12, not) : null)
  const bounds = useMemo(() => (sel.length > 1 ? boundsOf(sel) : null), [sel, scene, versionOf(sel[0] ?? ({} as Item)), sel.map(i => `${i.pos.x},${i.pos.y}`).join()]) // eslint-disable-line react-hooks/exhaustive-deps
  const handles = tool === POINTER && !editing ? handlesOf(sel, mode, bounds, z) : []
  const handleAt = (p: Pt) => [...handles].reverse().find(h => Math.abs(h.p.x - p.x) * z <= 7 && Math.abs(h.p.y - p.y) * z <= 7)

  const stopClicks = () => { clicks.current = []; setPreview([]) }
  useEffect(() => { stopClicks(); setGhost(null); setNote(null); setCrop(null); setHeld(null) }, [tool, placing])
  useEffect(() => { if (mode === 'crop' && sel[0]) setCrop(boundingRect(sel[0])); else setCrop(null) }, [mode]) // eslint-disable-line react-hooks/exhaustive-deps

  const finishClicks = (closed = false) => {
    const pts = clicks.current
    stopClicks()
    if (pts.length < 2) return
    const st = getState().style
    if (tool === 'area') {
      if (pts.length < 3) return
      const a = makePolygon('polygon', pts.map(p => [p.x, p.y]), measurePen(scene, pts[0], st.pen), null)
      centerOrigin(a)
      a.measure = { kind: 'area' }
      stamp(scene, a)
      areaStyle(a)
      scene.items.push(a)
      selectNew([a])
      capture()
      return
    }
    const cmds = tool === 'curve' ? through(pts, closed) : polyline(pts, closed)
    const it = makePath(cmds, { ...st.pen }, closed ? currentBrush(st) : null)
    centerOrigin(it)
    scene.items.push(it)
    selectNew([it])
    capture()
  }
  const doneClicks = useRef(finishClicks)
  doneClicks.current = finishClicks

  const click = (e: RPointer, raw: Pt) => {
    const st = getState().style
    const pts = clicks.current
    if (e.button === 2) { if (tool === 'curve' || tool === 'polyline' || tool === 'area') finishClicks(); else stopClicks(); return }
    if (tool === PROTRACTOR) {
      if (pts.length < 2) { pts.push(raw); return }
      const g = finishAngle(scene, pts[0], pts[1], raw, measurePen(scene, pts[0], st.pen))
      stopClicks()
      if (g) { selectNew([g]); capture() }
      return
    }
    if (tool === CHEM_CHAIN) {
      const last = pts[pts.length - 1]
      if (!last) { pts.push(toolPt(raw)); return }
      if (Math.hypot(raw.x - last.x, raw.y - last.y) * z < 8) { stopClicks(); return }
      const p = chemConstrain(scene, last, raw)
      const bond = makeLine('line', last.x, last.y, p.x, p.y, { ...st.pen })
      centerOrigin(bond)
      scene.items.push(bond)
      pts.push(p)
      capture()
      return
    }
    // Curve and polyline: a click on the first point closes the shape, a
    // double-click, Enter or a right-click ends it.
    const near = (q: Pt | undefined) => !!q && Math.hypot(raw.x - q.x, raw.y - q.y) * z < 8
    if (pts.length > 2 && near(pts[0])) { finishClicks(true); return }
    if (near(pts[pts.length - 1])) { finishClicks(); return }
    const p = toolPt(raw)
    pts.push(e.shiftKey && pts.length ? straight(pts[pts.length - 1], p) : p)
  }

  // ── press ──
  const down = (e: RPointer) => {
    if (menu) setMenu(null)
    if (editing) { finishText(); return }
    box.current?.focus()
    const raw = toScene(e)
    const st = getState().style
    if (e.button === 1 || space.current || tool === 'hand') {
      e.preventDefault()
      box.current!.setPointerCapture(e.pointerId)
      gesture.current = { k: 'pan', x: e.clientX, y: e.clientY, view: viewRef.current }
      return
    }
    if (![POINTER, PICKER, ERASER, 'set_scale'].includes(tool) && !canDraw()) return
    if (CLICKS.includes(tool)) { click(e, raw); return }
    if (e.button !== 0) return
    box.current!.setPointerCapture(e.pointerId)
    if (tool === POINTER) { pointerDown(e, raw); return }
    if (tool === 'place' && placing) { gesture.current = { k: 'place', p: placing, start: raw, size: 0 }; return }
    if (tool === BUCKET) { void bucketFill(scene, raw, e.shiftKey); return }
    if (tool === PICKER) { void pickColor(scene, raw, e.shiftKey); return }
    if (tool === ERASER) { gesture.current = { k: 'erase', any: false }; erase(raw); return }
    if (FREE.includes(tool)) {
      const it = makePath([['M', raw.x, raw.y]], { ...st.pen }, null)
      it._origin = { x: 0, y: 0 }
      if (tool === 'marker') it.pen = { color: colorArgb(withAlphaF(color(/^#ff(1a1a1a|000000)$/i.test(st.pen.color) ? '#ffd21f' : st.pen.color), 0.5)), width: Math.max(st.pen.width * 5, scene.dpi / 25.4 * 2.4) }
      if (tool === 'brush') { it.brush = { color: st.pen.color }; it.pen = { color: '#ff000000', width: 1, none: true } }
      scene.items.push(it)
      gesture.current = { k: 'free', item: it, dots: [{ ...raw, p: e.pointerType === 'pen' ? e.pressure : 0.7 }], t: e.timeStamp, press: 0.7 }
      return
    }
    let pos = toolPt(raw)
    if (tool === TEXT) {
      const t = makeText('', { family: st.family, size: st.size, bold: st.bold, italic: st.italic, color: st.pen.color })
      t.pos = { x: raw.x, y: raw.y - textBounds(t).h / 2 }
      centerOrigin(t)
      scene.items.push(t)
      setState({ editing: t, sel: [], tool: POINTER })
      return
    }
    if (CHEM_PLACE_TOOLS.includes(tool)) {
      const it = tool === CHEM_ATOM ? placeChemAtom(scene, getState().atom, pos, st.pen) : placeChemRing(scene, tool.split('_')[1], pos, { ...st.pen }, currentBrush(st))
      setState({ sel: [it] })
      capture()
      return
    }
    let it: Item | null = null
    const from = tool === LINE || tool === ARROW ? grip(raw, e) : null
    if (from) pos = from.p
    if (tool === 'set_scale') {
      if (!pictureAt(scene, raw)) { toast('Start the line on the picture.'); return }
      pos = raw
      it = makeLine('dimension', raw.x, raw.y, raw.x, raw.y, { color: '#ffe0301e', width: 2 / z })
      Object.assign(it, { capStyle: 'ticks' })
    } else if (TWO_POINT_TOOLS.includes(tool)) { const li = makeLine(tool as 'line', pos.x, pos.y, pos.x, pos.y, { ...st.pen }); if (tool === ARROW) li.head = st.arrowHead; it = li; if (tool === DIMENSION) { stamp(scene, li, raw); li.pen = measurePen(scene, raw, st.pen) } }
    else if (CHEM_BOND_TOOLS.includes(tool)) it = chemBond(tool.split('_')[1], pos, pos, st.pen)
    else if (RECT_TOOLS.includes(tool)) {
      const r = { x: pos.x, y: pos.y, w: 0, h: 0 }
      const pen = { ...st.pen }
      const b = currentBrush(st)
      if (tool === RECT || tool === ROOM) it = makeBox('rect', r, pen, b)
      else if (tool === ROUNDRECT) it = makeBox('roundrect', r, pen, b)
      else if (POLYGON_KINDS.includes(tool)) it = makePolygon(tool, [], pen, b)
      else if (ARC_KINDS.includes(tool)) { it = makeBox('arc', r, pen, b); (it as BoxItem).kind = tool }
      else it = makeBox('ellipse', r, pen, b)
    }
    if (!it) return
    it._origin = { x: 0, y: 0 }
    scene.items.push(it)
    gesture.current = { k: 'draw', item: it, start: pos, from }
  }

  const pointerDown = (e: RPointer, raw: Pt) => {
    if (mode === 'crop' && crop) { gesture.current = { k: 'crop', start: raw }; return }
    const h = handleAt(raw)
    if (h) { gesture.current = { k: 'handle', d: beginDrag(h.role, sel, bounds ?? inkRect(sel[0]), raw) }; return }
    const it = topAt(raw)
    if (mode === 'orbit' && sel[0] && canTurn(sel[0]) && inside(raw, inkRect(sel[0]))) {
      const g = sel[0]
      const t = (g.solid ?? { az: g.model_az, el: g.model_el }) as { az: number, el: number }
      gesture.current = { k: 'orbit', item: g, x: e.clientX, y: e.clientY, az: Number(t.az), el: Number(t.el) }
      return
    }
    if (e.shiftKey || ((e.ctrlKey || e.metaKey) && !e.altKey)) {
      if (it) { select(sel.includes(it) ? sel.filter(x => x !== it) : [...sel, it]); return }
      gesture.current = { k: 'band', start: raw, rect: { ...raw, w: 0, h: 0 }, base: sel }
      return
    }
    // Inside the box of what is picked, a drag moves it, hollow or not.
    const hit = it ?? (sel.length && inside(raw, boundsOf(sel)!) ? sel[0] : null)
    if (hit) {
      const next = sel.includes(hit) ? sel : [hit]
      if (next !== sel) select(next)
      const others = vectorItems(scene).filter(x => !next.includes(x) && !isHidden(scene, x) && !x.from && !x.to).slice(-300).map(inkRect)
      gesture.current = { k: 'move', start: raw, orig: new Map(next.map(x => [x, { ...x.pos }])), box: boundsOf(next)!, moved: false, copy: e.altKey,
        others: [{ x: 0, y: 0, w: scene.width, h: scene.height }, ...others] }
      return
    }
    select([])
    gesture.current = { k: 'band', start: raw, rect: { ...raw, w: 0, h: 0 }, base: [] }
  }

  // ── move ──
  const move = (e: RPointer) => {
    const raw = toScene(e)
    setState({ cursor: raw })
    const g = gesture.current
    const st = getState().style
    if (!g) {
      if (clicks.current.length) previewClicks(raw, e.shiftKey)
      else if (tool === 'place' && placing) {
        if (!ghost) { try { setGhost(build(placing, scene, raw)) } catch { /* said when it is put down */ } }
        else moveGhost(ghost, raw)
      } else if (tool === POINTER) {
        const h = handleAt(raw)
        setCursor(mode === 'crop' ? 'crosshair' : h ? cursorOf(h.role, sel[0]) : mode === 'orbit' && sel[0] && inside(raw, inkRect(sel[0])) ? 'grab' : topAt(raw) ? 'move' : 'default')
      }
      if (tool === LINE || tool === ARROW) setHeld(grip(raw, e))
      return
    }
    if (g.k === 'pan') { const v = g.view; setView({ ...v, x: v.x - (e.clientX - g.x) / v.z, y: v.y - (e.clientY - g.y) / v.z }); return }
    if (g.k === 'erase') { erase(raw); return }
    if (g.k === 'orbit') {
      const half = Math.PI / 2
      turn(g.item, g.az + (e.clientX - g.x) * 0.01, Math.max(-half, Math.min(half, g.el + (e.clientY - g.y) * 0.01)))
      redraw()
      return
    }
    if (g.k === 'free') {
      const events = (e.nativeEvent as PointerEvent).getCoalescedEvents?.() ?? []
      for (const q of events.length ? events : [e.nativeEvent as PointerEvent]) {
        const p = toScene(q)
        const last = g.dots[g.dots.length - 1]
        const d = Math.hypot(p.x - last.x, p.y - last.y) * z
        if (d < 1.2) continue
        g.press = q.pointerType === 'pen' && q.pressure > 0 ? q.pressure : speedPressure(d / Math.max(1, q.timeStamp - g.t), g.press)
        g.t = q.timeStamp
        g.dots.push({ ...p, p: g.press })
      }
      g.item.cmds = freeCmds(g.dots, z)
      touch(g.item)
      redraw()
      return
    }
    if (g.k === 'draw') {
      const it = g.item
      let pos = toolPt(raw)
      if (isLine(it)) {
        if (tool === 'set_scale') pos = e.shiftKey ? straight(g.start, raw) : raw
        else if (e.shiftKey) pos = straight(g.start, raw)
        else if (tool === LINE || tool === ARROW) { g.to = grip(raw, e, it); setHeld(g.to); if (g.to) pos = g.to.p }
        Object.assign(it, { x2: pos.x, y2: pos.y }); setNote({ p: raw, text: tool === 'set_scale' ? '' : it.calib ? dimensionLabel(it, scene.dpi) : sizeText(scene, Math.hypot(pos.x - g.start.x, pos.y - g.start.y)) })
      }
      else if (CHEM_BOND_TOOLS.includes(tool)) Object.assign(it, chemBond(tool.split('_')[1], g.start, chemConstrain(scene, g.start, raw), st.pen), { _origin: { x: 0, y: 0 } })
      else {
        const r = shapeRect(g.start, pos, tool === CIRCLE || e.shiftKey)
        applyRect(it, r)
        if (it.type === 'roundrect') it.radius = Math.min(r.w, r.h) * 0.16
        setNote({ p: raw, text: `${sizeText(scene, r.w)} × ${sizeText(scene, r.h)}` })
      }
      touch(it)
      redraw()
      return
    }
    if (g.k === 'place') {
      g.size = 2 * Math.max(Math.abs(raw.x - g.start.x), Math.abs(raw.y - g.start.y))
      if (g.size * z > 12) setGhost(build(g.p, scene, g.start, g.size))
      return
    }
    if (g.k === 'move') {
      let [dx, dy] = [raw.x - g.start.x, raw.y - g.start.y]
      if (!g.moved && Math.hypot(dx, dy) * z < 3) return
      if (!g.moved && g.copy) {
        // Alt+drag leaves the original behind.
        const made = [...g.orig.keys()].map(it => { const c = structuredClone(it); scene.items.push(c); return c })
        freshIds(made)
        const from = [...g.orig.values()]
        g.orig = new Map(made.map((c, i) => [c, from[i]]))
        setState({ sel: made })
      }
      if (!g.moved) letGo([...g.orig.keys()])
      g.moved = true
      if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0 }
      let lines: Guide[] = []
      if (settings.guides && !e.metaKey && !e.ctrlKey) {
        const l = lineUp({ ...g.box, x: g.box.x + dx, y: g.box.y + dy }, g.others, 5 / z)
        if (scene.snap) { const q = snap(scene, { x: g.box.x + dx, y: g.box.y + dy }); if (!l.dx) dx = q.x - g.box.x; if (!l.dy) dy = q.y - g.box.y }
        dx += l.dx; dy += l.dy; lines = l.guides
      } else if (scene.snap) { const q = snap(scene, { x: g.box.x + dx, y: g.box.y + dy }); dx = q.x - g.box.x; dy = q.y - g.box.y }
      setGuides(lines)
      for (const [it, o] of g.orig) it.pos = { x: o.x + dx, y: o.y + dy }
      followLinks(true)
      redraw()
      return
    }
    if (g.k === 'band') {
      const rect = { x: Math.min(g.start.x, raw.x), y: Math.min(g.start.y, raw.y), w: Math.abs(raw.x - g.start.x), h: Math.abs(raw.y - g.start.y) }
      setBand(rect)
      const hit = liveItems(scene).filter(it => rectsMeet(inkRect(it), rect))
      setState({ sel: [...new Set([...g.base, ...hit])], mode: null })
      return
    }
    if (g.k === 'crop') {
      const it = sel[0]
      const inv = (p: Pt) => { const m = itemToParent(it); const det = m[0] * m[3] - m[1] * m[2]; const [x, y] = [p.x - m[4], p.y - m[5]]; return { x: (m[3] * x - m[2] * y) / det, y: (m[0] * y - m[1] * x) / det } }
      const [a, b] = [inv(g.start), inv(raw)]
      const f = boundingRect(it)
      const cl = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
      const [x0, x1, y0, y1] = [cl(Math.min(a.x, b.x), f.x, f.x + f.w), cl(Math.max(a.x, b.x), f.x, f.x + f.w), cl(Math.min(a.y, b.y), f.y, f.y + f.h), cl(Math.max(a.y, b.y), f.y, f.y + f.h)]
      setCrop({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 })
      return
    }
    if (g.k === 'handle') {
      let p = scene.snap ? snap(scene, raw) : raw
      let lines: Guide[] = []
      if (settings.guides && !scene.snap && g.d.role !== 'rotate') {
        const l = lineUp({ ...raw, w: 0, h: 0 }, [{ x: 0, y: 0, w: scene.width, h: scene.height }, ...vectorItems(scene).filter(x => !sel.includes(x) && !isHidden(scene, x)).slice(-300).map(inkRect)], 5 / z)
        p = { x: raw.x + l.dx, y: raw.y + l.dy }
        lines = l.guides
      }
      const line = g.d.items[0]
      if ((line.type === 'line' || line.type === 'arrow') && (g.d.role === 'p1' || g.d.role === 'p2')) {
        g.end = g.d.role === 'p1' ? 'from' : 'to'
        g.on = e.shiftKey ? null : grip(raw, e, line)
        setHeld(g.on)
        if (g.on) { p = g.on.p; lines = [] }
        delete line[g.end]
      } else if (g.d.role !== 'mid') letGo(g.d.items)
      const text = drag(g.d, p, raw, e.shiftKey, scene.snap)
      followLinks(true)
      const r = g.d.items.length === 1 && !isLine(g.d.items[0]) ? inkRect(g.d.items[0]) : null
      setNote({ p: raw, text: text || (isLine(g.d.items[0]) ? sizeText(scene, Math.hypot(g.d.items[0].x2 - g.d.items[0].x1, g.d.items[0].y2 - g.d.items[0].y1)) : r ? `${sizeText(scene, r.w)} × ${sizeText(scene, r.h)}` : '') })
      setGuides(lines)
      redraw()
    }
  }
  const freeCmds = (dots: Dot[], zoom: number): Cmd[] => (tool === 'brush' ? brushPath(dots, Math.max(getState().style.pen.width * 3.5, 2), 0.7 / zoom) : pencilPath(dots, 0.8 / zoom))
  const moveGhost = (g: Item, p: Pt) => { const r = inkRect(g); g.pos = { x: g.pos.x + p.x - r.x - r.w / 2, y: g.pos.y + p.y - r.y - r.h / 2 }; redraw() }
  const previewClicks = (raw: Pt, shift: boolean) => {
    const pts = clicks.current
    const pen = { ...getState().style.pen }
    const last = pts[pts.length - 1]
    if (tool === CHEM_CHAIN) { const p = chemConstrain(scene, last, raw); setPreview([makeLine('line', last.x, last.y, p.x, p.y, pen)]); return }
    if (tool === PROTRACTOR) {
      const arm = (p: Pt) => makeLine('line', pts[0].x, pts[0].y, p.x, p.y, pen)
      setPreview(pts.length === 2 ? [arm(pts[1]), arm(raw)] : [arm(raw)])
      return
    }
    const p = shift ? straight(last, toolPt(raw)) : toolPt(raw)
    if (tool === 'area') {
      const a = makePolygon('polygon', [...pts, p].map(q => [q.x, q.y]), pen, null)
      centerOrigin(a)
      stamp(scene, a)
      setPreview([a])
      setNote({ p: raw, text: pts.length > 1 ? areaLabel(a, scene.dpi) : '' })
      return
    }
    setPreview([makePath(tool === 'curve' ? through([...pts, p]) : polyline([...pts, p]), pen, null)])
  }

  // ── release ──
  const up = (e: RPointer) => {
    const g = gesture.current
    gesture.current = null
    setGuides([])
    setNote(null)
    setHeld(null)
    if (!g) return
    if (g.k === 'pan') return
    if (g.k === 'band') { setBand(null); return }
    if (g.k === 'move') { if (g.moved) capture(!g.copy); return }
    if (g.k === 'handle') { if (g.end) hold(g.d.items[0], g.end, g.on ?? null); if (g.d.items.length === 1) recenter(g.d.items[0]); capture(); return }
    if (g.k === 'orbit') { capture(); return }
    if (g.k === 'erase') { if (g.any) capture(); return }
    if (g.k === 'crop') { return }
    if (g.k === 'place') {
      setGhost(null)
      put(g.p, g.start, g.size * z > 12 ? g.size : undefined, e.shiftKey)
      return
    }
    if (g.k === 'free') {
      g.item.cmds = freeCmds(g.dots, z)
      if (tool !== 'brush' && g.dots.length < 2) removeItems(scene, [g.item])
      else { centerOrigin(g.item); capture() }
      redraw()
      return
    }
    const it = g.item
    const r = isLine(it) ? null : inkRect(it)
    const tiny = isLine(it) ? Math.hypot(it.x2 - it.x1, it.y2 - it.y1) * z < 3 : (r!.w + r!.h) * z < 5
    if (tiny) { removeItems(scene, [it]); redraw(); return }
    if (tool === 'set_scale' && isLine(it)) {
      const hit = pictureAt(scene, g.start)
      removeItems(scene, [it])
      redraw()
      setState({ tool: POINTER })
      if (!hit) return
      const k = Math.hypot(hit.m[0], hit.m[1])
      setState({ dialog: { kind: 'scale', data: { pic: hit.it, px: Math.hypot(it.x2 - it.x1, it.y2 - it.y1) / k } } })
      return
    }
    if (tool === ROOM) {
      const b = it as BoxItem
      removeItems(scene, [it])
      const room = finishRoom(scene, { x: b.x, y: b.y, w: b.w, h: b.h })
      if (room) selectNew([room])
      capture()
      return
    }
    recenter(it)
    if (isLine(it)) { hold(it, 'from', g.from ?? null); hold(it, 'to', g.to ?? null) }
    // Bonds are drawn one after the other; a shape is picked, to be adjusted.
    if (CHEM_TOOLS.includes(tool)) setState({ sel: [] })
    else selectNew([it])
    capture()
  }
  const erase = (p: Pt) => {
    const it = topAt(p)
    if (!it) return
    removeItems(scene, [it])
    const g = gesture.current
    if (g?.k === 'erase') g.any = true
    setState({ sel: getState().sel.filter(x => x !== it) })
    redraw()
  }

  // ── typing ──
  const finishText = () => {
    const t = getState().editing
    if (!t) return
    setState({ editing: null })
    if (t.type === 'text') {
      if (!t.text.trim()) removeItems(scene, [t])
      else { recenter(t); setState({ sel: [t] }) }
    }
    capture()
  }
  const dbl = (e: React.MouseEvent) => {
    if (CLICKS.includes(tool)) { if (clicks.current.length > 1) finishClicks(); return }
    if (tool !== POINTER || mode === 'crop') return
    const it = topAt(toScene(e)) ?? (sel.length === 1 ? sel[0] : null)
    if (it) editItem(it)
  }

  // ── keys the canvas keeps for itself ──
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (/INPUT|TEXTAREA|SELECT/.test(t.tagName) || t.isContentEditable) return
      if (e.key === ' ') { space.current = e.type === 'keydown'; if (e.type === 'keydown') e.preventDefault(); setCursor(space.current ? 'grab' : 'default'); return }
      if (e.type !== 'keydown') return
      if (e.key === 'Enter' && clicks.current.length > 1) { e.preventDefault(); doneClicks.current(); return }
      if (e.key === 'Enter' && getState().mode === 'crop') { e.preventDefault(); window.dispatchEvent(new Event('kpaint-crop-now')); return }
      if (e.key === 'Escape') {
        if (clicks.current.length) { stopClicks(); return }
        const s = getState()
        if (s.mode) setState({ mode: null })
        else if (s.tool !== POINTER) setState({ tool: POINTER, placing: null })
        else if (s.sel.length) select([])
      }
    }
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', key)
    return () => { window.removeEventListener('keydown', key); window.removeEventListener('keyup', key) }
  }, [])
  const cropRef = useRef(crop)
  cropRef.current = crop
  useEffect(() => {
    const now = () => { const r = cropRef.current; const it = getState().sel[0]; if (r && it?.type === 'image') void import('../app/imageops.ts').then(m => m.cropTo(it, r)) }
    window.addEventListener('kpaint-crop-now', now)
    return () => window.removeEventListener('kpaint-crop-now', now)
  }, [])

  // ── files and objects dropped on the page ──
  const drop = (e: React.DragEvent) => {
    e.preventDefault()
    const at = toScene(e)
    const key = e.dataTransfer.getData('application/x-kpaint')
    if (key) { const p = key.startsWith('{') ? JSON.parse(key) as Placing : fromKey(key); if (p) put(p, at); return }
    for (const f of [...e.dataTransfer.files]) void dropFile(f, at)
  }

  const items = vectorItems(scene).filter(it => !isHidden(scene, it))
  const page = !scene.infinite
  const single = sel.length === 1 ? sel[0] : null
  const toolCursor = space.current || tool === 'hand' ? 'grab' : tool === POINTER ? cursor : tool === TEXT ? 'text' : 'crosshair'
  return (
    <div className={'canvas' + (scene.infinite ? ' infinite' : '')} ref={box} tabIndex={0} style={{ cursor: toolCursor }} aria-label='Drawing'
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={() => { if (ghost && !gesture.current) setGhost(null); setState({ cursor: null }) }}
      // The click that starts a text must not take the caret from it.
      onMouseDown={e => { if (getState().editing && !(e.target instanceof HTMLTextAreaElement)) e.preventDefault() }}
      onDoubleClick={dbl} onDragOver={e => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy' }} onDrop={drop}
      onContextMenu={e => {
        e.preventDefault()
        if (CLICKS.includes(tool)) return
        const p = toScene(e)
        const it = topAt(p)
        if (it && !sel.includes(it)) select([it])
        else if (!it && !(sel.length && inside(p, boundsOf(sel)!))) select([])
        if (tool !== POINTER) setState({ tool: POINTER, placing: null })
        setMenu({ rect: new DOMRect(e.clientX, e.clientY, 0, 0), at: p })
      }}>
      <svg className='canvas-art' width={size.w} height={size.h} viewBox={`${view.x} ${view.y} ${size.w / z} ${size.h / z}`}>
        {page && <rect className='page-shadow' x={0} y={0} width={scene.width} height={scene.height} />}
        {page && <rect x={0} y={0} width={scene.width} height={scene.height} fill='#ffffff' />}
        {scene.raster && <image x={0} y={0} width={scene.rasterW ?? scene.width} height={scene.rasterH ?? scene.height} href={`data:image/png;base64,${scene.raster}`} />}
        {scene.showGrid && <Grid scene={scene} view={view} size={size} />}
        {items.map(it => <ItemView key={idOf(it)} item={editing === it && it.type !== 'text' ? { ...it, label: '' } as Item : it} x={it.pos.x} y={it.pos.y} version={versionOf(it)} dpi={scene.dpi} hidden={editing === it && it.type === 'text'} />)}
        {preview.map((it, i) => <g key={i} opacity={0.75} dangerouslySetInnerHTML={{ __html: primsToSvg([itemPrims(it, scene.dpi)], `p${i}`) }} />)}
        {ghost && <g opacity={0.6}><ItemView item={ghost} x={ghost.pos.x} y={ghost.pos.y} version='g' dpi={scene.dpi} hidden={false} /></g>}
      </svg>
      <svg className='canvas-over' width={size.w} height={size.h}>
        {tool === POINTER && !editing && sel.slice(0, 200).map(it => <Outline key={idOf(it)} it={it} sx={sx} sy={sy} orbit={mode === 'orbit'} />)}
        {guides.map((g, i) => (g.x !== undefined
          ? <line key={i} className='guide' x1={sx(g.x)} x2={sx(g.x)} y1={sy(g.from) - 8} y2={sy(g.to) + 8} />
          : <line key={i} className='guide' x1={sx(g.from) - 8} x2={sx(g.to) + 8} y1={sy(g.y!)} y2={sy(g.y!)} />))}
        {single && handles.some(h => h.role === 'rotate') && (() => {
          const k = handles.find(h => h.role === 'rotate')!.p
          const n = handles.find(h => h.role === 'n')?.p ?? k
          return <line className='knob-line' x1={sx(n.x)} y1={sy(n.y)} x2={sx(k.x)} y2={sy(k.y)} />
        })()}
        {handles.map(h => (h.role === 'rotate'
          ? <g key={h.role} transform={`translate(${sx(h.p.x)} ${sy(h.p.y)})`}><circle className='h-turn' r={7} /><path className='h-turn-arrow' d='M-3 -1.6 A3.4 3.4 0 1 1 -3.2 1.4 M-3.6 -3.8 L-3 -1.4 L-0.8 -2.2' /></g>
          : h.round ? <circle key={h.role} className='handle' cx={sx(h.p.x)} cy={sy(h.p.y)} r={4.5} />
            : <rect key={h.role} className='handle' x={sx(h.p.x) - 4} y={sy(h.p.y) - 4} width={8} height={8} rx={1.5} />))}
        {held && <g className='held'>{!isBig(held.it) && placesOf(held.it).map((at, i) => { const p = placeOf(held.it, at); return <circle key={i} cx={sx(p.x)} cy={sy(p.y)} r={2.8} /> })}
          <circle className={held.at ? 'on' : 'on free'} cx={sx(held.p.x)} cy={sy(held.p.y)} r={6.5} /></g>}
        {band && <rect className='band' x={sx(band.x)} y={sy(band.y)} width={band.w * z} height={band.h * z} />}
        {crop && single && <CropMask it={single} crop={crop} sx={sx} sy={sy} />}
        {clicks.current.map((p, i) => <circle key={i} className='handle' cx={sx(p.x)} cy={sy(p.y)} r={3.5} />)}
      </svg>
      {note && note.text && <div className='canvas-note' style={{ left: sx(note.p.x) + 14, top: sy(note.p.y) + 16 }}>{note.text}</div>}
      {settings.rulers && <Rulers view={view} size={size} scene={scene} />}
      {mode === 'orbit' && <div className='canvas-hint'>Drag to turn it · Esc when done</div>}
      {mode === 'points' && <div className='canvas-hint'>Drag the corners · Esc when done</div>}
      {mode === 'crop' && <div className='canvas-hint'>Drag over what to keep, then <button type='button' onPointerDown={e => e.stopPropagation()} onClick={() => window.dispatchEvent(new Event('kpaint-crop-now'))}>Crop</button> or Enter</div>}
      {tool === 'place' && <div className='canvas-hint'>Click to place · drag for its size · Shift+click for several · Esc to stop</div>}
      {tool === 'area' && <div className='canvas-hint'>Click round the area · double-click or Enter ends</div>}
      {tool === 'set_scale' && <div className='canvas-hint'>Drag along a length you know on the picture · Esc to stop</div>}
      {(tool === 'curve' || tool === 'polyline') && <div className='canvas-hint'>Click each point · double-click or Enter ends · click the first point to close</div>}
      {editing && <TextEditor key={idOf(editing)} it={editing} scene={scene} view={view} done={finishText} />}
      {menu && <Popup entries={contextEntries(topAt(menu.at))} anchor={menu.rect} cmd={cmd} onClose={() => setMenu(null)} />}
    </div>
  )
}

// Black would be lost on a micrograph: yellow, unless a colour was picked.
const measurePen = (s: Scene, p: Pt, pen: PenDict): PenDict => ({ ...pen, ...(pictureAt(s, p) && /^#ff(1a1a1a|000000)$/i.test(pen.color) ? { color: '#ffffd21f' } : {}) })
// A group of many shapes shows where it is held, not every place.
const isBig = (it: Item) => it.type === 'group' && it.children.length > 400
const inside = (p: Pt, r: Rect) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h
const sizeText = (s: Scene, px: number) => `${(px / s.dpi * 25.4).toFixed(1)} mm`

function cursorOf(role: string, it: Item | undefined): string {
  if (role === 'rotate') return 'grab'
  const order = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw']
  const i = order.indexOf(role)
  if (i < 0) return 'crosshair'
  return order[(i + Math.round((it?.rotation ?? 0) / 45) + 8) % 8] + '-resize'
}

function Outline({ it, sx, sy, orbit }: { it: Item, sx: (x: number) => number, sy: (y: number) => number, orbit: boolean }) {
  if (isLine(it)) return null
  const m = itemToParent(it)
  const r = boundingRect(it)
  const p = [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]].map(([x, y]) => `${sx(m[0] * x + m[2] * y + m[4])},${sy(m[1] * x + m[3] * y + m[5])}`)
  return <polygon className={'outline' + (orbit ? ' orbit' : '')} points={p.join(' ')} />
}

function CropMask({ it, crop, sx, sy }: { it: Item, crop: Rect, sx: (x: number) => number, sy: (y: number) => number }) {
  const m = itemToParent(it)
  const q = (r: Rect) => [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]].map(([x, y]) => `${sx(m[0] * x + m[2] * y + m[4])} ${sy(m[1] * x + m[3] * y + m[5])}`)
  return <><path className='crop-mask' fillRule='evenodd' d={`M${q(boundingRect(it)).join('L')}Z M${q(crop).join('L')}Z`} /><path className='crop-frame' d={`M${q(crop).join('L')}Z`} /></>
}

function Grid({ scene, view, size }: { scene: Scene, view: View, size: { w: number, h: number } }) {
  let g = gridSize(scene)
  // Lines that would run together are drawn every 2nd, 10th…
  for (let k = 0; g * view.z < 7 && k < 12; k++) g *= k % 2 ? 5 : 2
  const r = scene.infinite ? { x: view.x, y: view.y, w: size.w / view.z, h: size.h / view.z } : { x: 0, y: 0, w: scene.width, h: scene.height }
  const line = 1 / view.z
  return <>
    <defs>
      <pattern id='grid1' width={g} height={g} patternUnits='userSpaceOnUse'><path d={`M${g} 0 H0 V${g}`} fill='none' stroke='#2a6fb8' strokeOpacity={0.2} strokeWidth={line} /></pattern>
      <pattern id='grid5' width={g * 5} height={g * 5} patternUnits='userSpaceOnUse'><path d={`M${g * 5} 0 H0 V${g * 5}`} fill='none' stroke='#2a6fb8' strokeOpacity={0.3} strokeWidth={line * 1.2} /></pattern>
    </defs>
    <rect {...{ x: r.x, y: r.y, width: r.w, height: r.h }} fill='url(#grid1)' /><rect {...{ x: r.x, y: r.y, width: r.w, height: r.h }} fill='url(#grid5)' />
  </>
}

// Typing on the page: a text where it stands, or a shape's label in its middle.
function TextEditor({ it, scene, view, done }: { it: Item, scene: Scene, view: View, done: () => void }) {
  const [, setN] = useState(0)
  const area = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { const a = area.current; a?.focus(); a?.select() }, [])
  const text = it.type === 'text'
  const lab = !text ? labelOf(it as BoxItem) : null
  const m = itemToParent(it)
  const b = text ? textBounds(it as TextItem) : boundingRect(it)
  const f = text ? { family: it.family, px: it.size, bold: it.bold, italic: it.italic, color: it.color }
    : { family: lab?.family ?? 'Helvetica', px: lab?.size ?? 14, bold: !!lab?.bold, italic: !!lab?.italic, color: lab?.color ?? '#1a1a1a' }
  const value = text ? it.text : (it as { label?: string }).label ?? ''
  const w = text ? Math.max(b.w + f.px * 2, f.px * 6) : b.w
  const z = view.z
  return (
    <textarea ref={area} className={'text-edit' + (text ? '' : ' label')} spellCheck={false} value={value} aria-label={text ? 'Text' : 'Label'}
      onPointerDown={e => e.stopPropagation()} onDoubleClick={e => e.stopPropagation()}
      onChange={e => { if (text) it.text = e.target.value; else (it as { label?: string }).label = e.target.value; touch(it); setN(n => n + 1); redraw() }}
      onBlur={done} onKeyDown={e => { e.stopPropagation(); if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) { e.preventDefault(); done() } }}
      style={{ width: w, height: Math.max(b.h, f.px * 1.6), left: 0, top: 0, transformOrigin: '0 0',
        transform: `matrix(${m[0] * z},${m[1] * z},${m[2] * z},${m[3] * z},${(m[4] - view.x) * z},${(m[5] - view.y) * z}) translate(${b.x}px,${b.y}px)`,
        padding: text ? 4 : `${Math.max(0, (b.h - f.px * 1.2 * value.split('\n').length) / 2)}px 4px 0`,
        font: `${f.italic ? 'italic ' : ''}${f.bold ? 'bold ' : ''}${f.px}px ${cssFamily(f.family)}`, color: colorName(color(f.color)), outlineWidth: 1.5 / (z * Math.max(0.01, Math.hypot(m[0], m[1]))) }}
      data-dpi={scene.dpi} />
  )
}

// ── pixels: the bucket and the colour picker ──
async function picture(s: Scene, r: Rect, w: number, h: number): Promise<ImageData | null> {
  const c = await svgToCanvas(sceneToSvg(s, r, w, h), w, h)
  return c?.getContext('2d')?.getImageData(0, 0, w, h) ?? null
}
// Fill the area the outlines enclose: on a shape that is hollow, the shape
// itself takes the colour; else a new shape is made of the area.
async function bucketFill(s: Scene, p: Pt, make: boolean): Promise<void> {
  const st = getState().style
  const over = liveItems(s).filter(it => !isLine(it) && 'brush' in it && inside(p, inkRect(it)))
  const direct = over.reverse().find(it => it.type !== 'path' && hitItem({ ...it, brush: { color: '#000000' } } as Item, p, 0))
  if (direct && !make) {
    const was = getState().sel
    setState({ sel: [direct] })
    setFill({ fillColor: st.fillColor })
    setState({ sel: was })
    return
  }
  const k = Math.min(1, 1400 / Math.max(s.width, s.height))
  const [w, h] = [Math.round(s.width * k), Math.round(s.height * k)]
  const img = await picture(s, { x: 0, y: 0, w: s.width, h: s.height }, w, h)
  const [x, y] = [Math.trunc(p.x * k), Math.trunc(p.y * k)]
  if (!img || x < 0 || y < 0 || x >= w || y >= h) return
  const cmds: Cmd[] = []
  const g = 0.6
  for (const [ry, xl, xr] of mergeRuns(floodRuns(img, x, y, 40))) {
    const [a, b, c, d] = [(xl - g) / k, (ry[0] - g) / k, (xr + 1 + g) / k, (ry[1] + 1 + g) / k]
    cmds.push(['M', a, b], ['L', c, b], ['L', c, d], ['L', a, d], ['L', a, b])
  }
  if (!cmds.length) return
  const it = makePath(cmds, { color: '#ff000000', width: 1, none: true }, { color: colorArgb(color(st.fillColor)) })
  it.z = Math.min(0, ...s.items.map(i => i.z)) - 1
  centerOrigin(it)
  s.items.push(it)
  capture()
}
async function pickColor(s: Scene, p: Pt, stroke: boolean): Promise<void> {
  const d = (await picture(s, { x: p.x, y: p.y, w: 0.5, h: 0.5 }, 1, 1))?.data
  if (!d) return
  const name = '#' + [d[0], d[1], d[2]].map(v => v.toString(16).padStart(2, '0')).join('')
  if (stroke) setPen({ color: colorArgb(color(name)) })
  else setFill({ fillColor: name, fillStyle: 'solid' })
  setSettings({ colors: [name, ...getState().settings.colors.filter(c => c !== name)].slice(0, 12) })
  toast(`${name} is now the ${stroke ? 'line' : 'fill'} colour`)
}
