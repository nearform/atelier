import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { charterFromBrief, diffCharters, type Charter } from '@atelier/charter'
import { reportCharterEdit, runComponentPass } from '../src/index.js'

const dir = mkdtempSync(join(tmpdir(), 'atelier-edit-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

const base = charterFromBrief({ name: 'Northwind', brand: '#5b5bd6' })
const systemDir = join(dir, 'system')

beforeAll(async () => {
  const charterPath = join(dir, 'charter.json')
  writeFileSync(charterPath, JSON.stringify(base, null, 2))
  for (const brief of ['Button: primary, secondary', 'Input']) {
    const result = await runComponentPass({
      charterPath,
      brief,
      outDir: systemDir,
      packageName: '@test/ui',
      skipRendered: true,
    })
    if (!result.ok) throw new Error(`could not generate ${brief}`)
  }
}, 300_000)

const edit = (change: (charter: Charter) => Charter) =>
  reportCharterEdit({ before: base, after: change(structuredClone(base)), systemDir })

describe('a charter edit', () => {
  test('an identical charter touches nothing', () => {
    const report = edit((charter) => charter)
    expect(report.verdict).toBe('unaffected')
    expect(report.components.map((c) => c.verdict)).toEqual(['unaffected', 'unaffected'])
  })

  test('a brand colour change is advisory, not breaking', () => {
    // The distinction that makes the report worth reading. Calling this
    // breaking would get the whole report ignored within a week.
    const report = edit((charter) => ({
      ...charter,
      color: {
        ...charter.color,
        accents: {
          ...charter.color.accents,
          brand: { ...charter.color.accents.brand!, hue: 150 },
        },
      },
    }))

    expect(report.verdict).toBe('advisory')
    const button = report.components.find((c) => c.component === 'button')!
    expect(button.verdict).toBe('advisory')
    expect(button.changed.length).toBeGreaterThan(0)
    // And it says why re-running is the only way to be sure.
    expect(button.reason).toMatch(/measured in a browser/)
  }, 60_000)

  test('a shape change reaches the components that point at radius', () => {
    const report = edit((charter) => ({
      ...charter,
      shape: { ...charter.shape, control: 2 },
    }))
    expect(report.verdict).toBe('advisory')
    const names = report.components
      .flatMap((c) => c.changed.map((change) => change.name))
      .filter((name) => name.includes('radius'))
    expect(names.length).toBeGreaterThan(0)
  })

  test('a change nothing points at leaves everything unaffected', () => {
    // The charter's `intent` prose is read by agents and never compiled, so
    // editing it must not send anybody back to re-render a button.
    const report = edit((charter) => ({
      ...charter,
      intent: { ...charter.intent, voice: 'Completely different voice.' },
    }))
    expect(report.verdict).toBe('unaffected')
    expect(report.diff.changed).toEqual([])
  })

  test('a charter that fails its own constraints is breaking for everything', () => {
    const report = edit((charter) => ({
      ...charter,
      constraints: {
        ...charter.constraints,
        contrast: { ...charter.constraints.contrast, nonText: 9 },
      },
    }))

    expect(report.verdict).toBe('breaking')
    expect(report.diff.problems.length).toBeGreaterThan(0)
    expect(report.components.every((c) => c.verdict === 'breaking')).toBe(true)
    expect(report.summary).toMatch(/Nothing can be regenerated/)
  })

  test('the diff resolves aliases, so a palette move is not reported as nothing', () => {
    // Tier 2 is a set of aliases. Comparing the aliases would say "nothing
    // changed" for a charter whose entire palette moved, which is the most
    // dangerous possible wrong answer.
    const moved = structuredClone(base)
    moved.color.accents.brand!.hue = 90
    const diff = diffCharters(base, moved)

    expect(diff.changed.length).toBeGreaterThan(10)
    expect(diff.changed.every((change) => change.from !== change.to)).toBe(true)
  })

  test('reports nothing to check when no components have been generated', () => {
    const report = reportCharterEdit({
      before: base,
      after: { ...base, shape: { ...base.shape, control: 2 } },
      systemDir: join(dir, 'nothing-here'),
    })
    expect(report.components).toEqual([])
    expect(report.summary).toMatch(/No generated components/)
  })
})
