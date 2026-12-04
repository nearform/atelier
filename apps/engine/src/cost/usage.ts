/**
 * Turning whatever the provider returned into tokens we can bill.
 *
 * The shape here was not read from a type. It was read from a live call on
 * 2026-12-03 and is recorded in `docs/adr/0029`:
 *
 *     usage.raw.inputTokens  = { total, noCache, cacheRead, cacheWrite }
 *     usage.raw.outputTokens = { total, text, reasoning }
 *     usage.{inputTokens, outputTokens, cachedInputTokens, ...}
 *
 * The decomposed form is preferred because the flat one is ambiguous in the
 * exact case that costs money: nothing in `inputTokens` says whether it
 * *includes* the cached tokens. Bill from a wrong reading of that and every
 * cached call is wrong by the size of the cache — in the right direction to
 * look like a saving.
 *
 * So we take the parts when they are there, and we check that they add up.
 * `reconciled: false` is not an error and does not stop a run; it is recorded
 * on the row, counted by the reader, and means *this figure is a guess*.
 */

export type CallUsage = {
  /** Every input token the call was billed for, however it was served. */
  inputTokens: number
  /** Input tokens at the full rate. */
  uncachedInputTokens: number
  /** Input tokens served from the cache, at roughly a twentieth of the rate. */
  cachedInputTokens: number
  /** Input tokens written into the cache, at roughly 1.25x the rate. */
  cacheWriteTokens: number
  /** Output tokens, thinking included. */
  outputTokens: number
  /** The thinking subset of the output, for seeing where output goes. */
  reasoningTokens: number
  /**
   * Did the three input parts sum to the stated total?
   *
   * False means the parts were inferred rather than read, so the split
   * between full-rate and cache-rate tokens — and therefore the cost — is an
   * assumption.
   */
  reconciled: boolean
}

const int = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0

/**
 * Read usage off a Mastra generate result.
 *
 * Returns undefined when there is no usage at all — a call that failed before
 * the provider answered. The caller still records the attempt; it just has no
 * tokens to put on it.
 */
export function readUsage(result: unknown): CallUsage | undefined {
  const usage = (result as { usage?: Record<string, unknown> } | null)?.usage
  if (!usage || typeof usage !== 'object') return undefined

  const raw = (usage as { raw?: { inputTokens?: Record<string, unknown> } }).raw
  const parts = raw?.inputTokens

  const outputTokens = int(usage.outputTokens)
  const reasoningTokens = int(usage.reasoningTokens)

  if (parts && typeof parts === 'object') {
    const total = int(parts.total)
    const noCache = int(parts.noCache)
    const cacheRead = int(parts.cacheRead)
    const cacheWrite = int(parts.cacheWrite)
    return {
      inputTokens: total,
      uncachedInputTokens: noCache,
      cachedInputTokens: cacheRead,
      cacheWriteTokens: cacheWrite,
      outputTokens,
      reasoningTokens,
      reconciled: noCache + cacheRead + cacheWrite === total,
    }
  }

  // No decomposition. Assume the flat total includes cache traffic and
  // subtract it out — the common reading, and the one that does not silently
  // bill cached tokens at the full rate. Flagged as unreconciled either way.
  const total = int(usage.inputTokens)
  const cacheRead = int(usage.cachedInputTokens)
  const cacheWrite = int(usage.cacheCreationInputTokens)
  return {
    inputTokens: total,
    uncachedInputTokens: Math.max(0, total - cacheRead - cacheWrite),
    cachedInputTokens: cacheRead,
    cacheWriteTokens: cacheWrite,
    outputTokens,
    reasoningTokens,
    reconciled: false,
  }
}

export type Cost = {
  inputUsd: number
  outputUsd: number
  totalUsd: number
}

/** What those tokens cost at those rates. Pure arithmetic, no table lookup. */
export function costOf(
  usage: CallUsage,
  rates: { in: number; out: number; cacheRead: number; cacheWrite: number },
): Cost {
  const perToken = (millions: number) => millions / 1_000_000
  const inputUsd =
    usage.uncachedInputTokens * perToken(rates.in) +
    usage.cachedInputTokens * perToken(rates.cacheRead) +
    usage.cacheWriteTokens * perToken(rates.cacheWrite)
  const outputUsd = usage.outputTokens * perToken(rates.out)
  return { inputUsd, outputUsd, totalUsd: inputUsd + outputUsd }
}
