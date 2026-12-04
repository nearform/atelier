# ADR-0033 — The proportion is the component

**Status:** Accepted · 2026-12-04 · follows
[ADR-0030](0030-a-score-travels-with-the-component.md) and
[ADR-0032](0032-a-press-has-to-show-something.md)

## Context

Giving every component a baseline score took eight model calls and $0.27. It
ranked the library, and the ranking was not flat:

| | score | hierarchy | clarity | craft |
|---|---:|---|---|---|
| button | 72 | 8 | 7 | 7 |
| tabs | 71 | 8 | 8 | 6 |
| checkbox | 62 | 7 | 6 | 6 |
| input | 57 | 7 | 5 | 6 |
| slider | 56 | 6 | 6 | 5 |
| dialog | 43 | 4 | 4 | 5 |
| radio | 36 | 5 | 3 | 4 |
| **switch** | **26** | **4** | **2** | **3** |

Every one of them cleared tier 1 — contrast, target size, ARIA, focus order,
token discipline, the keyboard contract, a real browser. Only the Button
clears the charter's own quality floor of 7 on all three axes.

The Switch was last by a distance, and the verdict said why: *"the thumb sits
at the same end in both off and on, so state is carried by track colour
alone"*, and *"the control is nearly circular rather than a pill"*.

Both are one fact. The recipe sized the track `--at-control-lg` by
`--at-control-md` — 32 × 24 — and the thumb is a square of the track height
translated by `width − height`. So the track was a 4:3 rounded rectangle and
the thumb had **eight pixels** to travel, about a third of its own width.

Nothing was going to catch this. There is no deterministic check for "does
this look like the thing it is", and there should not be: it is precisely the
judgement ADR-0008 says not to fake. The CSS was correct. The tokens were
real. The animation was a compositor-friendly transform. Every box was
ticked and the component did not read as a switch.

## Decision

**A fourth control size, and the Switch uses it.**

`--at-control-xl` is `--at-space-12`, 3rem. The scale went sm / md / lg —
16 / 24 / 32 — with nothing meaning "twice the control height", so a recipe
needing a track twice as tall as it is wide reached for the largest thing that
existed. That is not the recipe author being careless; it is a missing token,
and the shape of the mistake says so.

The Switch is now `control-xl` × `control-md` — 48 × 24, a 2:1 pill whose
thumb travels its own full width. The token carries `structural: true` and a
note saying the thumb travels `width − height`, because the next person to
change it needs to know that the width *is* the slide.

**And a test on the ratio, not the pixels.** `switch-travel.test.ts` resolves
the token chain down through tier 2 and tier 1 and asserts the track is at
least twice as wide as it is tall, so the thumb travels at least its own
width. A ratio rather than a pixel count, because a charter can rescale the
whole system and this failure is proportional. A third test asserts the
transform is still what moves the thumb — otherwise the travel arithmetic
stops describing the component and the first two tests would pass while the
switch broke.

## Consequences

Re-scored, one call, $0.0347:

| | before | after |
|---|---:|---:|
| score | 26 | **62** |
| hierarchy | 4 | 7 |
| clarity | 2 | 6 |
| craft | 3 | 6 |

**Thirty-six points from one token.** The Switch goes from worst in the
library to level with the Checkbox. It still does not clear the floor — 7/6/6
against 7/7/7 — and the new verdict says exactly where the rest is:

> *"In dark mode the thumb resolves to `--at-surface`, a near-black disc on a
> dark track, so it reads as a hole rather than a handle. On-disabled shares
> its track with off-disabled, so only thumb position carries the value. Hover
> is nearly imperceptible. With a hairline inset, the thumb crowds the track
> edge."*

Two of those were found before this change and deliberately left, which the
re-score now puts a number against.

**The dark-mode thumb is a palette gap, not a Switch bug.**
`--at-switch-thumb` points at `--at-surface`, which is `--at-neutral-1` — near
white in light, `#111111` in dark. So the thumb's polarity flips with the
scheme. There is no tier-2 token meaning "the paper end of whichever scheme";
`--at-scrim` is the ink end and has no counterpart. Inventing one affects the
Slider's thumb and anything else raised above a fill, so it is a palette
decision rather than a recipe edit.

**The disabled pair was measured and left alone.** Adding a separate
`disabled-on` track colour was the obvious move, and measuring the candidates
against the disabled thumb killed it: against `--at-surface-sunken` the brand
tints land at 1.06–1.95:1, and the existing disabled-*off* pair is already
1.19:1. Disabled controls are exempt from the contrast gate (WCAG 1.4.3), so
nothing would have caught a change that made it worse. With the thumb now
travelling 24px, position carries the distinction — which is what the judge
confirms, in those words.

**What this does not do.** Seven of eight components are still below the
quality floor they were generated against, and this ADR moved one of them.
`radio` at 36 and `dialog` at 43 have had no work. Their verdicts are on disk
in `meta.json` and the first refinement of either will report movement.

One of the Radio's complaints — *"unchecked options render without a radio
circle"* — contradicts the source, which draws the ring on the base indicator
rather than on `[data-checked]`. It is recorded as unverified rather than
repeated as fact.
