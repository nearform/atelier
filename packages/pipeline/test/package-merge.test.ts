import { afterAll, describe, expect, test } from 'vitest'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { charterFromBrief } from '@atelier/charter'
import { EMITTED_ADAPTERS } from '@atelier/forge-kit'
import { existingComponents, runComponentPass } from '../src/index.js'

/**
 * The generated package.json is merged, not replaced, so a second component
 * does not drop the first. The merge has to put back exactly what it read.
 *
 * It did not. The export map has one entry per component *per framework*, and
 * reading them all back as component names meant `./vue/button` became a
 * component named `vue/button`, which emitted `./vue/vue/button` next run.
 * Eight components and a few regenerations later: 145,629 keys and a 19MB
 * package.json, in a file nobody opens until they publish.
 */
const dir = mkdtempSync(join(tmpdir(), 'atelier-merge-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

describe('reading components back out of a package', () => {
  test('takes the bare entries and ignores the per-framework ones', () => {
    const out = join(dir, 'read')
    mkdirSync(out, { recursive: true })
    writeFileSync(
      join(out, 'package.json'),
      JSON.stringify({
        exports: {
          './tokens.css': './src/tokens.css',
          './button': './src/button/react.tsx',
          './button.css': './src/button/button.css',
          './vue/button': './src/button/vue.ts',
          './solid/button': './src/button/solid.ts',
          './svelte/button': './src/button/svelte.ts',
          './angular/button': './src/button/angular.ts',
        },
      }),
    )

    expect(existingComponents(out, 'switch')).toEqual(['button', 'switch'])
  })
})

describe('regenerating a package repeatedly', () => {
  test('does not grow the export map', async () => {
    const charterPath = join(dir, 'charter.json')
    writeFileSync(
      charterPath,
      JSON.stringify(charterFromBrief({ name: 'Test', brand: '#5b5bd6' }), null, 2),
    )
    const outDir = join(dir, 'system')

    const run = async (brief: string) => {
      const result = await runComponentPass({
        charterPath,
        brief,
        outDir,
        packageName: '@test/ui',
        skipRendered: true,
      })
      if (!result.ok) throw new Error(`could not generate ${brief}`)
      return Object.keys(
        (JSON.parse(readFileSync(join(outDir, 'package.json'), 'utf8')) as {
          exports: Record<string, string>
        }).exports,
      )
    }

    const first = await run('Button: primary')
    const second = await run('Switch')
    const again = await run('Button: primary')

    // tokens.css, plus one bare entry, one CSS entry and one per non-React
    // adapter for each component.
    const perComponent = 2 + EMITTED_ADAPTERS.length - 1
    expect(first).toHaveLength(1 + perComponent)
    expect(second).toHaveLength(1 + perComponent * 2)

    // The third run adds a component that is already there, so nothing moves.
    expect(again).toEqual(second)
    expect(again.every((key) => key.split('/').length <= 3)).toBe(true)
  }, 600_000)
})
