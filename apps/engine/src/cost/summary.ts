/**
 * The arithmetic behind "where does the money go", in one place.
 *
 * The CLI and the studio both answer it, and two implementations of the same
 * division is two chances to tell a reader a different story about the same
 * rows. This exists so there is one.
 *
 * It deliberately computes shares rather than asserting them. The first
 * version of the Cost page carried a hand-written sentence calling the prompt
 * cache "the single biggest lever", written before anything had measured it.
 * It was wrong by a factor of about eight, and nothing in the page could have
 * noticed.
 */
import { ratesFor } from './pricing.js'
import type { StepTotal } from './ledger.js'

export type CostSummary = {
  calls: number
  failed: number
  unpriced: number
  unreconciled: number
  inputTokens: number
  cachedInputTokens: number
  cacheWriteTokens: number
  outputTokens: number
  costUsd: number
  /** Null when the rows span models with different rates, or none is priced. */
  split: {
    inputUsd: number
    outputUsd: number
    /** How many times the output rate exceeds the input rate. */
    outputMultiple: number
    /** Saved by reads, against what those tokens would have cost at full rate. */
    cacheSavedUsd: number
    /** The premium paid to write them. Positive is a cost, not a saving. */
    cacheWriteOverheadUsd: number
    /**
     * The most a perfect cache could still save, as a share of the bill:
     * every uncached input token served from cache instead.
     */
    remainingCacheHeadroomShare: number
  } | null
}

export function summarise(totals: StepTotal[]): CostSummary {
  const sum = (pick: (row: StepTotal) => number) => totals.reduce((a, row) => a + pick(row), 0)

  const base: Omit<CostSummary, 'split'> = {
    calls: sum((r) => r.calls),
    failed: sum((r) => r.failed),
    unpriced: sum((r) => r.unpriced),
    unreconciled: sum((r) => r.unreconciled),
    inputTokens: sum((r) => r.inputTokens),
    cachedInputTokens: sum((r) => r.cachedInputTokens),
    cacheWriteTokens: sum((r) => r.cacheWriteTokens),
    outputTokens: sum((r) => r.outputTokens),
    costUsd: sum((r) => r.costUsd),
  }

  // Only split when every row is on one rate card. Mixing $4 and $0.10 input
  // into one ratio produces a number that is true of nothing.
  const models = new Set(totals.map((row) => row.model))
  const rates = models.size === 1 ? ratesFor([...models][0]!) : undefined
  if (!rates || base.calls === 0) return { ...base, split: null }

  const per = (millions: number) => millions / 1_000_000
  const uncached = Math.max(0, base.inputTokens - base.cachedInputTokens - base.cacheWriteTokens)
  const inputUsd =
    uncached * per(rates.in) +
    base.cachedInputTokens * per(rates.cacheRead) +
    base.cacheWriteTokens * per(rates.cacheWrite)
  const outputUsd = base.outputTokens * per(rates.out)
  const bill = inputUsd + outputUsd

  return {
    ...base,
    split: {
      inputUsd,
      outputUsd,
      outputMultiple: rates.out / rates.in,
      cacheSavedUsd: base.cachedInputTokens * per(rates.in - rates.cacheRead),
      cacheWriteOverheadUsd: base.cacheWriteTokens * per(rates.cacheWrite - rates.in),
      remainingCacheHeadroomShare:
        bill > 0 ? (uncached * per(rates.in - rates.cacheRead)) / bill : 0,
    },
  }
}
