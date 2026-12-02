---
name: design-charter
description: Author, review or change an Atelier Design Charter — the typed design rules that govern a generated design system. Use when working on typography scales, colour palettes, spacing, shape, motion, density, or the three-tier token model; when eliciting look-and-feel from a user; when editing charter.json or packages/charter; or when deciding whether a value belongs in a constraint, a preference or a token.
---

# Design Charter

The charter is the design rules in a form a machine can check and an agent can
reason about. It is the only shared context between components, and therefore
the only thing that makes the output a system.

Full specification: `docs/03-design-charter.md`. This skill is how to *work* on
one.

## The rule that governs every other rule

**Nobody writes a token value. Values are compiled from intent.**

The user states intent — a type ratio, a hue, a spacing base, a shape language
in prose. The compiler produces values. If you find yourself about to write
`#d4d4d8` or `12px` anywhere outside `packages/charter`, stop: you are putting a
decision in the wrong place, and it will be the first of nine. See
`docs/adr/0006-tokens-as-compiled-artifact.md`.

## Three looks, not three settings

A system pass offers three charters and asks for a commitment. The failure to
avoid is **three variations of one idea** — three charters differing only in
corner radius, presented as a choice about a design system.

So a look commits across five families at once: type (scale ratio, weights,
leading, measure), shape, space (including the grid base), colour (how much
brand hue is in the greys) and motion. And the distinctness is **measured**:
`lookDistinctness` reports which families actually moved, a set that moves
fewer than three says so above the cards, and a set that moves none collapses
to one option.

Measure it on tier 1, and exclude the accent ramps. Tier 2 is *supposed* to be
identical across looks — that is what naming roles is for — and brand,
positive and critical come from the user's brief, which every look honours.
Counting either makes every possible look set look alike.

## Sorting a rule into the right bucket

Before adding anything to a charter, decide which of three things it is. Getting
this wrong is the most common and most damaging mistake.

| | Constraint | Preference | Token |
| --- | --- | --- | --- |
| Nature | Hard limit | Taste, direction | Resolved value |
| Form | A number or enum | **Prose** | Generated |
| Example | `contrast.normalText: 4.5` | `"dense but never cramped"` | `--at-radius-control: 8px` |
| Enforced by | A failing check | An agent being steered | A compiler |
| Violated means | Bug. Blocks accept | Drift. Flagged | Impossible by construction |

Three tests:

- **Can a function decide it?** Then it is a constraint, and it must be checked
  rather than described.
- **Would an enum lose information?** Then it is a preference, and it stays
  prose. `"shape": "softly rounded, never pill — 8px controls, 12px cards"`
  steers a model better than `shape: "rounded"` ever will. Do not schema-ise
  taste.
- **Is it a value?** Then it is a token and you do not write it. Write the
  intent that produces it.

## Eliciting a charter from a user

Users rarely arrive with a specification. They arrive with a hex code, a font
name, three adjectives, or a competitor's URL.

**Ask about use, not about aesthetics.** "Who uses this and for how long at a
stretch?" tells you more about density, type size and motion than "do you want
it rounded?" ever will. A tool someone sits in for six hours and a page someone
visits once need opposite answers, and the user knows the first question's
answer without having to have an opinion about design.

Then: what do they already have (brand colour, typeface, guideline document);
what do they admire and specifically why; what do they not want to look like.

**Pre-seed `intent.avoid`.** The defaults that make everything look the same are
worth naming up front: purple gradients, glassmorphism, glowing accents on dark,
gradient text, radial halos, oversized hero type, cream-as-a-personality. Not
banned — a team with a purple brand should use purple — but not reached for.

**Propose three distinct looks, never three variations of one.** Three options
that differ only in border radius is a failed system pass. Distinctness means
different type pairings, different density, different shape language, a
different relationship to colour. If you cannot articulate what is *different in
kind* about each, you have one proposal and two decoys.

**Show, do not list.** A charter proposal rendered as JSON cannot be judged. A
specimen page — real headings, real body at the real measure, a form field, a
button row, a table row, in both schemes — can be judged in seconds.

## Hard rules

These are checked in `packages/critic`. They are not style advice.

- Body text is **16px minimum**. Smaller is a constraint violation.
- **Line height is role-dependent.** ~1.5 body, ~1.15 headings, 1.0 single-line
  controls. One global line-height is the most reliable way to make generated UI
  look subtly wrong.
- **Measure 60–75ch** on any prose container.
- **Hierarchy comes from at least two of size, weight and colour.** Size alone
  is not hierarchy.
- **Contrast meets the charter's constraint**, computed against the *real*
  rendered background, not the token the CSS names.
- **Neutral chroma may not be zero.** Default `0.006`. Pure grey beside a
  saturated brand colour reads as dirty; a trace of the brand hue reads as
  intentional.
- **Targets are at least 24px**, 44px where comfort matters.
- **`focus-visible` is visually distinct from `hover`.** Different events,
  different meanings. A shared style is an accessibility failure.
- **Spacing carries grouping.** Tighter inside a group than between groups. A
  heading gets more space above than below. Equal gaps everywhere means spacing
  conveys nothing.
- **Motion settles, it does not perform.** 80/150/220ms, standard easing. No
  bounce or elastic on routine actions. `prefers-reduced-motion` respected.
- **Content is visible by default.** Nothing animates in from `opacity: 0`
  without a visible fallback.

Reference tables — type scales, the twelve-step palette construction, spacing
and radius scales, the motion set — are in
[`references/scales.md`](references/scales.md). The full token tier contract is
in [`references/tokens.md`](references/tokens.md).

## Palette steps are solved, not chosen

`packages/charter` finds steps 8, 11 and 12 by binary search against step 1 —
the lightest value that still clears the target. Do not replace a solved step
with a hand-picked lightness: a curve that looks right for one hue in one
scheme is a guess, and solving is what removes the hand-tuning pass.

Two things the implementation learned the hard way:

- **Steps 9–10 are the solid family, not part of the ramp.** They carry the
  brand's own lightness, so step 11 can sit between them by luminance. Asserting
  one monotonic run from 1 to 12 is wrong. The invariants are in `checkRamp`.
- **"Ink" is scheme-dependent.** The dark end of a light scheme is
  `--at-neutral-12`; the dark end of a *dark* scheme is `--at-neutral-1`.
  Verifying against an abstract near-black while emitting `var(--at-neutral-12)`
  reports 5.3:1 for a button that renders at 2.2:1. Always verify the colour you
  actually emit.

## Changing a charter that already has components

Never regenerate blindly. `atelier charter diff <before> <after> --system <dir>`
classifies every generated component by **what it actually points at**, read
from its own `tokens.css`:

| Verdict | Meaning | What to do |
| --- | --- | --- |
| `unaffected` | Nothing it references moved | Nothing |
| `advisory` | Something moved; every charter constraint still holds | Re-run it |
| `breaking` | A token it depends on is gone, or the charter fails its own verification | It cannot be regenerated as it stands |

**A value change is advisory, not unaffected.** An earlier version of this
skill said a component referencing a changed token "already follows" — it does
follow, in the sense that its CSS still resolves. But contrast is measured
against the colour that is actually painted, and target size is measured in a
browser; neither can be concluded from the fact that the chain is intact. Only
re-running the component checks them.

**And advisory is not breaking.** A tool that called every colour change
breaking gets switched off within a week. The command exits non-zero only on
`breaking`, so it can sit in a hook.

Expect a brand hue change to make *every* component advisory — in the
eight-component reference system it moves 38 tokens and touches all eight. That
is not components escaping their tokens; it is what pointing at
`--at-brand-solid` means. Breaking is the one that says something is wrong.

A re-run is seeded with the existing primitive, so behaviour is preserved and
only styling is reconsidered.

## When reviewing a charter

- Is anything in `intent` actually a constraint in disguise? Move it.
- Is anything in `constraints` actually taste? It will block something it should
  not.
- Does every accent have a verified contrast pair for text on it?
- Is there a dark scheme, and is it a tier-2 mapping rather than a second
  palette?
- Does `density` say what it means in *rows and padding*, not just in adjectives
  — so the tenth component interprets it the way the first did?

## Credit

The taste rules here — tinted neutrals, the named defaults to avoid, the motion
and spacing heuristics — are informed by [Impeccable](https://impeccable.style/)
by Paul Bakaus. Written from scratch for this codebase; nothing is copied. For
general frontend design review outside Atelier, use Impeccable itself.
