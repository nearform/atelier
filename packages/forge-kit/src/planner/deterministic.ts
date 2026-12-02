/**
 * The deterministic planner.
 *
 * It produces a correct, on-charter plan from a brief with no model involved —
 * the same role `charterFromBrief` plays for the system pass. An agent's job is
 * to make a component *distinctive*; this makes it *valid*, and gives the
 * pipeline something to run against in tests, in CI, and offline.
 *
 * Where it cannot decide, it says so rather than guessing.
 */
import type { Compiled } from '@atelier/charter'
import { findInCatalogue } from '../catalogue.js'
import type { ComponentPlan, StateCase, StyleRule, Tier3Token, Variant } from '../plan.js'

export type PlanRequest = { brief: string; compiled: Compiled }
export type PlanResult =
  | { ok: true; plan: ComponentPlan }
  | { ok: false; reason: string }

const pascal = (s: string) =>
  s.replace(/(^|[^a-z0-9]+)([a-z0-9])/gi, (_, __, c: string) => c.toUpperCase())

/** Emphasis levels a brief can ask for, strongest first. */
const KNOWN_VARIANTS: Record<string, { description: string; tokens: Record<string, string> }> = {
  primary: {
    description: 'The one obvious action. At most one per view.',
    tokens: {
      '--at-button-bg': 'var(--at-brand-solid)',
      '--at-button-bg-hover': 'var(--at-brand-solid-hover)',
      '--at-button-fg': 'var(--at-brand-text-on-solid)',
      '--at-button-border': 'transparent',
    },
  },
  secondary: {
    description: 'The common action. Carries an edge, not a fill.',
    tokens: {
      '--at-button-bg': 'var(--at-surface)',
      '--at-button-bg-hover': 'var(--at-surface-hover)',
      '--at-button-fg': 'var(--at-text)',
      '--at-button-border': 'var(--at-border-strong)',
    },
  },
  ghost: {
    description: 'Low emphasis. No edge until hovered.',
    tokens: {
      '--at-button-bg': 'transparent',
      '--at-button-bg-hover': 'var(--at-brand-surface)',
      '--at-button-fg': 'var(--at-brand-text)',
      '--at-button-border': 'transparent',
    },
  },
  danger: {
    description: 'A destructive action. Rare, and never the default.',
    tokens: {
      '--at-button-bg': 'var(--at-critical-solid)',
      '--at-button-bg-hover': 'var(--at-critical-solid-hover)',
      '--at-button-fg': 'var(--at-critical-text-on-solid)',
      '--at-button-border': 'transparent',
    },
  },
}

function variantsFrom(brief: string): Variant[] {
  const lower = brief.toLowerCase()
  const found = Object.keys(KNOWN_VARIANTS).filter((v) =>
    new RegExp(`\\b${v}\\b`).test(lower),
  )
  const names = found.length > 0 ? found : ['primary']
  return names.map((name) => ({
    name,
    description: KNOWN_VARIANTS[name]!.description,
    tokens: KNOWN_VARIANTS[name]!.tokens,
  }))
}

/** Base tokens every component of this archetype needs. */
function buttonTokens(): Tier3Token[] {
  return [
    { name: '--at-button-bg', value: 'var(--at-brand-solid)' },
    { name: '--at-button-bg-hover', value: 'var(--at-brand-solid-hover)' },
    { name: '--at-button-fg', value: 'var(--at-brand-text-on-solid)' },
    { name: '--at-button-border', value: 'transparent' },
    { name: '--at-button-radius', value: 'var(--at-radius-control)' },
    { name: '--at-button-pad-x', value: 'var(--at-pad-control-x)' },
    { name: '--at-button-pad-y', value: 'var(--at-pad-control-y)' },
    { name: '--at-button-gap', value: 'var(--at-gap)' },
    { name: '--at-button-font-size', value: 'var(--at-type-body)' },
    { name: '--at-button-weight', value: 'var(--at-weight-emphasis)' },
    { name: '--at-button-duration', value: 'var(--at-duration-fast)' },
    { name: '--at-button-ease', value: 'var(--at-ease-standard)' },
    {
      name: '--at-button-min-height',
      value: 'var(--at-target-min)',
      note: 'The charter’s minimum target size. Never set below it.',
    },
    { name: '--at-button-focus-ring', value: 'var(--at-focus-ring)' },
    { name: '--at-button-ring-width', value: 'var(--at-focus-ring-width)' },
    { name: '--at-button-ring-offset', value: 'var(--at-focus-ring-offset)' },
    { name: '--at-button-disabled-bg', value: 'var(--at-surface-sunken)' },
    { name: '--at-button-disabled-fg', value: 'var(--at-text-subtle)' },
    { name: '--at-button-disabled-border', value: 'var(--at-border-subtle)' },
  ]
}

export function planComponent({ brief, compiled }: PlanRequest): PlanResult {
  const entry = findInCatalogue(brief)
  if (!entry) {
    // The bespoke path is real (M0 proved it) but the deterministic planner
    // cannot invent a state machine. Saying so beats emitting something wrong.
    return {
      ok: false,
      reason:
        `No shipped primitive matches "${brief}". The bespoke path needs a ` +
        `behaviour plan, which the deterministic planner cannot produce — ` +
        `run it with a model planner, or add the component to the catalogue.`,
    }
  }

  if (entry.name !== 'button') {
    return {
      ok: false,
      reason:
        `"${entry.displayName}" is in the catalogue but the deterministic ` +
        `planner only has a styling recipe for Button so far. ` +
        `M2 proves the pipeline end to end; the recipes grow from there.`,
    }
  }

  const variants = variantsFrom(brief)
  const states: StateCase[] = entry.states.map((s) => ({ ...s }))

  const styles: StyleRule[] = [
    {
      selector: '.at-button',
      note: 'Base. Every value is a tier-3 token.',
      declarations: {
        'display': 'inline-flex',
        'align-items': 'center',
        'justify-content': 'center',
        'gap': 'var(--at-button-gap)',
        'min-height': 'var(--at-button-min-height)',
        'padding': 'var(--at-button-pad-y) var(--at-button-pad-x)',
        'border': '1px solid var(--at-button-border)',
        'border-radius': 'var(--at-button-radius)',
        'background': 'var(--at-button-bg)',
        'color': 'var(--at-button-fg)',
        'font-family': 'var(--at-font-body)',
        'font-size': 'var(--at-button-font-size)',
        'font-weight': 'var(--at-button-weight)',
        'line-height': 'var(--at-leading-control)',
        'cursor': 'pointer',
        'transition':
          'background var(--at-button-duration) var(--at-button-ease), ' +
          'border-color var(--at-button-duration) var(--at-button-ease)',
      },
    },
    {
      selector: '.at-button:hover:not([disabled]):not([data-pending])',
      declarations: { background: 'var(--at-button-bg-hover)' },
    },
    {
      selector: '.at-button:focus-visible',
      note: 'Distinct from hover by construction — a shared style is a P0.',
      declarations: {
        outline:
          'var(--at-button-ring-width) solid var(--at-button-focus-ring)',
        'outline-offset': 'var(--at-button-ring-offset)',
      },
    },
    {
      selector: '.at-button[disabled]',
      note: 'A real treatment, not just lower opacity.',
      declarations: {
        background: 'var(--at-button-disabled-bg)',
        color: 'var(--at-button-disabled-fg)',
        'border-color': 'var(--at-button-disabled-border)',
        cursor: 'not-allowed',
      },
    },
    {
      selector: '.at-button[data-pending]',
      declarations: { cursor: 'progress' },
    },
    ...variants.map((v) => ({
      selector: `.at-button[data-variant="${v.name}"]`,
      note: v.description,
      declarations: v.tokens,
    })),
  ]

  void compiled // the plan references tier-2 names; the critic resolves them

  return {
    ok: true,
    plan: {
      name: entry.name,
      displayName: entry.displayName,
      brief,
      path: 'shipped',
      shipped: {
        corePackage: `@ui-sdk/core/${entry.name}`,
        reactPackage: `@ui-sdk/react/${entry.name}`,
        reactExport: entry.reactExport,
      },
      ariaPattern: entry.ariaPattern,
      tokens: buttonTokens(),
      variants,
      styles,
      states,
      props: [
        {
          name: 'variant',
          type: variants.map((v) => `'${v.name}'`).join(' | '),
          default: `'${variants[0]!.name}'`,
          description: 'Visual emphasis. Does not change behaviour.',
        },
      ],
    },
  }
}

export { pascal }
