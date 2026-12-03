/**
 * A generated component records where it sits on the ladders.
 *
 * It recorded the *name* of its direction and not the position, which read as
 * complete — `meta.json` said "Expressive" — right up until something tried
 * to start from it. Then `applyNudges` added 1 to `undefined` and the studio
 * rendered `NaN`. The name is the part a human reads; the rungs are the part
 * the next refinement needs, and only one of them was being kept.
 */
import { afterAll, describe, expect, test } from 'vitest'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { charterFromBrief } from '@atelier/charter'
import { DIRECTIONS } from '@atelier/forge-kit'
import { runComponentPass } from '../src/index.js'

const dir = mkdtempSync(join(tmpdir(), 'atelier-rungs-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

const charterPath = join(dir, 'charter.json')
writeFileSync(
  charterPath,
  JSON.stringify(charterFromBrief({ name: 'Northwind', brand: '#5b5bd6' }), null, 2),
)

const expressive = DIRECTIONS.find((d) => d.id === 'expressive')!

describe('the package records the ladder position', () => {
  const outDir = join(dir, 'system')

  test('a pass run with a direction writes its rungs into meta.json', async () => {
    const result = await runComponentPass({
      charterPath,
      brief: 'Button: primary',
      outDir,
      packageName: '@test/ui',
      directionId: 'expressive',
      skipRendered: true,
    })
    expect(result.ok).toBe(true)

    const meta = JSON.parse(
      readFileSync(join(outDir, 'src', 'button', 'meta.json'), 'utf8'),
    ) as { direction?: { id: string; rungs?: Record<string, number> } }

    expect(meta.direction?.id).toBe('expressive')
    expect(meta.direction?.rungs).toEqual(expressive.rungs)
  })

  test('a direction given whole is recorded whole', async () => {
    const refined = {
      id: 'refined',
      label: 'Refined',
      rationale: 'Expressive made tighter.',
      rungs: { radius: 3, padding: 1, weight: 2, duration: 2 },
    }
    const result = await runComponentPass({
      charterPath,
      brief: 'Button: primary',
      outDir,
      packageName: '@test/ui',
      direction: refined,
      skipRendered: true,
    })
    expect(result.ok).toBe(true)

    const meta = JSON.parse(
      readFileSync(join(outDir, 'src', 'button', 'meta.json'), 'utf8'),
    ) as { direction?: { rungs?: Record<string, number> } }

    // The whole point: this is what a *second* refinement starts from.
    expect(meta.direction?.rungs).toEqual(refined.rungs)
  })
})
