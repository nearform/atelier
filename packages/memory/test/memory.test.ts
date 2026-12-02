import { afterAll, describe, expect, test } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  directionsFromPreference, emptyMemory, loadMemory, recallPreference, remember,
  rememberedRecommendation, saveMemory, type Rungs,
} from '../src/index.js'

const dir = mkdtempSync(join(tmpdir(), 'atelier-memory-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

const rungs = (radius: number, padding: number, weight: number, duration: number): Rungs =>
  ({ radius, padding, weight, duration })

const decision = (component: string, r: Rungs, chosen = 'remembered') => ({
  component,
  chosen,
  rungs: r,
  rejected: [],
  rounds: 1,
})

describe('recalling a preference', () => {
  test('a project with no history has none, rather than a default', () => {
    // A system with no decisions must behave exactly as it did before memory
    // existed. Inventing a starting taste is how a tool acquires opinions
    // nobody gave it.
    expect(recallPreference(emptyMemory('Northwind'))).toBeNull()
  })

  test('takes the median rung, so one outlier does not move the centre', () => {
    let memory = emptyMemory('Northwind')
    memory = remember(memory, decision('button', rungs(3, 0, 0, 1)))
    memory = remember(memory, decision('input', rungs(3, 0, 0, 1)))
    // One wild choice.
    memory = remember(memory, decision('dialog', rungs(0, 2, 2, 3)))

    const preference = recallPreference(memory)!
    expect(preference.rungs).toEqual(rungs(3, 0, 0, 1))
    expect(preference.samples).toBe(3)
  })

  test('reports which axes the project has actually been consistent about', () => {
    let memory = emptyMemory('Northwind')
    memory = remember(memory, decision('button', rungs(3, 0, 1, 1)))
    memory = remember(memory, decision('input', rungs(3, 2, 1, 1)))

    const preference = recallPreference(memory)!
    expect(preference.settled).toEqual(['radius', 'weight', 'duration'])
    expect(preference.settled).not.toContain('padding')
  })
})

describe('offering what a project keeps choosing', () => {
  test('re-centres the three offers on the remembered position', () => {
    // The whole point. A taste that sits between the catalogue's fixed
    // points — rounder than Grounded but snug and light — can never be
    // offered by the catalogue, however many times it is asked for.
    const preference = { rungs: rungs(3, 0, 0, 1), samples: 4, settled: [] }
    const directions = directionsFromPreference(preference)!

    expect(directions.map((d) => d.id)).toEqual(['quieter', 'remembered', 'bolder'])
    expect(directions[1]!.rungs).toEqual(rungs(3, 0, 0, 1))
    expect(directions[0]!.rungs).toEqual(rungs(2, 0, 0, 0))
    expect(directions[2]!.rungs).toEqual(rungs(4, 1, 1, 2))
  })

  test('never leaves the ladder at the bottom', () => {
    const directions = directionsFromPreference({
      rungs: rungs(0, 0, 0, 0),
      samples: 2,
      settled: [],
    })!
    expect(directions[0]!.rungs).toEqual(rungs(0, 0, 0, 0))
    // Identical to 'remembered' — which the fan-out's distinctness check
    // collapses and says so, rather than this module inventing a third.
    expect(directions[0]!.rungs).toEqual(directions[1]!.rungs)
  })

  test('falls back to the catalogue when there is nothing to remember', () => {
    expect(directionsFromPreference(null)).toBeNull()
  })

  test('the recommendation is a record, not a verdict', () => {
    const recommendation = rememberedRecommendation({
      rungs: rungs(1, 1, 1, 1),
      samples: 5,
      settled: [],
    })
    expect(recommendation.directionId).toBe('remembered')
    expect(recommendation.reason).toMatch(/not a judgement that it is right/)
  })
})

describe('the file', () => {
  test('round-trips', () => {
    const path = join(dir, 'memory.json')
    const memory = remember(emptyMemory('Northwind'), decision('button', rungs(1, 1, 1, 1)))
    saveMemory(path, memory)
    expect(loadMemory(path, 'Northwind').memory.decisions).toHaveLength(1)
  })

  test('a missing file is simply no history', () => {
    const loaded = loadMemory(join(dir, 'nothing-here.json'), 'Northwind')
    expect(loaded.memory.decisions).toEqual([])
    expect(loaded.warning).toBeUndefined()
  })

  test('a corrupt file warns and starts fresh, rather than failing the run', () => {
    // Losing the decisions is annoying. Refusing to generate a component
    // because a cache file has a stray comma is worse — and starting over
    // *silently* is worse than both.
    const path = join(dir, 'broken.json')
    writeFileSync(path, '{ "version": 1, "system": ')
    const loaded = loadMemory(path, 'Northwind')
    expect(loaded.memory.decisions).toEqual([])
    expect(loaded.warning).toMatch(/could not be read/)
    expect(loaded.warning).toMatch(/left alone/)
  })

  test('refuses to apply another system’s taste', () => {
    const path = join(dir, 'other.json')
    saveMemory(path, remember(emptyMemory('Someone Else'), decision('button', rungs(3, 2, 2, 3))))

    const loaded = loadMemory(path, 'Northwind')
    expect(loaded.memory.decisions).toEqual([])
    expect(loaded.warning).toMatch(/not "Northwind"/)
  })
})
