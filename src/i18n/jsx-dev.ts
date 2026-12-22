// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// jsx.ts for `npm run dev` and the tests, with React's warnings.
import * as D from 'react/jsx-dev-runtime'
import { inLanguage } from './jsx.ts'

export const Fragment = D.Fragment
export const jsxDEV = (type: never, props: Record<string, unknown>, ...rest: unknown[]) => (D as unknown as { jsxDEV: (...a: unknown[]) => unknown }).jsxDEV(type, inLanguage(type, props), ...rest)
