# ADR-0030 — A score travels with the component, so a refinement can be compared

**Status:** Accepted · 2026-12-03 · extends
[ADR-0021](0021-the-judge-is-wired.md) and
[ADR-0016](0016-the-judge-abstains.md)

## Context

The judge ran exactly once in a component's life. The fan-out scored three
directions, a person chose one, and from that moment the component was never
looked at again. Every refinement after that — "rounder", then "tighter",
then "rounder" once more, which is the entire point of the workbench — was
unmeasured.

The gap was not that tier 2 was missing from `runComponentPass`. It is that
the question a refinement asks has no answer anywhere in the product. A person
types "rounder", presses apply, waits twenty-five seconds, and is told that
eleven files were written. **Whether it got better was not knowable**, by them
or by us, and a workbench whose output cannot be compared with its input is a
slot machine with good typography.

A second, quieter problem sat underneath it. `meta.json` already recorded
`verified` — what the deterministic gate actually ran. It recorded nothing
about judgement, so there was no *before* to compare a refinement against even
if tier 2 had run.

## Decision

**The component records the verdict for its own rendering, and a refinement
is reported as the difference between two records.**

Three parts, and the third is the one that does the work.

**`ComponentRunOptions.tier2` has two arms**, because there are two honest
ways to get a verdict and only one of them costs money. `{ judge }` runs tier
2 — screenshots are captured during the gate and a model scores them, which is
what a refinement needs, since what it is about to write has never been looked
at. `{ verdict }` records one the caller already holds: the component pass
uses this, because the fan-out judged that exact direction minutes earlier,
planning is pure, and the files about to be written are the files it saw.
Judging again would buy the same answer twice.

So the rule is *everything written is judged, and judged against what it
actually is* — and in the common case that is free.

**`meta.json` carries `judged`, and it is rewritten on every pass**,
abstentions included. This is the part that is easy to get wrong in the
flattering direction: if a run does not judge, the obvious thing is to leave
the previous score alone. That attaches a number to a component that no longer
exists, which is exactly the quiet fiction
[ADR-0029](0029-a-rate-is-recorded-with-the-call.md) was written about. The
record is replaced by the abstention, and the comparison declines.

A `RecordedVerdict` is not a `Verdict`. It carries a timestamp, because a
score with no date cannot be reasoned about, and it drops the findings,
because those are about the rendering that was looked at, are shown at the
time, and are long. What the record exists for is the comparison.

**`movementBetween` is null whenever either side abstained.** Not zero. An
abstention is the absence of a judgement, and counting it as zero would report
every unjudged refinement as a sixty-point collapse. The studio renders the
three cases — moved, scored but not comparable, not judged — as three
different shapes rather than as a number that is sometimes missing, which is
the same rule `Score` already followed.

The arithmetic lives in `@atelier/contracts` and is computed in one place,
for the reason ADR-0029's postscript gives: two implementations of one
division are two chances to tell a reader different stories about the same
rows.

### A consequence that had to be fixed first

Accepting a direction *with notes* nudges the rungs after the fan-out has
scored it. The score then describes something that no longer exists, and
recording it would have written a confident, wrong number to disk on the very
first run. The verdict is now withdrawn at that point — replaced by an
abstention saying why — and the write step, finding no judgement to carry,
judges the thing it is really writing. That bug predates this ADR; it was
invisible until something read the verdict back.

## Consequences

The question is answerable, so it was asked.
`pnpm --filter @atelier/engine refine-score` walks one component up a ladder
and judges each rendering. On a Button from `out/system-rebuilt`, "rounder"
three times, against `claude-opus-5-5`:

| step | rungs | score | movement |
|---|---|---|---|
| 1 | radius 1 | 56 — hierarchy 6, clarity 5, craft 6 | *no earlier record* |
| 2 | radius 2 | 56 — hierarchy 6, clarity 5, craft 6 | 56 → 56 (0) held |
| 3 | radius 3 | 60 — hierarchy 7, clarity 5, craft 6 | 56 → 60 (**+4**) |

Three judge calls, **$0.0993, $0.0331 each** — the cached rate from ADR-0029's
postscript rather than the $0.036 measured before it.

The curve is the useful part and it is not flattering. One rung of radius
moved nothing at all; the second moved the composite by four points, and the
axis that moved was **hierarchy**, which is not the axis a corner radius
belongs to. On this evidence the judge is stable (consistent with open
question 3) and its sensitivity to a single-axis nudge is near the bottom of
its resolution. A refinement loop that drove itself on this signal would spend
$0.03 a step to learn nothing most steps.

A fourth step, applied through the studio rather than the script, is the
clearest signal of the four. "bolder" — one rung of font weight — moved
**60 → 62, on clarity**, which is the axis the judge had complained about by
name in all three previous calls (*"every label sits at body weight, so the
solid variants read as coloured chips rather than commands"*). Asked to fix
the thing it had objected to, it noticed. That is a better argument that the
judge is reading the pictures than the radius ladder is.

**What this does not do.** It does not block. A refinement that scores worse
is still written, and the person is told. Tier 2 has never gated a write and
making it one is a different decision, with
[ADR-0008](0008-two-tier-critique.md) to argue with first.

It does not compare against the *charter's* quality floor either, though
`clearsQualityFloor` is right there. A floor is about whether a component is
good enough; this is about whether a change helped. They answer different
questions and mixing them into one badge would blur both.

A system-wide refinement is **one model call per component**, which is the
multiplication worth naming out loud: eight components is eight calls, spent
during staging, and therefore spent even when the system is abandoned and
nothing is written. The result reports one row per component rather than an
average, because "tighter" can lift six components and cost the seventh four
points, and a mean is precisely the number that hides it.

### What the measurement found about something else

The judge gave the same reason three times out of three, in different words:
only the default state was rendered, so hover, focus, pressed and disabled
*"cannot be judged as designed"*. It docked clarity and craft for it every
time.

That is true, and it is ours. `selectStories` ranks resting states first and
takes eight; a component with four variants in two schemes produces exactly
eight default-state images, so the budget is full before a single hover is
reached. `packages/critic/test/model-judge.test.ts` asserted this as intended
behaviour — *"resting states first, where hierarchy and clarity actually
live"*.

The budget exists to control cost. ADR-0029's postscript measured that
images are not where the cost is: output is roughly four fifths of a call.
So the sampler is saving money on the wrong axis and paying for it in
judgement. Changing it is a separate decision and is not made here.

**Corrected 2026-12-04.** The paragraph above originally added that the prompt
*"already tells the judge how many states it is not being shown"*. It does
not, and did not. `renderPrompt` reported only screenshots that could not be
*captured*; it never mentioned the ones the budget dropped, so the judge had
no way to know they existed. The claim came from reading a test's name rather
than the string it asserts. Both the sampler and the prompt are fixed in
[ADR-0031](0031-the-sampler-covers-the-matrix.md), which also re-measures the
table above — and finds that the +4 on the third rung was the sampler's
artifact.
