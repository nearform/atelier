import { describe, expect, test } from 'vitest'
import { fileURLToPath } from 'node:url'
import { checkRendered } from '../src/rendered/check.js'

/**
 * A check that has never rejected anything is not a check. This fixture is
 * deliberately broken in three ways that the SOURCE checks cannot see — the
 * CSS is literal-free nowhere, but more importantly every defect here is a
 * property of the rendered result, not of the text.
 */
const constraints = { normalText: 4.5, largeText: 3, nonText: 3, targetMinPx: 24 }

const dir = (name: string) =>
  fileURLToPath(new URL(`./fixtures/${name}/`, import.meta.url))

describe('rendered checks reject a broken component', () => {
  const findings = checkRendered({
    componentDir: dir('broken'),
    componentName: 'broken',
    tokensCss: ':root { --at-surface: #ffffff; --at-text: #111111; }',
    stories: [
      { id: 'default--default', variant: 'default', state: 'default' },
      { id: 'default--hover', variant: 'default', state: 'hover', pseudo: 'hover' },
      {
        id: 'default--focus-visible', variant: 'default', state: 'focus-visible',
        pseudo: 'focus-visible',
      },
      { id: 'default--active', variant: 'default', state: 'active', pseudo: 'active' },
    ],
    constraints,
    schemes: ['light'],
  })

  test('catches text that fails contrast against its real background', async () => {
    const rules = (await findings).map((f) => f.rule)
    expect(rules).toContain('contrast')
  }, 60_000)

  test('catches a target below the minimum size', async () => {
    const found = (await findings).filter((f) => f.rule === 'target-size')
    expect(found.length).toBeGreaterThan(0)
    expect(found[0]!.severity).toBe(0)
  }, 60_000)

  test('catches focus-visible styled identically to hover', async () => {
    const found = (await findings).filter((f) => f.rule === 'focus-visible')
    expect(found.length).toBe(1)
    expect(found[0]!.message).toContain('identical')
  }, 60_000)

  test('catches a press that renders identically to hover', async () => {
    // The defect the tier-2 judge found in the real Button, which tier 1 had
    // no opinion about for seven milestones: the component declares a pressed
    // state, renders it, and has no `:active` rule, so pressing shows nothing.
    const found = (await findings).filter((f) => f.rule === 'pressed')
    expect(found.length).toBe(1)
    expect(found[0]!.severity).toBe(1)
    expect(found[0]!.message).toContain('identically to hover')
  }, 60_000)

  test('every finding names a concrete fix', async () => {
    for (const f of await findings) expect(f.fix.length).toBeGreaterThan(10)
  }, 60_000)
})

describe('and accepts one that gives feedback on press', () => {
  // A check that only ever fires is not a check. Same control, same stories,
  // one `:active` rule — and the finding has to disappear.
  const findings = checkRendered({
    componentDir: dir('pressable'),
    componentName: 'pressable',
    tokensCss: ':root { --at-surface: #ffffff; --at-text: #111111; }',
    stories: [
      { id: 'default--default', variant: 'default', state: 'default' },
      { id: 'default--hover', variant: 'default', state: 'hover', pseudo: 'hover' },
      { id: 'default--active', variant: 'default', state: 'active', pseudo: 'active' },
    ],
    constraints,
    schemes: ['light'],
  })

  test('says nothing about the press', async () => {
    expect((await findings).filter((f) => f.rule === 'pressed')).toHaveLength(0)
  }, 60_000)
})
