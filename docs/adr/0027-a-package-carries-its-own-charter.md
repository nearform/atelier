# ADR-0027 — A package carries the charter that produced it, and says where it sits

**Status:** Accepted · 2026-12-03 · supplements
[ADR-0006](0006-tokens-as-compiled-artifact.md) and
[ADR-0010](0010-output-is-a-publishable-package.md)

## Context

Building the workbench needed one thing the generated package did not have:
the rules it was built from. `tokens.css` is the *compiled* charter and
compilation is one-way, so a package could not say what produced it.

In practice the engine looked for `charter.json` beside the package. Pointed
at this project's own output, it found one — same system name, same brand —
and it was **the wrong charter**. Its type scale differed, by roughly one step
of base size. Nothing in the repository had ever compared them, so nothing had
noticed, and a refinement run against it would have given one component a
different type scale from the other seven. Silently. The check that found it
was three lines: compile the charter and compare to `tokens.css`.

A second gap surfaced the same afternoon. `applyDirection` recorded the
direction on the plan as `{ id, label, rationale }` and dropped its `rungs`.
So `meta.json` said a component was *Expressive* without saying what Expressive
was. That read as complete to everything that only displays it — and the first
thing to *compute* from it added 1 to `undefined`, produced `NaN`, serialised
it as `null`, and took the page down. The engine's own `ComponentSummary` type
declared `direction` without `rungs` and `planRefinement` bridged the gap with
`as unknown as Direction`, a cast that switched off type checking at exactly
the boundary where the shape was wrong.

## Decision

**A successful pass writes `charter.json` into the package**, beside
`DESIGN.md`. The package becomes self-describing: it can be regenerated,
checked against the rules it claims to follow, and handed to someone else
whole.

**The engine checks that the charter it found actually built the package**, by
compiling it and comparing to `src/tokens.css`, and reports one of three
verdicts:

- `matches` — it compiles to exactly those tokens.
- `ahead` — it is the package's own charter and has been edited since. The
  normal state of a workbench the moment anyone saves. Applying is how the
  package catches up.
- `foreign` — a charter found *beside* the package that never built it, or one
  that does not compile at all. Refusing is right.

The two differing cases are byte-identical; what separates them is **where the
file was found**. A charter inside the package is the package's own by
construction, because a pass puts it there. That distinction only works
because of the first decision.

**A direction records its position, not only its name.** `ComponentPlan`
carries `rungs`, so `meta.json` records where on each ladder the component
sits — and `planRefinement` *validates* what it reads from disk instead of
casting it, treating a direction without usable rungs as no direction at all
and saying so.

## Alternatives considered

**Keep looking beside the package and trust it.** What was happening, and it
was wrong on the first directory it was pointed at.

**Store a hash of the charter instead of the charter.** Detects the mismatch
without the bytes, and then cannot do anything about it — the workbench needs
the values, not a fingerprint.

**Refuse any mismatch.** The first version did, and it deadlocked immediately:
saving a charter edit made the charter differ from the package, which blocked
the refinement that would have applied it. Found by using the feature, one
screen after building it.

**Derive the rungs back from the emitted CSS.** Possible — the ladders are a
fixed list of token names — and it is reconstruction where recording is one
field. Reconstruction also cannot represent a direction the ladders no longer
contain.

## Consequences

**Good.** The package is reproducible from itself, and a wrong charter is now
loud instead of silent. This was a live defect in this project's own output.

**Good.** A refined component can be refined *again*, from where the last
refinement left it. That is the loop the workbench exists for, and it did not
work until the rungs were recorded.

**Bad.** `charter.json` in the package is a copy, and copies go stale. The
`ahead` verdict is exactly that staleness, named — it does not remove it.

**Bad.** Every component in a package shares one charter, and nothing enforces
that the one in the directory is the one all of them used. A per-component
charter hash in `meta.json` would close that; it is not written.

**Found, not foreseen.** Both defects were found by building something that
*consumed* data everything else only displayed. Showing a value proves far
less about it than computing with it — which is the same lesson as
[ADR-0023](0023-decorative-markup-needs-its-own-instrument.md) and
[ADR-0025](0025-a-contract-between-strangers-needs-a-name.md), arriving for
the third time.
