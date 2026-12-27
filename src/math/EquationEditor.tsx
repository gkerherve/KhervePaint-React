// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// From kTeX (src/math), whose equation editor this is.
// The structured WYSIWYG equation editor — EquationEditorDialog of
// khervedoc/equation_editor.py. The equation is edited as typeset math
// (fractions, scripts, roots, matrices ...) in MathEditWidget; the LaTeX is
// generated from the tree and only shown on request.
import { useEffect, useMemo, useRef, useState } from 'react'
import * as mb from './mathbox.ts'
import { EQUATION_GROUPS } from './equations.ts'
import { SYMBOL_GROUPS, isTextModeSymbol } from './symbols.ts'
import { CATEGORY_FACES, SYMBOL_TABS, niceName, symbolInsertLatex, templateName } from './editorData.ts'
import { MathEditWidget, type MathEditHandle } from './MathEditWidget.tsx'
import { renderPixmap, svgFit } from './icons.ts'
import { glyphsReady, loadGlyphs } from './outlines.ts'
import { unknownTex, type EquationTag } from '../core/figure/equation.ts'
import type { GroupItem } from '../core/paint/paintModel.ts'
import { placeEquation } from '../app/figureTools.ts'
import { getState, setSettings, setState } from '../app/store.ts'
import { Num } from '../ui/StyleTools.tsx'
import './math.css'

const close = () => setState({ dialog: null })
const CANVAS_HINT = 'Type to build the equation · /  fraction · ^  superscript · _  subscript · \\  commands (e.g. \\alpha) · Tab  next slot · Ctrl + / −  zoom'

// `item`: the equation to change, or null for a new one.
export function EquationDialog({ item }: { item: GroupItem | null }) {
  const math = useRef<MathEditHandle>(null)
  const source = useRef<HTMLTextAreaElement>(null)
  const [was] = useState(() => (item?.equation as EquationTag | undefined) ?? null)
  const k = getState().scene.dpi / 72
  const [size, setSize] = useState(() => (was ? was.size / k : getState().settings.eqSize ?? 11))
  const [tab, setTab] = useState(0)
  const [cat, setCat] = useState(0)
  const [symTab, setSymTab] = useState(0)
  const [showSource, setShowSource] = useState(false)
  const [slots, setSlots] = useState(0)
  const [empty, setEmpty] = useState(!was)
  const [ready, setReady] = useState(glyphsReady)
  const [unknown, setUnknown] = useState<string[]>([])
  useEffect(() => { void loadGlyphs().then(() => setReady(true)) }, [])

  const count = () => { const ed = math.current?.editor; if (!ed) return; setSlots(mb.countEmpty(ed.root)); setEmpty(!ed.root.children.length); setUnknown(unknownTex(math.current!.latex())) }
  useEffect(() => {
    if (!ready) return
    const m = math.current!
    m.setDisplay(true)
    if (was) { m.setLatex(was.tex); if (source.current) source.current.value = was.tex }
    count()
    m.focus()
    // Filled once, when the letters are there.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready])

  const onMathChanged = () => { if (source.current) source.current.value = math.current!.latex(); count() }
  const onSource = (text: string) => { math.current?.setLatex(text); count() }
  const insertTemplate = (latex: string) => { math.current?.insertLatex(mb.normalizeTemplate(latex)); math.current?.focus() }
  const accept = () => {
    const tex = math.current?.latex().trim() ?? ''
    if (!tex) return
    if (!was) setSettings({ eqSize: size })
    close()
    placeEquation(tex, size * k, item)
  }
  const onKeyDown = (ev: React.KeyboardEvent) => {
    ev.stopPropagation()
    if (ev.defaultPrevented) return
    if (ev.key === 'Escape') { close(); return }
    const el = ev.target as HTMLElement
    if (ev.key === 'Enter' && (el.classList.contains('mathedit-input') || !['TEXTAREA', 'BUTTON'].includes(el.tagName))) { ev.preventDefault(); accept() }
  }

  return (
    <div className='dlg-backdrop dim'>
      <div className='dlg kdlg eqed' role='dialog' aria-modal='true' aria-label='Equation' onKeyDown={onKeyDown}>
        <div className='dlg-title'>Equation</div>
        <div className='eqed-ribbon'>
          <div className='eqed-tabs'>
            {['Structures', 'Symbols'].map((name, i) => <button type='button' key={name} className={'eqed-tab' + (tab === i ? ' sel' : '')} onClick={() => setTab(i)}>{name}</button>)}
          </div>
          {ready && (tab === 0 ? <Structures cat={cat} setCat={setCat} insert={insertTemplate} /> : <Symbols tab={symTab} setTab={setSymTab} insert={insertTemplate} />)}
        </div>
        <div className='eqed-body'>
          <div className='eqed-canvas'>
            <div className='eqed-scroll'>{ready && <MathEditWidget ref={math} onChange={onMathChanged} />}</div>
            <div className='eqed-hint'>{CANVAS_HINT}</div>
          </div>
          <textarea ref={source} hidden={!showSource} className='eqed-latex' aria-label='LaTeX' spellCheck={false} translate='no' placeholder='E = mc^2, \\ce{2H2 + O2 -> 2H2O}' defaultValue={was?.tex ?? ''} onChange={e => onSource(e.target.value)} />
        </div>
        <div className='dlg-buttons'>
          <button type='button' className={showSource ? 'sel' : ''} aria-pressed={showSource} onClick={() => setShowSource(s => !s)}>LaTeX</button>
          <label className='eqed-size'>Size <Num label='Size of the letters, points' value={size} min={3} max={200} unit='pt' width={74} onSet={setSize} /></label>
          <span className='eqed-slothint'>{unknown.length ? `Not known here, shown as typed: ${unknown.join('  ')}` : slots ? 'Empty places are left: Tab goes to the next one' : ''}</span>
          <span className='kdlg-fill' />
          <button type='button' className='primary' disabled={empty} onClick={accept}>OK</button>
          <button type='button' onClick={close}>Cancel</button>
        </div>
      </div>
    </div>
  )
}

function Structures({ cat, setCat, insert }: { cat: number; setCat: (i: number) => void; insert: (l: string) => void }) {
  return (
    <div className="eqed-page">
      <div className="eqed-strip">
        {EQUATION_GROUPS.map(([groupName], idx) => {
          const [label, sample] = CATEGORY_FACES[idx] ?? [groupName, '']
          const icon = sample ? svgFit(renderPixmap(sample, 15), 34, 26) : null
          return (
            <button key={groupName} className={'eqed-cat' + (cat === idx ? ' sel' : '')} title={groupName}
              aria-pressed={cat === idx} onClick={() => setCat(idx)}>
              {icon && <span className="eqed-icon" dangerouslySetInnerHTML={{ __html: icon.svg }} />}
              <span>{label}</span>
            </button>
          )
        })}
      </div>
      <div className="eqed-stack eqed-stack-tpl">
        <div className="eqed-flow">
          {EQUATION_GROUPS[cat]![1].map(([latex, preview]) => <TemplateButton key={latex} latex={latex} preview={preview} insert={insert} />)}
        </div>
      </div>
    </div>
  )
}

function TemplateButton({ latex, preview, insert }: { latex: string; preview: string; insert: (l: string) => void }) {
  const icon = useMemo(() => {
    const img = renderPixmap(mb.normalizeTemplate(latex), 17, true)
    let w = img.width
    let h = img.height
    if (w > 150 || h > 84) {
      const s = Math.min(150 / w, 84 / h)
      w *= s
      h *= s
    }
    return { ...svgFit(img, Math.trunc(w), Math.trunc(h)), bw: Math.max(Math.trunc(w) + 18, 52), bh: Math.max(Math.trunc(h) + 12, 44) }
  }, [latex])
  return (
    <button className="eqed-tpl" title={templateName(latex, preview)} style={{ width: icon.bw, height: icon.bh }}
      onClick={() => insert(latex)}>
      <span className="eqed-icon" dangerouslySetInnerHTML={{ __html: icon.svg }} />
    </button>
  )
}

const SYMBOL_PALETTE = SYMBOL_GROUPS.filter(([name]) => name !== 'KherveTeX')

function Symbols({ tab, setTab, insert }: { tab: number; setTab: (i: number) => void; insert: (l: string) => void }) {
  const items = SYMBOL_PALETTE[tab]![1]
  return (
    <div className="eqed-page">
      <div className="eqed-strip">
        {SYMBOL_PALETTE.map(([gname], idx) => {
          const [label, glyph] = SYMBOL_TABS[idx] ?? [gname, '']
          return (
            <button key={gname} className={'eqed-cat eqed-symtab' + (tab === idx ? ' sel' : '')} title={gname}
              aria-pressed={tab === idx} onClick={() => setTab(idx)}>{`${glyph}  ${label}`}</button>
          )
        })}
      </div>
      <div className="eqed-stack eqed-stack-sym">
        <div className="eqed-symgrid">
          {items.map(([latex]) => {
            if (isTextModeSymbol(latex)) return null
            const ins = symbolInsertLatex(latex)
            const icon = svgFit(renderPixmap(ins, 17), 28, 24)
            return (
              <button key={latex} className="eqed-sym" title={niceName(latex)}
                onClick={() => insert(ins)}>
                <span className="eqed-icon" dangerouslySetInnerHTML={{ __html: icon.svg }} />
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
