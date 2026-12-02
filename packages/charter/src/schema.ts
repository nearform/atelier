/**
 * The Design Charter: intent, constraints, and the inputs tokens are compiled
 * from. Nobody writes a token value — see docs/adr/0006.
 */
import { z } from 'zod'

/** Prose. Read by agents, never parsed. Schema-ising taste loses information. */
export const IntentSchema = z.object({
  voice: z.string().default(''),
  shape: z.string().default(''),
  density: z.string().default(''),
  motion: z.string().default(''),
  references: z.array(z.string()).default([]),
  /** Pre-seeded with the defaults that make everything look the same. */
  avoid: z.array(z.string()).default([]),
})

export const AccentSchema = z.object({
  hue: z.number().min(0).max(360),
  chroma: z.number().min(0).max(0.5),
  /** Omit to let the compiler solve it for text readability. */
  solidLightness: z.number().min(0).max(1).optional(),
})

export const ColorSchema = z.object({
  neutral: z.object({
    hue: z.number().min(0).max(360),
    /**
     * Tinted by construction. Pure grey beside a saturated brand reads as
     * dirty; a trace of the brand hue reads as intentional.
     */
    chroma: z.number().min(0.001).max(0.03).default(0.006),
  }),
  accents: z.record(z.string(), AccentSchema).refine(
    (a) => 'brand' in a,
    { message: 'accents must include "brand"' },
  ),
  schemes: z.array(z.enum(['light', 'dark'])).min(1).default(['light', 'dark']),
})

export const TypographySchema = z.object({
  families: z.object({
    sans: z.array(z.string()).min(1),
    mono: z.array(z.string()).min(1),
  }),
  /** Body text floor. Smaller is a constraint violation, not a style. */
  baseSize: z.number().min(16).default(16),
  scale: z.object({
    ratio: z.number().min(1.05).max(1.8).default(1.2),
    steps: z.array(z.number().int()).default([-1, 0, 1, 2, 3, 4, 5]),
  }),
  /** Role-dependent, always. One global line-height is the classic mistake. */
  lineHeight: z.object({
    body: z.number().min(1.3).max(2).default(1.55),
    heading: z.number().min(1).max(1.4).default(1.15),
    control: z.number().min(1).max(1.3).default(1),
  }),
  measure: z.object({
    min: z.number().default(60),
    max: z.number().max(80).default(75),
  }),
  weights: z.object({
    body: z.number().default(400),
    emphasis: z.number().default(500),
    heading: z.number().default(600),
  }),
})

export const SpaceSchema = z.object({
  base: z.number().min(2).max(8).default(4),
  steps: z.array(z.number()).default([0, 1, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64]),
})

export const ShapeSchema = z.object({
  control: z.number().min(0).default(8),
  card: z.number().min(0).default(12),
  surface: z.number().min(0).default(16),
  full: z.number().default(9999),
})

export const MotionSchema = z.object({
  durations: z.object({
    instant: z.number().default(80),
    fast: z.number().default(150),
    normal: z.number().default(220),
    slow: z.number().default(320),
  }).prefault({}),
  easing: z.object({
    standard: z.string().default('cubic-bezier(0.2, 0, 0, 1)'),
    exit: z.string().default('cubic-bezier(0.3, 0, 1, 1)'),
  }).prefault({}),
  reducedMotion: z.enum(['respect', 'ignore']).default('respect'),
})

export const ConstraintsSchema = z.object({
  contrast: z.object({
    normalText: z.number().min(3).default(4.5),
    largeText: z.number().min(2).default(3),
    nonText: z.number().min(2).default(3),
    /** Step 12's target. Deliberately well above normalText. */
    highContrastText: z.number().min(7).default(11),
  }).prefault({}),
  targetSize: z.object({
    min: z.number().min(24).default(24),
    comfortable: z.number().default(44),
  }).prefault({}),
  qualityFloor: z.object({
    hierarchy: z.number().min(0).max(10).default(7),
    clarity: z.number().min(0).max(10).default(7),
    craft: z.number().min(0).max(10).default(7),
  }).prefault({}),
})

export const CharterSchema = z.object({
  version: z.number().int().min(1).default(1),
  name: z.string().min(1),
  intent: IntentSchema.prefault({}),
  typography: TypographySchema,
  color: ColorSchema,
  space: SpaceSchema.prefault({}),
  shape: ShapeSchema.prefault({}),
  motion: MotionSchema.prefault({}),
  constraints: ConstraintsSchema.prefault({}),
})

export type Charter = z.infer<typeof CharterSchema>
export type Accent = z.infer<typeof AccentSchema>

export function parseCharter(input: unknown): Charter {
  return CharterSchema.parse(input)
}
