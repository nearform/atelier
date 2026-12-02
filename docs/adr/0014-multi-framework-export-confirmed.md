# ADR-0014 — Multi-framework export confirmed; probes become correctness tests

**Status:** Accepted · 2026-12-02 · **supersedes [ADR-0004](0004-react-first-export.md)**

## Context

[ADR-0004](0004-react-first-export.md) shipped React only and gated every other
framework behind a capability probe, because the research available at the time
could not confirm that UI SDK's non-React adapters existed. The documentation
site's Frameworks menu item had no link, and only React was documented in depth.

That was the right call on the evidence, and the evidence was incomplete. Nobody
checked the npm registry, which is the authoritative source and would have
answered it in one command.

[M0](../09-m0-findings.md) checked. All six adapters exist, published together
on 2026-11-30 at `0.1.0-beta.23`: `@ui-sdk/react`, `@ui-sdk/vue`,
`@ui-sdk/svelte`, `@ui-sdk/solid`, `@ui-sdk/angular`, `@ui-sdk/web`.

Probe C then ran Atelier's own bespoke primitive through `@ui-sdk/web`'s
`createParts` with **no change to the primitive file**, and got identical
keyboard behaviour, ARIA and disabled handling to React.

## Decision

1. **Multi-framework export is a supported v1 goal**, not a deferred one. The
   fallback in ADR-0004 — writing our own adapters over `@ui-sdk/core` — is
   withdrawn. It is not needed.
2. **The capability probe stays, with a different job.** It was a packaging
   check: does this adapter exist and compile? It is now a **correctness**
   check: does the same primitive produce the same ARIA and the same keyboard
   behaviour in this adapter as in React?
3. **An adapter ships when its probe passes.** React and web components pass
   today. Vue, Svelte, Solid and Angular have not been run and do not ship until
   they have been.
4. **The probe is part of tier 1**, not just CI packaging. See
   [ADR-0008](0008-two-tier-critique.md) and [06](../06-critique-and-quality.md).

## Why the probe survives its original purpose

Because it caught a real bug that nothing else could.

Probe C found that state derived from an option must be re-derived in `sync`.
React passes options on the first render, so omitting it is invisible there. A
custom element receives object props after construction, where the same omission
silently freezes the derived state — the list renders, focus moves, and
selection never updates.

It typechecked. It passed every React test. It was broken.

A generator will produce this bug, because it is a reasonable-looking omission
that only one of the two environments punishes. A cross-framework rendered
assertion is the only thing that finds it.

## Alternatives considered

**Declare all six supported now.** The packages exist and the architecture is
vindicated. But four of them have not been run, and probe C is precisely the
reason that distinction matters — the adapter that existed and compiled was
still the one that exposed the bug. Shipping on existence rather than evidence
would repeat the mistake that made ADR-0004 necessary.

**Drop the probes now that the risk is gone.** Tempting, and it would have
shipped the `sync` bug. The risk was not what we thought it was; it was worse
and more interesting.

## Consequences

**Good.** The product's headline promise is real and demonstrated rather than
architectural. The largest project risk is retired. The probe harness is more
valuable than planned, because it is now a bug-finding tool rather than a
packaging gate.

**Bad.** Four adapters still need probes written and run, and each may surface
its own version of the `sync` class of bug — framework-specific prop timing is
exactly where adapters differ. That work is real and is now on the critical path
for the multi-framework claim rather than deferred behind it.

**Unchanged.** React remains the first adapter and the reference implementation.
Every other adapter is checked against its behaviour.
