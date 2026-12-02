/**
 * Turning a decision payload into something a person can act on.
 *
 * Pure, and tested, because this is where the product can most easily lie. A
 * card that shows "—" where a score would go, in the same slot, in the same
 * type, reads as "we judged it and it scored nothing". An abstention has to
 * look like an absence of judgement, not a bad one.
 */
import type {
  ChooseDirectionSuspend, Decision, DirectionCard, FindingPayload,
  RefineStalledSuspend, Verdict,
} from '@atelier/contracts'
import { RUBRIC_AXES } from '@atelier/contracts'

export type ScoreView =
  | { kind: 'scored'; score: number; axes: Array<{ axis: string; value: number }>; reason: string }
  | { kind: 'unjudged'; reason: string }

export function scoreView(verdict: Verdict): ScoreView {
  if (verdict.source === 'judge') {
    return {
      kind: 'scored',
      score: verdict.score,
      axes: RUBRIC_AXES.map((axis) => ({ axis, value: verdict[axis] })),
      reason: verdict.reason,
    }
  }
  // Not `score: 0`, not `score: null`. A different shape, so the card cannot
  // render it in the place a number goes.
  return { kind: 'unjudged', reason: verdict.reason }
}

export type CardView = {
  id: string
  label: string
  rationale: string
  previewUrl?: string
  score: ScoreView
  advisories: FindingPayload[]
  recommended: boolean
}

export function cardsFor(decision: ChooseDirectionSuspend): CardView[] {
  return decision.directions.map((direction: DirectionCard) => ({
    id: direction.id,
    label: direction.label,
    rationale: direction.rationale,
    previewUrl: direction.previewUrl,
    score: scoreView(direction.verdict),
    advisories: direction.advisories,
    recommended: direction.id === decision.recommendation.directionId,
  }))
}

/**
 * How the recommendation should be introduced.
 *
 * The two bases are not the same claim and must not read the same. One is a
 * judgement; the other is an ordering by things that can be counted, and
 * saying so is the difference between a tool with an opinion and a tool
 * pretending to have one.
 */
export function recommendationHeading(decision: ChooseDirectionSuspend): string {
  return decision.recommendation.basis === 'judge'
    ? 'Recommended'
    : 'Listed first'
}

export function roundLabel(decision: ChooseDirectionSuspend): string {
  return decision.round === 1
    ? 'First pass'
    : `Round ${decision.round} of ${decision.maxRounds}`
}

/** What a stalled run should say, in the order it should say it. */
export function stallSummary(decision: RefineStalledSuspend): {
  headline: string
  attempts: Array<{ round: number; notes: string; outcome: string; understood: boolean }>
  blocking: FindingPayload[]
} {
  const last = decision.attempts.at(-1)
  return {
    headline:
      last && !last.understood
        ? 'None of those words are ones this planner can act on.'
        : `Stopped after ${decision.round} round(s).`,
    attempts: decision.attempts.map((a) => ({
      round: a.round,
      notes: a.notes,
      outcome: a.outcome,
      understood: a.understood,
    })),
    blocking: decision.diagnosis,
  }
}

/**
 * The step to resume.
 *
 * Each decision's `kind` is also the id of the step that raised it, so the
 * studio never maintains a mapping that could drift.
 */
export const stepFor = (decision: Decision): string => decision.kind

export const SEVERITY_LABEL = ['P0', 'P1', 'P2', 'P3'] as const
export const severityLabel = (severity: number): string =>
  SEVERITY_LABEL[severity] ?? `P${severity}`
