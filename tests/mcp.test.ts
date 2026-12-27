// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// The connection to Claude: the tools' schemas and access levels, the tools
// on a drawing (each one step of undo), and writing kPaint into the
// assistants' own settings (hosts.ts), against an in-memory machine.
import { beforeEach, describe, expect, it } from 'vitest'
import * as doc from '../src/app/doc.ts'
import { getState, setState } from '../src/app/store.ts'
import { newScene } from '../src/core/paint/paintModel.ts'
import { sceneToDict } from '../src/core/paint/paintSvg.ts'
import { McpBridge, toolAllowed } from '../src/mcp/bridge.ts'
import { Host, HOSTS, hasJsonComments, hostByKey, setHostIo, tomlRead, type HostIo } from '../src/mcp/hosts.ts'
import { PATH_TOOLS, READ_ONLY_TOOLS, TOOLS, ToolExecutor, type ToolHost } from '../src/mcp/tools.ts'

const now = () => JSON.stringify(sceneToDict(doc.scene()))
const host = { documentName: () => 'Untitled', version: 'v1', exists: async (p: string) => p === '/tmp/there.svg', commands: () => [{ id: 'flip_h', text: 'Flip' }], runCommand: async () => {} } as unknown as ToolHost
const ex = new ToolExecutor(host)
interface Row { id: number, name: string, x: number, y: number, w: number, h: number, [k: string]: unknown }
const call = async (name: string, input: Record<string, unknown> = {}) => {
  const r = await ex.execute(name, input)
  if (r.error) throw new Error(String(r.error))
  return r as { items: Row[], [k: string]: unknown }
}
const error = async (name: string, input: Record<string, unknown> = {}) => String((await ex.execute(name, input)).error)

beforeEach(() => {
  // 100 × 60 mm at 254 dpi: ten pixels a millimetre.
  setState({ scene: Object.assign(newScene(1000, 600), { dpi: 254 }), path: null, start: false } as never)
  doc.resetHistory()
})

describe('the tool table', () => {
  it('every tool has a description, a sound schema and an implementation', () => {
    const names = TOOLS.map(t => t.name)
    expect(new Set(names).size).toBe(names.length)
    for (const t of TOOLS) {
      expect(t.description.length).toBeGreaterThan(10)
      const s = t.input_schema as { type: string, properties: Record<string, unknown>, required: string[] }
      expect(s.type).toBe('object')
      for (const r of s.required) expect(Object.keys(s.properties)).toContain(r)
      expect(typeof (ex as unknown as Record<string, unknown>)[`t_${t.name}`], t.name).toBe('function')
    }
    for (const n of [...READ_ONLY_TOOLS, ...PATH_TOOLS]) expect(names).toContain(n)
  })
  it('read only looks, edit names no file, full does all', async () => {
    expect([toolAllowed('list_items', 'read'), toolAllowed('draw', 'read'), toolAllowed('draw', 'edit'), toolAllowed('save_as', 'edit'), toolAllowed('save_as', 'full')]).toEqual([true, false, true, false, true])
    const b = new McpBridge({ start: async () => ({ port: 1, pid: 2, endpoint: '' }), stop: async () => {}, endpointPath: async () => '' }, () => host, { version: 'v1', document: () => 'x' })
    b.setAccess('read')
    const listed = await b.handle('list_tools', {}) as { result: { name: string }[] }
    expect(listed.result.every(t => READ_ONLY_TOOLS.has(t.name))).toBe(true)
    const refused = await b.handle('call_tool', { name: 'draw', input: {} }) as { result: { error: string } }
    expect(refused.result.error).toMatch(/Read only/)
  })
})

describe('drawing in millimetres', () => {
  it('draws where it is told, and says so', async () => {
    const { items } = await call('draw', { shapes: [
      { shape: 'rect', x: 10, y: 5, w: 30, h: 20, fill: '#ffcc00', line_width: 2, label: 'Cell' }, { shape: 'arrow', x1: 40, y1: 15, x2: 60, y2: 15, head: 'open', dash: 'dot' },
      { shape: 'text', text: 'hν', x: 50, y: 30, anchor: 'center', size: 10 }, { shape: 'circle', x: 70, y: 10, w: 8, fill: { kind: 'sun', c1: '#aa0000', c2: 'white' } },
      { shape: 'polyline', points: [[5, 50], [10, 45], [15, 50]] }, { shape: 'path', d: 'M60 50 C65 40 75 40 80 50 Z', fill: 'none' }, { shape: 'dimension', x1: 10, y1: 30, x2: 40, y2: 30 }] })
    expect(items).toHaveLength(7)
    expect(items[0]).toMatchObject({ x: 10, y: 5, w: 30, h: 20 })
    expect(Math.abs(items[2].x + items[2].w / 2 - 50)).toBeLessThan(0.1)
    const { items: all } = await call('list_items')
    expect(all[0]).toMatchObject({ fill: '#ffcc00', line_width: 2, label: 'Cell' })
    expect(all[1]).toMatchObject({ x1: 40, y1: 15, x2: 60, y2: 15, dash: 'dot' })
    expect(all[2]).toMatchObject({ text: 'hν', size: 10 })
    expect(all.some(i => i.off_page)).toBe(false)
  })
  it('each change is one step of undo', async () => {
    const start = now()
    const a = (await call('draw', { shapes: [{ shape: 'rect', x: 1, y: 1, w: 5, h: 5 }, { shape: 'star', x: 20, y: 1, w: 5 }, { shape: 'hexagon', x: 40, y: 9, w: 5 }] })).items
    const ids = a.map(i => i.id)
    const steps = (): [string, Record<string, unknown>][] => [
      ['place_objects', { objects: [{ key: 'labware:beaker', x: 50, y: 30, size: 15, caption: 'Beaker' }, { key: 'solid:cube', x: 80, y: 30, size: 15, color: '#cc3300', material: 'metal', view: 'top' }, { key: 'crystal:nacl', x: 20, y: 40, cells: [2, 1, 1] }] }],
      ['place_molecule', { molecule: 'CCO', x: 80, y: 50, size: 20, as: 'skeletal' }], ['draw_reaction', { equation: 'H2 + O2 -> H2O', x: 50, y: 50, width: 60 }],
      ['update_items', { updates: [{ id: ids[0], x: 3, w: 9, fill: '#00ff00', rotation: 90 }, { id: ids[1], dx: 2, dy: 3 }] }], ['align_items', { ids, how: 'top' }], ['align_items', { ids, how: 'space_across' }],
      ['order_items', { ids: [ids[1]], to: 'back' }], ['set_page', { width: 120, height: 80 }], ['group_items', { ids }]]
    for (let k = 0; k < steps().length; k++) {
      const [name, input] = steps()[k]
      const before = now()
      await call(name, input)
      const after = now()
      expect(after, name).not.toBe(before)
      doc.undo()
      expect(now(), name).toBe(before)
      doc.redo()
      expect(now(), name).toBe(after)
      // undo gives new ids: look the first three up again
      const again = (await call('list_items')).items
      ids.splice(0, 3, ...['Rectangle', 'Star, 5 points', 'Hexagon'].map(n => again.find(i => i.name === n)?.id ?? 0))
    }
    while (getState().canUndo) doc.undo()
    expect(now()).toBe(start)
  })
  it('moves, resizes and restyles what is there', async () => {
    const [box, line, beaker] = (await call('draw', { shapes: [{ shape: 'rect', x: 10, y: 10, w: 10, h: 10 }, { shape: 'line', x1: 0, y1: 0, x2: 10, y2: 0 }] })).items.concat((await call('place_objects', { objects: [{ key: 'labware:beaker', x: 50, y: 30 }] })).items)
    const { items } = await call('update_items', { updates: [{ id: box.id, cx: 50, cy: 20, w: 20 }, { id: line.id, x2: 30, y2: 40, stroke: 'red' }, { id: beaker.id, w: 12, x: 5 }] })
    expect(items[0]).toMatchObject({ x: 40, y: 15, w: 20, h: 10 })
    expect(items[2].w).toBeCloseTo(12, 1)
    expect(items[2].h / items[2].w).toBeCloseTo(beaker.h / beaker.w, 1)
    expect((await call('list_items', { ids: [line.id] })).items[0]).toMatchObject({ x1: 0, y1: 0, x2: 30, y2: 40, stroke: '#ff0000' })
  })
  it('balances a reaction and can change it', async () => {
    const r = await call('draw_reaction', { equation: 'C2H6O + O2 -> CO2 + H2O' })
    expect(r.balance).toMatch(/Balanced/)
    const again = await call('draw_reaction', { id: r.items[0].id, equation: 'H2 + O2 -> H2O', style: 'formula' })
    expect(again.items[0].id).toBe(r.items[0].id)
    expect((await call('list_items')).items).toHaveLength(1)
  })
  it('places its own atoms', async () => {
    const { items } = await call('place_molecule', { name: 'Water', atoms: [['O', 0, 0, 0], ['H', 0.76, 0.59, 0], ['H', -0.76, 0.59, 0]], bonds: [[0, 1, 1], [0, 2, 1]], x: 50, y: 30, size: 20 })
    expect(items[0].x + items[0].w / 2).toBeCloseTo(50, 0)
    await call('configure_3d', { ids: [items[0].id], as: 'lewis' })
  })
  it('a mistake changes nothing and says what is wrong', async () => {
    const id = (await call('draw', { shapes: [{ shape: 'rect', x: 1, y: 1, w: 5, h: 5 }] })).items[0].id
    const before = now()
    expect(await error('draw', { shapes: [{ shape: 'rect', x: 1, y: 1, w: 5 }, { shape: 'blob' }] })).toMatch(/shapes\[1\]\.shape must be one of/)
    expect(await error('draw', { shapes: [{ shape: 'rect', x: 'left', y: 1, w: 5 }] })).toMatch(/must be a number/)
    expect(await error('draw', { shapes: [{ shape: 'rect', x: 1, y: 1, w: 5, fill: 'blurple' }] })).toMatch(/not a colour/)
    expect(await error('place_objects', { objects: [{ key: 'labware:beaker', x: 5, y: 5 }, { key: 'labware:beeker', x: 5, y: 5 }] })).toMatch(/no object/)
    expect(await error('update_items', { updates: [{ id, x: 20, fill: '#00ff00' }, { id, text: 'no' }] })).toMatch(/Nothing was changed/)
    expect(await error('delete_items', { ids: [99999] })).toMatch(/no item 99999/)
    expect(await error('place_molecule', { molecule: 'xyzzy!!', x: 1, y: 1 })).toMatch(/xyzzy/)
    expect(await error('nonsense')).toMatch(/Unknown tool/)
    expect(now()).toBe(before)
  })
  it('never drops unsaved work or writes over a file unasked', async () => {
    await call('draw', { shapes: [{ shape: 'rect', x: 1, y: 1, w: 5, h: 5 }] })
    for (const [n, i] of [['new_drawing', {}], ['open_example', { id: 'xps' }], ['open_drawing', { path: '/tmp/a.svg' }]] as [string, Record<string, unknown>][]) expect(await error(n, i), n).toMatch(/unsaved changes/)
    expect(await error('save_as', { path: '/tmp/there.svg' })).toMatch(/exists already/)
    expect(await error('save_as', { path: 'here.svg' })).toMatch(/absolute/)
    expect(await error('save_drawing')).toMatch(/no file yet/)
  })
  it('a stacked crystal keeps to the size asked for', async () => {
    const { items } = await call('place_objects', { objects: [{ key: 'crystal:nacl', x: 50, y: 30, size: 30, cells: [3, 1, 1] }] })
    expect(Math.max(items[0].w, items[0].h)).toBeLessThan(31)
  })
  it('finds objects by words and by library', async () => {
    const r = await call('find_objects', { query: 'beaker' }) as unknown as { objects: { key: string }[] }
    expect(r.objects.map(o => o.key)).toContain('labware:beaker')
    expect((await call('find_objects') as unknown as { libraries: unknown[] }).libraries.length).toBeGreaterThan(12)
    expect(JSON.stringify(await call('find_objects', { library: 'vacuum' }))).toContain('vacuum:turbo_pump')
  })
})

// ── host config files ─────────────────────────────────────────────

function fakeMachine(platform: 'darwin' | 'win' | 'linux' = 'darwin') {
  const files = new Map<string, string>()
  const dirs = new Set<string>()
  const ran: string[][] = []
  const io: HostIo = {
    platform, home: '/home/u', env: { APPDATA: '/home/u/AppData/Roaming' },
    launchCommand: ['/Apps/kPaint.app/Contents/MacOS/khervepaint', '--mcp-server'],
    isFile: async p => files.has(p), isDir: async p => dirs.has(p) || [...files.keys()].some(f => f.startsWith(p + '/')),
    readText: async p => { const t = files.get(p); if (t === undefined) throw new Error('missing'); return t },
    copy: async (a, b) => { files.set(b, files.get(a)!) },
    writeAtomic: async (p, t) => { files.set(p, t) },
    which: async n => (n === 'claude' ? '/bin/claude' : null),
    run: async (program, args) => { ran.push([program, ...args]); return { code: 0, stdout: '', stderr: '', error: null } },
    now: () => new Date(2026, 11, 20, 9, 5, 7),
  }
  setHostIo(io)
  return { files, dirs, ran }
}

describe('writing kPaint into the assistants\' settings', () => {
  it('lists Gemini CLI beside Claude, ChatGPT and the editors', () => {
    expect(HOSTS.map(h => h.key)).toEqual(['claude-desktop', 'claude-code', 'chatgpt', 'gemini', 'cursor', 'windsurf',
      'vscode', 'cline', 'lmstudio', 'zed'])
    fakeMachine('darwin')
    expect(hostByKey('gemini')!.path()).toBe('/home/u/.gemini/settings.json')
    fakeMachine('win')
    expect(hostByKey('gemini')!.path()).toBe('/home/u/.gemini/settings.json')
  })

  it('adds its entry and keeps every other key, backing up first', async () => {
    const { files } = fakeMachine()
    const p = '/home/u/.gemini/settings.json'
    files.set(p, JSON.stringify({ theme: 'GitHub', mcpServers: { other: { command: 'x', args: [], trust: true } } }))
    const r = await hostByKey('gemini')!.connect()
    expect(r).toMatchObject({ ok: true, action: 'added', restart: true, backup: `${p}.kpaint-20261220-090507.bak` })
    const doc = JSON.parse(files.get(p)!)
    expect(doc.theme).toBe('GitHub')
    expect(doc.mcpServers.other).toEqual({ command: 'x', args: [], trust: true })
    expect(doc.mcpServers.khervepaint).toEqual({ command: '/Apps/kPaint.app/Contents/MacOS/khervepaint', args: ['--mcp-server'] })
    expect(files.get(r.backup!)).toContain('GitHub')
    expect(await hostByKey('gemini')!.status()).toBe('connected')
    expect((await hostByKey('gemini')!.connect()).action).toBe('updated')
    const off = await hostByKey('gemini')!.disconnect()
    expect(off.action).toBe('removed')
    expect(JSON.parse(files.get(p)!).mcpServers).toEqual({ other: { command: 'x', args: [], trust: true } })
  })

  it('never rewrites a file it cannot read, and hands over the snippet for one with comments', async () => {
    const { files } = fakeMachine()
    const p = '/home/u/.gemini/settings.json'
    files.set(p, '{ "theme": "x", ')
    expect((await hostByKey('gemini')!.connect()).error).toMatch(/not valid JSON/)
    files.set(p, '{\n  // my theme\n  "theme": "https://x/*y*/", /* old */\n  "mcpServers": {},\n}\n')
    expect(hasJsonComments(files.get(p)!)).toBe(true)
    const r = await hostByKey('gemini')!.connect()
    expect(r).toMatchObject({ ok: false, manual: true })
    expect(files.get(p)).toContain('// my theme')
    expect(hasJsonComments('{"a": "//not a comment"}')).toBe(false)
  })

  it('VS Code gets its own "servers" shape with type stdio', async () => {
    const { files } = fakeMachine()
    await hostByKey('vscode')!.connect()
    const doc = JSON.parse(files.get('/home/u/Library/Application Support/Code/User/mcp.json')!)
    expect(doc.servers.khervepaint.type).toBe('stdio')
  })

  it('ChatGPT / Codex: only our TOML table changes, comments stay', async () => {
    const { files } = fakeMachine()
    const p = '/home/u/.codex/config.toml'
    files.set(p, '# my settings\nmodel = "o3"\n\n[mcp_servers.other]\ncommand = "x"\n')
    await hostByKey('chatgpt')!.connect()
    const text = files.get(p)!
    expect(text.startsWith('# my settings\nmodel = "o3"\n\n[mcp_servers.other]\ncommand = "x"\n')).toBe(true)
    expect(tomlRead(text)).toEqual({ command: '/Apps/kPaint.app/Contents/MacOS/khervepaint', args: ['--mcp-server'] })
    await hostByKey('chatgpt')!.disconnect()
    expect(files.get(p)).toBe('# my settings\nmodel = "o3"\n\n[mcp_servers.other]\ncommand = "x"\n')
  })

  it('Claude Code goes through its own CLI', async () => {
    const { ran } = fakeMachine()
    expect((await hostByKey('claude-code')!.connect()).ok).toBe(true)
    expect(ran.at(-1)).toEqual(['/bin/claude', 'mcp', 'add', 'khervepaint', '--', '/Apps/kPaint.app/Contents/MacOS/khervepaint', '--mcp-server'])
  })

  it('a config file the user picks takes the entry too', async () => {
    const { files } = fakeMachine()
    files.set('/x/client.json', '{}')
    const h = Host.forFile('/x/client.json')
    expect((await h.connect()).ok).toBe(true)
    expect(JSON.parse(files.get('/x/client.json')!).mcpServers.khervepaint.args).toEqual(['--mcp-server'])
  })
})

describe('figures from data', () => {
  it('an equation, a graph and a structure, each one undo and drawn again', async () => {
    const start = now()
    const e = (await call('draw_equation', { tex: '\\frac{a}{b}', x: 20, y: 20 })).items[0]
    const g = await call('draw_graph', { table: 'V,I (mA)\n0,0\n1,2\n2,4', x: 60, y: 30, width: 40, y_label: 'I', kind: 'both' })
    expect(g.columns).toEqual(['V', 'I (mA)'])
    const again = await call('draw_graph', { id: g.items[0].id, table: 'V,I\n0,0\n1,9', reverse_x: true, width: 40 })
    expect(again.items[0].id).toBe(g.items[0].id)
    const s = await call('draw_structure', { format: 'xyz', text: '3\n\nO 0 0 0\nH 0.76 0.59 0\nH -0.76 0.59 0', name: 'Water', x: 20, y: 45, width: 12 })
    expect(s).toMatchObject({ atoms: 3, can_show: ['molecule'] })
    expect((await call('list_items')).items).toHaveLength(3)
    expect(e.w).toBeGreaterThan(1)
    for (let i = 0; i < 4; i++) doc.undo()
    expect(now()).toBe(start)
    expect(await error('draw_graph', { table: 'a,b' })).toMatch(/no numbers/)
    expect(await error('draw_structure', { format: 'mol', text: 'x' })).toMatch(/MOL/)
  })
  it('combines shapes and checks a figure', async () => {
    const { items } = await call('draw', { shapes: [{ shape: 'rect', x: 10, y: 10, w: 20, h: 20, line_width: 0.1 }, { shape: 'rect', x: 20, y: 10, w: 20, h: 20 }, { shape: 'text', text: 'small', x: 60, y: 30, size: 3 }] })
    const c = await call('combine_items', { ids: [items[0].id, items[1].id], how: 'join' })
    expect(Math.abs(c.items[0].w - 30)).toBeLessThan(0.1)
    const f = await call('check_figure', { journal: 'nature' }) as unknown as { found: { problem: string, worst: number }[] }
    expect(f.found.map(p => [p.problem, p.worst])).toEqual([['text', 3], ['line', 0.1]])
    expect((await call('check_figure', { journal: 'nature', fix: true }) as unknown as { found: unknown[] }).found).toEqual([])
  })
})
