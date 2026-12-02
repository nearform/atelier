/**
 * Build a charter from a short brief.
 *
 * This is the deterministic floor under the system pass: it produces a
 * coherent, verified charter from a brand colour and two adjectives, with no
 * model involved. The agent's job is to make it *distinctive*, not to make it
 * valid — and a user who just wants a sane starting point never needs one.
 */
import { hexToOklch } from './color/oklch.js'
import { CharterSchema, type Charter } from './schema.js'

export type Brief = {
  name: string
  /** The brand colour as the user knows it. Converted to OKLCH on the way in. */
  brand?: string
  density?: 'compact' | 'comfortable' | 'spacious'
  shape?: 'sharp' | 'soft' | 'round'
  /** Marketing-leaning systems want a larger step between sizes. */
  tone?: 'product' | 'editorial'
  sans?: string[]
  mono?: string[]
}

const SHAPE: Record<string, { control: number; card: number; surface: number }> = {
  sharp: { control: 2, card: 4, surface: 6 },
  soft: { control: 8, card: 12, surface: 16 },
  round: { control: 14, card: 20, surface: 26 },
}

const DENSITY: Record<string, { lineHeight: number; measure: number }> = {
  compact: { lineHeight: 1.45, measure: 68 },
  comfortable: { lineHeight: 1.55, measure: 72 },
  spacious: { lineHeight: 1.65, measure: 75 },
}

const SHAPE_PROSE: Record<string, string> = {
  sharp: 'Crisp and architectural. Minimal radii; corners stay corners.',
  soft: 'Softly rounded. Controls 8px, cards 12px. Never pills, never sharp.',
  round: 'Generously rounded and approachable, without tipping into pills.',
}

const DENSITY_PROSE: Record<string, string> = {
  compact: 'Dense. Built for long sessions and a lot of data on screen at once.',
  comfortable: 'Balanced. Room to breathe without wasting vertical space.',
  spacious: 'Open and unhurried. Generous whitespace carries the hierarchy.',
}

/**
 * Defaults that make everything generated look the same. Not banned — a team
 * whose brand is one of these should use it — but never reached for.
 */
const AVOID_BY_DEFAULT = [
  'purple gradients',
  'glassmorphism',
  'glowing accents on dark',
  'gradient text',
  'radial glow halos',
  'oversized hero type',
  'cream as a personality',
]

export function charterFromBrief(brief: Brief): Charter {
  const shape = brief.shape ?? 'soft'
  const density = brief.density ?? 'comfortable'
  const tone = brief.tone ?? 'product'

  // Hex in, OKLCH stored. People have brand guidelines; the charter has maths.
  const brand = brief.brand ? hexToOklch(brief.brand) : null
  const brandHue = brand ? brand.h : 243
  const brandChroma = brand ? Math.max(brand.c, 0.08) : 0.17

  return CharterSchema.parse({
    version: 1,
    name: brief.name,
    intent: {
      voice: 'Plain and direct. Say what the thing does.',
      shape: SHAPE_PROSE[shape],
      density: DENSITY_PROSE[density],
      motion: 'Quick and unremarkable. Things settle, they do not bounce.',
      references: [],
      avoid: AVOID_BY_DEFAULT,
    },
    typography: {
      families: {
        sans: brief.sans ?? ['system-ui', 'sans-serif'],
        mono: brief.mono ?? ['ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      baseSize: 16,
      scale: { ratio: tone === 'editorial' ? 1.25 : 1.2, steps: [-1, 0, 1, 2, 3, 4, 5] },
      lineHeight: {
        body: DENSITY[density]!.lineHeight,
        heading: 1.15,
        control: 1,
      },
      measure: { min: 60, max: DENSITY[density]!.measure },
      weights: { body: 400, emphasis: 500, heading: 600 },
    },
    color: {
      // The neutral is tinted toward the brand hue. Never pure grey.
      neutral: { hue: brandHue, chroma: 0.006 },
      accents: {
        brand: {
          hue: brandHue,
          chroma: brandChroma,
          // Honour the user's own lightness when they gave a colour, as long
          // as text can sit on it; the compiler re-solves it if not.
          ...(brand ? { solidLightness: undefined } : {}),
        },
        positive: { hue: 150, chroma: 0.14 },
        critical: { hue: 25, chroma: 0.19 },
      },
      schemes: ['light', 'dark'],
    },
    space: { base: 4, steps: [0, 1, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48] },
    shape: { ...SHAPE[shape]!, full: 9999 },
    motion: { reducedMotion: 'respect' },
    constraints: {},
  })
}
