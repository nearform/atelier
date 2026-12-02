/**
 * Tier 2 — the seam where judgement happens.
 *
 * `Judge` is an interface with two implementations: one that calls a model,
 * and one that does not and says so. The seam exists because the alternative
 * is a rule engine that scores "hierarchy" out of ten from something it can
 * count, which ADR-0008 rules out in as many words — a number like that reads
 * exactly like a judgement and carries none.
 *
 * So the no-model implementation **abstains**. The run still reaches the
 * person, the P0 gate still holds, the recommendation still happens — on
 * countable facts, labelled as such.
 */
import type { QualityFloor, Verdict } from '@atelier/contracts'

export type JudgeStory = {
  id: string
  variant: string
  state: string
  scheme: 'light' | 'dark'
  /** Absolute path to the PNG the rendered pass captured. */
  screenshot: string
}

/**
 * Everything the judge is given.
 *
 * Note what is *not* here: the direction's label, its rationale, the brief,
 * the recommendation, which position in the fan-out it occupied. A judge that
 * knows the system's preferred answer confirms it, and that is an expensive
 * way of producing no signal at all (docs/06). The type is the enforcement —
 * there is no field to leak through.
 */
export type JudgeInput = {
  component: string
  ariaPattern: string
  /** The charter, so "on-system" means something specific. */
  charter: {
    name: string
    /** Prose from the charter's intent. Read, never parsed. */
    density: string
    qualityFloor: QualityFloor
  }
  /** The state matrix, as rendered. */
  stories: JudgeStory[]
  /** The tier-3 tokens this rendering used — the design itself, not a label. */
  tokens: Array<{ name: string; value: string }>
}

/**
 * Names that must never appear on a `JudgeInput`.
 *
 * Checked at runtime as well as in the type, because the leak this prevents
 * would be invisible: the judge would still return plausible scores, and they
 * would quietly agree with the recommendation every time.
 */
export const BLINDED_KEYS = [
  'label',
  'rationale',
  'brief',
  'recommendation',
  'direction',
  'directionId',
] as const

export type Judge = {
  id: string
  judge(input: JudgeInput): Promise<Verdict>
}

/**
 * The judge used when none is configured.
 *
 * It returns an abstention, not a score. `VerdictSchema`'s union means callers
 * cannot read a number off it by accident (`@atelier/contracts`).
 */
export const abstainingJudge: Judge = {
  id: 'abstaining',
  async judge(): Promise<Verdict> {
    return {
      source: 'abstained',
      reason:
        'No judge is configured, so this run has no tier-2 score. Everything ' +
        'shown here cleared the deterministic gate: contrast, target size, ' +
        'ARIA, focus indicators, token discipline and keyboard behaviour. ' +
        'Whether it is good is yours to say.',
      findings: [],
    }
  },
}

/** Assemble the judge's input, dropping anything it must not see. */
export function buildJudgeInput(input: JudgeInput): JudgeInput {
  const clean = { ...input } as Record<string, unknown>
  for (const key of BLINDED_KEYS) delete clean[key]
  return clean as unknown as JudgeInput
}
