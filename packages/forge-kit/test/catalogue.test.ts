import { describe, expect, test } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { CATALOGUE, findInCatalogue } from '../src/catalogue.js'

/**
 * The catalogue claims things about a third-party package. A catalogue that
 * has drifted from the library is worse than no catalogue, so every entry is
 * checked against what is actually installed.
 */
const uiSdkRoot = new URL('../../../spikes/m0/node_modules/@ui-sdk/', import.meta.url)
const installed = existsSync(new URL('core/package.json', uiSdkRoot))

describe.runIf(installed)('catalogue matches the installed @ui-sdk', () => {
  const core = JSON.parse(
    readFileSync(new URL('core/package.json', uiSdkRoot), 'utf8'),
  ) as { exports: Record<string, unknown> }
  const react = JSON.parse(
    readFileSync(new URL('react/package.json', uiSdkRoot), 'utf8'),
  ) as { exports: Record<string, unknown> }

  test.each(CATALOGUE.map((e) => e.name))(
    '@ui-sdk/core exports ./%s',
    (name) => {
      expect(Object.keys(core.exports)).toContain(`./${name}`)
    },
  )

  test.each(CATALOGUE.map((e) => e.name))(
    '@ui-sdk/react exports ./%s',
    (name) => {
      expect(Object.keys(react.exports)).toContain(`./${name}`)
    },
  )

  test.each(CATALOGUE.map((e) => [e.name, e.parts.map((p) => p.source)] as const))(
    '%s exports every part the emitter imports: %s',
    (name, sources) => {
      const dts = readFileSync(new URL(`react/dist/${name}.d.ts`, uiSdkRoot), 'utf8')
      // What we actually depend on is that each part is EXPORTED. How it is
      // declared is the library's business — Button is a function, Tabs is a
      // const, and asserting one shape breaks on the next component.
      const exported = dts.match(/export \{[^}]*\}/g)?.join(' ') ?? ''
      for (const source of sources) {
        expect(exported, `${name} should export ${source}`).toMatch(
          new RegExp(`\\b${source}\\b`),
        )
      }
      // Deliberately NOT asserting a `<Name>Props` type: UI SDK names those
      // inconsistently, which is why the emitter derives props with
      // ComponentProps<typeof Base> instead of importing a name.
    },
  )
})

describe('matching a brief', () => {
  test.each([
    ['Button: primary, secondary, ghost', 'button'],
    ['a toggle switch for notifications', 'switch'],
    ['Checkbox with an indeterminate state', 'checkbox'],
  ])('%s → %s', (brief, expected) => {
    expect(findInCatalogue(brief)?.name).toBe(expected)
  })

  test('returns nothing when no shipped primitive fits', () => {
    expect(findInCatalogue('a bespoke tone picker')).toBeUndefined()
  })

  test('entry names are distinct', () => {
    const names = CATALOGUE.map((e) => e.name)
    expect(new Set(names).size).toBe(names.length)
  })

  test('every entry has at least one state, with distinct names', () => {
    // Not "more than one": a dialog's content only exists while it is open, so
    // its matrix is a single open state. Counting states was an arbitrary
    // proxy; what actually matters is that no story id collides.
    for (const entry of CATALOGUE) {
      expect(entry.states.length, entry.name).toBeGreaterThan(0)
      const stateNames = entry.states.map((s) => s.name)
      expect(new Set(stateNames).size, entry.name).toBe(stateNames.length)
    }
  })

  test('every entry has exactly one root, and the root is first', () => {
    for (const entry of CATALOGUE) {
      const root = entry.parts[0]!
      expect(root.nested, entry.name).toBeFalsy()
      // A nested part must name a parent that exists.
      for (const part of entry.parts) {
        if (!part.nestedIn) continue
        expect(
          entry.parts.some((p) => p.as === part.nestedIn),
          `${entry.name}: ${part.as} nests in unknown ${part.nestedIn}`,
        ).toBe(true)
      }
    }
  })

  test('the part a variant attaches to is an element, not a logical wrapper', () => {
    for (const entry of CATALOGUE) {
      const carrier = entry.parts.find((p) => p.carriesVariant)
      expect(carrier, `${entry.name} needs a part to carry the variant`).toBeDefined()
      expect(carrier!.logical, entry.name).toBeFalsy()
      expect(carrier!.className.length, entry.name).toBeGreaterThan(0)
    }
  })
})
