// The pictures of docs/user-guide/images, taken from the running app:
//   npm run dev                        (http://localhost:5178)
//   node scripts/guide/shots.mjs [name…]
// Drives a headless Chrome over the DevTools protocol, so nothing shows on
// the desktop. Numbered marks are put on the page before the picture.
// GPL-3.0-or-later: see LICENSE.
import { spawn } from 'node:child_process'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const URL_ = process.env.KPAINT_URL ?? 'http://localhost:5178/?titlebar=mac'
const OUT = new URL('../../docs/user-guide/images/', import.meta.url).pathname
const only = process.argv.slice(2)
// Several runs side by side: a port each (KPAINT_PORT).
const PORT = process.env.KPAINT_PORT ?? '9377'
const [W, H] = [1360, 850]
const wait = ms => new Promise(r => setTimeout(r, ms))
mkdirSync(OUT, { recursive: true })

const profile = mkdtempSync(join(tmpdir(), 'kpaint-guide-'))
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=' + PORT, `--user-data-dir=${profile}`, `--window-size=${W},${H}`, '--no-first-run', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' })
let page
for (let i = 0; i < 60 && !page; i++) { try { page = (await (await fetch('http://127.0.0.1:' + PORT + '/json')).json()).find(t => t.type === 'page') } catch { /* not up yet */ } if (!page) await wait(150) }
const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise(r => { ws.onopen = r })
let n = 0
const waiting = new Map()
ws.onmessage = m => {
  const d = JSON.parse(m.data)
  if (d.id) { waiting.get(d.id)?.(d); waiting.delete(d.id) }
  // Leaving a changed drawing asks first.
  if (d.method === 'Page.javascriptDialogOpening') void send('Page.handleJavaScriptDialog', { accept: true })
  if (d.method === 'Runtime.exceptionThrown') console.log('[page]', JSON.stringify(d.params.exceptionDetails).slice(0, 300))
}
const send = (method, params = {}) => new Promise(r => { n++; waiting.set(n, r); ws.send(JSON.stringify({ id: n, method, params })) })
const ev = async code => {
  const r = await send('Runtime.evaluate', { expression: `(async () => { ${code} })()`, awaitPromise: true, returnByValue: true })
  if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails.exception?.description ?? r.result.exceptionDetails).slice(0, 500))
  return r.result.result.value
}
const mouse = (type, x, y, o = {}) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' || o.move ? 0 : 1, clickCount: o.n ?? 1 })
const click = async (x, y, k = 1) => { await mouse('mouseMoved', x, y, { move: true }); for (let i = 1; i <= k; i++) { await mouse('mousePressed', x, y, { n: i }); await mouse('mouseReleased', x, y, { n: i }) } await wait(80) }
const drag = async (x1, y1, x2, y2, hold = false) => { await mouse('mouseMoved', x1, y1, { move: true }); await mouse('mousePressed', x1, y1); for (let i = 1; i <= 8; i++) await mouse('mouseMoved', x1 + (x2 - x1) * i / 8, y1 + (y2 - y1) * i / 8); if (!hold) await mouse('mouseReleased', x2, y2); await wait(80) }
const stroke = async pts => { await mouse('mouseMoved', ...pts[0], { move: true }); await mouse('mousePressed', ...pts[0]); for (const p of pts) { await mouse('mouseMoved', ...p); await wait(8) } await mouse('mouseReleased', ...pts.at(-1)); await wait(120) }
const type = async text => { await send('Input.insertText', { text }); await wait(250) }
const run = async id => { await ev(`await __kpaint.runAction(${JSON.stringify(id)})`); await wait(220) }
const tab = async name => { await ev(`[...document.querySelectorAll('[role=tab]')].find(b => b.textContent.trim() === ${JSON.stringify(name)})?.click()`); await wait(200) }
// Numbered marks: [selector or [x, y], where] with where one of tl tr bl br c.
const marks = list => ev(`document.querySelectorAll('.gm').forEach(e => e.remove());
  for (const [i, [of, where]] of ${JSON.stringify(list)}.entries()) {
    const e = typeof of === 'string' ? document.querySelector(of) : null
    if (typeof of === 'string' && !e) throw new Error('nothing at ' + of)
    const r = e ? e.getBoundingClientRect() : { left: of[0], right: of[0], top: of[1], bottom: of[1] }
    const x = where === 'c' ? (r.left + r.right) / 2 : where[1] === 'l' ? r.left + 14 : r.right - 14, y = where === 'c' ? (r.top + r.bottom) / 2 : where[0] === 't' ? r.top + 14 : r.bottom - 14
    const m = document.createElement('div'); m.className = 'gm'; m.textContent = i + 1
    m.style.cssText = 'position:fixed;z-index:99999;width:26px;height:26px;margin:-13px 0 0 -13px;border-radius:50%;background:#e6b325;color:#1c1705;font:700 15px/26px Helvetica,Arial;text-align:center;box-shadow:0 0 0 2px #fff,0 2px 7px rgba(0,0,0,.45);left:' + x + 'px;top:' + y + 'px'
    document.body.append(m)
  }`)
async function shot(name, sel, pad = 0) {
  await wait(250)
  const clip = sel ? await ev(`const r = ${Array.isArray(sel) ? `{left:${sel[0]},top:${sel[1]},width:${sel[2]},height:${sel[3]}}` : `document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect()`}; return { x: Math.max(0, r.left - ${pad}), y: Math.max(0, r.top - ${pad}), width: r.width + ${2 * pad}, height: r.height + ${2 * pad}, scale: 1 }`) : undefined
  const r = await send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip } : {}) })
  writeFileSync(join(OUT, name + '.png'), Buffer.from(r.result.data, 'base64'))
  await ev(`document.querySelectorAll('.gm').forEach(e => e.remove())`)
  console.log(name)
}
const fresh = async (preset = 'acs2', theme = 'light') => {
  // The last picture's drawing is not offered back over this one.
  await ev(`localStorage.removeItem('kpaint.recovery'); window.__kpaint?.doc.markSaved()`).catch(() => {}); await wait(100)
  await send('Page.navigate', { url: URL_ })
  await wait(900)
  for (let i = 0; i < 40; i++) { if (await ev('return !!window.__kpaint').catch(() => false)) break; await wait(150) }
  await run(theme)
  if (preset) await run('new:' + preset)
  await wait(350)
}
// Put objects down by key: [key, x mm, y mm, longer side mm, changes of the tag].
const place = list => ev(`const I = await import('/src/app/insert.ts'), S = await import('/src/core/three/solids.ts'), M = await import('/src/core/three/models.ts'), D = __kpaint.doc
  const mm = __kpaint.getState().scene.dpi / 25.4
  for (const [key, x, y, size, change] of ${JSON.stringify(list)}) {
    const p = { ...I.fromKey(key), ...(change?.repr ? { repr: change.repr } : {}) }
    const it = I.put(p, { x: x * mm, y: y * mm }, size * mm)
    if (change && !change.repr) { if (key.startsWith('solid')) S.changeSolid(it, change); else M.changeModel(it, change); D.touch(it); D.capture() }
  }
  D.select([]); __kpaint.setState({ tool: 'pointer', placing: null })`)
// Where a point of the page (mm) is in the window.
const at = (x, y) => ev(`const V = document.querySelector('.canvas-art'), m = V.getScreenCTM(), k = __kpaint.getState().scene.dpi / 25.4; const p = new DOMPoint(${x} * k, ${y} * k).matrixTransform(m); return [p.x, p.y]`)

// A made-up micrograph with its scale bar, a button by its words, a key.
const pic = (x, y, w, seed = 1) => ev(`const c = document.createElement('canvas'); c.width = 600; c.height = 450; const g = c.getContext('2d'); g.fillStyle = '#3a3d42'; g.fillRect(0,0,600,450)
  let r = ${seed} * 7919; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 70; i++) { const X = rnd()*600, Y = rnd()*400, R = 12+rnd()*34; const q = g.createRadialGradient(X-R/3,Y-R/3,2,X,Y,R); q.addColorStop(0,'#e8e8ea'); q.addColorStop(1,'#6b6f76'); g.fillStyle = q; g.beginPath(); g.arc(X,Y,R,0,7); g.fill() }
  g.fillStyle = '#000'; g.fillRect(0,415,600,35); g.fillStyle = '#fff'; g.fillRect(430,436,120,5); g.font = '18px Arial'; g.fillText('10 µm', 465, 431)
  const b = await new Promise(r => c.toBlob(r)); const I = await import('/src/app/insert.ts'); const k = __kpaint.getState().scene.dpi / 25.4
  await I.putPicture('sem.png', b, { x: ${x} * k, y: ${y} * k }); const D = __kpaint.doc, it = __kpaint.getState().sel[0]; D.resizeTo(it, ${w} * k, ${w} * 0.75 * k); D.moveTo(it, (${x} - ${w} / 2) * k, (${y} - ${w} * 0.375) * k); D.select([])`)
const btn = t => ev(`[...document.querySelectorAll('button')].find(b => b.textContent.trim().startsWith(${JSON.stringify(t)}))?.click()`)
const key = async k => { await send('Input.dispatchKeyEvent', { type: 'keyDown', key: k }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k }); await wait(150) }

const SHOTS = {
  async start() { await fresh(null); await wait(900); await shot('start') },
  async window() {
    await fresh(); await run('example:bench'); await wait(500)
    await marks([['.titlebar', 'tl'], ['.tb-right input', 'tr'], ['.ribbon', 'bl'], ['.ob', 'bl'], ['.canvas', 'bl'], ['.panel:not(.ob)', 'bl'], ['.statusbar', 'tl']])
    await shot('window')
  },
  async dark() { await fresh('acs2', 'dark'); await run('example:uhv'); await wait(500); await shot('dark') },
  async search() { await fresh(); await run('example:abstract'); const [x, y] = await ev(`const r = document.querySelector('.tb-right input').getBoundingClientRect(); return [r.left + 60, r.top + r.height / 2]`); await click(x, y); await type('pump'); await shot('search', [W - 560, 0, 560, 400]) },
  async tabs() { for (const t of ['Home', 'Draw', 'Objects', 'Figure', '3D', 'Chemistry', 'Arrange', 'Page', 'View']) { await (t === 'Home' ? fresh() : null); await tab(t); await shot('tab-' + t.toLowerCase(), '.ribbon') } },
  async shapes() {
    await fresh()
    await run('tool:roundrect'); await drag(...await at(18, 22), ...await at(58, 46))
    await click(...await at(38, 34), 2); await type('Sample'); await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape' })
    await run('tool:ellipse'); await drag(...await at(88, 20), ...await at(128, 48))
    await run('tool:arrow'); await drag(...await at(59, 34), ...await at(87, 34))
    await run('tool:hexagon'); await drag(...await at(24, 62), ...await at(52, 90))
    await run('tool:star'); await drag(...await at(66, 62), ...await at(94, 90))
    await run('tool:dimension'); await drag(...await at(18, 53), ...await at(58, 53))
    await ev(`(__kpaint.doc).setPen({ width: 14, color: '#ff8b57d6' })`)
    await run('tool:brush'); await stroke(await Promise.all(Array.from({ length: 40 }, (_, i) => at(106 + i * 1.2, 78 + 9 * Math.sin(i / 5)))))
    await ev(`const D = __kpaint.doc, S = __kpaint.getState(), fills = ['#ffdbe7f8', '#fffbe3b0', null, null, '#ffcfe8d4', '#fff6c8c8']; S.scene.items.forEach((it, i) => { if (fills[i] && 'brush' in it) { it.brush = i === 1 ? { gradient: { kind: 'sun', c1: '#ffe0a21b', c2: '#fffff3cf', angle: 0 } } : { color: fills[i] }; D.touch(it) } }); D.capture()`)
    await run('tool:pointer'); await click(...await at(89, 27)); await click(...await at(38, 23))
    await shot('shapes')
  },
  async objects() { await fresh(); await run('browse:vacuum'); await place([['vacuum:chamber', 60, 52, 62], ['vacuum:turbo_pump', 118, 62, 32]]); await run('place:vacuum:gate_valve'); await mouse('mouseMoved', ...await at(145, 36), { move: true }); await shot('objects') },
  async solids() {
    await fresh(); await run('browse:solids')
    await place([['solid:rounded_plate', 24, 28, 34, { color: '#5b8bd6', material: 'plastic' }], ['solid:sphere', 64, 28, 26, { color: '#d9534f', material: 'metal' }], ['solid:cylinder', 104, 28, 32, { color: '#4fa66a', material: 'glass' }], ['solid:gear', 148, 28, 34, { color: '#c9a227', material: 'metal' }],
      ['solid:gaussian', 28, 80, 44], ['solid:layer_stack', 72, 80, 34], ['solid:spring', 108, 80, 32, { material: 'metal' }], ['solid:torus', 148, 82, 34, { color: '#8b57d6' }]])
    await shot('solids')
  },
  async orbit() { await fresh('acs1'); await place([['solid:pillars', 41, 31, 42]]); await click(...await at(41, 33), 2); await drag(...await at(41, 33), ...await at(48, 29)); await shot('orbit', '.canvas') },
  async extrude() {
    await fresh(); await run('tool:star'); await drag(...await at(14, 30), ...await at(54, 70)); await run('extrude'); await wait(200)
    await run('tool:star'); await drag(...await at(14, 30), ...await at(54, 70))
    await ev(`const D = __kpaint.doc, it = __kpaint.getState().scene.items[0]; const mm = 300 / 25.4; D.moveTo(it, 100 * mm, 26 * mm)`)
    await run('tool:arrow'); await drag(...await at(62, 50), ...await at(90, 50)); await ev(`(__kpaint.doc).select([])`); await shot('extrude', '.canvas')
  },
  async molecule() { await fresh(); await run('molecule'); await type('ibuprofen'); await shot('molecule', '.kdlg, .dlg', 14) },
  async molecules() {
    await fresh()
    const r = ['3d', 'skeletal', 'structural', 'lewis', 'condensed', 'formula']
    await place(r.map((m, i) => ['molecule:ethanol', 32 + (i % 3) * 57, 30 + Math.floor(i / 3) * 50, 36, { repr: m }])); await shot('molecules', '.canvas')
  },
  async crystals() { await fresh(); await run('browse:crystals'); await place([['crystal:nacl', 30, 34, 42], ['crystal:diamond', 88, 34, 42], ['crystal:perovskite', 146, 34, 42], ['crystal:fcc', 42, 84, 40], ['crystal:bcc', 120, 82, 42, { cells: [2, 2, 1] }]]); await shot('crystals') },
  async reaction() { await fresh(); await run('reaction'); await type('ethanol + O2 -> CO2 + H2O'); await ev(`[...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Balance')?.click()`); await wait(250); await shot('reaction', '.kdlg, .dlg', 14) },
  async skeleton() {
    // 4-hydroxyacetophenone, bond by bond.
    await fresh(); await run('tool:chem_benzene'); await click(...await at(89, 55)); await run('tool:pointer'); await ev(`__kpaint.doc.select([__kpaint.getState().scene.items[0]])`)
    await ev(`window.dispatchEvent(new CustomEvent('kpaint-zoom', { detail: 1.3 }))`); await wait(300)
    const bond = async (t, a, b) => { await run('tool:' + t); await drag(...await at(...a), ...await at(...b)) }
    await bond('chem_single', [94.2, 52], [99.4, 49]); await bond('chem_single', [83.8, 58], [78.6, 61]); await bond('chem_double', [99.4, 49], [99.4, 43]); await bond('chem_single', [99.4, 49], [104.6, 52])
    await run('atom:O'); await click(...await at(99.4, 42.6)); await run('atom:OH'); await click(...await at(78.4, 61.2)); await run('tool:pointer'); await ev(`__kpaint.doc.select([])`)
    await tab('Chemistry'); await shot('skeleton')
  },
  async arrange() { await fresh(); await run('example:synthesis'); await wait(300); await run('items_panel'); await click(...await at(53, 34)); await tab('Arrange'); await shot('arrange') },
  async graph() {
    await fresh('acs1'); await run('plot'); await wait(300)
    const rows = ['Time (s)\tSignal (V)\tSD\tModel']; for (let i = 0; i < 12; i++) rows.push([i, (3 + 2 * Math.sin(i / 2)).toFixed(2), 0.3, (3.2 + 1.9 * Math.sin(i / 2 + .2)).toFixed(2)].join('\t'))
    await ev(`document.querySelector('.plot-data').focus()`); await type(rows.join('\n')); await wait(300); await btn('Curves'); await wait(200); await shot('graph', '.kdlg', 14)
  },
  async equation() {
    await fresh('acs1'); await run('equation'); await wait(900); await btn('LaTeX'); await wait(200)
    await ev(`const t = document.querySelector('.eqed-latex'); t.focus(); t.select()`); await type(String.raw`I(E) = \frac{A}{\sqrt{2\pi}\,\sigma} \int_0^{\infty} e^{-\frac{(E-E_0)^2}{2\sigma^2}}\,dE`); await wait(500); await shot('equation', '.kdlg, .dlg', 14)
  },
  async scale() { await fresh('acs1'); await pic(41, 31, 70); await run('tool:set_scale'); await drag(...await at(6 + 70 * 430 / 600, 31 - 26.25 + 52.5 * 438 / 450), ...await at(6 + 70 * 550 / 600, 31 - 26.25 + 52.5 * 438 / 450)); await type('10'); await wait(300); await shot('scale') },
  async structure() {
    await fresh('acs1'); await ev(`const { openStructure } = await import('/src/app/incoming.ts'); const ops = ['x,y,z','-x+1/2,-y+1/2,z','-y+1/2,x,z','y,-x+1/2,z','-x+1/2,y,-z+1/2'].concat([]).map(o => "'" + o + "'").join('\\n')
      const F = ['x,y,z','x,y+1/2,z+1/2','x+1/2,y,z+1/2','x+1/2,y+1/2,z'].map(o => "'" + o + "'").join('\\n')
      openStructure('ZnS.cif', new TextEncoder().encode('data_ZnS\\n_chemical_name_mineral Sphalerite\\n_cell_length_a 5.409\\n_cell_length_b 5.409\\n_cell_length_c 5.409\\n_cell_angle_alpha 90\\n_cell_angle_beta 90\\n_cell_angle_gamma 90\\nloop_\\n_symmetry_equiv_pos_as_xyz\\n' + F + '\\nloop_\\n_atom_site_label\\n_atom_site_fract_x\\n_atom_site_fract_y\\n_atom_site_fract_z\\nZn 0 0 0\\nS .25 .25 .25\\n'))`); await wait(500); await shot('structure', '.kdlg', 14)
  },
  async check() {
    await fresh('nature1'); await run('tool:rect'); await drag(...await at(8, 10), ...await at(38, 30)); await ev(`const s = __kpaint.getState().scene; s.items[0].pen = { ...s.items[0].pen, width: 0.6 }; const { makeText, centerOrigin } = await import('/src/core/paint/paintModel.ts'); const t = makeText('Sample holder', { size: 15, pos: { x: 130, y: 220 } }); centerOrigin(t); s.items.push(t); __kpaint.doc.capture()`)
    await pic(66, 22, 36); await run('check'); await wait(300); await shot('check', '.kdlg', 14)
  },
  async combine() {
    await fresh('acs1'); await run('tool:ellipse'); await drag(...await at(8, 14), ...await at(30, 36)); await run('tool:rect'); await drag(...await at(22, 21), ...await at(38, 29)); await run('tool:ellipse'); await drag(...await at(48, 14), ...await at(70, 36)); await run('tool:rect'); await drag(...await at(62, 21), ...await at(78, 29))
    await ev(`const D = __kpaint.doc, s = __kpaint.getState().scene; s.items.forEach((it, i) => { it.brush = { color: i % 2 ? '#ff5b8bd6' : '#ffe6a93a' }; D.touch(it) }); D.capture(); D.select([s.items[2], s.items[3]])`); await run('cutout'); await tab('Arrange'); await wait(200); await shot('combine')
  },
  async panels() {
    await fresh('acs2'); await ev(`const k = __kpaint.getState().scene.dpi / 25.4, pt = __kpaint.getState().scene.dpi / 72; const P = await import('/src/core/figure/plot.ts'), F = await import('/src/app/figureTools.ts')
      const rows = ['Binding energy (eV)\\tMeasured\\tFit']; for (let i = 0; i <= 60; i++) { const e = 450 + i * 0.4; const y = 100 + 900 * Math.exp(-((e - 458.8) ** 2) / 1.1) + 430 * Math.exp(-((e - 464.5) ** 2) / 2.2) + (e - 450) * 6; rows.push([e.toFixed(1), Math.round(y + 26 * Math.sin(i * 7.3)), Math.round(y)].join('\\t')) }
      const p = F.firstPlot(P.readTable(rows.join('\\n'))); Object.assign(p, { w: 66 * k, h: 52 * k, legend: 'tr' }); p.x.flip = true; p.y.label = 'Counts'; p.curves[0].kind = 'points'; p.curves[1].kind = 'line'; F.placePlot(p, null, { x: 45 * k, y: 38 * k }); await F.placeEquation('I = I_0\\\\, e^{-d/\\\\lambda\\\\cos\\\\theta}', 14 * pt, null, { x: 45 * k, y: 88 * k })`)
    await pic(132, 38, 76); await ev(`const D = __kpaint.doc, s = __kpaint.getState().scene; D.select([s.items.at(-1)]); const F = await import('/src/app/figureTools.ts'); F.setScale(s.items.at(-1), 10 / 120, 'µm')`)
    await run('scalebar'); await btn('OK'); await ev(`const k = 300 / 25.4, b = __kpaint.getState().scene.items.at(-1); __kpaint.doc.moveTo(b, 98 * k, 55 * k); __kpaint.doc.touch(b); __kpaint.doc.capture(); __kpaint.doc.select([])`); await run('panels'); await btn('OK'); await ev(`__kpaint.doc.select([])`); await tab('Figure'); await wait(300); await shot('figure-panels')
  },
  async page() { await fresh(); await run('page_size'); await shot('page', '.kdlg, .dlg', 14) },
  async export() { await fresh(); await run('example:device'); await run('export'); await wait(400); await shot('export', '.kdlg, .dlg', 14) },
  async builder() { await fresh(); await place([['molecule:acetic acid', 60, 50, 40]]); await ev(`__kpaint.doc.select([__kpaint.getState().scene.items[0]])`); await run('build_molecule'); await wait(300); await shot('builder', '.kdlg', 14) },
  async tilt() { await fresh(); await place([['crystal:simple_cubic', 60, 50, 40, { cells: [3, 3, 1], tilts: { '1,1,0': [0, 0, 22] } }]]); await ev(`__kpaint.doc.select([__kpaint.getState().scene.items[0]])`); await run('tilt_cells'); await ev(`document.querySelectorAll('.tilt-grid button')[4].click()`); await shot('tilt', '.kdlg', 14) },
  async claude() { await fresh(); await run('connect_ai'); await wait(500); await ev(`document.querySelectorAll('.mcp-hosts > div').forEach((e, i) => { if (i < 2) { e.textContent = e.textContent.replace('not installed', i ? 'not connected' : 'connected'); e.classList.remove('mcp-gray') } }); document.querySelector('.mcp-select').textContent = ''; document.querySelector('.mcp-snippet').value = ''`); await shot('claude', '.dlg-mcp', 14) },
  async figures() { for (const f of ['abstract', 'synthesis', 'uhv', 'xps']) { await fresh(); await run('example:' + f); await run('zoom_fit'); await ev(`const { sceneToSvg } = await import('/src/core/paint/paintRender.ts'), s = __kpaint.getState().scene, d = document.createElement('div'); d.id = 'fig'; const w = 1200, h = Math.round(w * s.height / s.width); d.style.cssText = 'position:fixed;left:0;top:0;z-index:9999;background:#fff'; d.innerHTML = sceneToSvg(s, { x: 0, y: 0, w: s.width, h: s.height }, w, h); document.body.append(d)`); await shot('figure-' + f, '#fig') } },
}
try {
  await send('Page.enable'); await send('Runtime.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false })
  for (const [name, f] of Object.entries(SHOTS)) if (!only.length || only.includes(name)) { try { await f() } catch (e) { console.log('FAILED', name, e.message) } }
} finally { ws.close(); chrome.kill(); await wait(400); rmSync(profile, { recursive: true, force: true }) }
