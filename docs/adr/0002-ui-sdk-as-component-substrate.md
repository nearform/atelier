# ADR-0002 — UI SDK as the component substrate

**Status:** Accepted · 2026-12-02

## Context

Atelier generates components. The hardest and least forgiving parts of a web
component are not visual: keyboard traversal, focus management and return,
selection models, popup layering and dismissal, typeahead, virtualisation, and
the ARIA relationships that make a widget legible to assistive technology.

These are also the parts a language model is worst at. They are stateful,
cross-cutting, and subtly wrong in ways no screenshot reveals. A model will
produce a combobox that looks right and traps focus.

A second constraint: the product promises export to several frameworks. If a
component is generated independently per framework, the versions diverge
immediately, and the behavioural bugs differ between them.

## Decision

Build on [UI SDK](https://ui-sdk.dev/) (`@ui-sdk/core`, `@ui-sdk/react`). Each
generated component is a `definePrimitive` object — state, imperative API, slots
with ARIA attributes and interaction bindings — carrying no framework. Framework
adapters render the same primitive.

Atelier generates the primitive and the styles. It does not generate focus
management.

## Alternatives considered

**Radix / Ark UI / React Aria.** Mature and excellent, but React-first in a way
that makes the portable-primitive story weaker. React Aria's hook model in
particular does not produce a framework-free artifact that another adapter can
render.

**Generate behaviour from scratch per component.** Maximum control, and the
quality floor is whatever the model managed that day. Rejected: this is the part
of the problem we are least able to verify and least able to fix at scale.

**Web Components as the portable layer.** Genuinely portable, but the framework
integration story — form participation, SSR, typed props — is worse per
framework than an adapter over a shared primitive.

## Consequences

**Good.** One artifact to get right. Multi-framework export becomes a template
expansion rather than N generations. Accessibility starts from a floor the
library provides rather than from whatever the model remembered. Review surface
per component is small enough for a human to actually read.

**Bad, and accepted.** UI SDK is beta; its own documentation says the APIs may
change. We have taken a dependency on a young library for the part of the system
that is hardest to replace. Mitigations: exact version pins with no ranges, all
UI SDK usage funnelled through `forge-kit` templates so a breaking change is a
template edit, and `__contract__.test.ts` asserting the API surface we rely on
so an upgrade fails loudly rather than subtly.

**Also bad.** UI SDK ships no design-token system and its components are
unstyled by design. The entire visual layer is ours to build, which is why
[ADR-0006](0006-tokens-as-compiled-artifact.md) and
[03 — Design Charter](../03-design-charter.md) carry so much weight.
