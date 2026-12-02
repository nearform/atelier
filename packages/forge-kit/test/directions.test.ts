import { describe, expect, test } from 'vitest'
import { charterFromBrief, compile } from '@atelier/charter'
import {
  DIRECTIONS,
  DURATION_LADDER,
  PADDING_LADDER,
  RADIUS_LADDER,
  WEIGHT_LADDER,
  applyDirection,
  applyNudges,
  directionById,
  interpretNotes,
  planDirections,
  roleOf,
} from '../src/index.js'

const compiled = compile(charterFromBrief({ name: 'Test', brand: '#5b5bd6' }))

function tokenValue(
  plan: { tokens: Array<{ name: string; value: string }> },
  name: string,
): string {
  return plan.tokens.find((t) => t.name === name)!.value
}

describe('the ladders', () => {
  test('every rung is a tier-2 token the charter actually declares', () => {
    // This is the guarantee that a direction cannot introduce a token escape.
    // Not a comment in the planner — a fact checked against the compiler.
    const tier2 = new Set(Object.keys(compiled.tier2Static))
    for (const map of Object.values(compiled.tier2ByScheme)) {
      for (const name of Object.keys(map)) tier2.add(name)
    }

    const rungs = [
      ...RADIUS_LADDER,
      ...WEIGHT_LADDER,
      ...DURATION_LADDER,
      ...PADDING_LADDER.flatMap((p) => [p.x, p.y]),
    ]
    for (const rung of rungs) {
      const name = rung.slice('var('.length, -1)
      expect(tier2.has(name), `${name} is not a tier-2 token`).toBe(true)
    }
  })

  test('the density ladder is actually a ladder', () => {
    // Three directions whose padding is the same value in a different wrapper
    // would be three names for one look.
    const xs = PADDING_LADDER.map((p) => p.x)
    expect(new Set(xs).size).toBe(xs.length)
  })
})

describe('applying a direction', () => {
  const planned = planDirections({ brief: 'Button: primary, secondary', compiled })
  if (!planned.ok) throw new Error(planned.reason)
  const byId = Object.fromEntries(planned.candidates.map((c) => [c.direction.id, c.plan]))

  test('fans one brief out into three plans', () => {
    expect(Object.keys(byId).sort()).toEqual(['expressive', 'grounded', 'quiet'])
  })

  test('the three differ on every axis it claims to move', () => {
    for (const role of ['radius', 'pad-x', 'pad-y', 'weight', 'duration']) {
      const values = DIRECTIONS.map((d) => tokenValue(byId[d.id]!, `--at-button-${role}`))
      expect(new Set(values).size, `--at-button-${role} is the same in all three`).toBe(3)
    }
  })

  test('each plan records the direction it came from', () => {
    expect(byId.quiet!.direction).toMatchObject({ id: 'quiet', label: 'Quiet' })
  })

  test('a structural value is never rewritten', () => {
    // A switch is a pill by definition. "Quiet" must not square it off.
    const fan = planDirections({ brief: 'Switch', compiled })
    if (!fan.ok) throw new Error(fan.reason)
    for (const { plan } of fan.candidates) {
      expect(tokenValue(plan, '--at-switch-radius')).toBe('var(--at-radius-full)')
      // ...while a non-structural value on the same component still moves.
      expect(tokenValue(plan, '--at-switch-duration')).toBeDefined()
    }
    const durations = fan.candidates.map((c) => tokenValue(c.plan, '--at-switch-duration'))
    expect(new Set(durations).size).toBe(3)
  })

  test('matches a role by suffix, so a nested control is still a control', () => {
    // --at-dialog-control-radius is a radius decision even though its role is
    // 'control-radius'.
    const fan = planDirections({ brief: 'Dialog', compiled })
    if (!fan.ok) throw new Error(fan.reason)
    const values = fan.candidates.map((c) =>
      tokenValue(c.plan, '--at-dialog-control-radius'),
    )
    expect(new Set(values).size).toBe(3)
  })

  test('is pure — the three cannot contaminate each other', () => {
    const fan = planDirections({ brief: 'Button', compiled })
    if (!fan.ok) throw new Error(fan.reason)
    const before = tokenValue(fan.candidates[0]!.plan, '--at-button-radius')
    applyDirection(fan.candidates[0]!.plan, directionById('expressive')!)
    expect(tokenValue(fan.candidates[0]!.plan, '--at-button-radius')).toBe(before)
  })

  test('rewrites a variant override that is a direction decision', () => {
    const fan = planDirections({ brief: 'Button: primary, secondary', compiled })
    if (!fan.ok) throw new Error(fan.reason)
    for (const { plan } of fan.candidates) {
      for (const variant of plan.variants) {
        for (const value of Object.values(variant.tokens)) {
          expect(value.startsWith('var(--at-') || value === 'transparent').toBe(true)
        }
      }
    }
  })
})

describe('roleOf', () => {
  test('strips the component prefix and nothing else', () => {
    expect(roleOf('--at-button-pad-x', 'button')).toBe('pad-x')
    expect(roleOf('--at-dialog-control-pad-x', 'dialog')).toBe('control-pad-x')
    expect(roleOf('--at-surface', 'button')).toBeNull()
  })
})

describe('interpreting notes', () => {
  test('picks up the words it knows, in order, once each', () => {
    expect(interpretNotes('make it rounder and a bit tighter, rounder still')).toEqual([
      { word: 'rounder', axis: 'radius', delta: 1 },
      { word: 'tighter', axis: 'padding', delta: -1 },
    ])
  })

  test('says nothing rather than guessing at free text', () => {
    // The honest case. A model planner reads this; this one does not pretend to.
    expect(interpretNotes('make it feel more like Stripe')).toEqual([])
  })
})

describe('nudging a direction', () => {
  test('moves a rung and reports that it moved', () => {
    const result = applyNudges({ radius: 1, padding: 1, weight: 1, duration: 1 }, [
      { word: 'rounder', axis: 'radius', delta: 1 },
    ])
    expect(result.rungs.radius).toBe(2)
    expect(result.moved).toBe(true)
    expect(result.clamped).toEqual([])
  })

  test('reports a clamp instead of pretending to have changed something', () => {
    // 'Expressive' is already at the top of the radius ladder. This is the
    // signal the refine loop needs to stop and say so (ADR-0011).
    const expressive = directionById('expressive')!
    const result = applyNudges(expressive.rungs, [
      { word: 'rounder', axis: 'radius', delta: 1 },
    ])
    expect(result.moved).toBe(false)
    expect(result.clamped).toEqual([{ axis: 'radius', delta: 1 }])
    expect(result.rungs).toEqual(expressive.rungs)
  })

  test('a mixed nudge moves what it can and reports what it could not', () => {
    const result = applyNudges({ radius: 3, padding: 1, weight: 1, duration: 1 }, [
      { word: 'rounder', axis: 'radius', delta: 1 },
      { word: 'tighter', axis: 'padding', delta: -1 },
    ])
    expect(result.moved).toBe(true)
    expect(result.rungs.padding).toBe(0)
    expect(result.clamped).toEqual([{ axis: 'radius', delta: 1 }])
  })
})
