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
import { findInCatalogue, type CatalogueEntry } from '../catalogue.js'
import { DIRECTIONS, applyDirection, type Direction } from '../directions.js'
import { RECIPES } from '../recipes/index.js'
import type { ComponentPlan, StyleRule, Variant } from '../plan.js'

export type PlanRequest = { brief: string; compiled: Compiled }
export type PlanResult =
  | { ok: true; plan: ComponentPlan }
  | { ok: false; reason: string }

/** Variants the brief names, falling back to the recipe's defaults. */
function variantsFrom(brief: string, entry: CatalogueEntry): Variant[] {
  const recipe = RECIPES[entry.name]!
  const lower = brief.toLowerCase()
  const named = Object.keys(recipe.variants).filter((v) =>
    new RegExp(`\\b${v}\\b`).test(lower),
  )
  const names = named.length > 0 ? named : recipe.defaultVariants
  return names.map((name) => ({ name, ...recipe.variants[name]! }))
}

export function planComponent({ brief, compiled }: PlanRequest): PlanResult {
  const entry = findInCatalogue(brief)
  if (!entry) {
    // The bespoke path is real — M0 built one by hand — but the deterministic
    // planner cannot invent a state machine. Saying so beats emitting
    // something wrong.
    return {
      ok: false,
      reason:
        `No shipped primitive matches "${brief}". The bespoke path needs a ` +
        `behaviour plan, which the deterministic planner cannot produce — ` +
        `run it with a model planner, or add the component to the catalogue.`,
    }
  }

  const recipe = RECIPES[entry.name]
  if (!recipe) {
    return {
      ok: false,
      reason:
        `"${entry.displayName}" is in the catalogue but has no styling recipe. ` +
        `Add one in packages/forge-kit/src/recipes, or use a model planner.`,
    }
  }

  const variants = variantsFrom(brief, entry)

  // Variant rules come last so they win over the base by source order, without
  // needing a specificity trick.
  const variantStyles: StyleRule[] = variants
    .filter((v) => Object.keys(v.tokens).length > 0)
    .map((v) => ({
      selector: `.${entry.parts[0]!.className}[data-variant="${v.name}"]`,
      note: v.description,
      declarations: v.tokens,
    }))

  void compiled // the plan names tier-2 tokens; the critic resolves them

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
      composition: entry.composition,
      parts: entry.parts,
      storyTemplate: entry.storyTemplate,
      checkSelector: entry.checkSelector ?? `.${entry.parts[0]!.className}`,
      interactionTemplate: entry.interactionTemplate,
      tokens: recipe.tokens,
      variants,
      styles: [...recipe.styles, ...variantStyles],
      states: entry.states.map((s) => ({ ...s })),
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

/**
 * The fan-out: the same brief, planned three ways.
 *
 * One `planComponent` call, then a pure transform per direction. Planning
 * three times would let the three drift apart for reasons unrelated to the
 * direction — and then "these two look different" would no longer tell you
 * anything about the choice you are being asked to make.
 */
export type FanOutResult =
  | { ok: true; candidates: Array<{ direction: Direction; plan: ComponentPlan }> }
  | { ok: false; reason: string }

export function planDirections(
  { brief, compiled }: PlanRequest,
  directions: Direction[] = DIRECTIONS,
): FanOutResult {
  const base = planComponent({ brief, compiled })
  if (!base.ok) return base
  return {
    ok: true,
    candidates: directions.map((direction) => ({
      direction,
      plan: applyDirection(base.plan, direction),
    })),
  }
}

/** One direction, re-planned — what a refinement round produces. */
export function planDirection(
  { brief, compiled }: PlanRequest,
  direction: Direction,
): PlanResult {
  const base = planComponent({ brief, compiled })
  if (!base.ok) return base
  return { ok: true, plan: applyDirection(base.plan, direction) }
}
