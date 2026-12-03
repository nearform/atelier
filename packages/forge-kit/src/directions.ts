/**
 * Design directions — three takes on the same component.
 *
 * A *variant* is a component's visual variants: a button's primary, secondary,
 * ghost and danger. They live inside one plan and ship together. A *direction*
 * is a whole plan — one interpretation of the component, with its own shape
 * language, density, weight and motion, and all of those variants inside it.
 * The user chooses a direction; they keep every variant.
 *
 * ## Why ladders rather than token maps
 *
 * A direction could have been "a map of token names to values", and the first
 * draft was. Ladders are better for a reason that only shows up later: the
 * refine loop needs to *move*. "Rounder" has to mean something mechanical, and
 * it has to be possible to say "it cannot get rounder than this" — which is
 * exactly a clamped step at the top of a ladder. With free-form maps, a refine
 * that changed nothing is indistinguishable from one that worked
 * (ADR-0011: the cap exists so the loop admits defeat instead of churning).
 *
 * Every rung is a tier-2 token. A direction cannot introduce a literal, which
 * means the critic's `token-escape` rule holds by construction rather than by
 * the planner remembering.
 */
import type { ComponentPlan, Tier3Token } from './plan.js'

export const RADIUS_LADDER = [
  'var(--at-radius-control)',
  'var(--at-radius-card)',
  'var(--at-radius-surface)',
  'var(--at-radius-full)',
] as const

export const PADDING_LADDER = [
  { x: 'var(--at-pad-snug-x)', y: 'var(--at-pad-snug-y)' },
  { x: 'var(--at-pad-control-x)', y: 'var(--at-pad-control-y)' },
  { x: 'var(--at-pad-roomy-x)', y: 'var(--at-pad-roomy-y)' },
] as const

export const WEIGHT_LADDER = [
  'var(--at-weight-body)',
  'var(--at-weight-emphasis)',
  'var(--at-weight-heading)',
] as const

export const DURATION_LADDER = [
  'var(--at-duration-instant)',
  'var(--at-duration-fast)',
  'var(--at-duration-normal)',
  'var(--at-duration-slow)',
] as const

export const AXES = ['radius', 'padding', 'weight', 'duration'] as const
export type Axis = (typeof AXES)[number]

/** A position on each ladder. This *is* the direction. */
export type Rungs = Record<Axis, number>

export const LADDER_LENGTH: Record<Axis, number> = {
  radius: RADIUS_LADDER.length,
  padding: PADDING_LADDER.length,
  weight: WEIGHT_LADDER.length,
  duration: DURATION_LADDER.length,
}

export type Direction = {
  id: string
  label: string
  /** Why this direction exists. Shown to the user beside the preview. */
  rationale: string
  rungs: Rungs
}

export const DIRECTIONS: Direction[] = [
  {
    id: 'quiet',
    label: 'Quiet',
    rationale:
      'Square edges, snug density, body weight, motion you do not notice. ' +
      'Recedes so content leads.',
    rungs: { radius: 0, padding: 0, weight: 0, duration: 0 },
  },
  {
    id: 'grounded',
    label: 'Grounded',
    rationale:
      'Softened corners, standard control density, emphasis weight. ' +
      'The neutral reading of the charter.',
    rungs: { radius: 1, padding: 1, weight: 1, duration: 1 },
  },
  {
    id: 'expressive',
    label: 'Expressive',
    rationale:
      'Full-round shapes, roomy padding, heading weight, motion that is ' +
      'visible. Confident and spacious.',
    rungs: { radius: 3, padding: 2, weight: 2, duration: 2 },
  },
]

export const directionById = (id: string): Direction | undefined =>
  DIRECTIONS.find((d) => d.id === id)

/**
 * The part of a token's name after its component prefix.
 *
 * `--at-button-pad-x` on `button` → `pad-x`.
 * `--at-dialog-control-pad-x` on `dialog` → `control-pad-x`.
 */
export function roleOf(tokenName: string, componentName: string): string | null {
  const prefix = `--at-${componentName}-`
  return tokenName.startsWith(prefix) ? tokenName.slice(prefix.length) : null
}

/**
 * The value a direction gives a role, or null if it has no opinion.
 *
 * Matched on the *suffix*, so `--at-dialog-control-radius` and
 * `--at-tabs-radius` are both radius decisions. A component that wants a value
 * left alone says so with `structural: true` rather than by naming it oddly.
 */
function valueForRole(role: string, rungs: Rungs): string | null {
  const rung = (axis: Axis) => Math.min(Math.max(rungs[axis], 0), LADDER_LENGTH[axis] - 1)
  if (role.endsWith('pad-x')) return PADDING_LADDER[rung('padding')]!.x
  if (role.endsWith('pad-y')) return PADDING_LADDER[rung('padding')]!.y
  if (role.endsWith('radius')) return RADIUS_LADDER[rung('radius')]!
  if (role.endsWith('weight')) return WEIGHT_LADDER[rung('weight')]!
  if (role.endsWith('duration')) return DURATION_LADDER[rung('duration')]!
  return null
}

function rewriteToken(token: Tier3Token, componentName: string, rungs: Rungs): Tier3Token {
  if (token.structural) return token
  const role = roleOf(token.name, componentName)
  if (!role) return token
  const value = valueForRole(role, rungs)
  return value ? { ...token, value } : token
}

/**
 * Produce the plan this direction describes.
 *
 * Pure: the input plan is never mutated, so the three directions in a fan-out
 * cannot contaminate each other — which is the kind of bug that would show up
 * as "the third option always looks like the second".
 */
export function applyDirection(plan: ComponentPlan, direction: Direction): ComponentPlan {
  const structural = new Set(
    plan.tokens.filter((t) => t.structural).map((t) => t.name),
  )

  return {
    ...plan,
    direction: {
      id: direction.id,
      label: direction.label,
      rationale: direction.rationale,
      rungs: { ...direction.rungs },
    },
    tokens: plan.tokens.map((t) => rewriteToken(t, plan.name, direction.rungs)),
    variants: plan.variants.map((variant) => ({
      ...variant,
      tokens: Object.fromEntries(
        Object.entries(variant.tokens).map(([name, value]) => {
          if (structural.has(name)) return [name, value]
          const role = roleOf(name, plan.name)
          const replacement = role ? valueForRole(role, direction.rungs) : null
          return [name, replacement ?? value]
        }),
      ),
    })),
  }
}

/**
 * The note words this planner can act on, and what each one moves.
 *
 * A model planner reads free text. This one reads a vocabulary — and the
 * studio is told what it is, because a notes box that silently ignores what
 * you typed is worse than one that tells you up front what it understands.
 */
export const REVISION_VOCABULARY: Record<string, { axis: Axis; delta: number }> = {
  rounder: { axis: 'radius', delta: 1 },
  softer: { axis: 'radius', delta: 1 },
  squarer: { axis: 'radius', delta: -1 },
  sharper: { axis: 'radius', delta: -1 },

  roomier: { axis: 'padding', delta: 1 },
  looser: { axis: 'padding', delta: 1 },
  airier: { axis: 'padding', delta: 1 },
  tighter: { axis: 'padding', delta: -1 },
  denser: { axis: 'padding', delta: -1 },
  compact: { axis: 'padding', delta: -1 },

  bolder: { axis: 'weight', delta: 1 },
  heavier: { axis: 'weight', delta: 1 },
  lighter: { axis: 'weight', delta: -1 },

  slower: { axis: 'duration', delta: 1 },
  calmer: { axis: 'duration', delta: 1 },
  faster: { axis: 'duration', delta: -1 },
  snappier: { axis: 'duration', delta: -1 },
}

export const UNDERSTOOD_NOTES = Object.keys(REVISION_VOCABULARY).sort()

export type Nudge = { word: string; axis: Axis; delta: number }

/** Words in the notes this planner recognises, in the order they appear. */
export function interpretNotes(notes: string): Nudge[] {
  const found: Nudge[] = []
  for (const word of notes.toLowerCase().split(/[^a-z]+/)) {
    const entry = REVISION_VOCABULARY[word]
    if (entry && !found.some((n) => n.word === word)) found.push({ word, ...entry })
  }
  return found
}

export type NudgeResult = {
  rungs: Rungs
  /** False when every nudge hit the end of its ladder. The honest stall. */
  moved: boolean
  /** Axes that could not move, with the direction that was asked for. */
  clamped: Array<{ axis: Axis; delta: number }>
}

export function applyNudges(rungs: Rungs, nudges: Nudge[]): NudgeResult {
  const next: Rungs = { ...rungs }
  const clamped: NudgeResult['clamped'] = []
  let moved = false

  for (const nudge of nudges) {
    const target = next[nudge.axis] + nudge.delta
    const bounded = Math.min(Math.max(target, 0), LADDER_LENGTH[nudge.axis] - 1)
    if (bounded === next[nudge.axis]) {
      clamped.push({ axis: nudge.axis, delta: nudge.delta })
      continue
    }
    next[nudge.axis] = bounded
    moved = true
  }

  return { rungs: next, moved, clamped }
}

/** A direction built from arbitrary rungs — what a refinement produces. */
export function directionFromRungs(base: Direction, rungs: Rungs, round: number): Direction {
  return {
    id: `${base.id}-r${round}`,
    label: `${base.label}, revised`,
    rationale: describeRungs(rungs),
    rungs,
  }
}

export function describeRungs(rungs: Rungs): string {
  const radius = ['square', 'softened', 'rounded', 'full-round'][rungs.radius] ?? 'rounded'
  const padding = ['snug', 'standard', 'roomy'][rungs.padding] ?? 'standard'
  const weight = ['body', 'emphasis', 'heading'][rungs.weight] ?? 'emphasis'
  const motion = ['instant', 'fast', 'normal', 'slow'][rungs.duration] ?? 'fast'
  return `${radius} corners, ${padding} density, ${weight} weight, ${motion} motion.`
}
