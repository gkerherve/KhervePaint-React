// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// The version is the commit count (package.json "<N>.0.0"), shown "vN".
import pkg from '../package.json' with { type: 'json' }

export const APP_NAME = 'KhervePaint'
export const SHORT_NAME = 'kPaint'
export const VERSION = `v${pkg.version.split('.')[0]}`
