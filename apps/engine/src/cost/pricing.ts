/**
 * What a token costs, in one place.
 *
 * Rates are USD per million tokens, read from the Claude API reference on
 * 2026-12-03. `EFFECTIVE_FROM` is the date this table was last checked against
 * that source — not the date a price changed, which we cannot know.
 *
 * A rate card drifts. The defence is not discipline, it is that
 * `recordCall` writes the four rates it used onto the row it writes, so a
 * later edit here cannot retroactively rewrite what a past run cost. This
 * table is only ever the rate for the *next* call.
 *
 * An unknown model is `undefined`, never a guess and never zero. A zero would
 * read as "this was free"; the ledger stores a NULL cost and counts the row as
 * unpriced, which reads as "we do not know", because we do not.
 */

export type Rates = {
  /** Input tokens that were neither read from nor written to the cache. */
  in: number
  /** Output tokens, thinking included — thinking bills at the output rate. */
  out: number
  /** Input tokens served from the prompt cache. */
  cacheRead: number
  /** Input tokens written into the prompt cache, at the 5-minute TTL. */
  cacheWrite: number
}

/** The day this table was last checked against the published rates. */
export const EFFECTIVE_FROM = '2026-12-03'

export const PRICING: Record<string, Rates> = {
  'claude-opus-5-5': { in: 4.0, out: 20.0, cacheRead: 0.2, cacheWrite: 5.0 },
  'claude-sonnet-5-5': { in: 2.0, out: 10.0, cacheRead: 0.1, cacheWrite: 2.5 },
  'claude-haiku-5-5': { in: 0.1, out: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
}

/**
 * Known caveats, recorded rather than silently modelled.
 *
 * Each of these makes a real bill higher than this table computes. None of
 * them applies to how the judge is called today, which is why the table stays
 * this small — but a reader comparing our number to an invoice deserves to
 * know what we did not model.
 */
export const UNMODELLED = [
  'Claude Haiku 5.5 bills $0.50/$2.50 per MTok on prompts over 100K tokens; ' +
    'this table only has the under-100K rate.',
  'A 1-hour cache TTL writes at roughly twice the 5-minute rate; we only ' +
    'price the 5-minute write.',
  'Fast mode bills at 2x on Claude Opus 5.5. We never set it.',
  'Partner platforms (Bedrock, Vertex) price separately. We call the ' +
    'first-party API.',
]

/**
 * The rate card for a model string.
 *
 * Mastra addresses models as `provider/id`, so the prefix is stripped. A
 * provider other than Anthropic is not priced here, and saying so is the
 * point: the ledger will carry the tokens and no cost.
 */
export function ratesFor(model: string): Rates | undefined {
  const id = model.includes('/') ? model.slice(model.lastIndexOf('/') + 1) : model
  return PRICING[id]
}
