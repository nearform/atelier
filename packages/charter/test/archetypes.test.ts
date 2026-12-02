import { describe, expect, test } from 'vitest'
import {
  ARCHETYPES, LOOK_FAMILIES, compile, emitCss, lookDistinctness, proposeLooks,
} from '../src/index.js'

const brief = { name: 'Northwind', brand: '#5b5bd6' }
const looks = proposeLooks(brief)

describe('three looks from one brief', () => {
  test('every look compiles to a verified charter', () => {
    // A look that cannot clear its own contrast constraints is not an option,
    // it is a bug with a label on it.
    for (const look of looks) {
      const compiled = compile(look.charter)
      expect(compiled.problems, `${look.archetype.id}: ${compiled.problems.join('; ')}`)
        .toEqual([])
    }
  })

  test('they differ across most of the families, not one', () => {
    // The failure the roadmap named: three variations of one idea. Three
    // charters that differ only in corner radius are a choice about corner
    // radius dressed as a choice about a design system.
    const distinctness = lookDistinctness(looks)
    expect(distinctness.families.length).toBeGreaterThanOrEqual(4)
    expect(distinctness.note).toBeUndefined()
  })

  test('every family actually moves somewhere', () => {
    const moved = lookDistinctness(looks).families
    for (const family of LOOK_FAMILIES) {
      expect(moved, `${family} is the same in all three looks`).toContain(family)
    }
  })

  test('most of the values a look owns actually differ', () => {
    // Measured on tier 1, where the values live — not on the whole document.
    // Tier 2 is *supposed* to be byte-identical across looks: it names roles,
    // and three charters agreeing that `--at-radius-control` means
    // `--at-radius-1` is the token system working, not the looks being samey.
    //
    // The accent ramps are excluded for the same kind of reason. Brand,
    // positive and critical come from the user's brief, and all three looks
    // honour the same brand colour — so they are identical by design, and
    // counting them would make every look set look alike.
    const isAccent = (name: string) => /(brand|positive|critical)-\d+$/.test(name)

    const values = looks.map((look) => {
      const compiled = compile(look.charter)
      const owned = new Map<string, string>()
      for (const [name, token] of Object.entries(compiled.tier1Static)) {
        if (!isAccent(name)) owned.set(name, token.css)
      }
      for (const [scheme, map] of Object.entries(compiled.tier1ColorByScheme)) {
        for (const [name, token] of Object.entries(map)) {
          if (!isAccent(name)) owned.set(`${scheme}:${name}`, token.css)
        }
      }
      return owned
    })

    for (let i = 0; i < values.length; i += 1) {
      for (let j = i + 1; j < values.length; j += 1) {
        const a = values[i]!
        const b = values[j]!
        const identical = [...a].filter(([name, value]) => b.get(name) === value).length
        const differing = 1 - identical / a.size
        expect(
          differing,
          `${looks[i]!.archetype.id} vs ${looks[j]!.archetype.id} share too much`,
        ).toBeGreaterThan(0.5)
      }
    }
  })

  test('a look set that moves one family is reported as a non-choice', () => {
    const shapeOnly = ARCHETYPES.map((archetype) => ({
      ...archetype,
      tune: ARCHETYPES[1]!.tune,
      preset: { ...ARCHETYPES[1]!.preset, shape: archetype.preset.shape },
    }))
    const weak = lookDistinctness(proposeLooks(brief, shapeOnly))
    expect(weak.families).toEqual(['shape'])
    expect(weak.note).toMatch(/three variations of one idea/)
  })

  test('identical looks are called identical', () => {
    const same = lookDistinctness(proposeLooks(brief, [ARCHETYPES[0]!, ARCHETYPES[0]!]))
    expect(same.families).toEqual([])
    expect(same.note).toMatch(/three names for one design/)
  })
})

describe('the archetypes themselves', () => {
  test('each one carries a rationale a person could act on', () => {
    for (const archetype of ARCHETYPES) {
      expect(archetype.rationale.length).toBeGreaterThan(40)
      // Says what it is FOR, not what it looks like.
      expect(archetype.rationale.toLowerCase()).toMatch(/for |reading|day|brief/)
    }
  })

  test('ids are stable and unique, because a choice is resumed by id', () => {
    const ids = ARCHETYPES.map((a) => a.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
})
