// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// The interface's languages: the lookup, and that no text was forgotten.
import { afterEach, describe, expect, it } from 'vitest'
// @ts-expect-error a plain script
import { missing } from '../scripts/i18n/extract.mjs'
import { searchCatalog } from '../src/app/catalog.ts'
import { whenText } from '../src/app/recent.ts'
import { language, LANGUAGES, setLanguage, setWords, t } from '../src/i18n/index.ts'
import { inLanguage } from '../src/i18n/jsx.ts'
import { searchTools } from '../src/ui/ribbonSearch.ts'

afterEach(() => setWords('en', null))
describe('languages', () => {
  it('looks up texts, their parts and their dots', async () => {
    expect(t('Save As…')).toBe('Save As…')
    await setLanguage('fr')
    expect([t('Save As…'), t('Fit to Drawing'), t('Search 1200 objects'), t(' Fill with hydrogens')]).toEqual(['Enregistrer sous…', 'Ajuster au dessin', 'Chercher parmi 1200 objets', ' Compléter en hydrogènes'])
    expect(t('Home ▸ Clipboard')).toBe('Accueil ▸ Presse-papiers')
    expect(t('my-figure.svg')).toBe('my-figure.svg')
    await setLanguage('nonsense')
    expect(language()).toBe('en')
  })
  it('changes elements but not what the user wrote, nor a choice’s value', async () => {
    await setLanguage('es')
    expect(inLanguage('button', { title: 'Undo', children: 'Save' })).toEqual({ title: 'Deshacer', children: 'Guardar' })
    expect(inLanguage('p', { children: ['Placing: ', 'Beaker'] })).toEqual({ children: 'Colocando: Vaso de precipitados' })
    expect(inLanguage('b', { translate: 'no', children: 'Save' }).children).toBe('Save')
    expect(inLanguage('text', { children: 'Save' }).children).toBe('Save')
    const box = { type: 'input' }
    expect(inLanguage('label', { children: [box, ' Show this page when ', 'kPaint', ' starts'] }).children).toEqual([box, ' Mostrar esta página al iniciar kPaint'])
    expect(inLanguage('option', { children: 'Open' })).toEqual({ value: 'Open', children: 'Abrir' })
  })
  it('searches in the language on screen and in English', async () => {
    await setLanguage('fr')
    expect(searchCatalog('bécher')[0].key).toBe('labware:beaker')
    expect(searchCatalog('beaker')[0].key).toContain('labware:beaker')
    expect(searchTools('enregistrer')[0].command).toMatch(/^save/)
    expect(searchTools('grille').length).toBeGreaterThan(0)
  })
  it('says dates its own way', async () => {
    const now = new Date(2026, 5, 10, 15, 0)
    await setLanguage('fr')
    expect(whenText(new Date(2026, 5, 10, 9, 5).getTime(), now)).toBe('Aujourd’hui 09:05')
    expect(whenText(new Date(2026, 5, 9, 9, 5).getTime(), now)).toBe('Hier 09:05')
    expect(whenText(new Date(2025, 2, 3).getTime(), now)).toBe('3 mars 2025')
  })
  it.each(LANGUAGES.slice(1))('no text is missing in %s', lang => { expect(missing(lang)).toEqual([]) })
})
