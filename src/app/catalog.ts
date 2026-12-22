// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// Every object there is to put on the page, in one list: the libraries,
// the 3D solids, the crystals and the molecules. The Objects panel shows
// it by page, the search looks through all of it.
import { t } from '../i18n/index.ts'
import { CATEGORIES, COMPOUNDS } from '../core/mol/chem.ts'
import { LIBRARIES } from '../core/symbols/index.ts'
import { MESHES, SOLID_CATEGORIES } from '../core/three/mesh.ts'
import { CRYSTAL_CATEGORIES, crystalLabel } from '../core/three/models.ts'

export interface CatalogItem { key: string, label: string, page: string, category: string, tags: string }
export interface CatalogPage { id: string, name: string, icon: string, groups: { name: string, items: CatalogItem[] }[] }

const one = (page: string, category: string, key: string, label: string, tags = ''): CatalogItem => ({ key, label, page, category, tags })
export const PAGES: CatalogPage[] = [
  ...LIBRARIES.map(l => ({ id: l.id, name: l.name, icon: `${l.id}:${({ labware: 'erlenmeyer', vacuum: 'turbo_pump', optics: 'laser', materials: 'supported_np', electrical: 'opamp', floorplan: 'lab_bench', maths: 'gaussian', flowchart: 'decision', biology: 'animal_cell', computing: 'desktop' } as Record<string, string>)[l.id] ?? l.categories[0].items[0]}`,
    groups: l.categories.map(c => ({ name: c.name, items: c.items.map(n => { const s = l.get(n); return one(l.name, c.name, `${l.id}:${n}`, s.label, s.tags) }) })) })),
  { id: 'solids', name: '3D solids', icon: 'solid:cube', groups: SOLID_CATEGORIES.map(([name, items]) => ({ name, items: items.map(n => one('3D solids', name, `solid:${n}`, MESHES[n][0], '3d solid')) })) },
  { id: 'crystals', name: 'Crystals', icon: 'crystal:nacl', groups: CRYSTAL_CATEGORIES.map(([name, items]) => ({ name, items: items.map((n: string) => one('Crystals', name, `crystal:${n}`, crystalLabel(n), 'crystal unit cell lattice')) })) },
  { id: 'molecules', name: 'Molecules', icon: 'molecule:caffeine', groups: CATEGORIES.map(name => ({ name,
    items: [...COMPOUNDS.values()].filter(c => c.category === name).map(c => one('Molecules', name, `molecule:${c.key}`, c.name, `molecule ${c.formula}`)) })) },
]
export const pageOf = (id: string) => PAGES.find(p => p.id === id)
export const CATALOG: CatalogItem[] = PAGES.flatMap(p => p.groups.flatMap(g => g.items))
const byKey = new Map(CATALOG.map(c => [c.key, c]))
export const catalogItem = (key: string) => byKey.get(key)

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
export function searchCatalog(query: string, limit = 200): CatalogItem[] {
  const q = norm(query.trim())
  if (!q) return []
  const words = q.split(/\s+/)
  const hits: [number, CatalogItem][] = []
  for (const c of CATALOG) {
    const label = norm(t(c.label))
    const all = `${label} ${norm(`${t(c.category)} ${t(c.page)} ${c.label} ${c.category} ${c.page} ${c.tags}`)}`
    if (!words.every(w => all.includes(w))) continue
    hits.push([(label === q ? 0 : label.startsWith(q) ? 1 : label.split(/[\s(/-]+/).some(w => w.startsWith(words[0])) ? 2 : label.includes(q) ? 3 : 4) * 1000 + label.length, c])
  }
  return hits.sort((a, b) => a[0] - b[0]).slice(0, limit).map(h => h[1])
}
