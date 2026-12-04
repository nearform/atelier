/**
 * Open question 4, answerable: **how much does a pass cost?**
 *
 *   pnpm --filter @atelier/engine cost
 *
 * A ledger nothing reads is a ledger nobody can trust — the rows could be
 * wrong in any way at all and the product would look identical. So this is
 * not a convenience on top of the tables; it is the thing that makes them
 * mean something, and it is deliberately blunt about what it does not know:
 * unpriced calls and unreconciled token splits are counted, not hidden in a
 * total.
 */
import '../src/env.js'
import { UNMODELLED } from '../src/cost/pricing.js'
import { summarise } from '../src/cost/summary.js'
import { sharedLedger } from '../src/cost/recorder.js'

const usd = (n: number) => (n < 0.01 ? `$${n.toFixed(4)}` : `$${n.toFixed(2)}`)
const tok = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n))
const pad = (s: string, n: number) => s.padEnd(n)
const num = (s: string, n: number) => s.padStart(n)

const ledger = await sharedLedger()
const [totals, runs, recent] = await Promise.all([ledger.totals(), ledger.runs(10), ledger.recent(10)])

if (!totals.length) {
  console.log(
    '\nNo model calls recorded yet.\n\n' +
      'The ledger is created on the first judged pass. Run one with a key in\n' +
      'apps/engine/.env — `pnpm --filter @atelier/engine judge` is the cheapest.\n',
  )
  ledger.close()
  process.exit(0)
}

const summary = summarise(totals)
const { calls, failed, unpriced, unreconciled, costUsd: spent, split } = summary

console.log(`\n  ${calls} call(s), ${usd(spent)}${unpriced ? '+' : ''} recorded.`)
if (failed) console.log(`  ${failed} failed — billed or not, they cost time and are in the rows below.`)
if (unpriced) console.log(`  ${unpriced} call(s) had no rate card, so ${usd(spent)} is a FLOOR, not a total.`)
if (unreconciled) console.log(`  ${unreconciled} call(s) had a token split that did not add up; their cost is an estimate.`)

console.log(`\n  BY STEP`)
console.log(
  `  ${pad('workflow', 16)}${pad('step', 18)}${pad('model', 22)}` +
    `${num('calls', 6)}${num('in', 9)}${num('cached', 8)}${num('wrote', 7)}${num('out', 8)}${num('cost', 10)}`,
)
for (const row of totals) {
  console.log(
    `  ${pad(row.workflow ?? '—', 16)}${pad(row.step, 18)}${pad(row.model, 22)}` +
      `${num(String(row.calls), 6)}${num(tok(row.inputTokens), 9)}` +
      `${num(tok(row.cachedInputTokens), 8)}${num(tok(row.cacheWriteTokens), 7)}${num(tok(row.outputTokens), 8)}` +
      `${num(usd(row.costUsd), 10)}`,
  )
}

console.log(`\n  BY RUN`)
for (const row of runs) {
  console.log(
    `  ${pad(row.at.slice(0, 19).replace('T', ' '), 21)}` +
      `${pad(row.workflow ?? '—', 16)}${pad((row.runId ?? '—').slice(0, 12), 14)}` +
      `${num(String(row.calls), 6)}${num(usd(row.costUsd), 10)}` +
      (row.unpriced ? `  (${row.unpriced} unpriced)` : ''),
  )
}

console.log(`\n  LAST ${recent.length} CALL(S)`)
for (const row of recent) {
  console.log(
    `  ${pad(row.at.slice(11, 19), 10)}${pad(row.step, 18)}${pad(row.subject ?? '—', 14)}` +
      `${num(`${(row.ms / 1000).toFixed(1)}s`, 7)}` +
      `${num(tok(row.inputTokens), 8)}${num(tok(row.outputTokens), 7)}` +
      `${num(row.costUsd === null ? 'unpriced' : usd(row.costUsd), 10)}` +
      (row.ok ? '' : '  FAILED') +
      (row.inputTokens > 0 && !row.reconciled ? '  ~estimated' : ''),
  )
}

// Where the money actually is. The shares are computed, never asserted: the
// first version of this script carried a hand-written line calling the cache
// the biggest lever, and it was wrong by about eight times.
if (split) {
  const share = (part: number) => `${((part / (split.inputUsd + split.outputUsd)) * 100).toFixed(0)}%`
  console.log(
    `\n  SPLIT   input ${usd(split.inputUsd)} (${share(split.inputUsd)}) · ` +
      `output ${usd(split.outputUsd)} (${share(split.outputUsd)})`,
  )
  console.log(
    `  Output bills at ${split.outputMultiple.toFixed(0)}x input and thinking counts as output,\n` +
      `  so how much the judge reasons matters more than how much it is shown.`,
  )

  console.log(
    `\n  CACHE   ${tok(summary.cachedInputTokens)} read · ${tok(summary.cacheWriteTokens)} written ` +
      `· of ${tok(summary.inputTokens)} input tokens`,
  )
  if (summary.cachedInputTokens === 0 && summary.cacheWriteTokens === 0 && calls > 1) {
    console.log(
      `  Zero across ${calls} calls. The rubric is byte-identical on every call, so\n` +
        `  either nothing marks it cacheable or something upstream of it varies —\n` +
        `  a timestamp or a run id in the prefix invalidates silently.`,
    )
  } else {
    const net = split.cacheSavedUsd - split.cacheWriteOverheadUsd
    console.log(
      `  Reads saved ${usd(split.cacheSavedUsd)}; the writes that made them possible\n` +
        `  cost ${usd(split.cacheWriteOverheadUsd)} extra. Net ${usd(net)} over ${calls} call(s), ` +
        `${((net / (split.inputUsd + split.outputUsd + net)) * 100).toFixed(1)}% of what\n` +
        `  the same calls would have cost uncached.`,
    )
    console.log(
      `  Headroom: caching every remaining input token would save a further\n` +
        `  ${(split.remainingCacheHeadroomShare * 100).toFixed(1)}% — the ceiling on this lever.`,
    )
  }
}

console.log(`\n  NOT MODELLED`)
for (const caveat of UNMODELLED) console.log(`  · ${caveat}`)
console.log()

ledger.close()
