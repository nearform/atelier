/**
 * A switch's thumb has to look like it moved.
 *
 * The thumb travels `width − height`. Nothing said the width had to be
 * meaningfully larger than the height, so the recipe reached for the largest
 * control size that existed — `control-lg`, 32px, against a 24px height — and
 * produced a rounded square with eight pixels of travel. It passed every
 * deterministic check: contrast, target size, ARIA, the keyboard contract, a
 * real browser. It scored 26/100 with clarity 2, the worst component in the
 * library, the first time tier 2 was asked to look at it.
 *
 * The number this asserts is a ratio rather than a pixel count, because the
 * charter can rescale the whole system and the failure is proportional, not
 * absolute. See [ADR-0033](../../../docs/adr/0033-the-proportion-is-the-component.md).
 */
import { describe, expect, test } from 'vitest'
import { charterFromBrief, compile, type Compiled } from '@atelier/charter'
import { emitComponent, planComponent } from '../src/index.js'

const compiled = compile(charterFromBrief({ name: 'Test', brand: '#5b5bd6' }))

/** Follow a `var(--x)` chain down through tier 2 and tier 1 to a real value. */
function resolve(value: string, tokens: Compiled, seen = new Set<string>()): string {
  const ref = /^var\((--at-[a-z0-9-]+)\)$/.exec(value.trim())?.[1]
  if (!ref || seen.has(ref)) return value
  seen.add(ref)
  const tier2 = tokens.tier2Static[ref]
  if (typeof tier2 === 'string') return resolve(tier2, tokens, seen)
  const tier1 = tokens.tier1Static[ref]
  return tier1 ? resolve(tier1.css, tokens, seen) : value
}

const px = (value: string): number => {
  const rem = /^([\d.]+)rem$/.exec(value)
  if (rem) return Number(rem[1]) * 16
  const raw = /^([\d.]+)px$/.exec(value)
  if (raw) return Number(raw[1])
  throw new Error(`not a length: ${value}`)
}

const planned = planComponent({ brief: 'switch', compiled })
if (!planned.ok) throw new Error(planned.reason)
const plan = planned.plan

const tokenValue = (name: string): string =>
  plan.tokens.find((token) => token.name === name)!.value

const width = px(resolve(tokenValue('--at-switch-width'), compiled))
const height = px(resolve(tokenValue('--at-switch-height'), compiled))

describe('the thumb has somewhere to go', () => {
  test('the track is at least twice as wide as it is tall', () => {
    expect(width / height).toBeGreaterThanOrEqual(2)
  })

  test('so the thumb travels at least its own width', () => {
    // The thumb is a square of the track height, and the transform moves it
    // by `width - height`. Less than one thumb-width of travel and the two
    // states read as the same picture in different colours.
    const travel = width - height
    expect(travel).toBeGreaterThanOrEqual(height)
  })

  test('and the transform is still what moves it', () => {
    // If this stops being a transform the travel calculation above stops
    // describing the component, and the test would pass while the switch
    // broke.
    const css = emitComponent(plan, { charterVersion: 1, generatedAt: 'test' }).find(
      (file) => file.path === `${plan.name}/${plan.name}.css`,
    )!.contents
    expect(css).toContain(
      'translateX(calc(var(--at-switch-width) - var(--at-switch-height)))',
    )
  })
})
