// The kPaint icon and splash picture, drawn from code:
//   node --disable-warning=ExperimentalWarning scripts/icon/make.mjs [icon|splash]
// writes public/icon.png (1024 px) and public/splash.png (1280 x 720). Then
//   npx tauri icon public/icon.png
// makes every size of the packages. Needs Google Chrome, which draws them.
// GPL-3.0-or-later: see LICENSE.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const r = v => Math.round(v * 10) / 10

// ---- a small orthographic view -------------------------------------------
const AZ = 0.42, EL = 0.66, K = 3.2, OX = 512, OY = 418
const [ca, sa, ce, se] = [Math.cos(AZ), Math.sin(AZ), Math.cos(EL), Math.sin(EL)]
const at = (x, y, z = 0) => [OX + K * (x * ca + y * sa), OY + K * ((-x * sa + y * ca) * -se - z * ce)]
const p2 = p => `${r(p[0])} ${r(p[1])}`
const poly = pts => 'M' + pts.map(p2).join('L') + 'Z'
const mix = (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('')

// A smooth closed curve through points (Catmull-Rom), as many points.
function smooth(pts, n = 16) {
  const out = []
  for (let i = 0; i < pts.length; i++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map(k => pts[(i + k + pts.length) % pts.length])
    for (let j = 0; j < n; j++) {
      const t = j / n
      out.push([0, 1].map(q => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3)))
    }
  }
  return out
}
// The wall of a slab under an outline, the faces turned to us, lit.
function wall(pts, z0, z1, light, dark, inside = false) {
  let area = 0
  pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; area += p[0] * q[1] - q[0] * p[1] })
  const turn = (area > 0 ? 1 : -1) * (inside ? -1 : 1)
  return pts.map((p, i) => {
    const q = pts[(i + 1) % pts.length]
    const [nx, ny] = [(q[1] - p[1]) * turn, -(q[0] - p[0]) * turn]
    const l = Math.hypot(nx, ny) || 1
    if ((-nx * sa + ny * ca) / l > 0.02) return ''
    const lit = Math.max(0, (-nx * 0.75 - ny * 0.45) / l)
    const c = mix(dark, light, lit)
    return `<path d="${poly([at(...p, z1), at(...q, z1), at(...q, z0), at(...p, z0)])}" fill="${c}" stroke="${c}" stroke-width="1"/>`
  }).join('')
}
let ids = 0
function dome(x, y, rad, h, c) {
  const id = `d${ids++}`
  const [cx, cy] = at(x, y, 0)
  const [rx, low, high] = [rad * K, rad * K * se, rad * K * Math.hypot(h * ce, se)]
  const light = mix(c, '#ffffff', 0.62), dark = mix(c, '#101018', 0.42)
  return `<ellipse cx="${r(cx + 7)}" cy="${r(cy + 7)}" rx="${r(rx * 1.06)}" ry="${r(low * 1.08)}" fill="#1c2130" opacity=".34" filter="url(#soft)"/>
  <radialGradient id="${id}" cx=".34" cy=".25" r=".8"><stop offset="0" stop-color="${light}"/><stop offset=".38" stop-color="${c}"/><stop offset="1" stop-color="${dark}"/></radialGradient>
  <path d="M${r(cx - rx)} ${r(cy)}A${r(rx)} ${r(high)} 0 0 1 ${r(cx + rx)} ${r(cy)}A${r(rx)} ${r(low)} 0 0 1 ${r(cx - rx)} ${r(cy)}Z" fill="url(#${id})" stroke="${mix(c, '#101018', 0.6)}" stroke-width="2"/>
  <ellipse cx="${r(cx - rx * 0.3)}" cy="${r(cy - high * 0.52)}" rx="${r(rx * 0.25)}" ry="${r(high * 0.15)}" fill="#fff" opacity=".7" transform="rotate(-24 ${r(cx - rx * 0.3)} ${r(cy - high * 0.52)})"/>`
}
// A brush from its point to the end of its handle, both on the screen.
function brush(tip, end, w) {
  const len = Math.hypot(end[0] - tip[0], end[1] - tip[1]), deg = Math.atan2(end[1] - tip[1], end[0] - tip[0]) * 180 / Math.PI
  const L = f => r(f * len)
  const across = (id, stops) => `<linearGradient id="${id}" x1="0" y1="${-w}" x2="0" y2="${w}" gradientUnits="userSpaceOnUse">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>`
  return `<g transform="translate(${p2(tip)}) rotate(${r(deg)})">
  ${across('bh', [[0, '#5b6474'], [0.2, '#1b202b'], [0.52, '#3e4858'], [0.7, '#b8c2d2'], [0.82, '#4e596b'], [1, '#141822']])}
  ${across('bf', [[0, '#8d95a3'], [0.25, '#5a6270'], [0.55, '#c9cfd9'], [0.72, '#ffffff'], [0.86, '#a9b1be'], [1, '#565e6b']])}
  ${across('bb', [[0, '#174a94'], [0.35, '#2767c0'], [0.7, '#7db4ff'], [1, '#1d57ab']])}
  <path d="M0 0C${L(0.05)} ${-w * 0.5} ${L(0.1)} ${-w * 1.12} ${L(0.25)} ${-w * 0.82}L${L(0.25)} ${w * 0.82}C${L(0.1)} ${w * 1.12} ${L(0.05)} ${w * 0.5} 0 0Z" fill="url(#bb)" stroke="#0f3263" stroke-width="2.5"/>
  <path d="M${L(0.07)} ${-w * 0.14}Q${L(0.15)} ${-w * 0.4} ${L(0.24)} ${-w * 0.34}M${L(0.07)} ${w * 0.16}Q${L(0.15)} ${w * 0.2} ${L(0.24)} ${w * 0.18}" fill="none" stroke="#0f3263" stroke-width="2.2" opacity=".6"/>
  <path d="M${L(0.24)} ${-w * 0.86}L${L(0.43)} ${-w * 0.62}V${w * 0.62}L${L(0.24)} ${w * 0.86}Z" fill="url(#bf)" stroke="#3d4450" stroke-width="2.5"/>
  <path d="M${L(0.29)} ${-w * 0.8}V${w * 0.8}M${L(0.38)} ${-w * 0.68}V${w * 0.68}" stroke="#3d4450" stroke-width="2.2" opacity=".55"/>
  <path d="M${L(0.43)} ${-w * 0.6}C${L(0.52)} ${-w * 0.92} ${L(0.6)} ${-w * 0.7} ${L(0.97)} ${-w * 0.28}Q${L(1)} 0 ${L(0.97)} ${w * 0.28}C${L(0.6)} ${w * 0.7} ${L(0.52)} ${w * 0.92} ${L(0.43)} ${w * 0.6}Z" fill="url(#bh)" stroke="#10131a" stroke-width="2.5"/></g>`
}

function palette() {
  const outline = smooth([[-104, -22], [-92, 34], [-46, 66], [14, 70], [70, 54], [106, 14], [100, -30], [62, -50], [34, -34], [12, -46], [-22, -70], [-72, -62]])
  const hole = Array.from({ length: 48 }, (_, i) => { const a = i / 48 * 2 * Math.PI; return [-52 + 15 * Math.cos(a), -28 + 12 * Math.sin(a)] })
  const top = 'M' + outline.map(p => p2(at(...p))).join('L') + 'Z' + 'M' + hole.map(p => p2(at(...p))).join('L') + 'Z'
  const stroke = 'M' + [[4, 0], [22, 8], [40, 0], [40, -14], [56, -26], [80, -18]].map((p, i, all) => {
    if (!i) return p2(at(...p))
    const [a, b, c, d] = [all[Math.max(0, i - 2)], all[i - 1], p, all[Math.min(all.length - 1, i + 1)]]
    return `C${p2(at(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6))} ${p2(at(c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6))} ${p2(at(...c))}`
  }).join('')
  const tip = at(4, 0, 0)
  return `<path d="${poly(outline.map(p => at(...p, -13)))}" transform="translate(14 26)" fill="#0c0f16" opacity=".62" filter="url(#shadow)"/>
  ${wall(outline, -13, 0, '#b9bec9', '#6d7380')}
  <clipPath id="hc"><path d="${poly(hole.map(p => at(...p)))}"/></clipPath>
  <g clip-path="url(#hc)">${wall(hole, -13, 0, '#a2a8b4', '#5c626f', true)}</g>
  <path d="${top}" fill="url(#board)" fill-rule="evenodd" stroke="#3a4050" stroke-width="2.5"/>
  ${dome(-76, 8, 14, 0.62, '#e5484d')}${dome(-54, 37, 15, 0.62, '#f08a24')}${dome(-17, 51, 15, 0.62, '#3fae5a')}${dome(54, 37, 15, 0.62, '#3b7be0')}${dome(84, 11, 15, 0.62, '#8b57d6')}
  <path d="${stroke}" fill="none" stroke="#123d7a" stroke-width="35" stroke-linecap="round" opacity=".55" transform="translate(3 5)"/>
  <path d="${stroke}" fill="none" stroke="#2f7de0" stroke-width="32" stroke-linecap="round"/>
  <path d="${stroke}" fill="none" stroke="#a9d0ff" stroke-width="8" stroke-linecap="round" opacity=".75" transform="translate(-3 -7)"/>
  <g transform="translate(20 44)" opacity=".4" filter="url(#soft)"><path d="M${p2(tip)}L${p2(at(40, -34))}" stroke="#141824" stroke-width="22" stroke-linecap="round"/></g>
  ${brush(tip, [tip[0] + 300, tip[1] - 300], 30)}`
}
const DEFS = `<filter id="shadow" x="-20%" y="-20%" width="140%" height="150%"><feGaussianBlur stdDeviation="16"/></filter><filter id="soft" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="5"/></filter>
  <linearGradient id="board" x1="0" y1="0" x2=".8" y2="1"><stop offset="0" stop-color="#f4f5f8"/><stop offset="1" stop-color="#bfc4cf"/></linearGradient>`
export const iconSvg = () => `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024"><defs>${DEFS}
  <linearGradient id="tile" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffdb4d"/><stop offset=".5" stop-color="#f0b010"/><stop offset="1" stop-color="#b87400"/></linearGradient>
  <radialGradient id="glow" cx=".55" cy=".22" r=".62"><stop offset="0" stop-color="#fff3b0" stop-opacity=".75"/><stop offset="1" stop-color="#fff3b0" stop-opacity="0"/></radialGradient></defs>
  <rect x="50" y="50" width="924" height="924" rx="196" fill="url(#tile)"/><rect x="50" y="50" width="924" height="924" rx="196" fill="url(#glow)"/>
  <rect x="50" y="50" width="924" height="924" rx="196" fill="none" stroke="#6b4300" stroke-width="8"/>
  ${palette()}
  <g font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="216" text-anchor="middle"><text x="520" y="909" fill="#6b4300">kPaint</text><text x="512" y="901" fill="#fff">kPaint</text></g></svg>`

async function splashSvg() {
  const { newScene } = await import('../../src/core/paint/paintModel.ts')
  const { itemPrims, primsToSvg } = await import('../../src/core/paint/paintRender.ts')
  const { build, fromKey } = await import('../../src/app/insert.ts')
  const { inkRect } = await import('../../src/app/doc.ts')
  const put = (key, x, y, size, o = {}) => {
    const s = Object.assign(newScene(1280, 720), { dpi: 96 })
    const it = build({ ...fromKey(key), ...(key.startsWith('molecule') ? { repr: '3d' } : {}), ...o }, s, { x: 0, y: 0 }, size)
    const b = inkRect(it)
    const k = size / Math.max(b.w, b.h)
    return `<g filter="url(#cast)"><g transform="translate(${x} ${y}) scale(${r(k * 1000) / 1000}) translate(${r(-b.x - b.w / 2)} ${r(-b.y - b.h / 2)})">${primsToSvg([itemPrims(it)], key.replace(/\W/g, ''))}</g></g>`
  }
  // The board: a sheet of squared paper, seen as the icon's palette is.
  const G = (x, y) => [905 + 62 * x + 26 * y, 420 - 17 * x + 44 * y]
  const grid = []
  for (let i = -5; i <= 5; i++) grid.push(`M${p2(G(i, -5.4))}L${p2(G(i, 5.4))}`)
  for (let j = -5; j <= 5; j++) grid.push(`M${p2(G(-5.6, j))}L${p2(G(5.6, j))}`)
  const sheet = [G(-5.6, -5.4), G(5.6, -5.4), G(5.6, 5.4), G(-5.6, 5.4)]
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720"><defs>
  <linearGradient id="bg" x1="0" y1="0" x2=".9" y2="1"><stop offset="0" stop-color="#3c3a34"/><stop offset="1" stop-color="#171510"/></linearGradient>
  <radialGradient id="glow" cx=".7" cy=".45" r=".6"><stop offset="0" stop-color="#e6b325" stop-opacity=".2"/><stop offset="1" stop-color="#e6b325" stop-opacity="0"/></radialGradient>
  <linearGradient id="paper" x1="0" y1="0" x2=".4" y2="1"><stop offset="0" stop-color="#fdfcf8"/><stop offset="1" stop-color="#ddd9cc"/></linearGradient>
  <filter id="cast" x="-20%" y="-20%" width="150%" height="150%"><feDropShadow dx="7" dy="10" stdDeviation="7" flood-color="#1a160a" flood-opacity=".38"/></filter></defs>
  <rect width="1280" height="720" fill="url(#bg)"/><rect width="1280" height="720" fill="url(#glow)"/>
  <path d="${poly(sheet)}" transform="translate(0 16)" fill="#8f8a7a"/><path d="${poly(sheet)}" fill="url(#paper)"/><path d="${grid.join('')}" stroke="#b9b29a" stroke-width="1.2" opacity=".6"/>
  ${put('crystal:nacl', 1010, 168, 175)}${put('solid:gaussian', 780, 235, 235)}${put('molecule:caffeine', 1120, 395, 205)}${put('labware:erlenmeyer', 640, 420, 170)}${put('solid:torus', 880, 435, 160)}${put('optics:laser', 770, 588, 190)}${put('solid:gear', 1050, 575, 165)}
  <g font-family="Helvetica, Arial, sans-serif"><text x="64" y="330" font-size="104" font-weight="700" fill="#fff">kPaint</text><rect x="68" y="360" width="92" height="7" rx="3.5" fill="#e6b325"/>
  <text x="68" y="418" font-size="30" fill="#e9e4d3">Scientific drawing</text><text x="68" y="660" font-size="20" fill="#a59e88">Part of the Kherve office</text></g></svg>`
}

function render(svg, w, h, out) {
  const dir = mkdtempSync(join(tmpdir(), 'kpaint-icon-'))
  const page = join(dir, 'p.html')
  writeFileSync(page, `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:transparent}svg{display:block}</style>${svg}`)
  execFileSync(CHROME, ['--headless=new', `--user-data-dir=${join(dir, 'profile')}`, '--no-first-run', '--hide-scrollbars', '--force-device-scale-factor=1', '--default-background-color=00000000', `--window-size=${w},${h}`, `--screenshot=${out}`, 'file://' + page], { stdio: 'ignore', timeout: 60000 })
  rmSync(dir, { recursive: true, force: true })
  console.log(out)
}
const root = new URL('../../', import.meta.url).pathname
const what = process.argv[2]
if (what !== 'splash') render(iconSvg(), 1024, 1024, root + 'public/icon.png')
if (what !== 'icon') render(await splashSvg(), 1280, 720, root + 'public/splash.png')
