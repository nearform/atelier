# ADR-0022 — Adapter parity is measured on the accessibility tree

**Status:** Accepted · 2026-12-03

## Context

[ADR-0002](0002-ui-sdk-as-component-substrate.md) bets that a UI SDK primitive
holds all the behaviour and that an adapter is a thin rendering layer, so
multi-framework export is mechanical rather than N code generations.
[ADR-0014](0014-multi-framework-export-confirmed.md) confirmed the packages
exist and said each adapter probe "should be expected to find something".

To check that, "the same component" has to mean something precise. The obvious
reading — the same HTML — is useless. Vue, Svelte and Solid each leave their
own markers, a web component *must* have a host element wrapping the real
control, and attribute order is nobody's business but the framework's.

## Decision

Two components are the same when **assistive technology cannot tell them
apart, and neither can a keyboard**.

Concretely, parity compares:

- The sequence of **exposed** nodes — those with a role or a `data-slot`, that
  are not presentational and not hidden — with their roles, slots, tab stops,
  disabled state and `aria-*`.
- The **behavioural contract** for the pattern the component claims, run
  against each adapter. The same tablist rules — one tab stop, arrows
  traverse, a disabled tab stays reachable — hold whoever drew it.

And deliberately does **not** compare:

- **Wrapper elements.** `<ui-tabs-tab>` around a `<button role="tab">` is not
  a difference. It carries `role="none"`, which *means* "I am not in the
  accessibility tree", and the adapter puts it there for exactly this reason.
  A check that counts a presentational wrapper as a difference has
  misunderstood ARIA, not found a bug.
- **Generated ids.** Every framework makes its own. What matters is whether
  `aria-controls` *resolves* to an element, so that is what is compared — a
  dangling reference is a real defect and a differing string is not.

This made the contracts framework-agnostic as a side effect: they used to
build selectors from our own class prefix, so they could only check our own
React output. They take a selector pair now, and the probes drive them through
`data-slot`, which every adapter emits.

## What the probes found

All five adapters — React, Vue, Svelte, Solid, Web Components — render
`button`, `switch` and `tabs` with an identical accessibility tree and pass
every contract. The bet holds.

The probes also found three things about the work rather than the libraries:

**A probe that blames a framework for the harness is worse than no probe.**
The first Svelte switch passed a raw snippet as `children` instead of
rendering `SwitchThumb`, and the probe reported that Svelte was "missing the
switch thumb" — true of the fixture, false of the adapter, and believed.

**Svelte 5 rune modules need the compiler, and nothing says so.** A plain
`.js` file may use `$state`; only the `.svelte.js` suffix marks it. Omit
`compileModule` and the bundle builds, then fails in the browser with
`$state is not defined`, which looks like a runtime bug and is a build one.

**Solid's JSX is a compile-time transform**, not a runtime factory, so the
harness uses `createComponent` rather than dragging babel in — the same choice
as Vue's `h`.

## Alternatives considered

**Compare the HTML.** Reports a difference for every adapter and tells you
nothing about any of them.

**Compare Playwright's accessibility snapshot.** Closer to the right idea, and
it hides `data-slot` — which is the thing our CSS and our checks hang off, so
a parity check that cannot see it would miss a whole class of styling bug.

**Trust the library.** It is a beta, and the one bug M0 found was
framework-specific prop timing: React hid it because options arrive on the
first render, and custom elements exposed it because object props arrive after
construction. That bug is invisible to any React-only suite.

## Consequences

**Good.** "The same component" is a checked claim with a negative control,
not an assumption. The contracts got more general, and a typo —
`.at-switchinput[type="checkbox"]`, a selector that could never match — fell
out of the refactor.

**Bad.** Parity is proven for three primitives, not sixty. The fixtures are
hand-written per framework, so each new one is five snippets, and nothing
stops the catalogue growing past what is probed.

**Bad.** The comparison is to React. If React's adapter is wrong, parity says
everything is fine. The contracts are the independent check — they encode what
the *pattern* requires, not what React does — but only for patterns that have
one.

**Honest gap.** Angular was not probed. Its peers are `@angular/core` 21+
with a compiler, zone.js and rxjs, and rendering a component headlessly needs
a toolchain an order of magnitude heavier than the others put together. That
is a cost worth paying when somebody wants Angular output, and not before —
but it means the claim here is four adapters plus React, not five plus React.

> **Correction, 2026-12-03.** The paragraph above was an estimate, asserted
> twice without being tested, and it was wrong. Angular was probed the next
> day and passed on the first attempt: six adapters, three fixtures, zero
> differences and zero contract findings.
>
> The estimate missed two things. The adapter ships **directives**, not
> templated components, so there is no component template in the library to
> compile and the heavy part of an Angular build never arises. And zone.js
> was never needed — Angular 21 runs zoneless. What it does cost is bundle
> size: about 2MB against Vue's 400kB, nearly all of it the JIT compiler the
> *probe harness* loads to link Angular's partial-compilation format at
> runtime. A consumer would link ahead of time with Angular's own build and
> pay none of it.
>
> The decision this record makes is unchanged. Only the cost estimate in this
> paragraph was wrong, and it is left in place rather than rewritten, because
> a record that quietly corrects itself teaches nothing.
