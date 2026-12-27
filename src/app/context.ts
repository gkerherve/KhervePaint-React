// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// The right-click menu, and what a double-click on an object opens.
import { canLabel, isLine, type Item } from '../core/paint/paintModel.ts'
import { canMeasure } from '../core/figure/measure.ts'
import { isLattice, stacks } from '../core/three/models.ts'
import { REPR_MODES } from '../core/mol/repr.ts'
import type { MenuEntry } from '../ui/ribbonModel.ts'
import { canTurn, VIEWS } from './insert.ts'
import { getState, setState } from './store.ts'

export function editItem(it: Item): void {
  setState({ sel: [it] })
  if (it.type === 'group' && it.reaction) setState({ dialog: { kind: 'reaction', data: it } })
  else if (it.type === 'group' && it.equation) setState({ dialog: { kind: 'equation', data: it } })
  else if (it.type === 'group' && it.plot) setState({ dialog: { kind: 'plot', data: it } })
  else if (it.type === 'group' && it.scalebar) setState({ dialog: { kind: 'scalebar', data: it } })
  else if (canTurn(it)) setState({ mode: 'orbit' })
  else if (it.type === 'text' || canLabel(it)) {
    const b = it as { label?: string, labelSize?: number, labelFamily?: string }
    const { style } = getState()
    if (it.type !== 'text' && !b.label) Object.assign(b, { labelSize: style.size, labelFamily: style.family })
    setState({ editing: it, mode: null })
  }
  else if (it.type === 'path') setState({ mode: 'points' })
  else setState({ settings: { ...getState().settings, propsPanel: true }, sideTab: 'properties' })
}

const cmd = (text: string, command: string, icon?: string, detail?: string): MenuEntry => ({ text, command, icon, detail })
const M = /Mac/i.test(globalThis.navigator?.platform ?? '') ? '⌘' : 'Ctrl+'

export function contextEntries(under: Item | null): MenuEntry[] {
  const { sel } = getState()
  void under
  if (!sel.length) {
    return [cmd('Paste', 'paste', 'paste', M + 'V'), cmd('Select All', 'select_all', 'pointer', M + 'A'), '-', cmd('Drawing Size…', 'page_size', 'page_size'), cmd('Fit Page to Drawing', 'fit_page', 'fit'), cmd('Unlock and Show All', 'free_all', 'unlock'),
      '-', { text: 'Show Grid', command: 'grid', checkable: true }, { text: 'Snap to Grid', command: 'snap', checkable: true }, { text: 'Smart Guides', command: 'guides', checkable: true }]
  }
  const one = sel.length === 1 ? sel[0] : null
  const out: MenuEntry[] = []
  if (one && canTurn(one)) {
    out.push(cmd('Turn in 3D', 'orbit', 'orbit'), { text: 'View From', icon: 'cube', items: VIEWS.map(v => cmd(v[0], `view3d:${v[0]}`)) })
  }
  if (one?.type === 'group' && one.model) {
    const crystal = isLattice(one)
    if (!crystal) out.push(cmd('Edit Atoms…', 'build_molecule', 'builder'), { text: 'Show As', icon: 'skeletal', items: REPR_MODES.map(([id, name]): MenuEntry => ({ text: name, command: `repr:${id}`, checked: (one.model_repr ?? '3d') === id })) })
    if (crystal && stacks(one)) out.push({ text: 'Unit Cells', icon: 'crystal', items: [[1, 1, 1], [2, 1, 1], [2, 2, 1], [2, 2, 2], [3, 3, 1], [3, 3, 3]].map(c => cmd(c.join(' × '), `cells:${c.join('x')}`)) }, cmd('Tilt Cells…', 'tilt_cells', 'tilt'))
  }
  if (one?.type === 'group' && one.reaction) out.push(cmd('Edit Reaction…', 'edit_reaction', 'reaction'))
  if (one?.type === 'image') out.push(cmd('Crop', 'crop', 'crop'), cmd('Remove Background', 'remove_bg', 'remove_bg'), cmd('Set the Scale…', 'set_scale', 'set_scale'), cmd('Add a Scale Bar…', 'scalebar', 'scalebar'))
  if (one?.type === 'group' && one.equation) out.push(cmd('Edit Equation…', 'equation', 'equation'))
  if (one?.type === 'group' && one.plot) out.push(cmd('Edit Graph…', 'plot', 'plot'))
  if (one?.type === 'group' && one.scalebar) out.push(cmd('Edit Scale Bar…', 'scalebar', 'scalebar'))
  if (one && canMeasure(one)) out.push(cmd(one.measure ? 'Hide Its Area' : 'Show Its Area', 'measure_area', 'area'))
  if (one?.type === 'path' || one?.type === 'polygon') out.push(cmd('Edit Points', 'points', 'points'))
  if (one && (one.type === 'text' || canLabel(one))) out.push(cmd(one.type === 'text' ? 'Edit Text' : 'Edit Label', 'edit_label', 'text'))
  if (one && !isLine(one) && one.type !== 'group' && one.type !== 'image' && one.type !== 'text') out.push(cmd('Extrude to 3D', 'extrude', 'extrude'), cmd('Revolve to 3D', 'revolve', 'revolve'))
  if (sel.some(i => i.from || i.to)) out.push(cmd('Detach the Arrow', 'detach', 'detach'))
  if (out.length) out.push('-')
  out.push(cmd('Cut', 'cut', 'cut', M + 'X'), cmd('Copy', 'copy', 'copy', M + 'C'), cmd('Copy as Picture', 'copy_picture', 'image'), cmd('Paste', 'paste', 'paste', M + 'V'), cmd('Duplicate', 'duplicate', 'duplicate', M + 'D'), cmd('Delete', 'delete', 'delete', '⌫'), '-',
    cmd('Bring to Front', 'front', 'front'), cmd('Bring Forward', 'forward', 'forward'), cmd('Send Backward', 'backward', 'backward'), cmd('Send to Back', 'back', 'back'), '-')
  out.push(cmd('Lock', 'lock', 'lock', M + 'L'), cmd('Hide', 'hide', 'hide'))
  if (sel.filter(i => !isLine(i)).length > 1) out.push(cmd('Join with Arrows', 'connect', 'connect'))
  out.push('-')
  if (sel.length > 1) out.push(cmd('Group', 'group', 'group', M + 'G'), { text: 'Align', icon: 'align_l', items: ALIGN })
  if (sel.filter(i => !isLine(i) && i.type !== 'text' && i.type !== 'image').length > 1) out.push({ text: 'Combine', icon: 'unite', items: [cmd('Join Shapes', 'unite', 'unite'), cmd('Cut Out', 'cutout', 'cutout'), cmd('Keep the Overlap', 'intersect', 'intersect'), cmd('Take Out the Overlap', 'exclude', 'exclude')] })
  if (sel.some(it => it.type === 'group')) out.push(cmd('Ungroup', 'ungroup', 'ungroup', M + '⇧G'))
  out.push(cmd('Explode into Shapes', 'explode', 'explode'), cmd('Flip Horizontal', 'flip_h', 'flip_h'), cmd('Flip Vertical', 'flip_v', 'flip_v'), '-', cmd('Save to My Objects…', 'save_object', 'my_objects'), cmd('Properties', 'show_props', 'props'))
  return out
}
const ALIGN: MenuEntry[] = [cmd('Left', 'align:left', 'align_l'), cmd('Centre', 'align:center', 'align_c'), cmd('Right', 'align:right', 'align_r'), '-', cmd('Top', 'align:top', 'align_t'), cmd('Middle', 'align:middle', 'align_m'), cmd('Bottom', 'align:bottom', 'align_b')]
