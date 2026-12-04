/**
 * Two tables, in the database the engine already has.
 *
 * `model_call` is one row per attempt on a provider — including the attempts
 * that failed, which is the point: a run that burned four minutes on three
 * timeouts cost latency and possibly tokens, and a ledger that only records
 * successes reports that run as free.
 *
 * `model_pricing` is the rate card as it stood each time the engine started.
 * It exists so a figure can be explained later. The rates are *also* written
 * onto every `model_call` row, which is the part that matters: editing
 * `pricing.ts` changes what the next call costs and can never change what a
 * past one did. The compliance project learned this the other way round — its
 * spec warns that a stale rate table makes the trace "quietly become fiction".
 * Denormalising four floats per row is the cheapest possible immunity.
 *
 * Cost is NULL for a model with no rate card. Not zero. A zero sums into a
 * total and reads as free; a NULL forces the reader to say how many rows it
 * could not price, which `totals()` does.
 */
import { createClient, type Client } from '@libsql/client'
import { EFFECTIVE_FROM, PRICING, ratesFor } from './pricing.js'
import { costOf, type CallUsage } from './usage.js'

export type LedgerEntry = {
  /** Which pass this belonged to, when there is one. */
  runId?: string
  /** `componentPass`, `systemPass`, `measure-judge`, … */
  workflow?: string
  /** The step within it. One name per kind of call, so `totals()` groups. */
  step: string
  /** What was being worked on — a component name, usually. */
  subject?: string
  model: string
  ok: boolean
  error?: string
  ms: number
  usage?: CallUsage
}

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS model_call (
     id                    INTEGER PRIMARY KEY AUTOINCREMENT,
     at                    TEXT    NOT NULL,
     run_id                TEXT,
     workflow              TEXT,
     step                  TEXT    NOT NULL,
     subject               TEXT,
     model                 TEXT    NOT NULL,
     ok                    INTEGER NOT NULL,
     error                 TEXT,
     ms                    INTEGER NOT NULL,
     input_tokens          INTEGER NOT NULL DEFAULT 0,
     uncached_input_tokens INTEGER NOT NULL DEFAULT 0,
     cached_input_tokens   INTEGER NOT NULL DEFAULT 0,
     cache_write_tokens    INTEGER NOT NULL DEFAULT 0,
     output_tokens         INTEGER NOT NULL DEFAULT 0,
     reasoning_tokens      INTEGER NOT NULL DEFAULT 0,
     reconciled            INTEGER NOT NULL DEFAULT 0,
     rate_in               REAL,
     rate_out              REAL,
     rate_cache_read       REAL,
     rate_cache_write      REAL,
     cost_usd              REAL
   )`,
  `CREATE INDEX IF NOT EXISTS model_call_at ON model_call (at)`,
  `CREATE INDEX IF NOT EXISTS model_call_run ON model_call (run_id)`,
  `CREATE TABLE IF NOT EXISTS model_pricing (
     model            TEXT NOT NULL,
     effective_from   TEXT NOT NULL,
     rate_in          REAL NOT NULL,
     rate_out         REAL NOT NULL,
     rate_cache_read  REAL NOT NULL,
     rate_cache_write REAL NOT NULL,
     PRIMARY KEY (model, effective_from)
   )`,
]

export type Ledger = {
  record(entry: LedgerEntry): Promise<void>
  totals(): Promise<StepTotal[]>
  runs(limit?: number): Promise<RunTotal[]>
  recent(limit?: number): Promise<CallRow[]>
  close(): void
}

export type StepTotal = {
  workflow: string | null
  step: string
  model: string
  calls: number
  failed: number
  unpriced: number
  unreconciled: number
  inputTokens: number
  cachedInputTokens: number
  cacheWriteTokens: number
  outputTokens: number
  costUsd: number
  ms: number
}

export type RunTotal = {
  runId: string | null
  workflow: string | null
  at: string
  calls: number
  costUsd: number
  unpriced: number
}

export type CallRow = {
  at: string
  workflow: string | null
  step: string
  subject: string | null
  model: string
  ok: boolean
  ms: number
  inputTokens: number
  cachedInputTokens: number
  cacheWriteTokens: number
  outputTokens: number
  costUsd: number | null
  reconciled: boolean
}

const num = (value: unknown): number => (typeof value === 'number' ? value : Number(value ?? 0))

/**
 * Open the ledger, creating the tables if they are not there.
 *
 * The URL defaults to the same database the workflows use, so cost lives
 * beside the runs it belongs to and a single file is the whole record.
 */
export async function openLedger(
  url: string = process.env.ATELIER_DB_URL ?? 'file:./.atelier/atelier.db',
): Promise<Ledger> {
  const client: Client = createClient({ url })
  for (const statement of SCHEMA) await client.execute(statement)

  // Record the rate card as it stands now. Primary key is (model, date), so
  // starting the engine twice in a day writes once, and a changed rate on a
  // later day appears as a new row rather than overwriting the old one.
  for (const [model, rates] of Object.entries(PRICING)) {
    await client.execute({
      sql: `INSERT OR REPLACE INTO model_pricing
              (model, effective_from, rate_in, rate_out, rate_cache_read, rate_cache_write)
            VALUES (?, ?, ?, ?, ?, ?)`,
      args: [model, EFFECTIVE_FROM, rates.in, rates.out, rates.cacheRead, rates.cacheWrite],
    })
  }

  return {
    async record(entry) {
      const rates = ratesFor(entry.model)
      const usage = entry.usage
      const cost = usage && rates ? costOf(usage, rates) : undefined

      await client.execute({
        sql: `INSERT INTO model_call
                (at, run_id, workflow, step, subject, model, ok, error, ms,
                 input_tokens, uncached_input_tokens, cached_input_tokens,
                 cache_write_tokens, output_tokens, reasoning_tokens, reconciled,
                 rate_in, rate_out, rate_cache_read, rate_cache_write, cost_usd)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          new Date().toISOString(),
          entry.runId ?? null,
          entry.workflow ?? null,
          entry.step,
          entry.subject ?? null,
          entry.model,
          entry.ok ? 1 : 0,
          entry.error ?? null,
          Math.round(entry.ms),
          usage?.inputTokens ?? 0,
          usage?.uncachedInputTokens ?? 0,
          usage?.cachedInputTokens ?? 0,
          usage?.cacheWriteTokens ?? 0,
          usage?.outputTokens ?? 0,
          usage?.reasoningTokens ?? 0,
          usage?.reconciled ? 1 : 0,
          rates?.in ?? null,
          rates?.out ?? null,
          rates?.cacheRead ?? null,
          rates?.cacheWrite ?? null,
          cost?.totalUsd ?? null,
        ],
      })
    },

    async totals() {
      const result = await client.execute(
        `SELECT workflow, step, model,
                COUNT(*)                                   AS calls,
                SUM(CASE WHEN ok = 0 THEN 1 ELSE 0 END)    AS failed,
                SUM(CASE WHEN cost_usd IS NULL AND ok = 1 THEN 1 ELSE 0 END) AS unpriced,
                SUM(CASE WHEN reconciled = 0 AND input_tokens > 0 THEN 1 ELSE 0 END) AS unreconciled,
                SUM(input_tokens)        AS input_tokens,
                SUM(cached_input_tokens) AS cached_input_tokens,
                SUM(cache_write_tokens)  AS cache_write_tokens,
                SUM(output_tokens)       AS output_tokens,
                COALESCE(SUM(cost_usd), 0) AS cost_usd,
                SUM(ms)                  AS ms
           FROM model_call
          GROUP BY workflow, step, model
          ORDER BY cost_usd DESC`,
      )
      return result.rows.map((row) => ({
        workflow: (row.workflow as string | null) ?? null,
        step: String(row.step),
        model: String(row.model),
        calls: num(row.calls),
        failed: num(row.failed),
        unpriced: num(row.unpriced),
        unreconciled: num(row.unreconciled),
        inputTokens: num(row.input_tokens),
        cachedInputTokens: num(row.cached_input_tokens),
        cacheWriteTokens: num(row.cache_write_tokens),
        outputTokens: num(row.output_tokens),
        costUsd: num(row.cost_usd),
        ms: num(row.ms),
      }))
    },

    async runs(limit = 20) {
      const result = await client.execute({
        sql: `SELECT run_id, workflow, MIN(at) AS at, COUNT(*) AS calls,
                     COALESCE(SUM(cost_usd), 0) AS cost_usd,
                     SUM(CASE WHEN cost_usd IS NULL AND ok = 1 THEN 1 ELSE 0 END) AS unpriced
                FROM model_call
               GROUP BY run_id, workflow
               ORDER BY at DESC
               LIMIT ?`,
        args: [limit],
      })
      return result.rows.map((row) => ({
        runId: (row.run_id as string | null) ?? null,
        workflow: (row.workflow as string | null) ?? null,
        at: String(row.at),
        calls: num(row.calls),
        costUsd: num(row.cost_usd),
        unpriced: num(row.unpriced),
      }))
    },

    async recent(limit = 50) {
      const result = await client.execute({
        sql: `SELECT at, workflow, step, subject, model, ok, ms,
                     input_tokens, cached_input_tokens, cache_write_tokens, output_tokens,
                     cost_usd, reconciled
                FROM model_call
               ORDER BY id DESC
               LIMIT ?`,
        args: [limit],
      })
      return result.rows.map((row) => ({
        at: String(row.at),
        workflow: (row.workflow as string | null) ?? null,
        step: String(row.step),
        subject: (row.subject as string | null) ?? null,
        model: String(row.model),
        ok: num(row.ok) === 1,
        ms: num(row.ms),
        inputTokens: num(row.input_tokens),
        cachedInputTokens: num(row.cached_input_tokens),
        cacheWriteTokens: num(row.cache_write_tokens),
        outputTokens: num(row.output_tokens),
        costUsd: row.cost_usd === null ? null : num(row.cost_usd),
        reconciled: num(row.reconciled) === 1,
      }))
    },

    close() {
      client.close()
    },
  }
}
