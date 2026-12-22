// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// The one bridge of this window (KherveTeX-React's src/mcp/service.ts):
// its settings, the tool host over the store and the app, the Tauri wiring
// (requests arrive as the `mcp-request` event and go back through
// `mcp_respond`), and what host configuration needs from the machine.
import { EXAMPLES, sceneOf } from '../app/examples.ts'
import { blankScene, documentName, exportBytes, openScene, openText, pagePicture, writeDrawing, type ExportKind } from '../app/file.ts'
import { build, pictureItem } from '../app/insert.ts'
import { recentEntries } from '../app/recent.ts'
import { getState, setSettings, setState, toast } from '../app/store.ts'
import { baseName, exists, isTauri, readBinary, readText, writeBinary } from '../platform/tauri.ts'
import { COMMANDS } from '../ui/ribbonModel.ts'
import { VERSION } from '../version.ts'
import { ACCESS_LEVELS, DEFAULT_ACCESS, McpBridge, type BridgeRequest, type BridgeShell } from './bridge.ts'
import { setHostIo, type HostIo, type Platform } from './hosts.ts'
import type { ToolHost } from './tools.ts'

async function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core')
  return invoke<T>(cmd, args)
}

interface Started { port: number; pid: number; endpoint: string }
interface Status { running: boolean; port: number; pid: number; endpoint: string }

const tauriShell: BridgeShell = {
  start: async (port, version) => {
    try {
      return await invoke<Started>('mcp_start', { port, version })
    } catch {
      return null
    }
  },
  stop: () => invoke('mcp_stop'),
  endpointPath: async () => (await invoke<Status>('mcp_status')).endpoint,
}

// The browser preview has no socket to open.
const noShell: BridgeShell = {
  start: async () => null,
  stop: async () => {},
  endpointPath: async () => '',
}

// The tools' view of the app. They asked about unsaved changes already.
export const appHost: ToolHost = {
  version: VERSION,
  documentName,
  picture: pagePicture,
  newDrawing: async (preset, mm) => {
    const scene = blankScene(preset ?? undefined)
    if (mm) Object.assign(scene, { width: Math.round(mm.w * scene.dpi / 25.4), height: Math.round(mm.h * scene.dpi / 25.4) })
    setState({ dirty: false })
    await openScene(scene, 'Untitled')
  },
  openExample: async id => {
    const scene = await sceneOf(id)
    setState({ dirty: false })
    await openScene(scene, EXAMPLES.find(e => e.id === id)?.name.split(' — ')[0] ?? 'Example')
  },
  open: async path => { openText(await readText(path), baseName(path), path) },
  save: path => writeDrawing(path),
  exists,
  export: async (path, o) => {
    const kind = path.split('.').pop()!.toLowerCase() as ExportKind
    await writeBinary(path, await exportBytes({ kind, ...o }))
  },
  readPicture: async path => {
    const bytes = await readBinary(path)
    return /\.svg$/i.test(path) ? build({ kind: 'object', name: baseName(path), svg: new TextDecoder().decode(bytes) }, getState().scene, { x: 0, y: 0 }) : pictureItem(bytes)
  },
  recent: async () => (await recentEntries()).map(({ path, name, folder, exists }) => ({ path, name, folder, exists })),
  commands: () => Object.values(COMMANDS).map(c => ({ id: c.id, text: c.text.replace(/&(.)/g, '$1'), shortcut: c.shortcut })),
  runCommand: async id => {
    const { runAction } = await import('../app/actions.tsx')
    await runAction(id)
  },
}

let bridge: McpBridge | null = null

// The loopback bridge the assistants' MCP server talks to (lazy).
export function mcpBridge(): McpBridge {
  if (bridge) return bridge
  const b = new McpBridge(isTauri ? tauriShell : noShell, () => appHost, {
    version: VERSION,
    document: documentName,
  })
  const level = getState().settings.mcpAccess
  b.setAccess((ACCESS_LEVELS as readonly string[]).includes(level) ? level : DEFAULT_ACCESS)
  b.onToolInvoked((name, outcome) => toast(outcome === 'ok' ? `Assistant: ${name.replaceAll('_', ' ')}` : `Assistant: ${name.replaceAll('_', ' ')} — ${outcome}`, 2500))
  bridge = b
  return b
}

let listening: Promise<void> | null = null

// Requests reach this window only; each is answered whatever happens.
function listen(): Promise<void> {
  listening ??= (async () => {
    const { getCurrentWebviewWindow } = await import('@tauri-apps/api/webviewWindow')
    await getCurrentWebviewWindow().listen<BridgeRequest>('mcp-request', async (e: { payload: BridgeRequest }) => {
      const req = e.payload
      let reply: string
      try {
        reply = await mcpBridge().answer(req)
      } catch (exc) {
        reply = JSON.stringify({ error: exc instanceof Error ? exc.message : String(exc) })
      }
      await invoke('mcp_respond', { id: req.id, reply }).catch(() => {})
    })
  })()
  return listening
}

// Start listening, on the port in the settings.
export async function startBridge(): Promise<boolean> {
  if (isTauri) await listen()
  return mcpBridge().start(getState().settings.mcpPort || 0)
}

export async function stopBridge(): Promise<void> {
  await mcpBridge().stop()
}

export async function setBridgeEnabled(on: boolean): Promise<boolean> {
  setSettings({ mcpEnabled: on })
  if (!on) { await stopBridge(); return true }
  return startBridge()
}

export function setBridgeAccess(level: string): void {
  mcpBridge().setAccess(level)
  setSettings({ mcpAccess: level })
}

export async function startMcpIfEnabled(): Promise<void> {
  if (getState().settings.mcpEnabled) await startBridge()
}

// ---- the machine, for host configuration ----

interface HostContext { platform: Platform; home: string; env: Record<string, string>; state_dir: string }

let ioReady: Promise<void> | null = null

export function hostIoReady(): Promise<void> {
  ioReady ??= (async () => {
    if (!isTauri) {
      // The browser cannot see other applications' settings.
      setHostIo({
        platform: 'linux', home: '', env: {}, launchCommand: ['khervepaint', '--mcp-server'],
        isFile: async () => false, isDir: async () => false, readText: async () => '',
        copy: async () => {}, writeAtomic: async () => { throw new Error('not available in the browser') },
        which: async () => null, run: async () => ({ code: null, stdout: '', stderr: '', error: 'browser' }),
        now: () => new Date(),
      })
      return
    }
    const ctx = await invoke<HostContext>('mcp_host_context')
    const launch = await invoke<string[]>('mcp_launch_command')
    const kind = (path: string) => invoke<string>('mcp_path_kind', { path }).catch(() => 'none')
    const io: HostIo = {
      platform: ctx.platform, home: ctx.home, env: ctx.env, launchCommand: launch,
      isFile: async path => !!path && (await kind(path)) === 'file',
      isDir: async path => !!path && (await kind(path)) === 'dir',
      readText: path => invoke<string>('read_text', { path }),
      copy: (src, dest) => invoke('mcp_copy', { src, dest }),
      writeAtomic: (path, text) => invoke('mcp_write_atomic', { path, text }),
      which: name => invoke<string | null>('mcp_which', { name }),
      run: (program, args, timeoutSecs) => invoke('mcp_run', { program, args, timeoutSecs }),
      now: () => new Date(),
    }
    setHostIo(io)
  })()
  return ioReady
}
