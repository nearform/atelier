# ADR-0013 — Prefer a shipped primitive; compose behaviours only when none fits

**Status:** Accepted · 2026-12-02 · *arises from [M0](../09-m0-findings.md)*

## Context

The component pass was designed on the assumption that Atelier generates a
bespoke `definePrimitive` for every component, composed from raw behaviours.
That assumption was made before anyone installed the package.

M0 found that `@ui-sdk/core` ships **~60 complete primitives** — combobox,
calendar, tree, command palette, date picker, colour picker, image cropper,
carousel, OTP input, and so on — each with matching parts in every framework
adapter. The shipped combobox exposes fifteen slots and, in probe B, filtered,
highlighted, announced and committed correctly with no code of ours.

Generating a bespoke combobox when `@ui-sdk/core/combobox` exists is strictly
worse on every axis that matters. It is more model calls, more code to review,
more surface to get wrong, and it forfeits the library's own maintenance and bug
fixes forever.

## Decision

The component pass gains a new first step, **primitive selection**, before
behaviour selection:

1. **Does a shipped primitive fit the brief?** If yes, Atelier styles and
   configures it. The generated component imports the shipped primitive, adds
   its tier-3 tokens and CSS, and emits adapters, stories and tests as usual.
2. **Does one nearly fit?** Use it and extend it through its documented options
   and slots. Do not fork it.
3. **Does none fit?** Only then compose a bespoke primitive from behaviours.
   This is the path for genuinely novel components, and it remains fully
   supported — probe A proved it works.

The decision, the primitive used, and the reason are recorded in `meta.json`.
When a bespoke primitive is generated, `meta.json` must say which shipped
primitives were considered and why each was rejected.

## Alternatives considered

**Always generate bespoke.** The original design. Maximum control, and it
re-implements sixty well-tested components with a language model. Rejected
once the shipped catalogue was actually read.

**Always use shipped, never bespoke.** Simpler product and a hard ceiling: the
moment a user needs something not in the catalogue, Atelier has no answer. The
bespoke path is what makes this a design-system builder rather than a theme
generator.

**Let the model decide freely, with no explicit step.** It would sometimes pick
well. "Sometimes" is not a product behaviour, and the choice is too consequential
to leave implicit — it decides how much code exists and who maintains it.

## Consequences

**Good.** Most components become a styling and configuration problem rather than
a code-generation problem — dramatically cheaper, faster, and more reliable.
Accessibility for those components is the library's, maintained upstream. The
review surface per component shrinks to CSS and tokens, which a human can
actually read. The quality floor rises for exactly the components that are
hardest to get right.

**Bad.** Two generation paths to build and maintain instead of one, and the
boundary between them is a judgement call that will sometimes be made wrong. A
component built on a shipped primitive inherits its constraints — if the shipped
combobox cannot do something the brief asks for, the pass has to notice and fall
back rather than fight it.

**Also bad.** It deepens the coupling to a beta library. Styling a shipped
primitive binds us to its slot structure, which is a larger surface than
`definePrimitive` alone. The contract test suite grows to cover the shipped
primitives we actually use.

**On the product.** This materially changes the economics. The roadmap's target
of ten minutes from brief to accepted component was set assuming bespoke
generation throughout; for catalogue components it should be much faster, and
the metric should be split by path.
