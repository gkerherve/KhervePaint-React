// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
// The Python number formatting the drawing engine depends on (a subset of
// KherveTeX-React's src/core/py.ts): the SVG it writes must be
// byte-identical to KhervePaint's, so anything Python formats differently
// from JavaScript goes through here.

// f"{x:.{digits}f}": the exact binary value rounded half-to-even, which
// Number.toFixed (round half up, exponent form past 1e21) does not do.
export function pyFixed(x: number, digits: number): string {
  if (Number.isNaN(x)) return 'nan'
  if (!Number.isFinite(x)) return x > 0 ? 'inf' : '-inf'
  const neg = x < 0 || Object.is(x, -0)
  const view = new DataView(new ArrayBuffer(8))
  view.setFloat64(0, Math.abs(x))
  const bits = view.getBigUint64(0)
  const expBits = Number((bits >> 52n) & 0x7ffn)
  const frac = bits & ((1n << 52n) - 1n)
  const mant = expBits === 0 ? frac : frac | (1n << 52n)
  const exp = (expBits === 0 ? 1 : expBits) - 1075
  const scale = 10n ** BigInt(digits)
  let q: bigint
  if (exp >= 0) {
    q = (mant << BigInt(exp)) * scale
  } else {
    const num = mant * scale
    const den = 1n << BigInt(-exp)
    q = num / den
    const r2 = (num % den) * 2n
    if (r2 > den || (r2 === den && q % 2n === 1n)) q += 1n
  }
  let s = q.toString().padStart(digits + 1, '0')
  if (digits > 0) s = s.slice(0, -digits) + '.' + s.slice(-digits)
  return (neg ? '-' : '') + s
}

// round(x, nd): the double nearest the exact value rounded half-to-even.
export function pyRound(x: number, nd: number): number {
  if (!Number.isFinite(x)) return x
  return Number(pyFixed(x, nd))
}
