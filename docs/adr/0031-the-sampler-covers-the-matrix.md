# ADR-0031 — The sampler covers the matrix rather than ranking it

**Status:** Accepted · 2026-12-04 · answers open question 7 in
[docs/08](../08-roadmap.md), opened by
[ADR-0030](0030-a-score-travels-with-the-component.md)

## Context

Judging refinements made the judge's own reasons readable for the first time,
three calls in a row. It gave the same one every time, in different words:
only the default state was rendered, so hover, focus, pressed and disabled
*"cannot be judged as designed"*. It docked clarity and craft for it each
time.

It was wrong about the facts and right about what it had been handed. Two
separate mistakes of ours, which happened to compound.

**The sampler treated a coverage problem as a ranking problem.**
`selectStories` sorted every story by how interesting its state was and took
the first eight. A Button is four variants in two schemes, so its eight
resting shots filled the budget exactly and nothing else was ever sent. A
Switch fared worse: `on` fell outside every named tier, so the judge was shown
a switch that is never on and asked whether it reads clearly.

**The prompt never said how much had been left out.** It said *"You are shown
8 rendered state(s)"* and nothing about the thirty-two that had also been
rendered and had passed every deterministic check. A judge with no way to tell
a four-state component from a forty-state component handed four pictures will
assume the former. It did, and marked the component down for the gap.

The budget of eight existed to control cost, and
[ADR-0029](0029-a-rate-is-recorded-with-the-call.md) had already measured that
images are not where the cost is.

## Decision

**Spend the budget on coverage, and tell the judge what the budget cost it.**

Two goals, both named in the code:

1. **Every variant at rest, in both schemes.** Hierarchy is a comparison
   between variants; it cannot be made from one picture.
2. **Every other state, in both schemes, once.** One variant is enough to
   answer "is there a focus ring, and does it differ from hover" — repeating
   it per variant buys nothing.

When both fit, both are taken whole and any remainder is filled in rank order.
When they do not, **neither may starve the other**: each is guaranteed half
the budget, and whichever needs less than half gives its surplus to the other.
That rule is the actual fix. Under the old code the first goal took everything
and the second got nothing, with nothing anywhere saying so.

**The budget is sixteen, not eight**, because sixteen is what full coverage of
the largest component in the catalogue costs — a Button's eight resting shots
plus its four other states in two schemes. Every other component's entire
matrix is twelve pictures or fewer, so sixteen shows all of it.

**The prompt states the shape of the matrix.** How many states were rendered,
how many are in front of the judge, that the rest passed the blocking
deterministic checks, and that it should not mark the component down for what
it was not shown. The rubric itself is unchanged, so the prompt cache stays
warm.

## Consequences

Re-running the same three refinements measures it. `refine-score` copies the
library fresh and planning is pure, so these are the *same renderings* as the
run in ADR-0030 — only the sampler and the prompt differ.

| rungs | old sampler | new sampler |
|---|---|---|
| radius 1 | 56 — h6 c5 c6 | **63** — h7 c6 c6 |
| radius 2 | 56 — h6 c5 c6 | **62** — h7 c6 c6 |
| radius 3 | 60 — h7 c5 c6 | **62** — h7 c6 c6 |

**It cost $0.0009 a call.** Doubling the pictures moved uncached input from
673 to 907 tokens — about 29 tokens per screenshot, prompt growth included —
on a call that bills around $0.034. Output did not grow. Images were never the
expensive part, and now there is a second measurement saying so.

Three things changed in the answers.

**The complaint is gone.** No call mentions unrendered states, because the
premise was false and the prompt now says so.

**Real findings appeared in its place**, and they are specific enough to act
on: *"hover and active are visually identical in both schemes, so press
feedback is not visible"*, and *"disabled is close enough to secondary that it
reads as an outlined button rather than an unavailable one"*. Neither was
reachable before, because the judge had never seen either state.

**The spread fell.** Across three renderings the score moved 4 points under
the old sampler and 1 under the new one — and the radius ladder now barely
moves it at all. That is worth reading carefully rather than as good news: the
+4 that ADR-0030 recorded on the third rung looks like it was the sampler's
artifact, not the design improving. The conclusion that tier 2 is too coarse
to drive a refine loop on a single-axis nudge is **strengthened**, not
weakened, by this change.

### What the judge found as soon as it could see

*"hover and active are visually identical"* is true. The emitted Button has
**no `:active` rule at all** — zero occurrences in `button.css`, and none in
the forge-kit templates. The catalogue declares an `active` state, the
renderer captures it, and nothing styles it, so pressing a button in a system
this project generates produces no visual feedback whatever.

No deterministic check catches this. There is one asserting focus-visible
differs from hover — *"distinct from hover by construction — a shared style is
a P0"* — and no equivalent for pressed. The gap is in the generator, it has
been there since the catalogue was written, and it took a model being allowed
to look at the picture to find it.

That is the argument for tier 2 as a whole, made concrete for the first time:
the deterministic gate checks what it was told to check, and the judge is the
thing that notices what nobody thought to write a check for. It is not fixed
here.

### What this does not do

The split is between *resting* and *everything else*, and "everything else" is
ordered by a three-value urgency function with disabled and focus-visible at
the front. That ordering only matters when the budget is too small for the
matrix, which in today's catalogue is the Button alone. It is a guess, and
unlike the coverage rule it has nothing measuring it.

Sixteen is sized for today's catalogue. A component with eight variants would
push resting coverage to sixteen on its own and the half-budget rule would
start cutting variants, which is a trade-off nobody has had to make yet.
