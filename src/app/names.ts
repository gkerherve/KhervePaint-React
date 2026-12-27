// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// What to call an item: in the list of items, and to an assistant.
import { t } from '../i18n/index.ts'
import { TYPE_NAMES } from '../canvas/editorTools.ts'
import type { Item } from '../core/paint/paintModel.ts'
import { MESHES } from '../core/three/mesh.ts'
import { crystalLabel, isCrystal } from '../core/three/models.ts'
import { solidOf } from '../core/three/solids.ts'
import { COMMANDS } from '../ui/ribbonModel.ts'
import { catalogItem } from './catalog.ts'

export function nameOf(it: Item): string {
  if (it.name) return it.name
  if (it.symbol) { const c = catalogItem(it.symbol); if (c) return c.label }
  const s = solidOf(it)
  if (s) return MESHES[s.name]?.[0] ?? (s.name === 'revolve' ? 'Revolved shape' : 'Extruded shape')
  if (it.type === 'group') {
    if (it.model) return isCrystal(String(it.model)) ? crystalLabel(String(it.model)) : String(it.model)
    if (it.reaction) return 'Reaction'
    if (it.scalebar) return 'Scale bar'
    if (it.equation) return 'Equation'
    if (it.plot) return (it.plot as { title?: string }).title || 'Graph'
    return `Group of ${it.children.length}`
  }
  if (it.type === 'text') return it.text.split('\n')[0].slice(0, 40) || 'Text'
  const label = 'label' in it && typeof it.label === 'string' ? it.label.split('\n')[0] : ''
  const kind = 'kind' in it && typeof it.kind === 'string' ? COMMANDS[`tool:${it.kind}`]?.text : undefined
  const base = kind ?? (it.type === 'line' && it.bend ? 'Curved line' : TYPE_NAMES[it.type])
  return label ? `${t(base)}: ${label}` : base
}
