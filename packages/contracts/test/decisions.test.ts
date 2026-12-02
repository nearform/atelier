import { describe, expect, test } from 'vitest'
import {
  ChooseDirectionResumeSchema,
  ChooseDirectionSuspendSchema,
  DEFAULT_QUALITY_FLOOR,
  MAX_AUTOMATIC_ROUNDS,
  VerdictSchema,
  clearsQualityFloor,
  decisionFromSuspendPayload,
  isBlocking,
} from '../src/index.js'

const judged = {
  source: 'judge' as const,
  hierarchy: 8,
  clarity: 8,
  craft: 7,
  score: 77,
  reason: 'Reads well; the disabled state is under-designed.',
  findings: [],
}

const abstained = {
  source: 'abstained' as const,
  reason: 'No judge configured.',
  findings: [],
}

const suspendPayload = {
  kind: 'choose-direction' as const,
  component: 'button',
  brief: 'Button: primary, secondary',
  round: 1,
  maxRounds: MAX_AUTOMATIC_ROUNDS,
  directions: [
    {
      id: 'quiet',
      label: 'Quiet',
      rationale: 'Square edges, tight density, body weight.',
      verdict: abstained,
      advisories: [],
    },
  ],
  dropped: [],
  recommendation: {
    directionId: 'quiet',
    reason: 'Only direction that cleared the gate.',
    basis: 'deterministic' as const,
  },
  understoodNotes: ['rounder'],
}

describe('verdict', () => {
  test('a judged verdict carries all three axes and a score', () => {
    const parsed = VerdictSchema.parse(judged)
    expect(parsed.source).toBe('judge')
    if (parsed.source === 'judge') expect(parsed.craft).toBe(7)
  })

  test('an abstention carries no scores at all', () => {
    // The point of the union: there is no field to read a fabricated 7 from.
    const parsed = VerdictSchema.parse({ ...abstained, hierarchy: 9 })
    expect(parsed).not.toHaveProperty('hierarchy')
  })

  test('an abstention never clears the quality floor', () => {
    // Auto-acceptance requires a judgement. Without one the decision is the
    // person's, which is the whole reason the run suspends.
    expect(clearsQualityFloor(abstained, DEFAULT_QUALITY_FLOOR)).toBe(false)
    expect(clearsQualityFloor(judged, DEFAULT_QUALITY_FLOOR)).toBe(true)
    expect(clearsQualityFloor({ ...judged, craft: 6 }, DEFAULT_QUALITY_FLOOR)).toBe(false)
  })
})

describe('findings', () => {
  test('P0 and P1 block; P2 and P3 do not', () => {
    expect([0, 1, 2, 3].map((severity) => isBlocking({ severity }))).toEqual([
      true, true, false, false,
    ])
  })
})

describe('decision payloads', () => {
  test('a well-formed choose-direction payload parses', () => {
    expect(ChooseDirectionSuspendSchema.parse(suspendPayload).directions).toHaveLength(1)
  })

  test('reads a payload keyed by step id', () => {
    // M0's correction: Mastra keys suspendPayload by step id, not the bare
    // payload. The studio should not have to know that.
    const decision = decisionFromSuspendPayload({ 'choose-direction': suspendPayload })
    expect(decision?.kind).toBe('choose-direction')
  })

  test('reads a bare payload too', () => {
    expect(decisionFromSuspendPayload(suspendPayload)?.kind).toBe('choose-direction')
  })

  test('returns null rather than guessing at something it does not know', () => {
    expect(decisionFromSuspendPayload({ kind: 'pick-a-colour' })).toBeNull()
    expect(decisionFromSuspendPayload(null)).toBeNull()
  })

  test('rejects an action the workflow does not implement', () => {
    expect(ChooseDirectionResumeSchema.safeParse({ action: 'ship-it' }).success).toBe(false)
    expect(ChooseDirectionResumeSchema.safeParse({ action: 'accept' }).success).toBe(true)
  })
})
