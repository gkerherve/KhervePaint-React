// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// Help ▸ Connect to Claude: the control panel for the assistant
// connection (after KherveTeX-React's McpDialog.tsx). It shows
// whether the connection is open, what an assistant may do, on which port,
// and wires Claude, ChatGPT, Gemini and the editors up to it by writing
// kPaint into their own settings (hosts.ts). The snippet and its Copy
// button stay for the hosts kPaint will not rewrite and for setting a
// machine up by hand.
//
// Nothing here says "MCP" unless the user has to type it: what a person
// needs is which application to connect, that it must be restarted, and
// that they then say "kPaint" in the chat — the step that, skipped, makes a
// connected assistant look broken.
//
// Modeless: the drawing stays usable while it is open, so the user can
// watch the assistant work.
import { useCallback, useEffect, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { useStore } from '../app/store.ts'
import { askChoice, showInfo } from '../ui/Dialogs.tsx'
import { isTauri } from '../platform/tauri.ts'
import { ACCESS_LEVELS, type Access, type McpBridge } from './bridge.ts'
import { cliCommand, Host, HOSTS, hostConfig, tomlEntry, type HostReport, type HostStatus } from './hosts.ts'
import { hostIoReady, mcpBridge, setBridgeAccess, setBridgeEnabled } from './service.ts'
import { setSettings } from '../app/store.ts'
import './mcp.css'

// Access level → (label, what it means). Order matches ACCESS_LEVELS.
const ACCESS_LABELS: [string, string][] = [
  ['Read only', 'Look at the drawing and search the objects.'],
  ['Edit', 'Also draw, change and delete, and save to the drawing\'s own file.'],
  ['Full (recommended)', 'Also open, save and export files the assistant names.'],
]

const FLAVOURS = ['Claude Desktop / Gemini CLI / Cursor (JSON)', 'Claude Code (command line)', 'ChatGPT / Codex (~/.codex/config.toml)']

const TITLE = 'Connect to Claude'

const DID: Record<string, string> = {
  added: 'kPaint added', updated: 'kPaint updated', removed: 'kPaint removed', 'already absent': 'kPaint was already absent',
}

interface HostRow { status: HostStatus; connected: boolean; upToDate: boolean; path: string | null }

function McpDialog({ bridge, close }: { bridge: McpBridge; close: () => void }) {
  const [running, setRunning] = useState(bridge.isRunning())
  const [port, setPort] = useState(bridge.port())
  const [statusError, setStatusError] = useState(false)
  const [endpoint, setEndpoint] = useState('')
  const [access, setAccessState] = useState<Access>(bridge.access())
  const wantedPort = useStore(s => s.settings.mcpPort)
  const [portText, setPortText] = useState(String(wantedPort || ''))
  const [rows, setRows] = useState<HostRow[] | null>(null)
  const [row, setRow] = useState(0)
  const [flavour, setFlavour] = useState(0)
  const [snippet, setSnippet] = useState('')
  const [activity, setActivity] = useState<string[]>(() =>
    [...bridge.log].reverse().map(e => `${e.time}  ${e.tool} — ${e.outcome}`))

  const refreshHosts = useCallback(async () => {
    await hostIoReady()
    const out: HostRow[] = []
    for (const h of HOSTS) {
      out.push({ status: await h.status(), connected: await h.connected(), upToDate: await h.upToDate(), path: h.path() })
    }
    setRows(out)
  }, [])

  const refresh = useCallback(() => {
    setRunning(bridge.isRunning())
    setPort(bridge.port())
    setStatusError(false)
    setAccessState(bridge.access())
    setActivity([...bridge.log].reverse().map(e => `${e.time}  ${e.tool} — ${e.outcome}`))
    void bridge.endpointPath().then(setEndpoint).catch(() => {})
    void refreshHosts()
  }, [bridge, refreshHosts])

  useEffect(() => {
    refresh()
    const offs = [
      bridge.onStarted(() => refresh()),
      bridge.onStopped(() => refresh()),
      bridge.onToolInvoked((name, outcome) => setActivity(a => [`${name} — ${outcome}`, ...a].slice(0, 50))),
    ]
    return () => { for (const off of offs) off() }
  }, [bridge, refresh])

  useEffect(() => {
    void hostIoReady().then(() => setSnippet(flavour === 0 ? hostConfig() : flavour === 1 ? cliCommand() : tomlEntry()))
  }, [flavour])

  const onToggled = async (on: boolean) => {
    const ok = await setBridgeEnabled(on)
    refresh()
    if (on && !ok) { setRunning(false); setStatusError(true) }
  }

  const onAccessChanged = (index: number) => {
    const level = ACCESS_LEVELS[index]
    setBridgeAccess(level)
    setAccessState(level)
  }

  // A fixed port, for a firewall rule; empty = any free one. Takes effect
  // when the connection next opens.
  const onPort = async () => {
    const n = portText.trim() === '' ? 0 : Number(portText)
    if (!Number.isInteger(n) || n < 0 || n > 65535) { setPortText(String(wantedPort || '')); return }
    if (n === wantedPort) return
    setSettings({ mcpPort: n })
    if (bridge.isRunning()) {
      await bridge.stop()
      await onToggled(true)
    }
  }

  const accessHint = ACCESS_LABELS[ACCESS_LEVELS.indexOf(access)][1]

  const selected: Host | null = HOSTS[row] ?? null
  const sel = rows?.[row] ?? null

  const report = async (result: HostReport) => {
    const name = result.host || 'the application'
    if (!result.ok) {
      await showInfo(TITLE, result.error ?? `Could not configure ${name}.`)
      void refreshHosts()
      return
    }
    const action = result.action ?? 'updated'
    const lines = [`${name}: ${DID[action] ?? `kPaint ${action}`}.`, `File: ${result.path ?? ''}`]
    if (result.backup) lines.push(`Previous version saved as ${result.backup}`)
    if (result.restart) lines.push('', `Restart ${name} for it to take effect.`)
    if (result.action !== 'removed') {
      lines.push('', `Then mention kPaint in your chat with ${name} — say "in kPaint, draw a distillation set-up `
        + 'with labels" — and it will draw on the open page.')
    }
    await showInfo(TITLE, <div style={{ whiteSpace: 'pre-wrap' }}>{lines.join('\n')}</div>)
    void refreshHosts()
  }

  // Connecting an application turns the connection on: the entry is only
  // useful while kPaint is listening.
  const ensureRunning = async (): Promise<boolean> => {
    if (bridge.isRunning()) return true
    await onToggled(true)
    if (bridge.isRunning()) return true
    await showInfo(TITLE, 'kPaint could not open its local connection (another program may hold the port).')
    return false
  }

  const onConnect = async () => {
    if (!selected) return
    if (!(await ensureRunning())) return
    await report(await selected.connect())
  }

  const onConnectAll = async () => {
    if (!(await ensureRunning())) return
    await hostIoReady()
    const done: string[] = []
    const failed: string[] = []
    for (const h of HOSTS) {
      if (h.manual || !(await h.exists()) || (await h.upToDate())) continue
      const r = await h.connect()
      if (r.ok) done.push(h.label)
      else failed.push(`${h.label}: ${r.error ?? 'failed'}`)
    }
    void refreshHosts()
    if (!done.length && !failed.length) {
      await showInfo(TITLE, 'Every application found on this computer is already connected.')
      return
    }
    const lines: string[] = []
    if (done.length) lines.push(`Connected: ${done.join(', ')}.`, 'Quit and reopen each of them so they load kPaint.')
    if (failed.length) lines.push('', 'Not connected:', ...failed)
    lines.push('', 'Then say "kPaint" in the chat, e.g. "in kPaint, draw an XPS instrument with labels".')
    await showInfo(TITLE, <div style={{ whiteSpace: 'pre-wrap' }}>{lines.join('\n')}</div>)
  }

  // Add kPaint to a config file the user points at: the named entries
  // cannot cover every MCP client, and guessing a path wrongly is worse
  // than asking.
  const onOtherHost = async () => {
    if (!isTauri || !(await ensureRunning())) return
    const { open } = await import('@tauri-apps/plugin-dialog')
    const path = await open({ multiple: false, directory: false, title: "Choose the application's MCP config file",
      filters: [{ name: 'JSON config', extensions: ['json'] }, { name: 'All files', extensions: ['*'] }] })
    if (typeof path !== 'string') return
    await hostIoReady()
    // Match the file's own convention: most clients copied Claude
    // Desktop's "mcpServers", VS Code and its relatives use "servers".
    let shape = 'mcpServers'
    try {
      const { readText } = await import('../platform/tauri.ts')
      const doc = JSON.parse(await readText(path))
      if (doc && typeof doc === 'object' && 'servers' in doc && !('mcpServers' in doc)) shape = 'servers'
    } catch { /* empty or unreadable: connect() reports it */ }
    const h = Host.forFile(path, shape)
    if (shape === 'servers') h.entryExtra = { type: 'stdio' }
    await report(await h.connect())
  }

  const onDisconnect = async () => {
    if (!selected) return
    const b = await askChoice(TITLE, `Remove kPaint from ${selected.label}'s settings? Other servers are left untouched.`,
      ['Remove', 'Cancel'])
    if (b !== 0) return
    await report(await selected.disconnect())
  }

  const copy = () => { void navigator.clipboard?.writeText(snippet).catch(() => {}) }

  const hostHint: string[] = []
  if (selected) {
    if (selected.manual) hostHint.push('Cannot be edited automatically.')
    if (selected.note) hostHint.push(selected.note)
  }

  return (
    <div className='dlg dlg-mcp' role='dialog' aria-label={TITLE} tabIndex={-1}>
      <div className='dlg-title'>{TITLE}</div>
      <div className='dlg-body mcp-body'>
        <div>
          Let Claude, ChatGPT or Gemini draw in kPaint directly — no API key, they use the login you
          already have. Works with Claude Desktop, Claude Code, the ChatGPT desktop app and Codex, Gemini CLI,
          and Cursor, Windsurf, VS Code, Cline and LM Studio.
          <br /><br />
          They can use every object, molecule and 3D solid in kPaint, draw and label figures, look at the
          result and correct it, and save or export. Ctrl+Z takes back each of their changes.
        </div>
        <label className='mcp-check'>
          <input type='checkbox' checked={running} onChange={e => { void onToggled(e.target.checked) }} />
          Let Claude work in this drawing
        </label>
        <div className='mcp-status'>
          {statusError
            ? <><b>Could not open a local port.</b> Another program may be holding it.</>
            : running
              ? <><b style={{ color: '#2e7d32' }}>Listening</b> on 127.0.0.1:{port}<br />endpoint file: {endpoint}</>
              : <><b style={{ color: '#b71c1c' }}>Stopped</b> — no assistant can reach this drawing.</>}
        </div>
        <div className='mcp-row'>
          <span>The assistant may:</span>
          <select value={ACCESS_LEVELS.indexOf(access)} onChange={e => onAccessChanged(Number(e.target.value))}>
            {ACCESS_LABELS.map(([label, tip], i) => <option key={label} value={i} title={tip}>{label}</option>)}
          </select>
          <span>Port:</span>
          <input className='mcp-port' value={portText} placeholder='any' inputMode='numeric'
            title='A fixed local port (for a firewall rule); empty = any free port'
            onChange={e => setPortText(e.target.value.replace(/[^0-9]/g, ''))}
            onBlur={() => { void onPort() }} onKeyDown={e => { if (e.key === 'Enter') void onPort() }} />
        </div>
        <div className='mcp-hint'>{accessHint}</div>

        <fieldset className='mcp-group'>
          <legend>Connect an application</legend>
          <div>
            Press Connect all to set up every application found on this computer, or pick one and press
            Connect — kPaint writes itself into that application's own settings (backing them up first), so
            there is no file to edit.
          </div>
          <div className='mcp-list mcp-hosts' role='listbox' aria-label='Applications'>
            {HOSTS.map((h, i) => {
              const st = rows?.[i]?.status ?? ''
              const cls = st.startsWith('connected') ? 'mcp-ok' : st === 'not installed' ? 'mcp-gray' : ''
              return (
                <div key={h.key} role='option' aria-selected={i === row}
                  className={`${cls}${i === row ? ' selected' : ''}`} onMouseDown={() => setRow(i)}>
                  {h.label}{st ? ` — ${st}` : ''}
                </div>
              )
            })}
          </div>
          <div className='mcp-buttons'>
            <button type='button' onClick={() => { void onConnectAll() }}
              title='Connect every application found on this computer'><b>Connect all</b></button>
            <button type='button' disabled={!selected || selected.manual} onClick={() => { void onConnect() }}>
              {sel && sel.connected && !sel.upToDate ? 'Update entry' : 'Connect'}
            </button>
            <button type='button' disabled={!selected || !sel?.connected || selected.manual} onClick={() => { void onDisconnect() }}>
              Disconnect
            </button>
            <button type='button' title="Pick any MCP client's JSON config file and add kPaint to it."
              onClick={() => { void onOtherHost() }}>Other application…</button>
          </div>
          <div className='mcp-hint mcp-select'>
            {hostHint.join('  ')}{sel?.path ? <>{hostHint.length ? '  ' : ''}<i>{sel.path}</i></> : null}
          </div>
        </fieldset>

        <div className='mcp-row'>
          <span>Or set it up by hand:</span>
          <select value={flavour} onChange={e => setFlavour(Number(e.target.value))}>
            {FLAVOURS.map((f, i) => <option key={f} value={i}>{f}</option>)}
          </select>
        </div>
        <textarea className='mcp-snippet' readOnly value={snippet} spellCheck={false} aria-label='Configuration snippet' />

        <div>
          <b>Then say "kPaint" in the chat.</b> The assistant only comes here when you point it here — "in
          kPaint, draw a gas line from the cylinder to the reactor". After that it carries on in the open
          drawing.
          <br /><br />
          Quit and reopen the application after connecting — it reads its tool list once at startup — and
          leave kPaint running with the box above ticked.
        </div>

        <fieldset className='mcp-group'>
          <legend>Recent activity</legend>
          <div className='mcp-list mcp-activity'>
            {activity.map((a, i) => <div key={i}>{a}</div>)}
          </div>
        </fieldset>
      </div>
      <div className='dlg-buttons'>
        <button type='button' onClick={copy}>Copy</button>
        <button type='button' onClick={close}>Close</button>
      </div>
    </div>
  )
}

let open: { root: Root; el: HTMLElement } | null = null

export function showMcpDialog(): void {
  if (open) {
    open.el.querySelector<HTMLElement>('.dlg')?.focus()
    return
  }
  const el = document.createElement('div')
  el.className = 'mcp-layer'
  document.body.appendChild(el)
  const root = createRoot(el)
  const close = () => {
    root.unmount()
    el.remove()
    open = null
  }
  el.addEventListener('keydown', e => { if (e.key === 'Escape') close() })
  open = { root, el }
  root.render(<McpDialog bridge={mcpBridge()} close={close} />)
}
