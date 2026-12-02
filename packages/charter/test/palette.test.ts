import { describe, expect, test } from 'vitest'
import {
  buildRamp, checkRamp, inkStep, textOnSolid, type ContrastTargets,
} from '../src/color/palette.js'
import { contrastOklch, inGamut, oklchToRgbUnclamped } from '../src/color/oklch.js'

const TARGETS: ContrastTargets = {
  normalText: 4.5,
  nonText: 3,
  highContrastText: 11,
}

/** A spread of hues including the awkward ones: yellow, cyan, magenta. */
const HUES = [0, 29, 60, 90, 120, 142, 180, 210, 243, 264, 300, 330]
const SCHEMES = ['light', 'dark'] as const

describe.each(SCHEMES)('%s scheme', (scheme) => {
  describe.each(HUES)('hue %i', (hue) => {
    const ramp = buildRamp({ hue, chroma: 0.17 }, scheme, TARGETS)
    const step1 = ramp[0]!

    test('has twelve steps, all in gamut', () => {
      expect(ramp).toHaveLength(12)
      for (const step of ramp) {
        expect(inGamut(oklchToRgbUnclamped(step))).toBe(true)
      }
    })

    test('step 11 clears the normal-text target against step 1', () => {
      expect(contrastOklch(ramp[10]!, step1)).toBeGreaterThanOrEqual(TARGETS.normalText)
    })

    test('step 12 clears the high-contrast target against step 1', () => {
      expect(contrastOklch(ramp[11]!, step1)).toBeGreaterThanOrEqual(TARGETS.highContrastText)
    })

    test('step 8 clears the non-text target against step 1', () => {
      expect(contrastOklch(ramp[7]!, step1)).toBeGreaterThanOrEqual(TARGETS.nonText)
    })

    test('one text colour works on BOTH the solid step and its hover', () => {
      // The worst case across the pair, not the best case on step 9 — it is
      // one token used on both states.
      const neutral = buildRamp({ hue, chroma: 0.006 }, scheme, TARGETS)
      expect(textOnSolid(ramp, inkStep(neutral, scheme)).ratio)
        .toBeGreaterThanOrEqual(TARGETS.normalText)
    })

    test('satisfies every structural invariant', () => {
      expect(checkRamp(ramp, scheme)).toEqual([])
    })

    test('every step keeps the requested hue', () => {
      for (const step of ramp) {
        if (step.c > 1e-4) expect(step.h).toBeCloseTo(hue, 6)
      }
    })
  })
})

describe('neutrals', () => {
  test('a tinted neutral carries a trace of the brand hue', () => {
    const ramp = buildRamp({ hue: 243, chroma: 0.006 }, 'light', TARGETS)
    for (const step of ramp) {
      expect(step.c).toBeLessThan(0.007)
      if (step.c > 1e-5) expect(step.h).toBeCloseTo(243, 6)
    }
  })

  test('a neutral still meets its text targets', () => {
    const ramp = buildRamp({ hue: 243, chroma: 0.006 }, 'dark', TARGETS)
    expect(contrastOklch(ramp[10]!, ramp[0]!)).toBeGreaterThanOrEqual(4.5)
    expect(contrastOklch(ramp[11]!, ramp[0]!)).toBeGreaterThanOrEqual(11)
  })
})

describe('raising the target actually moves the palette', () => {
  test('a stricter normal-text target darkens step 11 in a light scheme', () => {
    const lenient = buildRamp({ hue: 243, chroma: 0.17 }, 'light', TARGETS)
    const strict = buildRamp({ hue: 243, chroma: 0.17 }, 'light', { ...TARGETS, normalText: 7 })
    expect(strict[10]!.l).toBeLessThan(lenient[10]!.l)
    expect(contrastOklch(strict[10]!, strict[0]!)).toBeGreaterThanOrEqual(7)
  })
})

describe('the solid step is honoured when given', () => {
  test('an explicit solid lightness is used as-is when text can sit on it', () => {
    const ramp = buildRamp({ hue: 243, chroma: 0.17, solidLightness: 0.52 }, 'light', TARGETS)
    expect(ramp[8]!.l).toBeCloseTo(0.52, 6)
  })
})
