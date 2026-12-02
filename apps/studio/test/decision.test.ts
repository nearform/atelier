import { describe, expect, test } from 'vitest'
import type { ChooseDirectionSuspend, RefineStalledSuspend } from '@atelier/contracts'
import {
  cardsFor, recommendationHeading, roundLabel, scoreView, stallSummary, stepFor,
} from '../lib/decision.js'

const base: ChooseDirectionSuspend = {
  kind: 'choose-direction',
  component: 'button',
  brief: 'Button: primary',
  round: 1,
  maxRounds: 3,
  directions: [
    {
      id: 'quiet',
      label: 'Quiet',
      rationale: 'Square edges.',
      verdict: { source: 'abstained', reason: 'No judge is configured.', findings: [] },
      advisories: [],
    },
    {
      id: 'grounded',
      label: 'Grounded',
      rationale: 'Softened corners.',
      verdict: { source: 'abstained', reason: 'No judge is configured.', findings: [] },
      advisories: [],
    },
  ],
  dropped: [],
  recommendation: {
    directionId: 'grounded',
    reason: 'Departs least from the charter.',
    basis: 'deterministic',
  },
  understoodNotes: ['rounder', 'tighter'],
}

describe('a verdict with no judgement behind it', () => {
  test('is a different shape, not a number with a dash in it', () => {
    const view = scoreView({ source: 'abstained', reason: 'No judge.', findings: [] })
    expect(view.kind).toBe('unjudged')
    // Nothing a card could render in the place a score goes.
    expect(view).not.toHaveProperty('score')
    expect(view).not.toHaveProperty('axes')
  })

  test('a real verdict carries all three axes beside the number', () => {
    const view = scoreView({
      source: 'judge',
      hierarchy: 8,
      clarity: 7,
      craft: 9,
      score: 80,
      reason: 'Reads well.',
      findings: [],
    })
    expect(view.kind).toBe('scored')
    if (view.kind === 'scored') {
      // A single number hides the axis that failed, which is the one worth
      // knowing about.
      expect(view.axes.map((a) => a.axis)).toEqual(['hierarchy', 'clarity', 'craft'])
    }
  })
})

describe('the recommendation', () => {
  test('does not call an ordering a recommendation', () => {
    // The two bases are different claims and must not read the same.
    expect(recommendationHeading(base)).toBe('Listed first')
    expect(
      recommendationHeading({
        ...base,
        recommendation: { ...base.recommendation, basis: 'judge' },
      }),
    ).toBe('Recommended')
  })

  test('marks exactly one card', () => {
    const marked = cardsFor(base).filter((card) => card.recommended)
    expect(marked).toHaveLength(1)
    expect(marked[0]!.id).toBe('grounded')
  })
})

describe('rounds', () => {
  test('says which round, and out of how many', () => {
    expect(roundLabel(base)).toBe('First pass')
    expect(roundLabel({ ...base, round: 2 })).toBe('Round 2 of 3')
  })
})

describe('a stalled run', () => {
  const stalled: RefineStalledSuspend = {
    kind: 'refine-stalled',
    component: 'button',
    round: 1,
    maxRounds: 3,
    attempts: [
      {
        round: 1,
        directionId: 'quiet',
        notes: 'more like Stripe',
        understood: false,
        outcome: 'No word in the notes is one this planner acts on.',
      },
    ],
    diagnosis: [],
  }

  test('leads with the reason it stopped, not with a generic failure', () => {
    expect(stallSummary(stalled).headline).toMatch(/words/)
    expect(
      stallSummary({
        ...stalled,
        round: 3,
        attempts: [{ ...stalled.attempts[0]!, understood: true }],
      }).headline,
    ).toMatch(/Stopped after 3/)
  })

  test('keeps every attempt, because that is the useful part', () => {
    expect(stallSummary(stalled).attempts).toHaveLength(1)
  })
})

describe('resuming', () => {
  test('the step is the decision kind, so the two cannot drift', () => {
    expect(stepFor(base)).toBe('choose-direction')
    expect(
      stepFor({
        kind: 'refine-stalled',
        component: 'b',
        round: 1,
        maxRounds: 3,
        attempts: [],
        diagnosis: [],
      }),
    ).toBe('refine-stalled')
  })
})
