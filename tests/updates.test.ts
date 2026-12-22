// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
import { expect, it } from 'vitest'
import { changeText, newest, type Release, versionOf } from '../src/app/updates.tsx'

const r = (tag_name: string, more: Partial<Release> = {}): Release => ({ tag_name, html_url: 'https://x/' + tag_name, body: '- v9: fix: one\n\n* two', draft: false, prerelease: false, ...more })
it('finds the newest published release, by number', () => {
  expect(newest([r('v99'), r('v201'), r('v1000', { draft: true }), r('v900', { prerelease: true }), r('nightly')], 197)).toEqual({ kind: 'release', version: 201, page: 'https://x/v201', changes: ['v9: fix: one', 'two'] })
  expect(newest([r('v197')], 197)).toBeNull()
  expect([versionOf('v198.0.0'), versionOf('macos')]).toEqual([198, 0])
})
it('says a change in words', () => {
  expect(changeText('v197: feat: build a molecule in 3D')).toBe('Build a molecule in 3D')
  expect(changeText('Anything else')).toBe('Anything else')
})
