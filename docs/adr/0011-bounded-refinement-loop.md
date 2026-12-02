# ADR-0011 — The refinement loop is bounded and admits defeat

**Status:** Accepted · 2026-12-02

## Context

The component pass refines until the user accepts or the quality floor is met:

```ts
.dountil(refine, async ({ inputData }) => inputData.accepted)
```

Written naively, that loop does not terminate. If the judge's score will not
clear the floor — because the brief conflicts with the charter, because the
judge is scoring noise, or because the model simply cannot get there — the loop
runs until something else stops it.

The failure is expensive in two currencies. Model calls, obviously. But mostly
the user's trust: a progress spinner that has been "refining" for four minutes
is worse than a tool that says it is stuck, because the user usually knows the
one constraint that would unblock it.

## Decision

**Three automatic rounds, then stop and hand the problem back.**

```ts
const MAX_AUTOMATIC_ROUNDS = 3

if (round >= MAX_AUTOMATIC_ROUNDS && !clearsQualityFloor(verdict)) {
  return await suspend({
    kind: 'refine-stalled',
    round,
    attempts: attempts.map(summarise),
    diagnosis: verdict.findings.filter((f) => f.severity <= 1),
  })
}
```

The stall is a **suspension, not an error**. The user sees what was tried, what
each attempt scored, and the findings that would not clear — and can relax a
constraint, change the brief, accept as-is, or take over by hand.

The general rule, stated once: **every retry in Atelier has a cap, and the cap
is visible to the user.**

## Alternatives considered

**No cap, rely on the user to cancel.** Puts the cost of our loop on someone
watching a spinner, and silently burns budget.

**A cap with a generic failure.** Terminates, and throws away the most useful
thing in the whole run: three scored attempts and a diagnosis of what is
blocking them.

**Keep going but degrade the quality floor each round.** Converges, by moving
the goalposts until anything passes. That is worse than failing, because it ends
with a component the system claims is acceptable.

**Make the cap configurable.** Will come, as a charter setting. Three is the
default because the data we expect — a converging loop improves most in round
one and barely in round three — can change it later. Starting configurable
means starting without knowing the right answer.

## Consequences

**Good.** Bounded cost per component. Failure is informative, and the stall
payload is often more useful than a successful third round would have been.
Honest failure is a feature: it treats the user as someone who can help.

**Bad.** Three rounds will occasionally stop just short of a component that
would have converged on the fourth. The user can resume the loop explicitly, so
the cost is one extra click rather than a lost result.

**Measurable.** Stall rate is a product metric. A high stall rate on a given
charter means the charter is over-constrained, and that is worth telling the
user directly.
