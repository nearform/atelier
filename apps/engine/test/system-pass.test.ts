import { afterAll, describe, expect, test } from 'vitest'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseCharter } from '@atelier/charter'
import { ChooseLookSuspendSchema } from '@atelier/contracts'
import { createEngine } from '../src/mastra/index.js'

const dir = mkdtempSync(join(tmpdir(), 'atelier-system-wf-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

const engine = createEngine(`file:${join(dir, 'db', 'atelier.db')}`)

type RunResult = {
  status: string
  suspendPayload?: Record<string, unknown>
  result?: { ok: boolean; look?: string; charterPath?: string; outcome: string }
}

let seq = 0
async function start(overrides: Record<string, unknown> = {}) {
  const id = `sys-${++seq}`
  const run = await engine.getWorkflow('systemPass').createRun()
  const result = (await run.start({
    inputData: {
      name: 'Northwind',
      brand: '#5b5bd6',
      artefactRoot: join(dir, id, 'artefacts'),
      charterOut: join(dir, id, 'charter.json'),
      studioOrigin: 'http://localhost:3000',
      ...overrides,
    },
  })) as never as RunResult
  return { run, result }
}

describe('the system pass', () => {
  test('stops and offers three looks, saying which families they differ in', async () => {
    const { result } = await start()
    expect(result.status).toBe('suspended')

    const payload = ChooseLookSuspendSchema.parse(result.suspendPayload!['choose-look'])
    expect(payload.looks.map((l) => l.id)).toEqual(['instrument', 'canvas', 'editorial'])
    // The check behind "three variations of one idea is a failed system pass".
    expect(payload.families.length).toBeGreaterThanOrEqual(4)
    expect(payload.note).toBeUndefined()
    expect(payload.recommendation.basis).toBe('deterministic')
  }, 180_000)

  test('locks the look that was chosen, not the one listed first', async () => {
    const { run, result } = await start()
    expect(result.status).toBe('suspended')

    const resumed = (await run.resume({
      step: 'choose-look',
      resumeData: { action: 'accept', lookId: 'editorial' },
    })) as never as RunResult

    expect(resumed.status).toBe('success')
    expect(resumed.result!.ok).toBe(true)
    expect(resumed.result!.look).toBe('editorial')

    const written = parseCharter(
      JSON.parse(readFileSync(resumed.result!.charterPath!, 'utf8')),
    )
    // The editorial look's own decisions, not the balanced one's.
    expect(written.space.base).toBe(5)
    expect(written.typography.scale.ratio).toBeCloseTo(1.333)
  }, 180_000)

  test('the locked charter is one a component pass can actually use', async () => {
    const { run } = await start()
    const resumed = (await run.resume({
      step: 'choose-look',
      resumeData: { action: 'accept', lookId: 'instrument' },
    })) as never as RunResult

    const path = resumed.result!.charterPath!
    expect(existsSync(path)).toBe(true)

    const componentRun = await engine.getWorkflow('componentPass').createRun()
    const component = (await componentRun.start({
      inputData: {
        charterPath: path,
        brief: 'Button: primary',
        outDir: join(dir, 'system-out'),
        packageName: '@test/ui',
        artefactRoot: join(dir, 'component-artefacts'),
        skipRendered: true,
        maxRounds: 3,
        studioOrigin: 'http://localhost:3000',
        system: 'Northwind',
      },
    })) as never as { status: string }

    // It suspends at its own decision point, which is the whole handshake
    // between the two passes working.
    expect(component.status).toBe('suspended')
  }, 180_000)

  test('regenerate says why it changed nothing instead of burning a round', async () => {
    // Seeded archetypes are deterministic. A button that silently re-renders
    // the same three specimens is a dead end dressed as a choice.
    const { run, result } = await start()
    expect(result.status).toBe('suspended')

    const again = (await run.resume({
      step: 'choose-look',
      resumeData: { action: 'regenerate' },
    })) as never as RunResult

    expect(again.status).toBe('suspended')
    const payload = ChooseLookSuspendSchema.parse(again.suspendPayload!['choose-look'])
    expect(payload.note).toMatch(/same three looks/)
    expect(payload.note).toMatch(/charterAgent/)

    // And it is still possible to accept from there.
    const done = (await run.resume({
      step: 'choose-look',
      resumeData: { action: 'accept', lookId: 'canvas' },
    })) as never as RunResult
    expect(done.result!.ok).toBe(true)
  }, 180_000)

  test('refuses to lock a look that was never offered', async () => {
    const { run } = await start()
    const done = (await run.resume({
      step: 'choose-look',
      resumeData: { action: 'accept', lookId: 'baroque' },
    })) as never as RunResult

    expect(done.result!.ok).toBe(false)
    expect(done.result!.outcome).toMatch(/not one of the looks/)
  }, 180_000)
})
