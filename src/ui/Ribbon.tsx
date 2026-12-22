// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// kTeX's Word-style ribbon (KherveTeX-React src/ui/Ribbon.tsx), adapted:
// flat text tabs, labelled groups of big 32 px buttons and rows of small
// 18 px ones, groups that shrink in steps when the window narrows, a
// double-click on a tab folds the ribbon, and a Search box that finds any
// tool or object. The contents come from ribbonModel.ts; what is picked
// adds its contextual tab.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { runAction } from '../app/actions.tsx'
import { PRESETS } from '../app/page.ts'
import { getState, useStore } from '../app/store.ts'
import { baseName, dirName } from '../platform/tauri.ts'
import type { CommandState } from './commands'
import { Icon } from './icons'
import { Popup } from './Menu'
import {
  bigLabel, COMMANDS, CORNER_LEFT, CORNER_RIGHT, RIBBON_TABS, shortText,
  type Command, type ContextKind, type MenuEntry, type RibbonGroup, type RibbonItem,
} from './ribbonModel'
import { StyleWidget } from './StyleTools.tsx'
import { searchTools, TOOL_GO_EVENT, type ToolHit } from './ribbonSearch'
import { t } from '../i18n/index.ts'
import './ribbon.css'

// In the language on screen here already: a label is cut into two lines.
const cmdLabel = (c: Command) => t(shortText(c.ribbon ?? c.text))

function tipFor(c: Command): string {
  const head = t(shortText(c.text)) + (c.shortcut ? `  (${c.shortcut})` : '')
  return c.tooltip ? `${head}\n${t(c.tooltip)}` : head
}

interface OpenMenu {
  owner: string
  rect: DOMRect
  entries: MenuEntry[]
  iconSize?: number
}

interface Ctx {
  cmd: CommandState
  menu: OpenMenu | null
  openMenu: (m: OpenMenu | null) => void
}

// Menus whose items follow the app: the recent files.
function liveMenu(c: Command): MenuEntry[] {
  if (c.id === 'new') {
    const groups = [...new Set(PRESETS.map(p => p.group))]
    return groups.map((g): MenuEntry => ({ text: g, icon: 'page_size', items: PRESETS.filter(p => p.group === g).map((p): MenuEntry => ({ text: p.name, command: `new:${p.id}`, detail: p.px ? `${p.w} × ${p.h} px` : `${p.w} × ${p.h} mm` })) }))
  }
  if (c.id === 'open') {
    const recent = getState().settings.recent
    if (!recent.length) return [{ text: '(no recent files)', disabled: true }]
    return [
      ...recent.map((p, i): MenuEntry => ({ text: `&${(i + 1) % 10}  ${baseName(p)}`, detail: dirName(p) ?? '', command: `recent:${p}` })),
      '-', { text: '&Clear Recent Files', command: 'clear_recent' },
    ]
  }
  return c.menu ?? []
}

function Chevron({ className = '' }: { className?: string }) {
  return (
    <svg className={'rb-chevron ' + className} width='7' height='4' viewBox='0 0 7 4' aria-hidden='true'>
      <path d='M0 0 H7 L3.5 4 Z' fill='currentColor' />
    </svg>
  )
}

function iconOf(c: Command, size: number) {
  return c.icon ? <Icon name={c.icon} arg={c.iconArg} size={size} /> : null
}

function BigButton({ c, ctx }: { c: Command, ctx: Ctx }) {
  const text = cmdLabel(c)
  const [l1, l2] = bigLabel(text)
  const on = c.checkable && ctx.cmd.isChecked(c.id)
  const isOpen = ctx.menu?.owner === c.id
  const open = (el: HTMLElement) => ctx.openMenu(isOpen ? null : { owner: c.id, rect: el.getBoundingClientRect(), entries: liveMenu(c), iconSize: c.menu?.some(e => typeof e !== 'string' && e.icon === 'thumb') ? 30 : undefined })
  const label = <><span className='rb-label'>{l1}<br />{l2 || ' '}</span><span className='rb-label-1'>{text}</span></>
  if (c.popup === 'split') {
    return (
      <div className={'rb-split' + (isOpen ? ' open' : '')} data-menu-owner title={tipFor(c)}>
        <button type='button' className={'rb-btn rb-big' + (on ? ' on' : '')} onClick={() => ctx.cmd.trigger(c.id)}>
          <span className='rb-icon32'>{iconOf(c, 32)}</span>{label}
        </button>
        <button type='button' className='rb-btn rb-split-arrow' aria-label={`${text} options`}
          onClick={e => open(e.currentTarget.parentElement!)}><Chevron /></button>
      </div>
    )
  }
  if (c.popup === 'instant') {
    return (
      <button type='button' data-menu-owner title={tipFor(c)} className={'rb-btn rb-big' + (isOpen ? ' on' : '')}
        onClick={e => open(e.currentTarget)}>
        <span className='rb-icon32'>{iconOf(c, 32)}</span>{label}
        <Chevron className='rb-chevron-under' />
      </button>
    )
  }
  return (
    <button type='button' title={tipFor(c)} className={'rb-btn rb-big' + (on ? ' on' : '')}
      aria-pressed={c.checkable ? on : undefined} onClick={() => ctx.cmd.trigger(c.id)}>
      <span className='rb-icon32'>{iconOf(c, 32)}</span>{label}
    </button>
  )
}

function SmallButton({ c, ctx, text }: { c: Command, ctx: Ctx, text: boolean }) {
  const on = c.checkable && ctx.cmd.isChecked(c.id)
  if (c.menu && c.popup) {
    const isOpen = ctx.menu?.owner === c.id
    const open = (el: HTMLElement) => ctx.openMenu(isOpen ? null : { owner: c.id, rect: el.getBoundingClientRect(), entries: liveMenu(c), iconSize: c.menu?.some(e => typeof e !== 'string' && e.icon === 'thumb') ? 30 : undefined })
    return (
      <div className={'rb-split rb-split-small' + (isOpen ? ' open' : '')} data-menu-owner title={tipFor(c)}>
        <button type='button' className={'rb-btn rb-small' + (text ? ' rb-text' : '') + (on ? ' on' : '')} aria-label={cmdLabel(c)}
          onClick={e => (c.popup === 'split' ? ctx.cmd.trigger(c.id) : open(e.currentTarget.parentElement!))}>
          {c.icon && <Icon name={c.icon} arg={c.iconArg} size={18} />}
          {text && <span>{cmdLabel(c)}</span>}
        </button>
        <button type='button' className='rb-btn rb-split-arrow-small' aria-label={`${cmdLabel(c)} options`}
          onClick={e => open(e.currentTarget.parentElement!)}><Chevron /></button>
      </div>
    )
  }
  return (
    <button type='button' title={tipFor(c)} className={'rb-btn rb-small' + (text ? ' rb-text' : '') + (on ? ' on' : '')}
      aria-pressed={c.checkable ? on : undefined} aria-label={cmdLabel(c)} onClick={() => ctx.cmd.trigger(c.id)}>
      {c.icon && <Icon name={c.icon} arg={c.iconArg} size={18} />}
      {text && <span>{cmdLabel(c)}</span>}
    </button>
  )
}

function Item({ it, ctx, large, text }: { it: RibbonItem, ctx: Ctx, large: boolean, text: boolean }) {
  if (typeof it !== 'string') {
    return <StyleWidget kind={it.widget} />
  }
  const c = COMMANDS[it]
  if (!c) return null
  return large ? <BigButton c={c} ctx={ctx} /> : <SmallButton c={c} ctx={ctx} text={text} />
}

// The steps a group shrinks through when the window is narrow: 1 big
// buttons become small ones with labels, 2 the labels go, 3 the whole
// group is one button that drops it down.
export function shrinkSteps(g: RibbonGroup): number[] {
  if (g.keep) return []
  const large = g.large ?? []
  const items = large.length + (g.rows ?? []).reduce((n, r) => n + r.length, 0)
  const widgets = large.some(it => typeof it !== 'string')
  const steps: number[] = []
  if (!widgets && large.length) steps.push(1)
  if (!widgets && (large.length || g.text)) steps.push(2)
  if (items > 1) steps.push(3)
  return steps
}

function groupIcon(g: RibbonGroup): Command | undefined {
  const ids = [...(g.large ?? []), ...(g.rows ?? []).flat()].filter((it): it is string => typeof it === 'string')
  return ids.map(id => COMMANDS[id]).find(c => c?.icon)
}

function GroupBody({ g, ctx }: { g: RibbonGroup, ctx: Ctx }) {
  return (
    <div className='rb-group-body'>
      <div className='rb-large'>{g.large?.map((it, i) => <Item key={i} it={it} ctx={ctx} large text />)}</div>
      {g.rows && (g.text
        ? (
          <div className='rb-text-rows' style={{ gridTemplateRows: `repeat(${g.rows.length}, 1fr)` }}>
            {g.rows.map((row, r) => row.map((it, k) => (
              <div key={`${r}-${k}`} style={{ gridRow: r + 1, gridColumn: k + 1 }}><Item it={it} ctx={ctx} large={false} text /></div>
            )))}
          </div>
        )
        : (
          <div className='rb-icon-rows'>
            {g.rows.map((row, r) => (
              <div key={r} className='rb-icon-row'>{row.map((it, k) => <Item key={k} it={it} ctx={ctx} large={false} text={false} />)}</div>
            ))}
          </div>
        ))}
    </div>
  )
}

function Group({ g, ctx, contextual }: { g: RibbonGroup, ctx: Ctx, contextual?: boolean }) {
  const [drop, setDrop] = useState<DOMRect | null>(null)
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!drop) return
    const away = (e: MouseEvent) => {
      const t = e.target as Element
      if (panel.current?.contains(t) || t.closest?.('.rb-collapsed')) return
      if (t.closest?.('.qmenu')) setTimeout(() => setDrop(null), 250)
      else setDrop(null)
    }
    const close = () => setDrop(null)
    window.addEventListener('mousedown', away, true)
    window.addEventListener('resize', close)
    return () => { window.removeEventListener('mousedown', away, true); window.removeEventListener('resize', close) }
  }, [drop])
  const icon = groupIcon(g)
  return (
    <>
      <div className={'rb-group' + (contextual ? ' rb-group-ctx' : '')} data-group={g.label}>
        <GroupBody g={g} ctx={ctx} />
        <button type='button' className={'rb-btn rb-big rb-collapsed' + (drop ? ' on' : '')} title={g.label}
          onClick={e => setDrop(drop ? null : e.currentTarget.getBoundingClientRect())}>
          <span className='rb-icon32'>{icon && iconOf(icon, 32)}</span>
          <span className='rb-label'>{bigLabel(t(g.label))[0]}<br /><span className='rb-collapsed-l2'>{bigLabel(t(g.label))[1]}<Chevron /></span></span>
        </button>
        {drop && (
          <div ref={panel} className='rb-drop' style={{ left: Math.max(4, Math.min(drop.left, window.innerWidth - 40)), top: drop.bottom + 2 }}
            onClick={e => { if (!(e.target as Element).closest('[data-menu-owner]')) setDrop(null) }}>
            <div className='rb-group rb-group-dropped'><GroupBody g={g} ctx={ctx} /><div className='rb-caption'>{g.label}</div></div>
          </div>
        )}
        <div className='rb-caption'>{g.label}</div>
      </div>
      <div className='rb-sep' />
    </>
  )
}

// Fits the shown tab's groups in the ribbon's width: shrinks them one step
// at a time, the rightmost first, until nothing is cut off.
function fitGroups(body: HTMLElement, groups: RibbonGroup[]): void {
  const els = [...body.children].filter(el => el.classList.contains('rb-group')) as HTMLElement[]
  for (const el of els) el.removeAttribute('data-level')
  const over = () => body.scrollWidth > body.clientWidth + 1
  if (!over()) return
  const steps = groups.map(shrinkSteps)
  for (const level of [1, 2, 3]) {
    for (let i = els.length - 1; i >= 0; i--) {
      if (!steps[i]?.includes(level)) continue
      els[i].setAttribute('data-level', String(level))
      if (!over()) return
    }
  }
}

function Corner({ ids, ctx, side }: { ids: (string | null)[], ctx: Ctx, side: string }) {
  return (
    <div className={`rb-corner rb-corner-${side}`}>
      {ids.map((id, i) => id === null ? <div key={i} className='rb-corner-sep' /> : <SmallButton key={id} c={COMMANDS[id]} ctx={ctx} text={false} />)}
    </div>
  )
}

function TabBar({ tabs, current, onPick, onFold }: {
  tabs: typeof RIBBON_TABS, current: string, onPick: (name: string, clicks?: number) => void, onFold: (name: string) => void
}) {
  return (
    <div className='rb-tabs' role='tablist'>
      {tabs.map(t => (
        <button type='button' key={t.name} role='tab' aria-selected={t.name === current}
          className={'rb-tab' + (t.name === current ? ' on' : '') + (t.context ? ' ctx' : '')}
          onClick={e => onPick(t.name, e.detail)} onDoubleClick={() => onFold(t.name)}>
          <span className='rb-tab-text' data-text={t.name}>{t.name}</span>
        </button>
      ))}
    </div>
  )
}

// Word's Search box: type what you want to do; each tool shows where it
// lives (Tab ▸ Group). Enter or a click goes there and runs it.
export function ToolSearch({ onGo }: { onGo: (h: ToolHit) => void }) {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [sel, setSel] = useState(0)
  const hits = searchTools(q)
  const go = (h: ToolHit | undefined) => {
    if (!h) return
    setOpen(false); setQ('')
    onGo(h)
  }
  const closing = useRef(0)
  return (
    <div className='rb-search'>
      <svg width='13' height='13' viewBox='0 0 13 13' aria-hidden='true' className='rb-search-glass'>
        <circle cx='5.5' cy='5.5' r='4.2' fill='none' stroke='currentColor' strokeWidth='1.4' />
        <path d='M8.6 8.6 L12 12' stroke='currentColor' strokeWidth='1.5' strokeLinecap='round' /></svg>
      <input type='search' placeholder='Search tools and objects' aria-label='Search tools and objects' value={q}
        spellCheck={false} autoCorrect='off' autoCapitalize='off' autoComplete='off'
        onChange={e => { setQ(e.target.value); setSel(0); setOpen(true) }}
        onFocus={() => { clearTimeout(closing.current); setOpen(true) }}
        onBlur={() => { closing.current = window.setTimeout(() => setOpen(false), 150) }}
        onKeyDown={e => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setSel(i => Math.min(hits.length - 1, i + 1)) }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setSel(i => Math.max(0, i - 1)) }
          else if (e.key === 'Enter') { e.preventDefault(); go(hits[sel]) }
          else if (e.key === 'Escape') { setQ(''); setOpen(false); (e.target as HTMLInputElement).blur() }
        }} />
      {open && q.trim() && (
        <div className='rb-search-list' role='listbox'>
          {!hits.length && <div className='rb-search-none'>Nothing matches “{q}”.</div>}
          {hits.map((h, i) => (
            <div key={h.label + h.where} role='option' aria-selected={i === sel} className={'rb-search-hit' + (i === sel ? ' on' : '')}
              onMouseEnter={() => setSel(i)} onMouseDown={e => { e.preventDefault(); go(h) }}>
              <span className='rb-search-icon'>{h.icon && <Icon name={h.icon} arg={h.iconArg} size={18} />}</span>
              <span className='rb-search-label'>{h.label}</span>
              <span className='rb-search-where'>{h.where}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

const FOLD_KEY = 'kpaint.ribbon_folded'

export function Ribbon({ cmd, context, titleBar = false }: { cmd: CommandState, context: ContextKind | null, titleBar?: boolean }) {
  const [current, setCurrent] = useState('Home')
  const [folded, setFolded] = useState(() => localStorage.getItem(FOLD_KEY) === '1')
  const fold = (f: boolean) => { setFolded(f); localStorage.setItem(FOLD_KEY, f ? '1' : '0') }
  const before = useRef(false)
  const pick = (name: string, clicks = 1) => {
    if (clicks <= 1) before.current = folded
    setCurrent(name)
    if (folded) fold(false)
  }
  const toggleFold = (name: string) => { setCurrent(name); fold(!before.current) }
  const [menu, setMenu] = useState<OpenMenu | null>(null)
  const closeMenu = useCallback(() => setMenu(null), [])
  // Re-render on any state change: checks and live menus follow the document.
  useStore(s => s)
  const visible = RIBBON_TABS.filter(t => !t.context || t.context === context)
  const shown = visible.find(t => t.name === current) ?? visible[0]
  // Picking something else goes back to Home from a contextual tab.
  useEffect(() => {
    setCurrent(c => (RIBBON_TABS.find(t => t.name === c)?.context && !visible.some(t => t.name === c) ? 'Home' : c))
  }, [context]) // eslint-disable-line react-hooks/exhaustive-deps
  const groups = shown.groups
  const menuCmd: CommandState = {
    isChecked: cmd.isChecked,
    trigger: id => { if (COMMANDS[id]) cmd.trigger(id); else void runAction(id) },
  }
  const ctx: Ctx = { cmd: menuCmd, menu, openMenu: setMenu }

  const goTool = (h: ToolHit) => {
    if (h.command && !h.tab) { menuCmd.trigger(h.command); return }
    if (visible.some(t => t.name === h.tab)) setCurrent(h.tab)
    if (folded) fold(false)
    setTimeout(() => {
      const el = document.querySelector(`.rb-group[data-group="${CSS.escape(h.group)}"]`)
      if (el) { el.classList.remove('rb-flash'); void (el as HTMLElement).offsetWidth; el.classList.add('rb-flash') }
    }, 30)
    if (h.command) menuCmd.trigger(h.command)
  }

  // The title bar's search box.
  const goRef = useRef(goTool)
  goRef.current = goTool
  useEffect(() => {
    const on = (e: Event) => goRef.current((e as CustomEvent<ToolHit>).detail)
    window.addEventListener(TOOL_GO_EVENT, on)
    return () => window.removeEventListener(TOOL_GO_EVENT, on)
  }, [])

  const bodyRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const body = bodyRef.current
    if (!body) return
    const fit = () => fitGroups(body, groups)
    fit()
    let last = body.clientWidth
    const ro = new ResizeObserver(() => { if (body.clientWidth !== last) { last = body.clientWidth; fit() } })
    ro.observe(body)
    return () => ro.disconnect()
  }, [shown, folded, context]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className={'ribbon' + (folded ? ' rb-folded' : '')}
      // A button click leaves the caret in the text being typed; fields
      // and menus still focus.
      onMouseDown={e => { const t = e.target as HTMLElement; if (t.closest('button') && !t.closest('input,select,textarea')) e.preventDefault() }}>
      <div className='rb-bar'>
        {!titleBar && <Corner ids={CORNER_LEFT} ctx={ctx} side='left' />}
        <TabBar tabs={visible} current={shown.name} onPick={pick} onFold={toggleFold} />
        <div className='rb-bar-fill' />
        {!titleBar && <ToolSearch onGo={goTool} />}
        {!titleBar && <Corner ids={CORNER_RIGHT} ctx={ctx} side='right' />}
      </div>
      {!folded && (
        <div className='rb-body' role='tabpanel' aria-label={shown.name} ref={bodyRef}>
          {groups.map((g, i) => <Group key={`${shown.name}-${g.label}-${i}`} g={g} ctx={ctx} />)}
        </div>
      )}
      {menu && <Popup key={menu.owner} entries={menu.entries} anchor={menu.rect} cmd={menuCmd} onClose={closeMenu} iconSize={menu.iconSize} />}
    </div>
  )
}
