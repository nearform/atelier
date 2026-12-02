import { describe, expect, test } from 'vitest'
import {
  contrastRatio, hexToOklch, hexToRgb, inGamut, oklchToHex,
  oklchToRgbUnclamped, relativeLuminance, rgbToOklch, toGamut,
} from '../src/color/oklch.js'

/**
 * Reference values from the CSS Color 4 spec and Ottosson's OKLab article.
 * If these drift, every emitted token is wrong, so they are checked first.
 */
describe('reference conversions', () => {
  test.each([
    ['#000000', 0, 0],
    ['#ffffff', 1, 0],
  ])('%s is achromatic with the expected lightness', (hex, l, c) => {
    const got = hexToOklch(hex)
    expect(got.l).toBeCloseTo(l, 4)
    expect(got.c).toBeCloseTo(c, 4)
  })

  test('sRGB red is oklch(62.8% 0.2577 29.23)', () => {
    const red = hexToOklch('#ff0000')
    expect(red.l).toBeCloseTo(0.6280, 3)
    expect(red.c).toBeCloseTo(0.2577, 3)
    expect(red.h).toBeCloseTo(29.23, 1)
  })

  test('sRGB green is oklch(86.6% 0.2948 142.5)', () => {
    const green = hexToOklch('#00ff00')
    expect(green.l).toBeCloseTo(0.8664, 3)
    expect(green.c).toBeCloseTo(0.2948, 3)
    expect(green.h).toBeCloseTo(142.5, 1)
  })

  test('sRGB blue is oklch(45.2% 0.3132 264.05)', () => {
    const blue = hexToOklch('#0000ff')
    expect(blue.l).toBeCloseTo(0.4520, 3)
    expect(blue.c).toBeCloseTo(0.3132, 3)
    expect(blue.h).toBeCloseTo(264.05, 1)
  })
})

describe('round-trips', () => {
  const samples = [
    '#ffffff', '#000000', '#ff0000', '#00ff00', '#0000ff',
    '#5b5bd6', '#1a1a1a', '#7f7f7f', '#fafafa', '#0a84ff', '#34c759',
  ]
  test.each(samples)('%s survives hex → oklch → hex', (hex) => {
    expect(oklchToHex(hexToOklch(hex))).toBe(hex)
  })

  test('a grey stays grey (zero chroma) through the round trip', () => {
    const grey = hexToOklch('#808080')
    expect(grey.c).toBeLessThan(1e-4)
  })
})

describe('WCAG contrast', () => {
  test('black on white is 21:1', () => {
    expect(contrastRatio(hexToRgb('#000000'), hexToRgb('#ffffff'))).toBeCloseTo(21, 5)
  })
  test('a colour against itself is 1:1', () => {
    expect(contrastRatio(hexToRgb('#5b5bd6'), hexToRgb('#5b5bd6'))).toBeCloseTo(1, 10)
  })
  test('is order-independent', () => {
    const a = hexToRgb('#1a1a1a')
    const b = hexToRgb('#fafafa')
    expect(contrastRatio(a, b)).toBeCloseTo(contrastRatio(b, a), 12)
  })
  test('white has luminance 1 and black 0', () => {
    expect(relativeLuminance(hexToRgb('#ffffff'))).toBeCloseTo(1, 10)
    expect(relativeLuminance(hexToRgb('#000000'))).toBeCloseTo(0, 10)
  })
  test('#767676 on white is the canonical 4.5:1 boundary', () => {
    // The darkest grey that still passes AA on white, per WCAG's own example set.
    const ratio = contrastRatio(hexToRgb('#767676'), hexToRgb('#ffffff'))
    expect(ratio).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(hexToRgb('#777777'), hexToRgb('#ffffff'))).toBeLessThan(4.5)
  })
})

describe('gamut mapping', () => {
  test('an impossible chroma is reduced, not clamped per channel', () => {
    const wild = { l: 0.5, c: 0.4, h: 150 }
    expect(inGamut(oklchToRgbUnclamped(wild))).toBe(false)
    const mapped = toGamut(wild)
    expect(inGamut(oklchToRgbUnclamped(mapped))).toBe(true)
    expect(mapped.c).toBeLessThan(wild.c)
    // Lightness and hue are preserved — that is the point.
    expect(mapped.l).toBe(wild.l)
    expect(mapped.h).toBe(wild.h)
  })

  test('an in-gamut colour is returned untouched', () => {
    const fine = { l: 0.6, c: 0.05, h: 250 }
    expect(toGamut(fine)).toEqual(fine)
  })

  test('every lightness step stays in gamut at high chroma', () => {
    for (let l = 0.05; l <= 0.98; l += 0.01) {
      for (const h of [0, 60, 120, 180, 240, 300]) {
        const mapped = toGamut({ l, c: 0.37, h })
        expect(inGamut(oklchToRgbUnclamped(mapped))).toBe(true)
      }
    }
  })
})

describe('luminance is monotonic in lightness', () => {
  test('darker OKLCH lightness always means lower luminance', () => {
    let previous = -1
    for (let l = 0; l <= 1.0001; l += 0.02) {
      const y = relativeLuminance(
        oklchToRgbUnclamped({ l: Math.min(l, 1), c: 0, h: 0 }),
      )
      expect(y).toBeGreaterThan(previous)
      previous = y
    }
  })
})
