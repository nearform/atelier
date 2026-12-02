# ADR-0020 — A charter edit reports three verdicts, not a diff

**Status:** Accepted · 2026-12-02

## Context

A charter is edited constantly: a brand colour is corrected, a radius is
softened, a constraint is tightened. Everything already generated was compiled
from the old one.

The obvious thing to show is a diff. It is also useless. Nobody can act on
`shape.control: 8 → 14`, and the thing they need to know — *which of my
fourteen components do I have to look at again* — is not in it.

## Decision

Classify every generated component into one of three verdicts, by what it
actually points at.

| Verdict | Meaning | What to do |
| --- | --- | --- |
| **unaffected** | Nothing it references moved | Nothing |
| **advisory** | Something moved; every charter constraint still holds | Re-run it: contrast and target size are measured in a browser |
| **breaking** | A token it depends on is gone, or the charter fails its own verification | It cannot be regenerated as it stands |

Dependencies are read from the component's own `tokens.css` — the tier-2 names
it points at — so the report describes the package on disk rather than what
the generator believes it emitted.

`atelier charter diff` exits non-zero **only on breaking**. A gate that fails
on every colour change is a gate somebody disables.

**The diff resolves aliases before comparing.** Tier 2 is a set of aliases, so
comparing the aliases would report "nothing changed" for a charter whose
entire palette moved — the most dangerous possible wrong answer, and now a
test.

## Alternatives considered

**A JSON diff.** Honest, complete, and it makes the reader do the work that
the system is in a better position to do.

**Re-run everything on any change.** Correct, and far too slow to run on a
colour tweak — so it gets skipped, and then nothing is verified.

**Two verdicts: safe and unsafe.** Simpler, and it collapses the distinction
that makes the report worth reading. Most edits are advisory, and calling them
breaking is how a tool gets ignored.

**Compute the new rendered contrast directly, and promote advisory to
breaking when it fails.** The right answer, and it needs a browser per
component — which is re-running everything, above. The advisory verdict says
plainly that this is the gap and that re-running closes it.

## Consequences

**Good.** The common case — a colour or shape edit — gets a short, specific
list naming the tokens that moved per component. It is fast enough to run on
every save.

**Bad.** Advisory is a *maybe*. A brand colour change that drops a button's
rendered contrast below the floor is reported as advisory, and only re-running
the component finds it. The wording says so explicitly, which is mitigation,
not a fix.

**Bad.** It reads `tokens.css` as text. A consumer who hand-edited their
component CSS to reference a tier-2 token directly has a dependency the report
cannot see — and that edit is already outside what the system guarantees, but
the report will quietly be wrong rather than say so.
