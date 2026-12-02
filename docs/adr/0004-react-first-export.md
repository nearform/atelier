# ADR-0004 — React-first multi-framework export, gated by capability probes

**Status:** ~~Accepted~~ **Superseded by [ADR-0014](0014-multi-framework-export-confirmed.md)** · 2026-12-02

> M0 found that all six adapters exist on npm and that the same primitive runs
> unchanged through `@ui-sdk/web`. The premise of this record — that the
> non-React adapters could not be confirmed — was false; it was based on the
> documentation site rather than the registry. Kept for the reasoning.

## Context

Exporting to several frameworks is a headline promise of the product, and
[ADR-0002](0002-ui-sdk-as-component-substrate.md) makes it architecturally
cheap: the primitive is framework-free, so an adapter is a mechanical mapping.

But when the architecture was researched (2026-12-02), only UI SDK's React
adapter was documented in enough depth to build on — `createParts` from
`@ui-sdk/react/primitive`, React 19+, per-entry imports. Vue, Svelte, Solid,
Angular and Web Components are listed as supported, but their package names and
entry points were not readable. The Frameworks navigation item had no link.

Shipping an emitter for a framework whose adapter API we have not run is how a
tool generates code that does not compile and loses a user's trust in one go.

## Decision

1. **React ships in v1.** Verified, tested, supported.
2. **Every other framework is gated behind a capability probe.** A probe renders
   a fixture primitive through the candidate adapter in CI. An emitter is
   enabled only when its probe passes, and the probe result is committed.
3. **The emitter interface is built for N frameworks from day one.** Adding one
   is a template plus a probe, never a change to the generation pipeline.
4. **Nothing is advertised on the strength of a marketing page.** The UI in the
   studio lists the frameworks whose probes pass, and nothing else.

## Alternatives considered

**Ship all six emitters now, from the documented claims.** Fastest to a good
feature list. Generates broken code for five of them. Rejected outright.

**Ship React only and drop the multi-framework promise.** Honest and simple, but
it throws away the main reason for choosing UI SDK in the first place.

**Write our own adapters for the other frameworks over `@ui-sdk/core`.** The
core holds the behaviour, so this is possible. It is also a real, ongoing
engineering commitment per framework. Held as the fallback if UI SDK's own
adapters turn out not to exist in a usable form — which is exactly what M0 in
the [roadmap](../08-roadmap.md) exists to find out.

## Consequences

**Good.** We never ship an emitter that produces code we have not compiled. The
probe is a permanent regression test, so a framework that works today and breaks
on a UI SDK upgrade is caught by CI rather than by a user.

**Bad.** The feature list is shorter than the architecture permits, possibly for
a while, and that is a real competitive cost. We accept it: "exports to six
frameworks" is worthless the first time one of them does not build.

**Risk owned.** This is the single largest unknown in the project. It is the
first milestone in the roadmap, and M0 is explicitly allowed to invalidate this
decision.
