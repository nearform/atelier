/**
 * A press has to show something.
 *
 * The Button declared a pressed state in the catalogue, the renderer captured
 * it, the package shipped a screenshot of it — and the recipe had no `:active`
 * rule at all, so every one of those pictures was a picture of hover. It
 * survived seven milestones because nothing read the pictures and no check
 * asked the question. See
 * [ADR-0032](../../../docs/adr/0032-a-press-has-to-show-something.md).
 */
import { describe, expect, test } from 'vitest'
import { charterFromBrief, compile } from '@atelier/charter'
import { CATALOGUE } from '../src/catalogue.js'
import { emitComponent, planComponent } from '../src/index.js'

const compiled = compile(charterFromBrief({ name: 'Test', brand: '#5b5bd6' }))

const planned = planComponent({
  brief: 'Button: primary, secondary, ghost, danger',
  compiled,
})
if (!planned.ok) throw new Error(planned.reason)
const plan = planned.plan

/** The component's own stylesheet, not the tier-3 token file beside it. */
const sheetFor = (built: Parameters<typeof emitComponent>[0]): string =>
  emitComponent(built, { charterVersion: 1, generatedAt: 'test' }).find(
    (file) => file.path === `${built.name}/${built.name}.css`,
  )!.contents

const css = sheetFor(plan)

describe('a pressed state is styled', () => {
  test('every component that declares one has a rule for it', () => {
    // The catalogue is the list of states that get rendered and photographed.
    // Declaring one and styling nothing is how the Button came to ship a
    // press that looked exactly like a hover.
    const pressable = CATALOGUE.filter((entry) =>
      entry.states.some((state) => state.pseudo === 'active'),
    )
    expect(pressable.length).toBeGreaterThan(0)

    for (const entry of pressable) {
      const built = planComponent({ brief: entry.name, compiled })
      expect(built.ok, `${entry.name} did not plan`).toBe(true)
      if (!built.ok) continue
      expect(
        sheetFor(built.plan),
        `${entry.name} declares a pressed state and never styles it`,
      ).toContain(':active')
    }
  })

  test('the press rule comes after the hover rule', () => {
    // Equal specificity, so source order is the whole mechanism: a press made
    // with a mouse happens while the pointer is still over the control, and
    // a `:active` rule written first would simply never win.
    expect(css.indexOf(':active')).toBeGreaterThan(css.indexOf(':hover'))
  })

  test('and every variant gives it its own colour', () => {
    for (const variant of plan.variants) {
      expect(
        Object.keys(variant.tokens ?? {}),
        `${variant.name} has no pressed background`,
      ).toContain('--at-button-bg-active')
    }
  })

  test('which is a tier-2 token the charter declares', () => {
    // The token discipline that applies to every other value applies here.
    // `--at-*-solid-active` exists because this rule needed something to name.
    // Colour semantics live per scheme; a pressed fill must be declared in
    // both, or the press is visible in one scheme and missing in the other.
    const tier2 = new Set(
      Object.keys(compiled.tier2ByScheme.light).filter((name) =>
        Object.hasOwn(compiled.tier2ByScheme.dark, name),
      ),
    )
    for (const variant of plan.variants) {
      const value = (variant.tokens ?? {})['--at-button-bg-active']!
      const referenced = /var\((--at-[a-z0-9-]+)\)/.exec(value)?.[1]
      expect(referenced, `${variant.name}: ${value} is not a token reference`).toBeTruthy()
      expect(tier2.has(referenced!), `${referenced} is not a tier-2 token`).toBe(true)
    }
  })
})
