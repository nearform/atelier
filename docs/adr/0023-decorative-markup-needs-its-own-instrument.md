# ADR-0023 — Decorative markup needs its own instrument

**Status:** Accepted · 2026-12-03 · supplements [ADR-0022](0022-parity-is-the-accessibility-tree.md)

## Context

[ADR-0022](0022-parity-is-the-accessibility-tree.md) settled that adapter
parity is measured on the accessibility tree: the exposed nodes, their roles,
tab stops and `aria-*`. That is the right instrument for "is this the same
component to use", and it was arrived at deliberately, twice.

It has a blind spot, and writing the Solid and Svelte emitters walked straight
into it.

A checkbox's checkmark is `aria-hidden="true"`. That is correct — it is
decoration, the state is carried by `aria-checked`, and a screen reader should
not announce an SVG. So the glyph is, by design, absent from everything
ADR-0022 compares.

The `ComponentPlan` stored that glyph as **JSX**, which was invisible while
React was the only adapter. Vue inserts fixed markup with `innerHTML`, so
`strokeWidth={2}` became a literal attribute: `strokewidth="{2}"`. The tick
rendered at the default stroke width instead of 2, in both light and dark, in
every generated Vue package.

Nothing in the repository noticed. The accessibility comparison correctly
ignored it. The source checks read text rather than rendering it. The rendered
checks measure contrast and target size, and an `aria-hidden` SVG inside a
checked box has neither. It is the same shape as the M2 bug where a checked
checkbox had no checkmark at all — caught then only by looking at the gallery.

## Decision

Fixed markup in a plan is **HTML, never JSX**, and every adapter inserts it
through its own raw-HTML mechanism: `dangerouslySetInnerHTML`, `innerHTML`,
`{@html}`. One representation, four insertions, no translation step to get
wrong.

And parity gains a second instrument. `compareDecoration` compares the
attribute **names** each adapter puts on each tag, pooled per tag name:

- It sees `stroke-width` on one side and `strokewidth` on the other.
- It ignores tags present on only one side, so a web component's host
  elements are not a difference.
- It ignores `id`, because every framework generates its own and the aria
  comparison already checks the relationships resolve.

The two instruments answer different questions and both are needed. The
accessibility tree asks *is this the same component*. This asks *does it look
the same*, as closely as attribute names can tell without comparing pixels.

## Alternatives considered

**Compare rendered pixels.** The real answer to "does it look the same", and
it brings screenshot diffing, its flakiness and its storage into a check that
runs on every component. Worth revisiting; too heavy to reach for first.

**Compare the full HTML of `aria-hidden` subtrees.** Precise, and it fails on
framework noise — Svelte's comment markers, attribute order — which is
exactly why ADR-0022 stopped comparing HTML in the first place.

**Translate JSX attribute names per adapter.** A small map — `strokeWidth` to
`stroke-width` — and then an open-ended one, because the next glyph uses an
attribute the map has not heard of. Storing HTML removes the translation
rather than making it more careful.

**Leave it.** A tick at the wrong weight is cosmetic. It is also exactly the
class of defect this product exists to prevent, in the component that has
already produced one of them.

## Consequences

**Good.** The blind spot is covered by something cheap and deterministic, with
a negative control. The plan now holds one framework-neutral representation
instead of React's.

**Bad.** Attribute *names* are not attribute *values*. An adapter that renders
`stroke-width="1"` where React renders `stroke-width="2"` passes both
instruments. Only pixels would catch that, and nothing here looks at pixels.

**Bad.** Pooling per tag is coarse. Two `<svg>` elements with complementary
attribute sets look identical to one with the union, which is why the pooling
is across every element with that tag rather than pairwise — it errs toward
reporting a difference, and a false alarm here is cheap.

**Found, not foreseen.** This instrument exists because a bug got through, in
a component that had already taught the same lesson once. It is reasonable to
assume the remaining blind spots are the same shape: things that are correctly
invisible to accessibility, and therefore invisible to us.
