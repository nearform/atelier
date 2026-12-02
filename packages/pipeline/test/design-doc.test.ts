import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { charterFromBrief } from '@atelier/charter'
import { emptyMemory, remember, saveMemory } from '@atelier/memory'
import { emitDesignDoc, runComponentPass } from '../src/index.js'

const dir = mkdtempSync(join(tmpdir(), 'atelier-doc-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

const charter = charterFromBrief({ name: 'Northwind', brand: '#5b5bd6' })
const systemDir = join(dir, 'system')
const memoryPath = join(dir, 'memory.json')

beforeAll(async () => {
  const charterPath = join(dir, 'charter.json')
  writeFileSync(charterPath, JSON.stringify(charter, null, 2))
  saveMemory(
    memoryPath,
    remember(emptyMemory('Northwind'), {
      component: 'button',
      chosen: 'expressive',
      rungs: { radius: 3, padding: 2, weight: 2, duration: 2 },
      rejected: [
        { id: 'quiet', rungs: { radius: 0, padding: 0, weight: 0, duration: 0 } },
      ],
      rounds: 2,
    }),
  )

  const result = await runComponentPass({
    charterPath,
    brief: 'Button: primary, secondary',
    outDir: systemDir,
    packageName: '@test/ui',
    skipRendered: true,
    directionId: 'expressive',
    memory: { path: memoryPath, system: 'Northwind' },
  })
  if (!result.ok) throw new Error('could not generate the component')
}, 300_000)

describe('DESIGN.md', () => {
  test('is written beside the package on every successful pass', () => {
    const doc = readFileSync(join(systemDir, 'DESIGN.md'), 'utf8')
    expect(doc).toContain('# Northwind')
    expect(doc).toContain('## Components')
    expect(doc).toContain('`button`')
  })

  test('states the verification rather than claiming quality', () => {
    const doc = readFileSync(join(systemDir, 'DESIGN.md'), 'utf8')
    // A number anyone can check, not an adjective.
    expect(doc).toMatch(/\d+ of \d+ contrast pairs verified/)
    expect(doc).toContain('with none failing')
  })

  test('records what was passed over, not just what was chosen', () => {
    // The column normally lost, and the one that explains why the system
    // looks the way it does.
    const doc = readFileSync(join(systemDir, 'DESIGN.md'), 'utf8')
    expect(doc).toContain('## Decisions')
    expect(doc).toContain('Passed over')
    expect(doc).toContain('quiet')
  })

  test('carries the direction through to the component table', () => {
    const meta = JSON.parse(
      readFileSync(join(systemDir, 'src', 'button', 'meta.json'), 'utf8'),
    ) as { direction?: { label: string } }
    expect(meta.direction?.label).toBe('Expressive')

    const doc = readFileSync(join(systemDir, 'DESIGN.md'), 'utf8')
    expect(doc).toContain('Expressive')
  })

  test('does not claim a browser check that did not happen', () => {
    // The component above was generated with rendering skipped. A document
    // that said it had been "rendered in each colour scheme and measured"
    // would be lying to exactly the person deciding how far to trust it.
    const doc = readFileSync(join(systemDir, 'DESIGN.md'), 'utf8')
    expect(doc).toContain('None was rendered in a browser')
    expect(doc).toContain('unverified here')
    expect(doc).not.toContain('Every one was also rendered')

    const meta = JSON.parse(
      readFileSync(join(systemDir, 'src', 'button', 'meta.json'), 'utf8'),
    ) as { verified: { rendered: boolean; typecheck: boolean } }
    expect(meta.verified).toEqual({ typecheck: true, rendered: false, behaviour: null })
  })

  test('leaves out the decisions section when there is no log', () => {
    // Not an empty table with a heading over it: an absent section says
    // "nothing was recorded", an empty one says "nothing was decided".
    const doc = emitDesignDoc({ charter, systemDir })
    expect(doc).not.toContain('## Decisions')
    expect(doc).toContain('## Components')
  })

  test('says so plainly when nothing has been generated', () => {
    const doc = emitDesignDoc({ charter, systemDir: join(dir, 'empty') })
    expect(doc).toContain('None generated yet.')
  })
})
