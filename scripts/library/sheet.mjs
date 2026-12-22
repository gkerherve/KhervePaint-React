// Contact sheet of a symbol library, to look at while drawing it:
//   node scripts/library/sheet.mjs <new|solids|models|repr> <library | material | mode> out.png
// GPL-3.0-or-later: see LICENSE.
import { writeFileSync, readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { specToItem } from '../../src/core/paint/paintOps.ts'
import { itemPrims, primsToSvg } from '../../src/core/paint/paintRender.ts'
const [, , which, lib, out] = process.argv
let entries
if (which === 'solids') {
  const { solidSpecs, SOLID_COLORS } = await import('../../src/core/three/solids.ts')
  const { SOLID_CATEGORIES, MESHES } = await import('../../src/core/three/mesh.ts')
  entries = SOLID_CATEGORIES.flatMap(c => c[1]).map((n, i) => [MESHES[n][0], 200, 200, solidSpecs({ name: n, az: -0.56, el: 0.44, color: SOLID_COLORS[i % 9][1], box: 200, material: lib, shadow: true })])
} else if (which === 'models') {
  const { modelSpecs, CRYSTAL_CATEGORIES } = await import('../../src/core/three/models.ts')
  const names = [...CRYSTAL_CATEGORIES.flatMap(c => c[1]), 'water', 'ethanol', 'benzene', 'caffeine', 'aspirin', 'glucose', 'c60']
  entries = [...names.map(n => [n, 200, 200, modelSpecs({ name: n, az: 0.45, el: 0.3, bond: n in Object.fromEntries(names.slice(0, 16).map(x => [x, 1])) ? 1 : 1.6, box: 200, repr: lib, atoms: null, bonds: null, cells: null })]),
    ['nacl 2x2x2', 200, 200, modelSpecs({ name: 'nacl', az: 0.45, el: 0.3, bond: 1, box: 200, repr: lib, atoms: null, bonds: null, cells: [2, 2, 2] })]]
} else if (which === 'repr') {
  const { compoundModel } = await import('../../src/core/mol/chem.ts')
  const { reprSpecs } = await import('../../src/core/mol/repr.ts')
  const { parseEquation, autoBalance, balanceText, reactionSpecs } = await import('../../src/core/mol/reaction.ts')
  entries = ['ethanol', 'acetic acid', 'isopropanol', 'benzene', 'toluene', 'phenol', 'naphthalene', 'caffeine', 'aspirin', 'paracetamol', 'ibuprofen', 'glucose', 'water', 'ammonia', 'carbon dioxide', 'acetylene', 'glycine', 'pyridine', 'chloroform', 'cholesterol'].map(n => {
    try { const m = compoundModel(n); return [n, 240, 200, reprSpecs(lib, m.atoms, m.bonds, 240, 200)] } catch (e) { return [n + ': ' + e.message, 200, 200, []] }
  })
  for (const q of ['CH4 + O2 -> CO2 + H2O(g)', 'N2 + H2 <=> NH3', 'CH3COOH + C2H5OH <=>[H2SO4][heat] ethyl acetate + H2O', 'MnO4^- + Fe^2+ + H+ -> Mn^2+ + Fe^3+ + H2O']) {
    const r = parseEquation(q); const why = autoBalance(r); const d = reactionSpecs({ ...r, style: lib }, 40)
    entries.push([(why ?? balanceText(r).text), d.w, d.h, d.specs])
  }
} else {
  const { LIBRARIES } = await import('../../src/core/symbols/index.ts')
  const L = LIBRARIES.find(l => l.id === lib)
  entries = L.categories.flatMap(c => c.items.map(n => { const s = L.get(n); return [s.label, s.w, s.h, s.build()] }))
}
const S = 190, cols = 8, rows = Math.ceil(entries.length / cols)
let body = ''
entries.forEach(([label, w, h, specs], i) => {
  const k = Math.min(150 / w, 140 / h), x = (i % cols) * S + (S - w * k) / 2, y = Math.floor(i / cols) * S + 8 + (145 - h * k) / 2
  const prims = specs.map(specToItem).filter(Boolean).map(it => itemPrims(it))
  body += `<g transform="translate(${x},${y}) scale(${k})">${primsToSvg(prims, 's' + i)}</g><text x="${(i % cols) * S + S / 2}" y="${Math.floor(i / cols) * S + 176}" font-family="Helvetica" font-size="12" text-anchor="middle" fill="#444">${label.replace(/&/g, '&amp;')}</text>`
})
const W = cols * S, H = rows * S
const html = `${out}.html`
writeFileSync(html, `<body style="margin:0;background:#fff"><svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${body}</svg>`)
execFileSync('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless', '--disable-gpu', '--hide-scrollbars', `--window-size=${W},${H}`, `--force-device-scale-factor=${process.env.ZOOM ?? 1}`, `--screenshot=${out}`, 'file://' + html], { stdio: 'ignore' })
