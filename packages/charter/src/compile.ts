/**
 * The token compiler. Charter in, three tiers of CSS custom properties out,
 * with every text pair's contrast verified rather than assumed.
 *
 *   TIER 1  primitive  raw generated scales      components may NEVER use these
 *   TIER 2  semantic   meaning, per scheme       components MAY use these
 *   TIER 3  component  the override seam         component CSS uses ONLY these
 */
import {
  buildRamp, checkRamp, inkStep, textOnSolid, type Ramp, type Scheme,
} from './color/palette.js'
import { contrastOklch, formatOklch, oklchToHex, type Oklch } from './color/oklch.js'
import type { Charter } from './schema.js'

export type TokenValue = { css: string; hex?: string }
export type Tier1 = Record<string, TokenValue>
export type Tier2 = Record<string, string>

export type ContrastCheck = {
  pair: string
  ratio: number
  required: number
  kind: 'text' | 'non-text'
  passes: boolean
}

export type Compiled = {
  charter: Charter
  /**
   * Colour primitives, per scheme. The RAMP VALUES change between schemes;
   * the semantic names that point at them do not. That is what makes adding a
   * scheme a tier-1 re-emission and nothing else.
   */
  tier1ColorByScheme: Record<Scheme, Tier1>
  /** Scheme-independent primitives: sizes, spacing, radii, motion, type. */
  tier1Static: Tier1
  /** Scheme-independent semantic tokens: space, radius, type, motion. */
  tier2Static: Tier2
  /** Colour semantics, one map per scheme. */
  tier2ByScheme: Record<Scheme, Tier2>
  ramps: Record<Scheme, Record<string, Ramp>>
  contrast: ContrastCheck[]
  problems: string[]
}

const round = (n: number) => Math.round(n * 1000) / 1000

/** px → rem against a 16px root. Tokens are emitted in rem; px is for borders. */
const rem = (px: number) => `${round(px / 16)}rem`

function typeScale(charter: Charter): Record<number, number> {
  const { baseSize, scale } = charter.typography
  const out: Record<number, number> = {}
  for (const step of scale.steps) {
    out[step] = Math.round(baseSize * Math.pow(scale.ratio, step) * 2) / 2
  }
  return out
}

export function compile(charter: Charter): Compiled {
  const targets = {
    normalText: charter.constraints.contrast.normalText,
    nonText: charter.constraints.contrast.nonText,
    highContrastText: charter.constraints.contrast.highContrastText,
  }

  const schemes = charter.color.schemes
  const ramps = {} as Record<Scheme, Record<string, Ramp>>
  const problems: string[] = []

  for (const scheme of schemes) {
    ramps[scheme] = {
      neutral: buildRamp(
        { hue: charter.color.neutral.hue, chroma: charter.color.neutral.chroma },
        scheme, targets,
      ),
    }
    for (const [name, accent] of Object.entries(charter.color.accents)) {
      ramps[scheme][name] = buildRamp(accent, scheme, targets)
    }
    for (const [name, ramp] of Object.entries(ramps[scheme])) {
      for (const issue of checkRamp(ramp, scheme)) {
        problems.push(`${scheme}/${name}: ${issue}`)
      }
    }
  }

  // ---- TIER 1 ------------------------------------------------------------
  const tier1ColorByScheme = {} as Record<Scheme, Tier1>
  for (const scheme of schemes) {
    const map: Tier1 = {}
    for (const [name, ramp] of Object.entries(ramps[scheme])) {
      ramp.forEach((step, i) => {
        map[`--at-${name}-${i + 1}`] = {
          css: formatOklch(step),
          hex: oklchToHex(step),
        }
      })
    }
    tier1ColorByScheme[scheme] = map
  }

  const tier1: Tier1 = {}
  const sizes = typeScale(charter)
  for (const [step, px] of Object.entries(sizes)) {
    tier1[`--at-font-size-${step}`] = { css: rem(px) }
  }
  for (const step of charter.space.steps) {
    tier1[`--at-space-${step}`] = { css: rem(step * charter.space.base) }
  }
  tier1['--at-radius-1'] = { css: rem(charter.shape.control) }
  tier1['--at-radius-2'] = { css: rem(charter.shape.card) }
  tier1['--at-radius-3'] = { css: rem(charter.shape.surface) }
  tier1['--at-radius-4'] = { css: `${charter.shape.full}px` }
  // Focus-ring geometry is hairline geometry, like a border width: px is the
  // honest unit. Tokenised so a consumer can theme the ring without reaching
  // into component CSS.
  // Hairline geometry: the one place px is the honest unit, like a border.
  tier1['--at-hairline'] = { css: '2px' }
  tier1['--at-ring-width'] = { css: 'var(--at-hairline)' }
  tier1['--at-ring-offset'] = { css: 'var(--at-hairline)' }
  const { durations, easing } = charter.motion
  tier1['--at-duration-1'] = { css: `${durations.instant}ms` }
  tier1['--at-duration-2'] = { css: `${durations.fast}ms` }
  tier1['--at-duration-3'] = { css: `${durations.normal}ms` }
  tier1['--at-duration-4'] = { css: `${durations.slow}ms` }
  tier1['--at-ease-1'] = { css: easing.standard }
  tier1['--at-ease-2'] = { css: easing.exit }
  const { lineHeight, weights, families } = charter.typography
  tier1['--at-leading-1'] = { css: String(lineHeight.control) }
  tier1['--at-leading-2'] = { css: String(lineHeight.heading) }
  tier1['--at-leading-3'] = { css: String(lineHeight.body) }
  tier1['--at-weight-1'] = { css: String(weights.body) }
  tier1['--at-weight-2'] = { css: String(weights.emphasis) }
  tier1['--at-weight-3'] = { css: String(weights.heading) }
  tier1['--at-family-sans'] = { css: families.sans.join(', ') }
  tier1['--at-family-mono'] = { css: families.mono.join(', ') }

  // ---- TIER 2 (static) ---------------------------------------------------
  const tier2Static: Tier2 = {
    '--at-radius-control': 'var(--at-radius-1)',
    '--at-radius-card': 'var(--at-radius-2)',
    '--at-radius-surface': 'var(--at-radius-3)',
    '--at-radius-full': 'var(--at-radius-4)',

    '--at-gap-tight': 'var(--at-space-1)',
    '--at-gap': 'var(--at-space-2)',
    '--at-gap-loose': 'var(--at-space-4)',
    '--at-gap-section': 'var(--at-space-8)',
    '--at-pad-control-x': 'var(--at-space-3)',
    '--at-pad-control-y': 'var(--at-space-2)',
    '--at-pad-card': 'var(--at-space-4)',

    // A density axis, not just one padding. Three design directions for the
    // same component differ most visibly in how much air a control carries,
    // and a direction that reached into --at-space-N for it would be a tier-1
    // escape — the same gap the switch and checkbox exposed for sizes.
    '--at-pad-snug-x': 'var(--at-space-2)',
    '--at-pad-snug-y': 'var(--at-space-1)',
    '--at-pad-roomy-x': 'var(--at-space-6)',
    '--at-pad-roomy-y': 'var(--at-space-3)',

    '--at-type-caption': 'var(--at-font-size--1)',
    '--at-type-body': 'var(--at-font-size-0)',
    '--at-type-lead': 'var(--at-font-size-1)',
    '--at-type-h3': 'var(--at-font-size-2)',
    '--at-type-h2': 'var(--at-font-size-3)',
    '--at-type-h1': 'var(--at-font-size-4)',
    '--at-type-display': 'var(--at-font-size-5)',

    '--at-leading-control': 'var(--at-leading-1)',
    '--at-leading-heading': 'var(--at-leading-2)',
    '--at-leading-body': 'var(--at-leading-3)',
    '--at-weight-body': 'var(--at-weight-1)',
    '--at-weight-emphasis': 'var(--at-weight-2)',
    '--at-weight-heading': 'var(--at-weight-3)',
    '--at-font-body': 'var(--at-family-sans)',
    '--at-font-mono': 'var(--at-family-mono)',

    '--at-focus-ring-width': 'var(--at-ring-width)',
    '--at-focus-ring-offset': 'var(--at-ring-offset)',
    '--at-inset-hairline': 'var(--at-hairline)',

    // Control dimensions. Building the switch and checkbox showed that
    // components need SIZES semantically, not just gaps — reaching into
    // --at-space-N for a track height is a tier-1 escape.
    '--at-control-sm': 'var(--at-space-4)',
    '--at-control-md': 'var(--at-space-6)',
    '--at-control-lg': 'var(--at-space-8)',
    // A fourth size, for controls that are wider than they are tall. A switch
    // sized lg × md is a 4:3 rectangle, which reads as a rounded square and
    // leaves its thumb a third of a thumb-width to travel in. There was no
    // token for "twice the control height", so the recipe reached for the
    // nearest one and the switch came out nearly circular.
    '--at-control-xl': 'var(--at-space-12)',

    // Container widths. A dialog and a slider both need to be *some* width,
    // and reaching into the spacing scale for it is a tier-1 escape.
    '--at-width-sm': 'var(--at-space-24)',
    '--at-width-md': 'var(--at-space-32)',
    '--at-width-lg': 'var(--at-space-48)',

    '--at-measure': `${charter.typography.measure.max}ch`,
    '--at-target-min': rem(charter.constraints.targetSize.min),

    '--at-duration-instant': 'var(--at-duration-1)',
    '--at-duration-fast': 'var(--at-duration-2)',
    '--at-duration-normal': 'var(--at-duration-3)',
    '--at-duration-slow': 'var(--at-duration-4)',
    '--at-ease-standard': 'var(--at-ease-1)',
    '--at-ease-exit': 'var(--at-ease-2)',
  }

  // ---- TIER 2 (per scheme) + verification --------------------------------
  const tier2ByScheme = {} as Record<Scheme, Tier2>
  const contrast: ContrastCheck[] = []
  const accentNames = Object.keys(charter.color.accents)

  for (const scheme of schemes) {
    const n = ramps[scheme].neutral!
    const brand = ramps[scheme].brand!
    // The colour the "ink" token really resolves to in THIS scheme.
    const ink = inkStep(n, scheme)
    const inkToken = scheme === 'light' ? 'var(--at-neutral-12)' : 'var(--at-neutral-1)'
    const map: Tier2 = {
      '--at-surface': `var(--at-neutral-1)`,
      '--at-surface-raised': scheme === 'light' ? 'var(--at-neutral-1)' : 'var(--at-neutral-3)',
      '--at-surface-sunken': 'var(--at-neutral-2)',
      '--at-surface-hover': 'var(--at-neutral-3)',
      '--at-surface-active': 'var(--at-neutral-4)',

      '--at-text': 'var(--at-neutral-12)',
      '--at-text-muted': 'var(--at-neutral-11)',
      '--at-text-subtle': 'var(--at-neutral-10)',
      // Alias for the brand, so the common case reads well. Each accent gets
      // its own below: a yellow accent needs ink where a blue one needs white.
      '--at-text-on-accent': 'var(--at-brand-text-on-solid)',

      // Neutral fills: a control that is filled rather than bordered — a
      // switch track, a slider rail. Distinct from a surface, which is a
      // background, and from a border, which is an edge.
      '--at-fill': 'var(--at-neutral-9)',
      '--at-fill-hover': 'var(--at-neutral-10)',
      '--at-fill-subtle': 'var(--at-neutral-5)',

      // The dimming layer behind a modal. It must be the DARK end of whichever
      // scheme is active — `--at-neutral-12` is near-black in a light scheme
      // and near-white in a dark one, so naming it directly gives dark mode a
      // white scrim that brightens the page instead of dimming it. Same trap
      // as the ink token, in a different place.
      '--at-scrim': inkToken,

      '--at-border-subtle': 'var(--at-neutral-6)',
      '--at-border': 'var(--at-neutral-7)',
      '--at-border-strong': 'var(--at-neutral-8)',
      '--at-focus-ring': 'var(--at-brand-9)',
    }

    for (const name of accentNames) {
      map[`--at-${name}-surface`] = `var(--at-${name}-3)`
      map[`--at-${name}-surface-hover`] = `var(--at-${name}-4)`
      map[`--at-${name}-border`] = `var(--at-${name}-7)`
      map[`--at-${name}-solid`] = `var(--at-${name}-9)`
      map[`--at-${name}-solid-hover`] = `var(--at-${name}-10)`
      // Pressed is the next step along the same ramp, so press feedback is as
      // visible as hover feedback by construction rather than by taste: 9 → 10
      // → 11 moves lightness about four and a half points each time, in
      // whichever direction the scheme runs. The step is shared with
      // `--at-${name}-text`, which is fine — `--at-focus-ring` has always
      // shared step 9 with `--at-${name}-solid`.
      map[`--at-${name}-solid-active`] = `var(--at-${name}-11)`
      map[`--at-${name}-text`] = `var(--at-${name}-11)`
      map[`--at-${name}-text-on-solid`] =
        textOnSolid(ramps[scheme][name]!, ink).use === 'paper' ? '#ffffff' : inkToken
    }
    tier2ByScheme[scheme] = map

    // Every pair a component may legitimately put text on, measured.
    const surface = n[0]!
    const raised = scheme === 'light' ? n[0]! : n[2]!
    const sunken = n[1]!
    const text: Array<[string, Oklch, Oklch]> = [
      [`${scheme}: text on surface`, n[11]!, surface],
      [`${scheme}: text-muted on surface`, n[10]!, surface],
      [`${scheme}: text-subtle on surface`, n[9]!, surface],
      [`${scheme}: text on surface-raised`, n[11]!, raised],
      [`${scheme}: text-muted on surface-raised`, n[10]!, raised],
      [`${scheme}: text on surface-sunken`, n[11]!, sunken],
      [`${scheme}: text-muted on surface-sunken`, n[10]!, sunken],
    ]
    for (const name of accentNames) {
      const a = ramps[scheme][name]!
      text.push([`${scheme}: ${name}-text on surface`, a[10]!, surface])
      text.push([`${scheme}: ${name}-text on ${name}-surface`, a[10]!, a[2]!])
      const onSolid = textOnSolid(a, ink).color
      text.push([`${scheme}: ${name}-text-on-solid on ${name}-solid`, onSolid, a[8]!])
      text.push([`${scheme}: ${name}-text-on-solid on ${name}-solid-hover`, onSolid, a[9]!])
      text.push([`${scheme}: ${name}-text-on-solid on ${name}-solid-active`, onSolid, a[10]!])
    }
    for (const [pair, fg, bg] of text) {
      const ratio = round(contrastOklch(fg, bg))
      contrast.push({
        pair, ratio, required: targets.normalText, kind: 'text',
        passes: ratio >= targets.normalText,
      })
    }

    const nonText: Array<[string, Oklch, Oklch]> = [
      [`${scheme}: border-strong on surface`, n[7]!, surface],
      [`${scheme}: fill on surface`, n[8]!, surface],
      [`${scheme}: focus-ring on surface`, brand[8]!, surface],
      [`${scheme}: focus-ring on surface-sunken`, brand[8]!, sunken],
    ]
    for (const [pair, fg, bg] of nonText) {
      const ratio = round(contrastOklch(fg, bg))
      contrast.push({
        pair, ratio, required: targets.nonText, kind: 'non-text',
        passes: ratio >= targets.nonText,
      })
    }
  }

  for (const check of contrast) {
    if (!check.passes) {
      problems.push(
        `contrast: ${check.pair} is ${check.ratio}:1, needs ${check.required}:1`,
      )
    }
  }

  return {
    charter,
    tier1ColorByScheme,
    tier1Static: tier1,
    tier2Static,
    tier2ByScheme,
    ramps,
    contrast,
    problems,
  }
}
