# kPaint — notes for Claude

kPaint (small k) is the scientific drawing app of the Kherve office: Tauri 2 +
React 19 + TypeScript, the successor of the Python KhervePaint
(`../KhervePaint`). Its look and shell follow kBook (`../KherveBook-React`).

## Commands

- `npm run tauri dev`; `npm run dev` alone serves the page on port 5178.
- `npx tsc -b` and `npx vitest run` before every commit.
- `npm run tauri build -- --debug --bundles app` for a quick Mac app.
- `node scripts/guide/shots.mjs [names]` retakes the guide's pictures (needs
  `npm run dev`; set KPAINT_PORT to run several at once).
- `node scripts/icon/make.mjs [icon|splash]`, then `npx tauri icon public/icon.png`.
- `node scripts/library/sheet.mjs <library> [material] out.png` draws a contact
  sheet of a library. Look at it after changing objects.
- `node scripts/library/examples.mjs <folder> [ids]` draws the examples in a
  real browser (`SHEET=1` … `out.png`: all on one). Look at them after a change.

- A release: `gh workflow run windows.yml --ref dev`, wait for it, then
  `scripts/release.sh NOTES.md` (builds the Mac DMG, publishes both as `v<N>`).
  The app shows the notes' lines as "what is new".

## Layout

- `src/core/paint/` — the drawing model, no UI. `paintModel` (items as plain
  objects, geometry), `paintSvg` (SVG and JSON reading and writing), `paintOps`
  (what tools do), `paintAtoms` (atom labels on bonds), `paintRender`, `paintPdf`.
- `src/core/symbols/` — the object libraries, one file each; `kit.ts` has the
  drawing helpers and the shared palette.
- `src/core/three/` — meshes, solids, materials, turning.
- `src/core/mol/` — compounds, SMILES, 2D and 3D drawing, crystals, reactions.
- `src/app/` — state (`store`), undo (`doc`), commands (`actions`), files,
  the object catalog, examples (`figures`, `technique*`, drawn with `figureKit`;
  their graphs are real ones with calculated curves).
- `src/canvas/` — the page: mouse, tools, handles, guides.
- `src/ui/` — title bar, ribbon (`ribbonModel` lists it), panels, dialogs, guide.
- `src/mcp/` — the connection to Claude: `tools` (table + executor, mm and pt,
  one capture() a call, `revert()` on error), `bridge` (access levels, log),
  `service` (the app behind the tools), `hosts` (writes the assistants'
  configs), `McpDialog`. A new tool: an entry in `TOOLS` and a `t_<name>`.
- `src/app/updates.ts` + `updater.rs` — updates: a copy run from
  `src-tauri/target/release` pulls, builds and restarts; any other offers the
  newest GitHub release. `KHERVEPAINT_NO_UPDATE=1` turns it off.
- `src/app/recovery.ts` + `recovery.rs` — a copy of the unsaved drawing, offered
  at the next start; a file lock tells a copy left over from one in use.
- `src/app/linked.ts` — drawings others use: one opened from kBook's folder
  (`kbook-open/cell-N/`) shows the link bar; `Scene.beside` writes a PDF or PNG
  at each save; a file changed by another program is read again.
- `src/app/pdfParts.ts` + `fonts.rs` — the letters a PDF embeds, from the
  computer's fonts. `npm run dev` has no fonts to give: Western letters only.
- `src/i18n/` — French, Spanish, Chinese. Components stay in plain English: the
  JSX runtime (`jsx.ts`) looks every text up as it is made. `translate='no'`
  on what the user wrote; `t()` for texts cut or measured in code.
- `src-tauri/src/` — window and file access; `mcp.rs` (loopback socket, token,
  endpoint file `kpaint-bridge.json`), `mcp_server.rs` (`--mcp-server`, the
  stdio process an assistant starts; `KHERVEPAINT_STATE_DIR` for tests).
- `docs/user-guide/NN-*.md` — the guide, shown in the app as it is.

## Rules

- **Undo**: every finished action that changes the drawing calls `capture()`
  once. It keeps whole snapshots, so only what is in them comes back.
- **Properties**: a new item property goes in both `itemToDict`/`itemFromDict`
  and the SVG writer and reader, with a round-trip test.
- **Files**: SVG, with our extras under the `kp:` prefix. Older files must open.
- **Guide**: change it with the feature it describes, pictures too.
- **Words**: a new English text gets its translations in
  `scripts/i18n/interface.txt` (objects: `objects.txt`), then
  `node scripts/i18n/build.mjs`. `tests/i18n.test.ts` fails on a missing one;
  `node scripts/i18n/extract.mjs` lists them. One English word, one meaning.
- Files stay near 1500 lines; new source files carry the GPL notice.
- Commit on `dev`, subject `v<N>: <type>: …` (feat fix refactor style docs perf),
  under 70 characters, the body says why, no `Co-Authored-By`. Push at once.
  N is the commit count + 192, where the Python app stopped; `.githooks` checks
  it and sets package.json (`git config core.hooksPath .githooks`).

## Not carried over from the Python app

AI chat, on purpose: Claude connects instead.
