/**
 * One ledger per process, and the adapter that feeds it.
 *
 * The handle is shared because SQLite is a file: two writers in one process
 * is a lock contention bug waiting for a slow day. It is opened lazily, so a
 * process that never judges never creates the tables, and a test that never
 * asks for a recorder never touches the real database.
 */
import type { CallRecorder } from '../mastra/agents/critic.js'
import { openLedger, type Ledger } from './ledger.js'
import { readUsage } from './usage.js'

let shared: Promise<Ledger> | undefined

export function sharedLedger(url?: string): Promise<Ledger> {
  shared ??= openLedger(url)
  return shared
}

/** Only for tests: drop the memoised handle so the next call reopens. */
export function resetSharedLedger(): void {
  shared = undefined
}

export type CallContext = {
  /** The pass this call belongs to, when the caller knows it. */
  runId?: string
  /** `componentPass`, `systemPass`, `measure-judge`, … */
  workflow?: string
  /** The kind of call. One name per kind, because `totals()` groups on it. */
  step: string
}

/**
 * A recorder bound to one context.
 *
 * Reading usage off the result happens here rather than in the adapter, so
 * the knowledge of where a provider puts its token counts stays in
 * `cost/usage.ts` and nowhere else.
 */
export function recorderFor(context: CallContext, url?: string): CallRecorder {
  return async (attempt) => {
    const ledger = await sharedLedger(url)
    await ledger.record({
      runId: context.runId,
      workflow: context.workflow,
      step: context.step,
      subject: attempt.subject,
      model: attempt.model,
      ok: attempt.ok,
      error: attempt.error,
      ms: attempt.ms,
      usage: attempt.result === undefined ? undefined : readUsage(attempt.result),
    })
  }
}
