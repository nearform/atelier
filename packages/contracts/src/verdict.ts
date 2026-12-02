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
