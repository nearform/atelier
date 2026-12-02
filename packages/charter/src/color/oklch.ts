/**
 * OKLCH ⇄ sRGB, gamut mapping, and WCAG contrast.
 *
 * Deliberately dependency-free: this is the one piece of Atelier that every
 * emitted token passes through, so it is small enough to read in full and
 * tested against published reference values.
 *
 * Conversion matrices: Björn Ottosson's OKLab (2020).
 * Contrast: WCAG 2.2 relative luminance.
 */

export type Oklch = { l: number; c: number; h: number }
export type Rgb = { r: number; g: number; b: number } // 0..1, gamma-encoded sRGB

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x)

/** sRGB transfer function (gamma encode). */
function encode(x: number): number {
  return x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055
}

/** sRGB inverse transfer function (gamma decode). */
function decode(x: number): number {
  return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4)
}

/** OKLCH → sRGB. May return components outside 0..1 when out of gamut. */
export function oklchToRgbUnclamped({ l, c, h }: Oklch): Rgb {
  const hr = (h * Math.PI) / 180
  const a = c * Math.cos(hr)
  const b2 = c * Math.sin(hr)

  const l_ = l + 0.3963377774 * a + 0.2158037573 * b2
  const m_ = l - 0.1055613458 * a - 0.0638541728 * b2
  const s_ = l - 0.0894841775 * a - 1.291485548 * b2

  const L = l_ * l_ * l_
  const M = m_ * m_ * m_
  const S = s_ * s_ * s_

  return {
    r: encode(4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S),
    g: encode(-1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S),
    b: encode(-0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S),
  }
}

/** sRGB → OKLCH. */
export function rgbToOklch({ r, g, b }: Rgb): Oklch {
  const R = decode(r)
  const G = decode(g)
  const B = decode(b)

  const l_ = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B)
  const m_ = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B)
  const s_ = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B)

  const l = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_
  const a = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_
  const bb = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_

  const c = Math.sqrt(a * a + bb * bb)
  let h = (Math.atan2(bb, a) * 180) / Math.PI
  if (h < 0) h += 360
  // Hue is meaningless at zero chroma; normalise so round-trips are stable.
  return { l, c, h: c < 1e-6 ? 0 : h }
}

const EPSILON = 1e-6

export function inGamut({ r, g, b }: Rgb): boolean {
  return (
    r >= -EPSILON && r <= 1 + EPSILON &&
    g >= -EPSILON && g <= 1 + EPSILON &&
    b >= -EPSILON && b <= 1 + EPSILON
  )
}

/**
 * Bring a colour into sRGB gamut by reducing chroma, keeping lightness and hue.
 *
 * Chroma is the right thing to give up: lightness carries the contrast (which
 * we verify) and hue carries the identity. A naive per-channel clamp changes
 * both, which is how generated palettes end up with a step that is subtly the
 * wrong colour.
 */
export function toGamut(color: Oklch): Oklch {
  if (inGamut(oklchToRgbUnclamped(color))) return color
  let lo = 0
  let hi = color.c
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2
    if (inGamut(oklchToRgbUnclamped({ ...color, c: mid }))) lo = mid
    else hi = mid
  }
  return { ...color, c: lo }
}

/** OKLCH → in-gamut sRGB, components clamped to 0..1. */
export function oklchToRgb(color: Oklch): Rgb {
  const { r, g, b } = oklchToRgbUnclamped(toGamut(color))
  return { r: clamp01(r), g: clamp01(g), b: clamp01(b) }
}

export function rgbToHex({ r, g, b }: Rgb): string {
  const to = (x: number) =>
    Math.round(clamp01(x) * 255).toString(16).padStart(2, '0')
  return `#${to(r)}${to(g)}${to(b)}`
}

export function hexToRgb(hex: string): Rgb {
  const h = hex.trim().replace(/^#/, '')
  const full =
    h.length === 3 ? h.split('').map((ch) => ch + ch).join('') : h
  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    throw new Error(`not a hex colour: ${hex}`)
  }
  return {
    r: parseInt(full.slice(0, 2), 16) / 255,
    g: parseInt(full.slice(2, 4), 16) / 255,
    b: parseInt(full.slice(4, 6), 16) / 255,
  }
}

export const hexToOklch = (hex: string): Oklch => rgbToOklch(hexToRgb(hex))
export const oklchToHex = (c: Oklch): string => rgbToHex(oklchToRgb(c))

/** The `oklch()` CSS function, rounded for readability. */
export function formatOklch({ l, c, h }: Oklch): string {
  const pct = (l * 100).toFixed(2).replace(/\.?0+$/, '')
  const ch = c.toFixed(4).replace(/\.?0+$/, '')
  const hu = h.toFixed(2).replace(/\.?0+$/, '')
  return `oklch(${pct}% ${ch} ${hu})`
}

/** WCAG 2.2 relative luminance of a gamma-encoded sRGB colour. */
export function relativeLuminance({ r, g, b }: Rgb): number {
  const f = (x: number) => {
    const v = clamp01(x)
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)
  }
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}

/** WCAG 2.2 contrast ratio. Order-independent; always ≥ 1. */
export function contrastRatio(a: Rgb, b: Rgb): number {
  const la = relativeLuminance(a)
  const lb = relativeLuminance(b)
  const [hi, lo] = la >= lb ? [la, lb] : [lb, la]
  return (hi + 0.05) / (lo + 0.05)
}

export const contrastOklch = (a: Oklch, b: Oklch): number =>
  contrastRatio(oklchToRgb(a), oklchToRgb(b))
