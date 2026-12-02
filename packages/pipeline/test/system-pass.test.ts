import { afterAll, describe, expect, test } from 'vitest'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ARCHETYPES, parseCharter, proposeLooks } from '@atelier/charter'
import { lockCharter, runSystemPass } from '../src/index.js'

const dir = mkdtempSync(join(tmpdir(), 'atelier-system-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

const brief = { name: 'Northwind', brand: '#5b5bd6' }

describe('the system pass', () => {
  test('offers three looks, each one a charter that actually compiles', () => {
    const result = runSystemPass({ brief, artefactRoot: join(dir, 'a') })
    expect(result.ok).toBe(true)
    expect(result.looks.map((l) => l.id)).toEqual(['instrument', 'canvas', 'editorial'])
    expect(result.dropped).toEqual([])
  })

  test('renders a specimen per look, addressed from the sandbox origin', () => {
    const artefactRoot = join(dir, 'b')
    const result = runSystemPass({
      brief,
      artefactRoot,
      specimens: { origin: 'http://127.0.0.1:4312', root: artefactRoot },
    })

    for (const look of result.looks) {
      expect(existsSync(look.specimenPath!)).toBe(true)
      expect(look.specimenUrl).toBe(
        `http://127.0.0.1:4312/looks/${look.id}/index.html`,
      )
      // A charter shown as JSON cannot be judged; this is a page with real
      // copy at the real measure.
      const html = readFileSync(look.specimenPath!, 'utf8')
      expect(html).toContain('Northwind')
      expect(html).toContain('--at-')
    }
  })

  test('the recommendation does not pretend to be a view about which is better', () => {
    const result = runSystemPass({ brief, artefactRoot: join(dir, 'c') })
    expect(result.recommendation!.basis).toBe('deterministic')
    expect(result.recommendation!.directionId).toBe('canvas')
    expect(result.recommendation!.reason).toMatch(/look at the specimens/)
  })

  test('drops a look whose own constraints cannot hold', () => {
    // A look demanding 7:1 for non-text borders is not an option with a
    // caveat — the compiler solves borders to about 3:1 against their
    // surface, so this charter cannot be built. Showing it would ask someone
    // to choose a system that does not exist.
    const all = proposeLooks(brief)
    const balanced = all.find((look) => look.archetype.id === 'canvas')!
    const victim = all.find((look) => look.archetype.id === 'editorial')!
    const impossible = {
      ...victim,
      archetype: { ...victim.archetype, id: 'impossible', label: 'Impossible' },
      charter: {
        ...victim.charter,
        constraints: {
          ...victim.charter.constraints,
          contrast: { ...victim.charter.constraints.contrast, nonText: 7 },
        },
      },
    }

    const result = runSystemPass({
      brief,
      artefactRoot: join(dir, 'd'),
      looks: [balanced, impossible],
    })

    expect(result.ok).toBe(true)
    expect(result.looks.map((l) => l.id)).toEqual(['canvas'])
    expect(result.dropped.map((d) => d.id)).toEqual(['impossible'])
    expect(result.dropped[0]!.problems.join('\n')).toMatch(/contrast:/)
    // Told, not quietly shown one.
    expect(result.dropped[0]!.reason).toMatch(/cannot be built is not a choice/)
  })

  test('reports when nothing at all can be built', () => {
    const broken = proposeLooks(brief).map((look) => ({
      ...look,
      charter: {
        ...look.charter,
        constraints: {
          ...look.charter.constraints,
          contrast: { ...look.charter.constraints.contrast, nonText: 12 },
        },
      },
    }))
    const result = runSystemPass({ brief, artefactRoot: join(dir, 'd2'), looks: broken })
    expect(result.ok).toBe(false)
    expect(result.looks).toEqual([])
    expect(result.reason).toMatch(/Nothing is shown rather than something broken/)
  })

  test('says so when the looks are not really three ideas', () => {
    const shapeOnly = ARCHETYPES.map((archetype) => ({
      ...archetype,
      tune: ARCHETYPES[1]!.tune,
      preset: { ...ARCHETYPES[1]!.preset, shape: archetype.preset.shape },
    }))
    const result = runSystemPass({
      brief,
      artefactRoot: join(dir, 'e'),
      archetypes: shapeOnly,
    })
    expect(result.distinctness.families).toEqual(['shape'])
    expect(result.distinctness.note).toMatch(/three variations of one idea/)
  })

  test('locking writes a charter every later pass can read', () => {
    const result = runSystemPass({ brief, artefactRoot: join(dir, 'f') })
    const chosen = result.looks.find((l) => l.id === 'editorial')!
    const path = lockCharter(chosen.charter, join(dir, 'f', 'charter.json'))

    // Round-trips through the schema, which is what `atelier component` does.
    const reread = parseCharter(JSON.parse(readFileSync(path, 'utf8')))
    expect(reread.name).toBe('Northwind')
    expect(reread.space.base).toBe(5)
    expect(reread.typography.scale.ratio).toBeCloseTo(1.333)
  })
})
