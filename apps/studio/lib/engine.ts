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
    component?: string
    direction?: string
    rounds: number
    files: string[]
    outcome: string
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

export const startRun = (input: Record<string, unknown>): Promise<RunView> =>
  call('/runs', { method: 'POST', body: JSON.stringify(input) })

export const readRun = (runId: string): Promise<RunView> => call(`/runs/${runId}`)

export const resumeRun = (
  runId: string,
  step: string,
  resumeData: Record<string, unknown>,
): Promise<RunView> =>
  call(`/runs/${runId}/resume`, {
    method: 'POST',
    body: JSON.stringify({ step, resumeData }),
  })
