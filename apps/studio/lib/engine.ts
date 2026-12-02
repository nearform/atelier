/**
 * The studio's view of the engine.
 *
 * Every response is parsed before anything renders. The engine is a separate
 * service (ADR-0009) and could be a different version, so "it answered 200" is
 * not the same as "it answered something this page understands".
 */
import { DecisionSchema, type Decision } from '@atelier/contracts'

export type RunView = {
  runId: string
  status: string
  decision?: Decision
  awaiting?: string
  result?: {
    ok: boolean
    outcome: string
    /** The component pass. */
    component?: string
    direction?: string
    rounds?: number
    files?: string[]
    /** The system pass. */
    look?: string
    charterPath?: string
  }
  error?: string
}

const ENGINE = process.env.ATELIER_ENGINE_ORIGIN ?? 'http://127.0.0.1:4111'

function parse(raw: unknown): RunView {
  const body = raw as Record<string, unknown>
  const decision = body.decision ? DecisionSchema.safeParse(body.decision) : undefined
  return {
    runId: String(body.runId ?? ''),
    status: String(body.status ?? 'unknown'),
    decision: decision?.success ? decision.data : undefined,
    awaiting: body.awaiting ? String(body.awaiting) : undefined,
    result: body.result as RunView['result'],
    error: body.error ? String(body.error) : undefined,
  }
}

async function call(path: string, init?: RequestInit): Promise<RunView> {
  const response = await fetch(`${ENGINE}${path}`, {
    ...init,
    headers: { 'content-type': 'application/json', ...(init?.headers ?? {}) },
    cache: 'no-store',
  })
  const body = (await response.json()) as Record<string, unknown>
  if (!response.ok) {
    throw new Error(typeof body.error === 'string' ? body.error : `Engine said ${response.status}.`)
  }
  return parse(body)
}

/** Which pass. In the path, so reading a run never has to guess. */
export type Pass = 'component' | 'system'

export const startRun = (pass: Pass, input: Record<string, unknown>): Promise<RunView> =>
  call(`/runs/${pass}`, { method: 'POST', body: JSON.stringify(input) })

export const readRun = (pass: Pass, runId: string): Promise<RunView> =>
  call(`/runs/${pass}/${runId}`)

export const resumeRun = (
  pass: Pass,
  runId: string,
  step: string,
  resumeData: Record<string, unknown>,
): Promise<RunView> =>
  call(`/runs/${pass}/${runId}/resume`, {
    method: 'POST',
    body: JSON.stringify({ step, resumeData }),
  })
