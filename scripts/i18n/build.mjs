// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// interface.txt + objects.txt (English|French|Spanish|Chinese, a text a
// line) → src/i18n/{fr,es,zh}.json. Run after editing them.
import { readFileSync, writeFileSync } from 'node:fs'
const at = p => new URL(p, import.meta.url)
const out = [{}, {}, {}]
const seen = new Set()
for (const f of ['interface.txt', 'objects.txt']) {
  readFileSync(at(f), 'utf8').split('\n').forEach((line, i) => {
    if (!line.trim()) return
    const [en, ...to] = line.split('|')
    const bad = why => { throw new Error(`${f}:${i + 1}: ${why}: ${en}`) }
    if (to.length !== 3 || to.some(s => !s.trim())) bad('needs three translations')
    if (seen.has(en.toLowerCase())) bad('is there twice')
    seen.add(en.toLowerCase())
    const holes = s => (s.match(/\{\d\}/g) ?? []).sort().join()
    to.forEach((s, k) => { if (holes(s) !== holes(en)) bad('has other {}s'); out[k][en] = s })
  })
}
for (const [k, l] of ['fr', 'es', 'zh'].entries()) writeFileSync(at(`../../src/i18n/${l}.json`), JSON.stringify(out[k], null, 1) + '\n')
console.log(`${seen.size} texts in three languages`)
