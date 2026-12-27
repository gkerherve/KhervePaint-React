// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// Every English text the interface can show, read from the source with
// TypeScript and from the object libraries. Run, it prints what the
// dictionaries lack; tests/i18n.test.ts fails on the same list.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { PAGES } from '../../src/app/catalog.ts'
import { COMMANDS, RIBBON_TABS } from '../../src/ui/ribbonModel.ts'
import { keyOf, has, setWords } from '../../src/i18n/index.ts'

const ROOT = fileURLToPath(new URL('../../src/', import.meta.url))
const files = ['ui', 'app', 'canvas'].flatMap(d => readdirSync(join(ROOT, d)).filter(f => /\.tsx?$/.test(f) && !/icons|ribbonModel|figures|figureKit|technique|examples/i.test(f)).map(f => join(ROOT, d, f)))
files.push(join(ROOT, 'core/mol/files.ts'), join(ROOT, 'math/EquationEditor.tsx'), join(ROOT, 'math/MathEditWidget.tsx'), join(ROOT, 'math/equations.ts'), join(ROOT, 'math/editorData.ts'), join(ROOT, 'math/symbols.ts'), join(ROOT, 'mcp/McpDialog.tsx'), join(ROOT, 'core/mol/repr.ts'), join(ROOT, 'core/mol/reaction.ts'), join(ROOT, 'core/mol/build.ts'), join(ROOT, 'core/mol/model.ts'))
const out = new Set()
const words = s => /[A-Za-z]{2}/.test(s.replace(/\{\d\}/g, '')) && (/^[“"(]?[A-Z]/.test(s) || /\s/.test(s.trim()) || /^\{0\}/.test(s))
const code = s => /^[a-z0-9 .:#%()-]*$/.test(s) && !/[a-z]{2,} [a-z]{2,} [a-z]{2,}/.test(s) || /[{}<>;=]{2}|https?:|=>|^M ?-?\d|var\(|rgb|^\.|kp:|url\(|^(Arial|Digit|Arrow|Ctrl)/.test(s) || /^[A-Z][a-z]+([A-Z][a-z]+)+$/.test(s)
// Not words: names, formulas, fonts, code, units.
const SKIP = [/^(PNG|TIFF|PDF|EPS|SVG)$/, /^(BEGIN|END|CA|CTAB|HETATM|H He B C .*)$/, /^(BCC|FCC|CH3|COOH|OH|NH2|NO2|HC|Hg|Li|Na|Si|Cl|Br|Si, Fe|NFD|INPUT|TEXTAREA|JPEG|JSON config|Enter|Return|Escape|Backspace|Shift|Alt|Science|English|Français|Español)$/, /^(?!.*(names|Type)).*->/, /Helvetica|Segoe UI|sans-serif|Georgia|Verdana|Menlo|Palatino|Garamond|Futura|Courier|Times New|Trebuchet/,
  /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|Sun|Mon|Tue|Wed|Thu|Fri|Sat|(Today|Yesterday)( at)? \{0\}|\{0\} at \{1\})$/, /^(M\{|kdlg|dlg kdlg|titlebar|rb-corner|button, a|crystal unit cell|xMid|width=|molecule \{0\}|kPaint \{0\}|File: |© |ChatGPT \/|Claude Desktop \/)|(gradient|matrix|repeat|translate)\(/,
  // The equation editor's formulas, keys and drawing.
  /^\\[a-z]|□|\\square|^[∬∭]|^<(line|rect|text)|^stroke=|^(BUTTON|Tab|End|KherveTeX|Leftrightarrow|Rightarrow|Time \(s\)[, ].*)$/, /^Capital$/,
  // Parts of a longer text that is there whole.
  /^(, tilted|Not balanced:|Not connected:|Show this page when|About \{0\}|\{0\} is now the \{1\} colour|\{0\} is picked\. \{1\}|Click an element to (bond it here|change it)\.)$/, /^Then mention kPaint .*set-up$|^with labels"/]
const add = s => { const k = keyOf(s.replace(/\s+/g, ' ').trim()); if (k && words(k) && !SKIP.some(r => r.test(k)) && !/^[^A-Za-z]*(\{\d\}|px|mm|dpi|pt|in|v|[^A-Za-z])*$/.test(k)) out.add(k) }
const template = n => n.head.text + n.templateSpans.map((s, i) => `{${i}}` + s.literal.text).join('')

for (const f of files) {
  const src = ts.createSourceFile(f, readFileSync(f, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const visit = n => {
    if (ts.isImportDeclaration(n) || ts.isTypeNode(n)) return
    if (ts.isJsxElement(n) || ts.isJsxFragment(n)) {
      const kids = n.children.filter(c => !(ts.isJsxText(c) && c.containsOnlyTriviaWhiteSpaces))
      if (kids.some(ts.isJsxText) && kids.every(c => ts.isJsxText(c) || ts.isJsxExpression(c))) {
        let i = 0
        add(kids.map(c => (ts.isJsxText(c) ? c.text : c.expression && ts.isStringLiteral(c.expression) ? c.expression.text : `{${i++}}`)).join(''))
      } else for (const c of kids) if (ts.isJsxText(c)) add(c.text)
    }
    if ((ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) && !code(n.text)) add(n.text)
    if (ts.isTemplateExpression(n)) { const s = template(n); if (!code(s)) add(s) }
    ts.forEachChild(n, visit)
  }
  visit(src)
}
const menu = list => { for (const e of list ?? []) if (typeof e === 'object') { add(e.text ?? ''); menu(e.items) } }
for (const c of Object.values(COMMANDS)) { for (const s of [c.text, c.ribbon, c.tooltip]) if (s) add(s); menu(c.menu) }
for (const t of RIBBON_TABS) { add(t.name); for (const g of t.groups) add(g.label) }
for (const p of PAGES) { add(p.name); for (const g of p.groups) add(g.name) }
// Molecules keep their names; every other object is said in each language.
for (const p of PAGES) if (p.id !== 'molecules') for (const g of p.groups) for (const it of g.items) add(it.label)

export const texts = () => [...out].sort()
export function missing(lang) {
  setWords(lang, JSON.parse(readFileSync(join(ROOT, 'i18n', lang + '.json'), 'utf8')))
  // Some words are the same in both: those are in the dictionary.
  const gone = texts().filter(s => !has(s.replaceAll('&&', '&')) && !has(s.replace(/&(?=\w)/g, '')))
  setWords('en', null)
  return gone
}
if (process.argv[1]?.endsWith('extract.mjs')) for (const l of ['fr', 'es', 'zh']) for (const s of missing(l)) console.log(`${l}: ${s}`)
