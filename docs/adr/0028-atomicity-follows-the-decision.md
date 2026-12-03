# ADR-0028 — Atomicity follows the unit of the decision

**Status:** Accepted · 2026-12-03 · extends
[ADR-0026](0026-the-studio-writes.md)

## Context

[ADR-0026](0026-the-studio-writes.md) gave the studio a per-component Refine
tab and named its own limitation: *"One component at a time. After a charter
edit the other components are knowingly behind, and the only way forward is to
refine each one."*

Using it proved the limitation is not cosmetic. Making a library coherent
meant applying the same direction eight times, by hand, one HTTP call each —
and the result *looked* right only because the same choice was made eight
times without a mistake.

The deeper problem is the guarantee. A component pass is atomic per component:
it clears every gate or it is not written
([docs/07](../07-engineering-standards.md)). Run eight times in a row that
guarantee is worth much less than it sounds. If the seventh fails, six
components have moved, two have not, **every individual pass reported
success**, and the library is quietly incoherent — which is the exact state a
design system exists to prevent.

## Decision

**Atomicity follows the unit of the decision.** "Make the whole system
tighter" is one decision, so it either happens or it does not.

`refineSystem` stages every component — plan, emit, typecheck, deterministic
checks, behavioural contract, browser — and writes **nothing** unless all of
them clear. On failure the package is byte-for-byte what it was, which is
asserted as bytes: the test snapshots every file before and after a run where
one component cannot be planned.

This required splitting the pass in two. `stageComponent` does everything
except write; `commitStaged` writes a set of staged files plus the two
documents derived from the whole package. `runComponentPass` is now those two
in sequence, which is also how the single-component path keeps its own
guarantee unchanged.

The studio gets a **Refine system** page: one starting point, one note, and a
table of what would happen to every component before anything runs —
how many would move, how many are already there, and which have no recorded
ladder position and therefore cannot be nudged at all.

## Alternatives considered

**Run the per-component route in a loop.** What was being done by hand. It is
the version with no guarantee, and the failure is silent.

**Roll back on failure.** Write as you go, restore from a copy if a later one
fails. More moving parts, a window where the package is wrong, and a restore
that can itself fail. Staging first means there is nothing to undo.

**Fail fast — stop at the first failure.** Cheaper, and it reports one problem
when there may be three. Staging everything costs one full run and tells you
everything that is wrong in it.

**Make it a Mastra workflow with a run id.** The right end state — it is a
long operation holding an HTTP request open, which ADR-0026 already lists as
wrong. It is a bigger change than the atomicity question and does not alter
it.

## Consequences

**Good.** One decision, one outcome. A failure leaves a package that is
exactly what it was, and the studio says so in those words.

**Good.** The split that made it possible — stage, then commit — is the
honest shape of the pass anyway, and `DESIGN.md` and `charter.json` are now
written once per commit rather than once per component.

**Bad.** Staging the whole system holds every component's files in memory and
runs every gate before a single byte is written, so the whole operation takes
as long as the sum rather than failing early. Eight components is about a
minute. Hundreds would need batching, and batches reintroduce exactly the
partial-failure problem this removes.

**Bad.** Still one HTTP request held open for the duration, now for longer.

**Unresolved.** A component with no recorded ladder position cannot be nudged,
so a system-wide note silently applies to fewer components than the library
contains. The page reports which ones and why, and choosing a starting
direction includes them — but the default still does something subtler than
it looks.
