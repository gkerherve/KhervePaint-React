// The example drawings as pictures, to look at while drawing them. A real
// browser draws them, so letters are as wide as in the app:
//   node scripts/library/examples.mjs outdir [id ...]            one PNG each
//   SHEET=1 node scripts/library/examples.mjs out.png [id ...]   all on one
// GPL-3.0-or-later: see LICENSE.
import { mkdirSync } from 'node:fs'
import { execFile } from 'node:child_process'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { createServer } from 'vite'
const [, , out, ...ids] = process.argv
const page = `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#d8dce2"><script type="module">
const { EXAMPLES, sceneOf } = await import('/src/app/examples.ts')
const { sceneToSvg } = await import('/src/core/paint/paintRender.ts')
;(await import('/src/canvas/editorHelpers.ts')).installBrowserTextMetrics()
const q = new URLSearchParams(location.search), size = +q.get('size')
const row = document.body.appendChild(document.createElement('div'))
if (q.get('sheet')) row.style = 'display:flex;flex-wrap:wrap;gap:12px;padding:12px;font:13px Helvetica'
for (const id of q.get('ids') ? q.get('ids').split(',') : EXAMPLES.map(e => e.id)) {
  const s = sceneOf(id), k = size / Math.max(s.width, s.height), d = row.appendChild(document.createElement('div'))
  d.innerHTML = '<img style="background:#fff;display:block" src="data:image/svg+xml,' + encodeURIComponent(sceneToSvg(s, { x: 0, y: 0, w: s.width, h: s.height }, s.width * k, s.height * k)).replace(/'/g, '%27') + '">' + (q.get('sheet') ? id : '')
  // A picture each: on one page their gradients would share names.
  await d.querySelector('img').decode()
}
</script>`
const vite = await createServer({ server: { port: 5391, strictPort: false, hmr: false }, logLevel: 'error', plugins: [{ name: 'examples', configureServer: s => { s.middlewares.use('/__examples', (_q, r) => { r.setHeader('content-type', 'text/html'); r.end(page) }) } }] })
await vite.listen()
const base = vite.resolvedUrls.local[0] + '__examples?'
const shot = (query, png, w, h) => promisify(execFile)('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless', '--disable-gpu', '--hide-scrollbars', '--virtual-time-budget=60000', `--window-size=${w},${h}`, `--screenshot=${png}`, base + query])
if (process.env.SHEET) await shot(`sheet=1&size=500&ids=${ids.join()}`, out, 1560, Math.ceil((ids.length || 27) / 3) * 345 + 20)
else {
  mkdirSync(out, { recursive: true })
  // Four at a time.
  const todo = [...ids]
  await Promise.all([1, 2, 3, 4].map(async () => { for (let id; (id = todo.shift());) await shot(`size=1500&ids=${id}`, join(out, id + '.png'), 1500, 893) }))
}
await vite.close()
