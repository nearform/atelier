/**
 * The arithmetic a refinement is reported with.
 *
 * It is four subtractions, which is exactly why it is worth a test: the
 * failure mode is not a crash but a plausible number — a regression reported
 * as an improvement because two records were differenced the wrong way round,
 * or an unjudged component reported as having lost sixty points because an
 * abstention was read as a zero.
 */
import { describe, expect, test } from 'vitest'
import {
  movementBetween, recordVerdict, type RecordedVerdict,
} from '../src/verdict.js'

const judged = (hierarchy: number, clarity: number, craft: number, score: number): RecordedVerdict => ({
  source: 'judge',
  hierarchy,
  clarity,
  craft,
  score,
  reason: 'test',
  at: '2026-12-03T00:00:00.000Z',
})

const abstained: RecordedVerdict = {
  source: 'abstained',
  reason: 'No judge is configured.',
  at: '2026-12-03T00:00:00.000Z',
}

describe('recording a verdict', () => {
  test('keeps the axes and the date, and drops the findings', () => {
    const record = recordVerdict(
      {
        source: 'judge',
        hierarchy: 7,
        clarity: 8,
        craft: 6,
        score: 70,
        reason: 'Reads well.',
        findings: [{ rule: 'contrast', severity: 2, message: 'advisory', fix: 'none' }],
      },
      '2026-12-03T12:00:00.000Z',
    )
    expect(record).toEqual({
      source: 'judge',
      hierarchy: 7,
      clarity: 8,
      craft: 6,
      score: 70,
      reason: 'Reads well.',
      at: '2026-12-03T12:00:00.000Z',
    })
  })

  test('an abstention is recorded too, so the absence is on disk', () => {
    const record = recordVerdict(
      { source: 'abstained', reason: 'No judge.', findings: [] },
      '2026-12-03T12:00:00.000Z',
    )
    expect(record).toEqual({
      source: 'abstained',
      reason: 'No judge.',
      at: '2026-12-03T12:00:00.000Z',
    })
  })
})

describe('comparing two records', () => {
  test('a gain is positive and named', () => {
    const movement = movementBetween(judged(6, 6, 6, 60), judged(8, 7, 6, 70))
    expect(movement).toMatchObject({ before: 60, after: 70, delta: 10, direction: 'better' })
    expect(movement!.axes).toEqual([
      { axis: 'hierarchy', before: 6, after: 8, delta: 2 },
      { axis: 'clarity', before: 6, after: 7, delta: 1 },
      { axis: 'craft', before: 6, after: 6, delta: 0 },
    ])
  })

  test('a loss is negative, not an absolute value', () => {
    const movement = movementBetween(judged(8, 8, 8, 80), judged(6, 8, 8, 73))
    expect(movement).toMatchObject({ delta: -7, direction: 'worse' })
    expect(movement!.axes[0]).toEqual({ axis: 'hierarchy', before: 8, after: 6, delta: -2 })
  })

  test('the same score is held, which is a result and not an absence', () => {
    expect(movementBetween(judged(7, 7, 7, 70), judged(7, 7, 7, 70))?.direction).toBe('held')
  })

  test('an abstention on either side declines rather than counting as zero', () => {
    expect(movementBetween(abstained, judged(7, 7, 7, 70))).toBeNull()
    expect(movementBetween(judged(7, 7, 7, 70), abstained)).toBeNull()
    expect(movementBetween(null, judged(7, 7, 7, 70))).toBeNull()
    expect(movementBetween(judged(7, 7, 7, 70), undefined)).toBeNull()
  })
})
