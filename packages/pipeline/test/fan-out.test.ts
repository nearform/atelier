import { afterAll, describe, expect, test } from 'vitest'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { charterFromBrief } from '@atelier/charter'
import { DIRECTIONS, RADIUS_LADDER, applyNudges } from '@atelier/forge-kit'
import { writeFileSync } from 'node:fs'
import { runFanOut } from '../src/index.js'

const dir = mkdtempSync(join(tmpdir(), 'atelier-fanout-'))
const charterPath = join(dir, 'charter.json')
writeFileSync(
  charterPath,
  JSON.stringify(charterFromBrief({ name: 'Test', brand: '#5b5bd6' }), null, 2),
)

afterAll(() => rmSync(dir, { recursive: true, force: true }))

const base = {
  charterPath,
  outDir: join(dir, 'system'),
  packageName: '@test/ui',
}

describe('the fan-out', () => {
  test('plans one brief three ways and keeps the sources for each', async () => {
    const artefactRoot = join(dir, 'artefacts-static')
    const result = await runFanOut({
      ...base,
      brief: 'Button: primary, secondary',
      artefactRoot,
      // The rendered gate has its own fixture-driven tests. This one is about
      // the fan-out: three plans, three artefact directories, one ranking.
      skipRendered: true,
    })

    expect(result.ok).toBe(true)
    expect(result.component).toBe('button')
    expect(result.surviving.map((c) => c.directionId).sort()).toEqual(
      DIRECTIONS.map((d) => d.id).sort(),
    )

    for (const candidate of result.surviving) {
      expect(existsSync(join(candidate.artefactDir, 'src', 'button', 'react.tsx'))).toBe(true)
    }
  }, 180_000)

  test('the three sets of sources are genuinely different CSS', async () => {
    const artefactRoot = join(dir, 'artefacts-css')
    const result = await runFanOut({
      ...base,
      brief: 'Button: primary',
      artefactRoot,
      skipRendered: true,
    })

    const tokens = result.surviving.map((c) =>
      readFileSync(join(c.artefactDir, 'src', 'button', 'tokens.css'), 'utf8'),
    )
    expect(new Set(tokens).size).toBe(tokens.length)
  }, 180_000)

  test('recommends on countable facts and says so when no judge ran', async () => {
    const result = await runFanOut({
      ...base,
      brief: 'Button: primary',
      artefactRoot: join(dir, 'artefacts-rec'),
      skipRendered: true,
    })

    expect(result.recommendation!.basis).toBe('deterministic')
    // The honest part: the reason has to say the decision is the person's.
    expect(result.recommendation!.reason).toMatch(/not taste/)
    for (const candidate of result.surviving) {
      expect(candidate.verdict.source).toBe('abstained')
    }
  }, 180_000)

  test('prefers the direction that departs least from the charter', async () => {
    const result = await runFanOut({
      ...base,
      brief: 'Button: primary',
      artefactRoot: join(dir, 'artefacts-base'),
      skipRendered: true,
    })

    // Every direction rewrites the same roles, so advisories tie and the
    // distance decides. 'Grounded' is the charter's own reading of the recipe.
    expect(result.recommendation!.directionId).toBe('grounded')
  }, 180_000)

  test('a direction cannot escape the ladder, however it is written', () => {
    // Rungs are clamped, so even a direction asking for rung 99 lands on a
    // tier-2 token. This is why `token-escape` cannot fire on a direction:
    // not because the planner is careful, but because there is no way out.
    const result = applyNudges({ radius: 0, padding: 0, weight: 0, duration: 0 }, [
      { word: 'rounder', axis: 'radius', delta: 99 },
    ])
    expect(RADIUS_LADDER[result.rungs.radius]).toBe('var(--at-radius-full)')
  })

  test('says so when the options are barely different', async () => {
    // A switch is a pill by construction, has no padding surface and no
    // weight surface, so three directions move one of its seventeen tokens.
    // The user is told that before being asked to choose.
    const result = await runFanOut({
      ...base,
      brief: 'Switch',
      artefactRoot: join(dir, 'artefacts-switch'),
      skipRendered: true,
    })

    expect(result.distinctness!.tokens).toBeLessThan(3)
    expect(result.distinctness!.note).toMatch(/differ by only/)
  }, 180_000)

  test('collapses to one option when the directions produce the same thing', async () => {
    // Three names for one design is not a choice, so it is not offered as one.
    const identical = [
      { ...DIRECTIONS[1]!, id: 'a', label: 'A' },
      { ...DIRECTIONS[1]!, id: 'b', label: 'B' },
    ]
    const result = await runFanOut({
      ...base,
      brief: 'Button: primary',
      artefactRoot: join(dir, 'artefacts-same'),
      skipRendered: true,
      directions: identical,
    })

    expect(result.distinctness!.tokens).toBe(0)
    expect(result.surviving).toHaveLength(1)
    expect(result.distinctness!.note).toMatch(/not a choice/)
  }, 180_000)

  test('reports a brief it cannot plan instead of fanning out nothing', async () => {
    const result = await runFanOut({
      ...base,
      brief: 'a bespoke orbital tone selector',
      artefactRoot: join(dir, 'artefacts-nope'),
      skipRendered: true,
    })
    expect(result.ok).toBe(false)
    expect(result.surviving).toHaveLength(0)
    expect(result.reason).toMatch(/No shipped primitive/)
  }, 180_000)

  test('builds a sandboxed preview per option, addressed from the preview root', async () => {
    const artefactRoot = join(dir, 'artefacts-preview')
    const result = await runFanOut({
      ...base,
      brief: 'Button: primary',
      artefactRoot,
      skipRendered: true,
      preview: {
        origin: 'http://127.0.0.1:4311',
        root: artefactRoot,
        frameAncestors: ['http://localhost:3000'],
      },
    })

    for (const candidate of result.surviving) {
      expect(candidate.previewError).toBeUndefined()
      expect(candidate.previewUrl).toBe(
        `http://127.0.0.1:4311/${candidate.directionId}/preview/index.html`,
      )
      const html = readFileSync(
        join(candidate.artefactDir, 'preview', 'index.html'),
        'utf8',
      )
      // The studio, and nothing else — the pipeline is told, never guesses.
      expect(html).toContain('frame-ancestors http://localhost:3000')
      expect(html).toContain("connect-src 'none'")
    }
  }, 180_000)
})
