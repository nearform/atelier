import { afterAll, describe, expect, test } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { charterFromBrief } from '@atelier/charter'
import { ChooseDirectionSuspendSchema } from '@atelier/contracts'
import { createEngine } from '../src/mastra/index.js'
import { startEngineServer } from '../src/server.js'

const dir = mkdtempSync(join(tmpdir(), 'atelier-http-'))
const charterPath = join(dir, 'charter.json')
writeFileSync(
  charterPath,
  JSON.stringify(charterFromBrief({ name: 'Test', brand: '#5b5bd6' }), null, 2),
)

const engine = createEngine(`file:${join(dir, 'db', 'atelier.db')}`)
const server = await startEngineServer({ mastra: engine, studioOrigin: 'http://localhost:3000' })

afterAll(async () => {
  await server.close()
  rmSync(dir, { recursive: true, force: true })
})

const post = (path: string, body: unknown) =>
  fetch(`${server.origin}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })

let runCount = 0
const passInput = () => {
  const id = `http-${++runCount}`
  return {
    charterPath,
    brief: 'Button: primary, secondary',
    outDir: join(dir, id, 'system'),
    packageName: '@test/ui',
    artefactRoot: join(dir, id, 'artefacts'),
    skipRendered: true,
  }
}

describe('the engine API', () => {
  test('starts a run and answers with a decision the studio can parse', async () => {
    const response = await post('/runs/component', passInput())
    expect(response.status).toBe(200)
    // One origin, not `*`.
    expect(response.headers.get('access-control-allow-origin')).toBe('http://localhost:3000')

    const run = (await response.json()) as { runId: string; status: string; decision: unknown }
    expect(run.status).toBe('suspended')
    const decision = ChooseDirectionSuspendSchema.parse(run.decision)
    expect(decision.directions.length).toBeGreaterThan(0)
  }, 180_000)

  test('reads a suspended run back from storage, decision and all', async () => {
    const started = (await (await post('/runs/component', passInput())).json()) as { runId: string }

    // Nothing in memory is consulted: this is the snapshot.
    const read = (await (await fetch(`${server.origin}/runs/component/${started.runId}`)).json()) as {
      status: string
      decision: unknown
      awaiting: string
    }
    expect(read.status).toBe('suspended')
    expect(ChooseDirectionSuspendSchema.parse(read.decision).component).toBe('button')

    // A live result keys the payload by step id; a stored run keeps it on the
    // step. The studio should not be able to tell which one it is looking at.
    expect(read.awaiting).toBe('choose-direction')
  }, 180_000)

  test('resumes, and reports what was written', async () => {
    const started = (await (await post('/runs/component', passInput())).json()) as { runId: string }
    const resumed = (await (
      await post(`/runs/component/${started.runId}/resume`, {
        step: 'choose-direction',
        resumeData: { action: 'accept', directionId: 'expressive' },
      })
    ).json()) as { status: string; result: { ok: boolean; direction: string } }

    expect(resumed.status).toBe('success')
    expect(resumed.result.ok).toBe(true)
    expect(resumed.result.direction).toBe('expressive')
  }, 180_000)

  test('refuses a payload that is not a pass input', async () => {
    const response = await post('/runs/component', { brief: 'Button' })
    expect(response.status).toBe(400)
  })

  test('refuses a resume aimed at a step that does not suspend', async () => {
    // The studio cannot invent a decision point.
    const started = (await (await post('/runs/component', passInput())).json()) as { runId: string }
    const response = await post(`/runs/component/${started.runId}/resume`, {
      step: 'write',
      resumeData: { action: 'accept' },
    })
    expect(response.status).toBe(400)
  }, 180_000)

  test('404s an unknown run rather than inventing one', async () => {
    expect((await fetch(`${server.origin}/runs/component/not-a-run`)).status).toBe(404)
  })

  test('404s a pass it does not have, before parsing anything', async () => {
    expect((await post('/runs/telepathy', {})).status).toBe(404)
  })

  test('drives the system pass over the same three endpoints', async () => {
    const started = (await (
      await post('/runs/system', {
        name: 'Northwind',
        brand: '#5b5bd6',
        artefactRoot: join(dir, 'sys', 'artefacts'),
        charterOut: join(dir, 'sys', 'charter.json'),
      })
    ).json()) as { runId: string; status: string; awaiting: string }

    expect(started.status).toBe('suspended')
    // The step is the decision's kind here too, so the studio needs no map.
    expect(started.awaiting).toBe('choose-look')

    const locked = (await (
      await post(`/runs/system/${started.runId}/resume`, {
        step: 'choose-look',
        resumeData: { action: 'accept', lookId: 'canvas' },
      })
    ).json()) as { status: string; result: { ok: boolean; look: string } }

    expect(locked.status).toBe('success')
    expect(locked.result.look).toBe('canvas')
  }, 180_000)
})
