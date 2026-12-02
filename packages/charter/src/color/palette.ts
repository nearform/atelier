/**
 * Twelve-step palette generation.
 *
 * The steps that carry a contrast requirement are SOLVED against it rather
 * than hand-picked. A hand-picked lightness is a guess that happens to work for
 * one hue in one scheme; solving works for every hue in every scheme, and
 * removes the hand-tuning pass that a generated palette exists to avoid.
 *
 * Step semantics follow the Radix Colors model:
 *
 *   1–2   app and subtle backgrounds
 *   3–5   component backgrounds: normal, hover, active
 *   6–8   borders: subtle, normal, strong (8 also serves as the focus ring)
 *   9     solid fill — the brand colour as people think of it
 *   10    solid hover
 *   11    low-contrast text
 *   12    high-contrast text
 */
import {
  contrastOklch, oklchToRgb, relativeLuminance, toGamut, type Oklch,
} from './oklch.js'

export type Scheme = 'light' | 'dark'

export type PaletteInput = {
  hue: number
  /** Peak chroma, reached at the solid steps. Neutrals use a trace, never zero. */
  chroma: number
  /** Lightness of the solid step. Omitted means "solve it". */
  solidLightness?: number
}

export type ContrastTargets = {
  /** Steps 11 and 12 must clear this against step 1. */
  normalText: number
  /** Step 8 must clear this against step 1. */
  nonText: number
  /** Step 12's target against step 1. Higher than normalText by design. */
  highContrastText: number
}

/** A full twelve-step ramp, index 0 = step 1. */
export type Ramp = readonly Oklch[]

/** Background and border lightness, steps 1–7. Steps 8–12 are solved. */
const BACKGROUND_L: Record<Scheme, readonly number[]> = {
  light: [0.9925, 0.9815, 0.9625, 0.9435, 0.9225, 0.8975, 0.8625],
  dark: [0.1775, 0.2125, 0.2515, 0.2845, 0.3155, 0.3535, 0.4065],
}

/** Chroma as a fraction of peak, per step. Low at the ends, peak at the solid. */
const CHROMA_CURVE = [
  0.028, 0.055, 0.1, 0.145, 0.185, 0.225, 0.29, 0.4, 1.0, 1.0, 0.92, 0.42,
] as const

const DEFAULT_SOLID_L: Record<Scheme, number> = { light: 0.58, dark: 0.62 }

/**
 * How much stronger step 11 (text) must be than step 10 (solid hover).
 * Enough that a brand-coloured link does not read as a brand-coloured button.
 */
const TEXT_OVER_SOLID = 1.2

/**
 * Headroom over the contrast target, for 8-bit output.
 *
 * The solver works in continuous OKLCH and can land exactly on 3.00:1. The
 * emitted colour is then quantised to 8-bit sRGB, which can round the rendered
 * ratio down to 2.99 — a failing border that every unit test passes. Solving
 * for slightly more than the target is what makes the *rendered* value meet it.
 */
const QUANTISATION_MARGIN = 1.01

/**
 * Find the lightness closest to `from` that still clears `target` contrast
 * against `reference`.
 *
 * Relies on luminance being monotonic in OKLCH lightness, which
 * `oklch.test.ts` asserts. "Closest" means the least change that satisfies the
 * requirement: a palette that overshoots contrast looks as wrong as one that
 * misses it, just in the other direction.
 */
export function solveLightness(opts: {
  reference: Oklch
  target: number
  chroma: number
  hue: number
  /** Which way to move from the reference to gain contrast. */
  direction: 'darker' | 'lighter'
}): number {
  const { reference, chroma, hue, direction } = opts
  const target = opts.target * QUANTISATION_MARGIN
  const at = (l: number) => contrastOklch({ l, c: chroma, h: hue }, reference)

  let lo = direction === 'darker' ? 0 : reference.l
  let hi = direction === 'darker' ? reference.l : 1

  // If even the extreme cannot reach the target, return it and let
  // verification report the failure rather than silently pretending.
  const extreme = direction === 'darker' ? lo : hi
  if (at(extreme) < target) return extreme

  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2
    const ok = at(mid) >= target
    if (direction === 'darker') {
      // Want the LIGHTEST l that still passes → move lo up when mid passes.
      if (ok) lo = mid
      else hi = mid
    } else {
      // Want the DARKEST l that still passes.
      if (ok) hi = mid
      else lo = mid
    }
  }
  return direction === 'darker' ? lo : hi
}

/** How far the solid hover step sits from the solid step. */
const SOLID_HOVER_SHIFT = 0.045

export const PAPER: Oklch = { l: 1, c: 0, h: 0 }

/**
 * The darkest ink each scheme actually has available.
 *
 * This is not a cosmetic constant. "Ink" must be the colour the emitted token
 * really resolves to: in a light scheme that is the neutral ramp's step 12, in
 * a DARK scheme step 12 is near-white and the dark end is step 1. Verifying
 * against an abstract near-black while emitting `var(--at-neutral-12)` is how
 * the compiler can report 5.3:1 for a button the browser renders at 2.2:1.
 */
const INK_L: Record<Scheme, number> = { light: 0.3, dark: 0.1775 }

/**
 * The best single text colour for a solid fill AND its hover state, with the
 * worst ratio it achieves across the two.
 *
 * Judging against the solid alone is a trap: `--at-{accent}-text-on-solid` is
 * one token used on both, and in a light scheme the hover step moves toward
 * ink — so ink can win on the solid and then fail on the hover. The honest
 * figure is the minimum across both states, which is what a user actually
 * experiences.
 */
function textForSolidPair(
  solid: Oklch,
  hover: Oklch,
  ink: Oklch,
): { color: Oklch; ratio: number; use: 'paper' | 'ink' } {
  const worstWith = (candidate: Oklch) =>
    Math.min(contrastOklch(candidate, solid), contrastOklch(candidate, hover))
  const onPaper = worstWith(PAPER)
  const onInk = worstWith(ink)
  return onPaper >= onInk
    ? { color: PAPER, ratio: onPaper, use: 'paper' }
    : { color: ink, ratio: onInk, use: 'ink' }
}

/**
 * Solve the solid step so that readable text can sit on it *and* on its hover.
 *
 * A solid fill nobody can put a label on is not a usable brand colour.
 */
function solveSolidLightness(
  hue: number,
  chroma: number,
  scheme: Scheme,
  target: number,
): number {
  const start = DEFAULT_SOLID_L[scheme]
  const shift = scheme === 'light' ? -SOLID_HOVER_SHIFT : SOLID_HOVER_SHIFT
  const ink: Oklch = { l: INK_L[scheme], c: 0, h: 0 }
  const best = (l: number) =>
    textForSolidPair(
      { l, c: chroma, h: hue },
      { l: l + shift, c: chroma, h: hue },
      ink,
    ).ratio

  if (best(start) >= target) return start

  // Walk outward from the default in both directions, take the nearer winner.
  for (let delta = 0.005; delta <= 0.5; delta += 0.005) {
    const down = start - delta
    if (down > 0 && best(down) >= target) return down
    const up = start + delta
    if (up < 1 && best(up) >= target) return up
  }
  return start
}

export function buildRamp(
  input: PaletteInput,
  scheme: Scheme,
  targets: ContrastTargets,
): Ramp {
  const { hue, chroma } = input
  const backgrounds = BACKGROUND_L[scheme]
  const step1: Oklch = toGamut({
    l: backgrounds[0]!,
    c: chroma * CHROMA_CURVE[0]!,
    h: hue,
  })

  // Text sits away from the background: darker in light schemes, lighter in dark.
  const textDirection = scheme === 'light' ? 'darker' : 'lighter'

  const solidL =
    input.solidLightness ??
    solveSolidLightness(hue, chroma, scheme, targets.normalText)

  const at = (i: number, l: number): Oklch =>
    toGamut({ l: Math.min(Math.max(l, 0), 1), c: chroma * CHROMA_CURVE[i]!, h: hue })

  const steps: Oklch[] = []

  // 1–7 — backgrounds and subtle borders. A fixed, monotonic curve.
  for (let i = 0; i < 7; i++) steps.push(at(i, backgrounds[i]!))

  // 8 — strong border and focus ring. Solved: it has to be perceivable.
  steps.push(
    at(7, solveLightness({
      reference: step1, target: targets.nonText,
      chroma: chroma * CHROMA_CURVE[7]!, hue, direction: textDirection,
    })),
  )

  // 9–10 — the solid family. These are NOT part of the background→text ramp;
  // they carry the brand's own lightness, which is why step 11 can sit between
  // them on a naive reading of the numbers.
  steps.push(at(8, solidL))
  steps.push(
    at(9, scheme === 'light' ? solidL - SOLID_HOVER_SHIFT : solidL + SOLID_HOVER_SHIFT),
  )

  // 11 — low-contrast text. Solved against the normal-text target, but kept
  // clearly stronger than the solid hover. Two reasons: text that reads lighter
  // than the fill beside it looks like a mistake, and a text token that lands
  // on the same value as a fill token is a token doing no work.
  const solidHoverContrast = contrastOklch(steps[9]!, step1)
  steps.push(
    at(10, solveLightness({
      reference: step1,
      target: Math.max(targets.normalText, solidHoverContrast * TEXT_OVER_SOLID),
      chroma: chroma * CHROMA_CURVE[10]!, hue, direction: textDirection,
    })),
  )

  // 12 — high-contrast text.
  steps.push(
    at(11, solveLightness({
      reference: step1, target: targets.highContrastText,
      chroma: chroma * CHROMA_CURVE[11]!, hue, direction: textDirection,
    })),
  )

  return steps
}

/**
 * The text colour for an accent's solid pair (steps 9 and 10), with the worst
 * ratio it achieves across both states.
 *
 * `ink` must be the colour the emitted token will really resolve to in this
 * scheme — pass the neutral ramp's dark end, not an abstract near-black.
 */
export function textOnSolid(
  ramp: Ramp,
  ink: Oklch,
): { color: Oklch; ratio: number; use: 'paper' | 'ink' } {
  return textForSolidPair(ramp[8]!, ramp[9]!, ink)
}

/** The neutral step a scheme's "ink" token points at. */
export function inkStep(neutral: Ramp, scheme: Scheme): Oklch {
  return scheme === 'light' ? neutral[11]! : neutral[0]!
}

/**
 * The ramp's structural invariants.
 *
 * Note what is NOT asserted: a single monotonic run from 1 to 12. Steps 9–10
 * are the solid family and carry the brand's own lightness, so step 11 may sit
 * between them by luminance. Radix behaves the same way. Asserting one long
 * ramp was our first invariant and it was simply wrong about what a palette is.
 */
export function checkRamp(ramp: Ramp, scheme: Scheme): string[] {
  const problems: string[] = []
  const distance = (c: Oklch) => contrastOklch(c, ramp[0]!)
  const luminance = (c: Oklch) => relativeLuminance(oklchToRgb(c))
  // Gamut mapping can nudge a step by a rounding step; allow a hair of slack.
  const slack = 1e-3

  for (let i = 1; i < 8; i++) {
    const previous = luminance(ramp[i - 1]!)
    const current = luminance(ramp[i]!)
    const reversed =
      scheme === 'light' ? current > previous + slack : current < previous - slack
    if (reversed) problems.push(`steps 1–8 reverse at step ${i + 1}`)
  }

  if (distance(ramp[9]!) < distance(ramp[8]!) - slack) {
    problems.push('step 10 (solid hover) is weaker than step 9 (solid)')
  }
  if (distance(ramp[10]!) < distance(ramp[7]!) - slack) {
    problems.push('step 11 (text) is weaker than step 8 (border)')
  }
  if (distance(ramp[10]!) < distance(ramp[9]!) - slack) {
    problems.push('step 11 (text) is weaker than step 10 (solid hover)')
  }
  if (Math.abs(distance(ramp[10]!) - distance(ramp[9]!)) < 0.2) {
    problems.push('step 11 (text) is not distinguishable from step 10 (solid hover)')
  }
  if (distance(ramp[11]!) <= distance(ramp[10]!)) {
    problems.push('step 12 is not stronger than step 11')
  }
  return problems
}
