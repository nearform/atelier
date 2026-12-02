import { afterAll, describe, expect, test } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { charterFromBrief } from '@atelier/charter'
import { ChooseDirectionSuspendSchema } from '@atelier/contracts'
import { loadMemory, recallPreference } from '@atelier/memory'
import { createEngine } from '../src/mastra/index.js'

/**
 * Does the pass learn this project's taste?
 *
 * The full M4 measurement — ten components, both arms — is a benchmark, not a
 * unit test: ninety seconds in one unbroken task starves the test worker's
 * progress RPC, and every assertion passing while the run exits non-zero is a
 * worse outcome than a slow benchmark. It lives in
 * `scripts/measure-memory.mts` and its result is recorded in docs/08.
 *
 * This is the regression that keeps the mechanism honest on every commit.
 * Three components, same scripted person, same point:
 *
 * The taste they want — **full-round corners with snug density and body
 * weight** — is not one of the catalogue's three directions. Quiet is square
 * and snug, Grounded softened and standard, Expressive full-round and roomy.
 * A fixed catalogue can never offer it, however many times it is asked. Only
 * a system that remembers can.
 */
const dir = mkdtempSync(join(tmpdir(), 'atelier-memory-wf-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

const charterPath = join(dir, 'charter.json')
writeFileSync(
  charterPath,
  JSON.stringify(charterFromBrief({ name: 'Northwind', brand: '#5b5bd6' }), null, 2),
)

const engine = createEngine(`file:${join(dir, 'db', 'atelier.db')}`)

/** What the person is after, as it appears on a card. */
const WANTED = 'full-round corners, snug density, body weight'
/** What they type when it is not on offer. Words the planner acts on. */
const NOTES = 'rounder, tighter, lighter'
const BRIEFS = ['Button: primary, secondary', 'Switch', 'Input']

type RunResult = {
  status: string
  suspendPayload?: Record<string, unknown>
  result?: { ok: boolean; direction?: string; rounds: number }
}

/** One component, driven by the scripted person. Returns rounds, or null. */
async function design(brief: string, index: number, memoryPath?: string) {
  const run = await engine.getWorkflow('componentPass').createRun()
  let state = (await run.start({
    inputData: {
      charterPath,
      brief,
      outDir: join(dir, memoryPath ? 'with' : 'without', `c${index}`, 'system'),
      packageName: '@test/ui',
      artefactRoot: join(dir, memoryPath ? 'with' : 'without', `c${index}`, 'artefacts'),
      skipRendered: true,
      maxRounds: 6,
      studioOrigin: 'http://localhost:3000',
      system: 'Northwind',
      memoryPath,
    },
  })) as never as RunResult

  for (let guard = 0; guard < 8; guard += 1) {
    const raw = state.suspendPayload?.['choose-direction']
    if (!raw) return null
    const payload = ChooseDirectionSuspendSchema.parse(raw)

    // Reads the card, exactly as the studio renders it — the rationale, not
    // anything the UI does not show.
    const wanted = payload.directions.find((d) => d.rationale.includes(WANTED))
    if (wanted) {
      const done = (await run.resume({
        step: 'choose-direction',
        resumeData: { action: 'accept', directionId: wanted.id },
      })) as never as RunResult
      return done.result?.ok ? payload.round : null
    }

    state = (await run.resume({
      step: 'choose-direction',
      resumeData: { action: 'revise-all', notes: NOTES },
    })) as never as RunResult
  }
  return null
}

describe('project memory', () => {
  const memoryPath = join(dir, 'memory.json')

  test('without it, the same component costs the same every time', async () => {
    const rounds: Array<number | null> = []
    for (const [index, brief] of BRIEFS.entries()) rounds.push(await design(brief, index))

    expect(rounds.every((n) => n !== null)).toBe(true)
    // The catalogue cannot learn, so the offers have to walk to where this
    // person already knows they want — every single time.
    expect(new Set(rounds).size).toBe(1)
    expect(rounds[0]!).toBeGreaterThan(1)
  }, 300_000)

  test('with it, everything after the first is accepted on the first offer', async () => {
    const rounds: Array<number | null> = []
    for (const [index, brief] of BRIEFS.entries()) {
      rounds.push(await design(brief, index + 100, memoryPath))
    }

    // The first costs full price: there is no history yet.
    expect(rounds[0]!).toBeGreaterThan(1)
    expect(rounds.slice(1)).toEqual([1, 1])
  }, 300_000)

  test('and what it learned is a file anyone can read', () => {
    const loaded = loadMemory(memoryPath, 'Northwind')
    expect(loaded.memory.decisions).toHaveLength(BRIEFS.length)

    const preference = recallPreference(loaded.memory)!
    // Exactly the taste the scripted person had.
    expect(preference.rungs.radius).toBe(3)
    expect(preference.rungs.padding).toBe(0)
    expect(preference.rungs.weight).toBe(0)
    expect(preference.settled).toContain('radius')
  })

  test('a memory from another system is not applied to this one', () => {
    const loaded = loadMemory(memoryPath, 'Somebody Else')
    expect(loaded.memory.decisions).toEqual([])
    expect(loaded.warning).toMatch(/not "Somebody Else"/)
  })
})
