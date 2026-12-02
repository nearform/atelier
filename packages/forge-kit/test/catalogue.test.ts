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

  test('every entry has a distinct name and at least one state', () => {
    const names = CATALOGUE.map((e) => e.name)
    expect(new Set(names).size).toBe(names.length)
    for (const entry of CATALOGUE) expect(entry.states.length).toBeGreaterThan(1)
  })
})
