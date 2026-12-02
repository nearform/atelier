# ADR-0016 — With no judge configured, tier 2 abstains rather than scores

**Status:** Accepted · 2026-12-02

## Context

[ADR-0008](0008-two-tier-critique.md) splits critique in two: deterministic
checks that produce a verdict, and a model that produces a judgement on
hierarchy, clarity and craft. It also says, in as many words, that *nothing a
machine cannot decide is pretended to be deterministic*, and gives this exact
case as the example — a rule that claims to measure whether a card's hierarchy
reads correctly produces a number that means nothing.

M3 built the fan-out in an environment with no model API key. Every surviving
direction needs a verdict to show on its card, and the recommendation has to
rank them somehow.

The tempting move is a heuristic: score the axes from things that can be
counted — token count, finding count, how far the direction departs from the
recipe — and emit a 0–10 per axis. It would populate the cards, drive the
recommendation, and look exactly like the real thing.

That is the failure ADR-0008 names, dressed as a stopgap. A card reading
"Hierarchy 7" is a claim about whether the eye goes to the right place. Nothing
in this system has looked at it.

## Decision

The `Judge` interface has two implementations, and the one used without a model
**abstains**.

`VerdictSchema` is a discriminated union, not an object with optional scores:

```ts
{ source: 'judge',     hierarchy, clarity, craft, score, reason, findings }
{ source: 'abstained', reason, findings }
```

There is no field on the abstaining arm to read a fabricated number from. A
caller cannot write `verdict.hierarchy ?? 7`; it has to handle the abstention.

Three things follow from the shape:

- **`clearsQualityFloor` returns false for an abstention.** Auto-acceptance
  requires a judgement. Without one the decision belongs to the person, which
  is the entire reason the run suspends.
- **The recommendation declares its basis.** `basis: 'deterministic'` means it
  is an ordering by countable facts — advisory findings, then distance from the
  charter's own values — and the reason text says so: *"this is an ordering by
  countable facts, not taste — the design decision is yours."*
- **The studio renders an absence as an absence.** A different shape, not a
  dash where a number goes. `scoreView` is unit-tested for this, and the
  deterministic recommendation is headed **"Listed first"** rather than
  **"Recommended"**, because the two bases are different claims.

## Alternatives considered

**A heuristic score.** Populates everything; means nothing. It would also
quietly train the user to trust a number that will later be replaced by one
computed completely differently.

**No verdict field at all until a judge exists.** Honest, and it defers the
schema work to the moment the model arrives, which is the moment there is least
appetite for schema work. The union costs almost nothing now.

**Refuse to run without a judge.** Rules out offline and CI use entirely, and
breaks docs/07's rule that a model call never gates a pull request. The
deterministic gate is the floor, and it is a high floor — accessibility, token
discipline and keyboard behaviour are all guaranteed without a model.

## Consequences

**Good.** The product is usable and honest with no API key: three real options,
all through the full gate, and an explicit statement that the taste judgement
has not happened. The seam for the model judge is a single interface with a
prompt already written from the rubric in docs/06.

**Bad.** The M3 exit criterion — "the result is better than what M2 produced
unattended" — cannot be demonstrated here, because the thing that would make it
better is the judge. What is demonstrated is the loop around it.

**Bad.** Two code paths through the recommendation, and the deterministic one
is the one that runs in every test. The judged path is covered by unit tests on
the ranking function only, and it will meet real data for the first time with a
model attached.
