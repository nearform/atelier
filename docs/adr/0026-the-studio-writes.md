# ADR-0026 — The studio writes, and every write has a free rehearsal

**Status:** Accepted · 2026-12-03 · extends
[ADR-0024](0024-the-studio-is-a-library-browser.md)

## Context

[ADR-0024](0024-the-studio-is-a-library-browser.md) made the studio a library
browser and said plainly what it was not: *"Nothing in the studio writes. The
inspector is a window, not a workbench."*

Two capabilities existed in the pipeline with no way to reach them. The
refinement loop has read a revision vocabulary since M3 — `rounder`,
`tighter`, `snappier` — and interpreted it into movements along the ladders,
clamping at the ends. `reportCharterEdit` has computed three verdicts per
component since M4. Both were reachable only from a CLI, and the vocabulary's
own source comments that *"the studio is told what it is, because a notes box
that silently ignores what you typed is worse than one that tells you up
front what it understands"* — describing a notes box that did not exist.

## Decision

The studio writes, in two places, and **every write has a planning twin that
writes nothing**:

| Write | Rehearsal |
| --- | --- |
| `POST /system/charter` | `POST /system/charter/preview` → the three verdicts |
| `POST /system/:name/refine` with `apply: true` | the same route without it → the plan |

The rehearsal is the cheap default and runs continuously — the refine panel
re-plans as you type, so the panel can say *which words it understood, which
it ignored, and which axes are already at the end of their ladder* before any
button is pressed. `apply` defaults to false, so the half that changes
something is the half you have to ask for.

**Applying re-runs the whole pass.** Nothing is patched: the component is
re-planned from the charter and the new direction and put through typecheck,
the deterministic checks, the behavioural contract and a real browser, exactly
as a first generation. What lands has just passed every gate. This is
[ADR-0011](0011-bounded-refinement-loop.md)'s reasoning, reused rather than
re-argued.

**The editable charter is a declared table, not the schema.** `CHARTER_FIELDS`
in `@atelier/contracts` lists thirteen values across the five families, with
labels, bounds and help text. A schema says what is *valid*; this says what is
worth *offering*, which is smaller and more opinionated, and the labels have
to be written by a person either way. Everything else stays editable in the
file, and the page says so.

## Alternatives considered

**A raw JSON editor for the charter.** Honest and about an hour of work. It
also makes the product a text editor with a validate button, and the founding
request was design rules a designer sets — typography, colour, rounded or
not — which is a form.

**Generate the form from the Zod schema.** Every field, no table to maintain,
and about a hundred controls, most of them derived values nobody should set by
hand. The table is the smaller claim and the honest one.

**Apply a refinement by patching the component's CSS.** Much faster, and it
skips every gate. A workbench that can leave a component in a state no gate
has seen is worse than no workbench.

**One button that saves the charter and regenerates everything.** Tempting,
and it conflates two decisions with different costs: the charter is one file,
regenerating eight components is a minute of work and eight chances to fail.
They stay separate, and the charter page says plainly that saving changes
nothing until you refine.

## Consequences

**Good.** The two capabilities that existed only in the pipeline are now
reachable, and reachable with their consequences shown first. The three
verdicts in particular were the part of M4 nobody could see.

**Good.** The vocabulary the studio shows is sent *by the engine with the
plan*, not copied into the studio. A word the panel offers is a word the
planner reads, by construction — [ADR-0025](0025-a-contract-between-strangers-needs-a-name.md)
applied before it could go wrong rather than after.

**Good, after a correction.** A refinement is recorded in project memory, so
the system learns from what you do here the way it learns from a pass
([ADR-0019](0019-memory-is-a-file-of-decisions.md)). It did not at first: the
memory path was threaded all the way to `runComponentPass`, which only
*reads* memory to fill in `DESIGN.md`. The engine printed a memory path at
startup, the parameter looked wired, and eight consecutive refinements taught
the project nothing. Found by making those eight choices and then looking at
the file.

**Bad.** Applying a refinement takes several seconds and holds an HTTP request
open for all of them. It should be a run with an id, like every other pass.

~~**Bad.** One component at a time. After a charter edit the other components
are knowingly behind, and the only way forward is to refine each one.~~
**Addressed the same day** by
[ADR-0028](0028-atomicity-follows-the-decision.md): a system-wide refinement
stages every component and writes all or none. Doing it by hand eight times
first is what showed that the missing piece was the *guarantee*, not the
convenience.

**Unresolved.** There is no undo. The charter keeps one backup; a regenerated
component keeps nothing, because the gate it passed is the only guarantee
offered. Version control is the real answer and the product does not say so
loudly enough.
