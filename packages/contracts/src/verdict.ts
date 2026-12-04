/**
 * Tier 2 — the judgement verdict.
 *
 * The union has two arms on purpose. ADR-0008 says nothing a machine cannot
 * decide is pretended to be deterministic, and "does this component's
 * hierarchy read correctly" is the example it gives. So when no judge is
 * configured the verdict carries **no scores at all** rather than a plausible
 * number computed from something else.
 *
 * A single optional-scores object would let a caller write
 * `verdict.hierarchy ?? 7` and quietly invent a judgement. This shape makes
 * that impossible: you have to handle the abstention.
 */
import { z } from 'zod'
import { FindingSchema } from './finding.js'

const Axis = z.number().min(0).max(10)

export const JudgedVerdictSchema = z.object({
  source: z.literal('judge'),
  /** Does my eye go to the right place? */
  hierarchy: Axis,
  /** Do I know what this is and what it will do? */
  clarity: Axis,
  /** Does this look made rather than generated? */
  craft: Axis,
  /** 0–100, derived from the axes. Shown; never the only thing shown. */
  score: z.number().min(0).max(100),
  reason: z.string(),
  findings: z.array(FindingSchema).default([]),
})

export const AbstainedVerdictSchema = z.object({
  source: z.literal('abstained'),
  /** Why there is no score. Always displayed — an absence has to be legible. */
  reason: z.string(),
  findings: z.array(FindingSchema).default([]),
})

export const VerdictSchema = z.discriminatedUnion('source', [
  JudgedVerdictSchema,
  AbstainedVerdictSchema,
])

export type Verdict = z.infer<typeof VerdictSchema>
export type JudgedVerdict = z.infer<typeof JudgedVerdictSchema>

/** The three axes, named once, for the rubric, the scorer and the studio. */
export const RUBRIC_AXES = ['hierarchy', 'clarity', 'craft'] as const
export type RubricAxis = (typeof RUBRIC_AXES)[number]

/**
 * The floor is per axis, because the axes fail differently.
 *
 * A component can be a 9 for clarity and a 4 for hierarchy — averaging those
 * into a 6.5 and comparing it to one number hides exactly the case worth
 * stopping for. The charter's `constraints.qualityFloor` has this shape.
 */
export type QualityFloor = Record<RubricAxis, number>

export const DEFAULT_QUALITY_FLOOR: QualityFloor = { hierarchy: 7, clarity: 7, craft: 7 }

export function clearsQualityFloor(verdict: Verdict, floor: QualityFloor): boolean {
  // An abstention is not a pass. Auto-acceptance requires a judgement, and
  // without one the decision belongs to the person.
  if (verdict.source !== 'judge') return false
  return RUBRIC_AXES.every((axis) => verdict[axis] >= floor[axis])
}

// --- what a component records, and how two records compare ----------------

/**
 * A verdict as a *component* keeps it, rather than as a run produces it.
 *
 * Two differences from `Verdict`, both deliberate.
 *
 * **It carries a timestamp.** A score with no date is a score you cannot
 * reason about: the component has been regenerated since, or it has not, and
 * nothing on disk says which.
 *
 * **It drops the findings.** They are about the rendering that was looked at,
 * they are shown at the time, and they are long. What the record exists for
 * is the comparison below, and only the axes take part in that.
 *
 * An abstention is recorded too. The alternative — leaving the previous run's
 * score in place when this run did not judge — attaches a number to a
 * component that no longer exists, which is the exact failure
 * [ADR-0029](../../../docs/adr/0029-a-rate-is-recorded-with-the-call.md)
 * calls quiet fiction.
 */
export const RecordedVerdictSchema = z.discriminatedUnion('source', [
  z.object({
    source: z.literal('judge'),
    hierarchy: Axis,
    clarity: Axis,
    craft: Axis,
    score: z.number().min(0).max(100),
    reason: z.string(),
    /** When this rendering was judged. ISO 8601. */
    at: z.string(),
  }),
  z.object({
    source: z.literal('abstained'),
    reason: z.string(),
    at: z.string(),
  }),
])

export type RecordedVerdict = z.infer<typeof RecordedVerdictSchema>

/** Reduce a verdict to what a component keeps. */
export function recordVerdict(
  verdict: Verdict,
  at: string = new Date().toISOString(),
): RecordedVerdict {
  if (verdict.source === 'judge') {
    const { hierarchy, clarity, craft, score, reason } = verdict
    return { source: 'judge', hierarchy, clarity, craft, score, reason, at }
  }
  return { source: 'abstained', reason: verdict.reason, at }
}

/**
 * How one judged rendering compares with the one before it.
 *
 * This is the whole point of recording a verdict on a component: a refinement
 * asks for "rounder, tighter" and the only question that matters afterwards
 * is whether it got better. Before this existed the answer was a shrug — the
 * component was judged once, when it was born, and never again.
 */
export type Movement = {
  axes: Array<{ axis: RubricAxis; before: number; after: number; delta: number }>
  before: number
  after: number
  /** Positive is an improvement. Out of 100, like `score`. */
  delta: number
  direction: 'better' | 'worse' | 'held'
}

/**
 * Compare two records, or decline to.
 *
 * Null whenever either side abstained, which is not a shortcoming: a
 * comparison needs two judgements and an abstention is the absence of one.
 * Treating it as a zero would report every unjudged refinement as a
 * catastrophic regression.
 */
export function movementBetween(
  before: RecordedVerdict | null | undefined,
  after: RecordedVerdict | null | undefined,
): Movement | null {
  if (!before || !after) return null
  if (before.source !== 'judge' || after.source !== 'judge') return null

  const delta = after.score - before.score
  return {
    axes: RUBRIC_AXES.map((axis) => ({
      axis,
      before: before[axis],
      after: after[axis],
      delta: after[axis] - before[axis],
    })),
    before: before.score,
    after: after.score,
    delta,
    direction: delta > 0 ? 'better' : delta < 0 ? 'worse' : 'held',
  }
}
