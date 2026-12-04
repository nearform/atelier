# ADR-0032 — A press has to show something, and a check has to say so

**Status:** Accepted · 2026-12-04 · answers open question 8 in
[docs/08](../08-roadmap.md), opened by
[ADR-0031](0031-the-sampler-covers-the-matrix.md)

## Context

The Button declared a pressed state in the catalogue. The renderer hovered the
control, held the mouse down, measured it and photographed it. The package
shipped the picture. And the recipe had **no `:active` rule at all** — zero
occurrences in `button.css`, none in the templates — so every one of those
pictures was a picture of hover, and pressing a button in any system this
project generates showed nothing.

It survived from M0 to M7 because of a gap with a precise shape. There is a
check that focus-visible differs from hover, sitting in
`rendered/check.ts` with a comment calling a shared style a P0. Nobody wrote
its twin. The deterministic gate is a list of questions somebody thought to
ask, and this question was not on it.

The tier-2 judge asked it the first time the sampler let it see the state —
one call after ADR-0031 landed, unprompted, in the middle of a refinement
score: *"hover and active are visually identical in both schemes, so press
feedback is not visible."*

## Decision

Three changes, one per layer, because the defect ran through all three.

**The charter compiles a pressed fill.** `--at-{accent}-solid-active` is step
11 of the same ramp that gives step 9 to `solid` and step 10 to `solid-hover`.
Taking the next step rather than inventing a colour means press feedback is as
visible as hover feedback *by construction*: lightness moves about four and a
half points at each step, in whichever direction the scheme runs. The step is
shared with `--at-{accent}-text`, which is not new — `--at-focus-ring` has
always shared step 9 with `--at-{accent}-solid`.

The pair is **measured**, not assumed. Text sits on this fill the instant it
is pressed, so `text-on-solid on solid-active` joins the contrast table beside
the two that were already there. Six new pairs, 6.66 to 7.96 against a 4.5
requirement.

**The recipe styles it.** `--at-button-bg-active` per variant: the brand's
pressed step for primary, critical's for danger, `--at-surface-active` for
secondary — a token that had existed since the first compiler and which
nothing had ever read — and `--at-brand-surface-hover` for ghost, whose hover
is a surface rather than a solid. The rule is declared **after** `:hover` and
that ordering is the mechanism, not a style preference: the two selectors have
equal specificity, and a mouse press happens with the pointer still over the
control, so a `:active` rule written first would never win.

**The gate checks it.** A new `pressed` rule, severity 1, directly below the
focus-visible check it should always have accompanied. A component that
declares a pressed state and renders it identically to the state it is pressed
*from* — hover when there is one, rest otherwise, since a keyboard activation
has no hover — is a component where pressing shows nothing.

The comparison reads background, border, shadow, outline **and transform**.
`transform` is new on the measurement signature and deliberately kept out of
the existing paint signature: a press is sometimes a nudge rather than a
colour, a check reading only paint would call that no feedback at all, and the
focus-vs-hover comparison has been right for seven milestones without it.

## Consequences

Re-running the same three refinements, a third time on the same renderings:

| rungs | ADR-0030 sampler | ADR-0031 sampler | with the press styled |
|---|---|---|---|
| radius 1 | 56 — h6 c5 c6 | 63 — h7 c6 c6 | **62** — h7 c6 c6 |
| radius 2 | 56 — h6 c5 c6 | 62 — h7 c6 c6 | **66** — h7 c7 c6 |
| radius 3 | 60 — h7 c5 c6 | 62 — h7 c6 c6 | **66** — h7 c7 c6 |

The mean moved 62.3 → 64.7 and clarity rose a point on two of three. That is a
modest, honestly-reported improvement and not the interesting part. **The
complaint is gone** — no call mentions hover and active being the same thing,
because they are not — and what replaced it is more specific than what it
replaced: *"disabled danger collapses into something close to secondary"*,
*"focus-visible is present but reads close to a border"*.

Cost held at $0.0346 a call.

A `pressed` finding is severity 1, so it blocks a write. Today only the Button
declares a pressed state, and it passes. A component that declares one and
styles nothing will not be written — which is the point, and is the same
treatment a missing focus ring gets.

### The fix was immediately criticised, correctly

The same three calls turned up something the change itself introduced:

> *"the dark-scheme danger active state moves in the opposite direction from
> light"* … *"The dark danger active state lightens to a washed salmon that
> reads less pressed than hover."*

True, and checkable. Light: `#d33a3c` → `#c3292e` → `#ad2227`, darker at each
step, so a press reads as pushing in. Dark: `#e24947` → `#f25855` → `#fd6f69`,
lighter at each step, with chroma falling from 0.19 to 0.175 — so a press in
dark mode reads as *more hovered*, in a colour the judge is right to call
washed.

The direction is inherited, not invented here: `--at-surface-active` has
pointed at `--at-neutral-4` — one step further along from hover — since the
first compiler. Making pressed darker in both schemes would mean a semantic
token that points at a different ramp *direction* per scheme, which breaks the
property the whole token architecture is built on: *the ramp values change
between schemes, the semantic names that point at them do not.*

That is a real decision with an architectural cost, not a tweak at the end of
an afternoon, and it rests on one model's phrasing. It is **open question 9**,
not a change made here.

### What this does not do

Only the Button declares a pressed state. Switch, checkbox, radio, tabs, input
and slider declare hover and focus-visible and no `active`, so the renderer
never captures a press for them and the new check never runs. Whether those
controls should have a pressed state at all is a catalogue question this ADR
does not open.
