import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { charterFromBrief } from '@atelier/charter'
import { ChooseDirectionSuspendSchema, RefineStalledSuspendSchema } from '@atelier/contracts'
import { createEngine } from '../src/mastra/index.js'

/**
 * The whole loop, exercised with the deterministic planner — so this runs with
 * no model and no API key, which is docs/07's rule that a model call never
 * gates a pull request.
 *
 * The rendered gate has its own fixture-driven tests in `@atelier/critic` and
 * `@atelier/pipeline`; these are about orchestration: where the run stops,
 * what it stops with, and what it does with the answer.
 */
const dir = mkdtempSync(join(tmpdir(), 'atelier-engine-'))
const charterPath = join(dir, 'charter.json')
const dbUrl = `file:${join(dir, 'db', 'atelier.db')}`

beforeAll(() => {
  writeFileSync(
    charterPath,
    JSON.stringify(charterFromBrief({ name: 'Test', brand: '#5b5bd6' }), null, 2),
  )
})
afterAll(() => rmSync(dir, { recursive: true, force: true }))

let seq = 0
function input(overrides: Record<string, unknown> = {}) {
  const id = `run-${++seq}`
  return {
    charterPath,
    brief: 'Button: primary, secondary',
    outDir: join(dir, id, 'system'),
    packageName: '@test/ui',
    artefactRoot: join(dir, id, 'artefacts'),
    skipRendered: true,
    maxRounds: 3,
    studioOrigin: 'http://localhost:3000',
    system: 'Test',
    // No previewOrigin: these tests are about where the run stops, and
    // building three sandboxed documents to not look at is work for no one.
    ...overrides,
  }
}

const engine = createEngine(dbUrl)
const start = async (overrides?: Record<string, unknown>) => {
  const run = await engine.getWorkflow('componentPass').createRun()
  const result = await run.start({ inputData: input(overrides) })
  return { run, result: result as never as RunResult }
}

type RunResult = {
  status: string
  suspended?: unknown
  suspendPayload?: Record<string, unknown>
  result?: {
    ok: boolean
    component?: string
    direction?: string
    rounds: number
    files: string[]
    outcome: string
  }
}

describe('the decision point', () => {
  test('stops and asks, with a payload the studio can actually parse', async () => {
    const { result } = await start()

    expect(result.status).toBe('suspended')
    const payload = ChooseDirectionSuspendSchema.parse(
      (result.suspendPayload as Record<string, unknown>)['choose-direction'],
    )

    expect(payload.component).toBe('button')
    expect(payload.directions.map((d) => d.id).sort()).toEqual([
      'expressive', 'grounded', 'quiet',
    ])
    expect(payload.recommendation.basis).toBe('deterministic')
    // The notes box is told what it can act on, rather than silently ignoring
    // half of what someone types.
    expect(payload.understoodNotes).toContain('rounder')
  }, 180_000)

  test('writes the direction that was accepted, not the recommended one', async () => {
    const { run, result } = await start()
    expect(result.status).toBe('suspended')
    expect(result.suspendPayload!['choose-direction']).toBeDefined()

    const resumed = (await run.resume({
      step: 'choose-direction',
      resumeData: { action: 'accept', directionId: 'expressive' },
    })) as never as RunResult

    expect(resumed.status).toBe('success')
    expect(resumed.result!.ok).toBe(true)
    expect(resumed.result!.direction).toBe('expressive')
    expect(resumed.result!.rounds).toBe(1)
    expect(resumed.result!.files).toContain('src/button/react.tsx')
  }, 180_000)

  test('a cold instance recovers the run by id and resumes it', async () => {
    // ADR-0005's whole claim. This instance shares nothing with the one that
    // started the run except the database file on disk.
    const { run, result } = await start()
    expect(result.status).toBe('suspended')
    const runId = run.runId

    const cold = createEngine(dbUrl)
    const recovered = await cold.getWorkflow('componentPass').createRun({ runId })
    const resumed = (await recovered.resume({
      step: 'choose-direction',
      resumeData: { action: 'accept', directionId: 'quiet' },
    })) as never as RunResult

    expect(resumed.status).toBe('success')
    expect(resumed.result!.direction).toBe('quiet')
  }, 180_000)
})

describe('the refine loop', () => {
  test('a revision the planner understands produces another round', async () => {
    const { run, result } = await start()
    expect(result.status).toBe('suspended')

    const second = (await run.resume({
      step: 'choose-direction',
      resumeData: { action: 'revise-all', directionId: 'quiet', notes: 'rounder and roomier' },
    })) as never as RunResult

    expect(second.status).toBe('suspended')
    const payload = ChooseDirectionSuspendSchema.parse(
      second.suspendPayload!['choose-direction'],
    )
    expect(payload.round).toBe(2)
    expect(payload.directions.length).toBeGreaterThan(0)
  }, 180_000)

  test('free text stalls instead of charging a round for nothing', async () => {
    // "More like Stripe" is not a word this planner acts on. Another round
    // would produce the same three options and bill for it.
    const { run, result } = await start()
    expect(result.status).toBe('suspended')

    const stalled = (await run.resume({
      step: 'choose-direction',
      resumeData: { action: 'revise-all', notes: 'make it feel more like Stripe' },
    })) as never as RunResult

    expect(stalled.status).toBe('suspended')
    const payload = RefineStalledSuspendSchema.parse(
      stalled.suspendPayload!['refine-stalled'],
    )
    expect(payload.attempts).toHaveLength(1)
    expect(payload.attempts[0]!.understood).toBe(false)
    expect(payload.attempts[0]!.outcome).toMatch(/does not act on|acts on/)
  }, 180_000)

  test('running out of scale stalls differently from running out of rounds', async () => {
    // The cap is not the only way a loop should stop. Here the rounds are
    // plentiful and the *ladder* runs out: every offered direction is already
    // as square as the charter's radius scale goes.
    const { run, result } = await start({ maxRounds: 10 })
    expect(result.status).toBe('suspended')

    let latest = result
    for (let i = 0; i < 5; i += 1) {
      latest = (await run.resume({
        step: 'choose-direction',
        resumeData: { action: 'revise-all', notes: 'squarer' },
      })) as never as RunResult
      if (latest.suspendPayload?.['refine-stalled']) break
    }

    const payload = RefineStalledSuspendSchema.parse(latest.suspendPayload!['refine-stalled'])
    // Round 10 was never reached, so this is the ladder talking, not the cap.
    expect(payload.round).toBeLessThan(payload.maxRounds)
    expect(payload.attempts.at(-1)!.understood).toBe(true)
    expect(payload.attempts.at(-1)!.outcome).toMatch(/radius/)
    expect(payload.attempts.at(-1)!.outcome).toMatch(/no further to go/)
  }, 180_000)

  test('the cap holds, and the stall is a question rather than an error', async () => {
    const { run, result } = await start({ maxRounds: 2 })
    expect(result.status).toBe('suspended')

    const second = (await run.resume({
      step: 'choose-direction',
      resumeData: { action: 'revise-all', notes: 'rounder' },
    })) as never as RunResult
    expect(second.status).toBe('suspended')
    expect(
      ChooseDirectionSuspendSchema.parse(second.suspendPayload!['choose-direction']).round,
    ).toBe(2)

    const third = (await run.resume({
      step: 'choose-direction',
      resumeData: { action: 'revise-all', notes: 'roomier' },
    })) as never as RunResult

    // Not an error. A suspension carrying what was tried.
    expect(third.status).toBe('suspended')
    const payload = RefineStalledSuspendSchema.parse(third.suspendPayload!['refine-stalled'])
    expect(payload.maxRounds).toBe(2)
    expect(payload.attempts.at(-1)!.outcome).toMatch(/the cap/)
  }, 180_000)

  test('a stalled run can still take the best attempt', async () => {
    const { run } = await start()
    const stalled = (await run.resume({
      step: 'choose-direction',
      resumeData: { action: 'revise-all', notes: 'something it cannot parse' },
    })) as never as RunResult
    expect(stalled.status).toBe('suspended')

    const done = (await run.resume({
      step: 'refine-stalled',
      resumeData: { action: 'accept-anyway', directionId: 'grounded' },
    })) as never as RunResult

    expect(done.status).toBe('success')
    expect(done.result!.ok).toBe(true)
    expect(done.result!.direction).toBe('grounded')
  }, 180_000)

  test('abandoning writes nothing and says why', async () => {
    const { run } = await start()
    const stalled = (await run.resume({
      step: 'choose-direction',
      resumeData: { action: 'revise-all', notes: 'unparseable' },
    })) as never as RunResult
    expect(stalled.status).toBe('suspended')

    const done = (await run.resume({
      step: 'refine-stalled',
      resumeData: { action: 'abandon' },
    })) as never as RunResult

    expect(done.result!.ok).toBe(false)
    expect(done.result!.files).toHaveLength(0)
    expect(done.result!.outcome).toMatch(/Abandoned/)
  }, 180_000)
})

describe('accept-with-notes', () => {
  test('takes the chosen one nudged, without another round of three', async () => {
    const { run, result } = await start()
    expect(result.status).toBe('suspended')

    const done = (await run.resume({
      step: 'choose-direction',
      resumeData: { action: 'accept-with-notes', directionId: 'quiet', notes: 'rounder' },
    })) as never as RunResult

    expect(done.status).toBe('success')
    expect(done.result!.direction).toBe('quiet')
    expect(done.result!.rounds).toBe(1)
  }, 180_000)
})

describe('when there is nothing to choose between', () => {
  test('never asks a question with no answers in it', async () => {
    const result = (await (
      await engine.getWorkflow('componentPass').createRun()
    ).start({
      inputData: input({ brief: 'a bespoke orbital tone selector' }),
    })) as never as RunResult

    expect(result.status).toBe('success')
    expect(result.result!.ok).toBe(false)
    expect(result.result!.outcome).toMatch(/No shipped primitive/)
  }, 180_000)
})
