// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// The recent drawings' dates, as the start page and the status bar show
// them, and the entries built from the settings' list.
import { describe, expect, it } from 'vitest'
import { openedText, recentEntries, whenText } from '../src/app/recent.ts'

describe('recent drawings', () => {
  const now = new Date(2026, 11, 20, 18, 30)
  it('says today and yesterday with the time, else the date', () => {
    expect(whenText(new Date(2026, 11, 20, 9, 5).getTime(), now)).toBe('Today 09:05')
    expect(whenText(new Date(2026, 11, 19, 23, 59).getTime(), now)).toBe('Yesterday 23:59')
    expect(whenText(new Date(2026, 11, 12, 10, 0).getTime(), now)).toBe('12 Dec')
    expect(whenText(new Date(2025, 2, 3, 10, 0).getTime(), now)).toBe('3 Mar 2025')
    expect(whenText(null, now)).toBe('')
  })

  it('words the start page’s Last opened as kSlide does', () => {
    expect(openedText(new Date(2026, 11, 20, 9, 5).getTime(), now)).toBe('Today at 09:05')
    expect(openedText(new Date(2026, 11, 19, 23, 59).getTime(), now)).toBe('Yesterday at 23:59')
    expect(openedText(new Date(2026, 11, 16, 11, 20).getTime(), now)).toBe('Wed at 11:20')
    expect(openedText(new Date(2026, 11, 3, 10, 0).getTime(), now)).toBe('03/12/2026')
    expect(openedText(null, now)).toBe('')
  })

  it('names each entry by its file and folder; outside the app none is found', async () => {
    const [e] = await recentEntries(['/data/lab/Thin films.svg'])
    expect(e).toEqual({ path: '/data/lab/Thin films.svg', name: 'Thin films.svg', folder: '/data/lab', modified: null, exists: false })
  })
})
