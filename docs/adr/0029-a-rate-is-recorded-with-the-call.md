# ADR-0029 — A rate is recorded with the call, not looked up later

**Status:** Accepted · 2026-12-03 · answers open question 4 in
[docs/08](../08-roadmap.md)

## Context

Until today this project could not say what it cost to run. The roadmap has
carried the question since M0 — *"How much does a pass cost? A dozen model
calls, several on the most capable class"* — and the honest answer was that
nobody knew, because nothing recorded it.

A sibling project solved this and left a warning in its spec worth quoting:
keep the rate table current **"or the cost figures in the trace quietly become
fiction."** That is a real failure and discipline is a poor defence against
it. Rates change; a table edited in March silently rewrites what January cost,
and the rewrite is invisible because both the before and the after look like
a number.

There is a second trap, specific to how providers report usage. A call's
`inputTokens` may or may not include the tokens served from cache. Nothing in
the field says which. Read it the wrong way and every cached call is wrong by
the size of the cache — in the flattering direction, so caching appears not to
help and the error is never investigated.

## Decision

**Two tables in the database the engine already has, and the rate travels on
the row.**

`model_call` is one row per attempt on a provider. Alongside the tokens it
carries `rate_in`, `rate_out`, `rate_cache_read`, `rate_cache_write` — the
four numbers actually used to compute that row's cost. `pricing.ts` is
therefore only ever the rate for the *next* call. Editing it cannot reach
backwards. Four floats per row is the cheapest possible immunity to the
fiction the sibling project warned about.

`model_pricing` records the rate card as it stood, keyed by model and date, so
a changed rate shows up as a new row rather than an overwrite.

Three consequences follow from taking the ledger seriously rather than
decoratively:

**A model with no rate card costs NULL, not zero.** A zero sums into a total
and reads as *free*. A NULL forces every reader to say how many rows it could
not price, which both the CLI and the studio do — and the headline figure
becomes `$0.11+`, a floor, rather than a total that is quietly wrong.

**A failed call is recorded.** A run that spent four minutes on three timeouts
cost time and possibly tokens. A ledger that only saw successes would report
it as free, which is the opposite of what anyone looking at it needs to know.

**The token split is checked, not assumed.** The provider's decomposed form
(`usage.raw.inputTokens.{total,noCache,cacheRead,cacheWrite}`) is preferred
because it is unambiguous, and the parts are asserted to sum to the whole.
When they do not — or when only the flat fields are present — the row is
written with `reconciled = 0` and every reader prints *estimated*. The
arithmetic is covered by a test that asserts a cached call is at least ten
times cheaper than an uncached one of the same size, which is the shape the
double-counting bug would break.

The shape of a provider's usage object was not taken from a type. It was read
off a live call on 2026-12-03 and is recorded in `cost/usage.ts`.

## Consequences

The claim is now checkable rather than asserted. `pnpm --filter
@atelier/engine cost` and the studio's Cost page both read the tables back,
and on the first real data they immediately reported something nobody had
said out loud: **the rubric is byte-identical on every call and nothing is
cached**, so every judge call pays full price for the same instructions. That
finding came out of the reader, not the writer — consistent with
[ADR-0023](0023-a-value-nothing-reads-is-a-value-nothing-checks.md),
[0025](0025-a-contract-between-strangers-needs-a-name.md) and
[0027](0027-a-package-carries-its-own-charter.md): a value written and never
read proves nothing.

Measured, on three judge calls against a Button with 30 captured states:

| | |
|---|---|
| Per judge call | **~$0.036** |
| Input / output per call | ~2.1k / ~1.2–1.5k tokens |
| Output share of the cost | **~76%** |
| Served from cache | **0%** |

Output dominates, and thinking bills as output — so the lever on a judge is
how much it reasons, not how many pictures it is shown. That inverts the
intuition the sampler in `@atelier/critic` was built on.

**What this does not do.** The ledger covers calls that go through
`judgeModelFromAgent`, which today is every model call the product makes. It
is not a general tracer: a second provider call added elsewhere would have to
be wired to it deliberately, and nothing fails if someone forgets. The rate
table models four things incorrectly on purpose — the >100K Haiku tier, 1-hour
cache writes, fast mode and partner platforms — and says so on both readers
rather than pretending to completeness.

A ledger write that fails is logged to stderr and the run continues. Losing a
row is bad; throwing away a verdict already paid for because SQLite was busy
is worse. The log line is the only signal, and that is a known weakness.

## Postscript, same day: the lever was measured and the first claim was wrong

The reader that found the unused cache also carried a hand-written line
calling it *"the single largest lever"*. That sentence was written before
anything measured it, it shipped in both the CLI and the studio, and **it was
wrong by about eight times.**

Marking the rubric cacheable took four lines. The ledger then answered the
question it exists for, by comparing two runs of three judge calls:

| per call | uncached | cached |
|---|---:|---:|
| Input tokens | 2,115 at full rate | 653 full + 1,462 cached |
| Input cost | $0.00846 | $0.00290 |
| Output share of the bill | 76% | 81% |

Caching takes **66% off the input half**, and the first call in a burst pays a
25% premium to write the entry — which it earns back on the very first read.
But input was never the expensive half. The measured saving is **about 14% of
a steady-state call**, and a *perfect* cache, every remaining input token
served from cache, would only reach about 19%. The other four fifths is
output, and thinking bills as output.

So the lever that matters is effort, not caching — and the premise underneath
`@atelier/critic`'s screenshot sampler, that cost is governed by how many
pictures the judge is shown, is the wrong end of the problem.

Two changes followed from having been wrong in public:

**The shares are computed, never written down.** `cost/summary.ts` is the one
implementation of the arithmetic; the CLI and the studio both render it. They
cannot drift into two stories about one ledger, and no prose figure can go
stale against the rows it describes.

**The ceiling is printed beside the saving.** Both readers state the headroom —
what caching everything else would be worth — because a saving shown without
its ceiling is exactly how a 14% lever gets described as the biggest one.

The reconciliation check earned its place here too. These were the first rows
where `noCache + cacheRead + cacheWrite` had to sum to a total without all of
it sitting in one bucket. They reconciled.
