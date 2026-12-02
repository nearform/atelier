# ADR-0006 — Design tokens are compiled, never hand-written

**Status:** Accepted · 2026-12-02

## Context

UI SDK ships no token system and its components are unstyled by design, so the
entire visual layer is Atelier's to define. How that layer is authored decides
whether the output is a design *system* or forty components that happen to share
a repository.

The obvious approach — let the user (or the agent) write token values — fails in
a specific, predictable way. Someone needs a slightly darker border, writes
`#d4d4d8` next to the existing `--border`, and a month later the system has nine
greys, three radii that were meant to be one, and no way to know which are
intentional.

Agents make this worse, not better. A model asked to style a component will
produce a plausible value for anything not pinned down, every time, and each
plausible value is slightly different from the last.

## Decision

**Nobody writes a token value. Values are compiled from intent.**

The charter holds intent — a type ratio, a hue and chroma, a spacing base, a
shape language in prose. `packages/charter` compiles that into three tiers:

1. **Primitive** — generated scales. `--at-neutral-1…12`, `--at-size-0…12`.
   Components may never reference these.
2. **Semantic** — role mappings, defined once per colour scheme.
   `--at-surface`, `--at-text-muted`, `--at-radius-control`.
3. **Component** — the override seam, generated with each component.
   `--at-button-bg: var(--at-brand-9)`.

Component CSS references **only tier 3**. Three checks in `packages/critic`
enforce it: no literal values, no tier-1 references from a component, and every
tier-3 token must resolve through tier 2 to tier 1.

## Alternatives considered

**Hand-authored token files** (Style Dictionary, a JSON token set). Standard and
flexible. Does not solve the problem — it relocates it, because nothing stops a
hand-authored file from containing nine greys.

**Two tiers, primitive and semantic.** Simpler, and loses the per-component
override seam. Consumers would then theme by overriding semantic tokens, which
changes every component at once, or by writing CSS against our class names,
which is how a design system becomes unmaintainable.

**Let the agent write values but review them.** Review does not scale, and this
is exactly the kind of error review is worst at: each individual value looks
fine.

## Consequences

**Good.** Dark mode is a tier-2 mapping and nothing else. Changing the brand hue
is one charter edit. Most charter changes leave existing components *unaffected*
because they reference tokens rather than values — that is the whole payoff.
Theming is a documented seam rather than CSS surgery. And "is this component
on-system?" becomes a check with a yes/no answer rather than a matter of taste.

**Bad.** Less expressive. A component that genuinely needs a one-off value has
to earn it by adding a token, which is friction. That friction is the feature,
but it will occasionally be the wrong trade and will be felt as rigidity.

**Also bad.** The compiler is now load-bearing. A bug in palette generation is a
bug in every component simultaneously. It gets property tests: every emitted
semantic pair meets its contrast constraint, every chain resolves, every scale
is monotonic.
