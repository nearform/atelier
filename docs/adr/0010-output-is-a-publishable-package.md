# ADR-0010 — Output is a standalone publishable package with no Atelier dependency

**Status:** Accepted · 2026-12-02

## Context

A design system is infrastructure. Teams build on it for years. The question any
serious adopter asks first is: *what happens to my component library if this
tool goes away?*

If the honest answer is "it stops working" or "you cannot change it by hand",
nobody responsible will adopt it — correctly.

There is also a quieter failure. Tools that own their output tend to make
hand-edits dangerous: edit a file, regenerate, lose the edit. That teaches users
not to touch their own design system, which is the opposite of what a design
system is for.

## Decision

Atelier emits an ordinary, buildable, publishable package.

- **No `@atelier/*` import ever appears in generated code.** Enforced by the
  `no-atelier-import` check at P0.
- No telemetry, no licence check, no call home.
- No runtime that needs to be present for the components to work.
- The package builds, tests, publishes and is editable by hand with no Atelier
  involvement.
- Provenance lives in `meta.json` and `DESIGN.md` — data, not a dependency.

Regeneration is **opt-in per component**, never automatic, and a re-run is a
component pass seeded with the existing primitive rather than a blind overwrite.
Hand edits are a legitimate thing to do, and the tool must not punish them.

## Alternatives considered

**A runtime package the output depends on** (`@atelier/runtime`). Smaller
generated output and a central place to ship fixes. It also makes every user's
design system permanently dependent on our release cadence and our continued
existence. Rejected for the thing this decision exists to prevent.

**A hosted registry with CLI pull.** The shadcn model, and it works well. It
adds infrastructure, requires us to stay online for installs, and was explicitly
scoped out of v1 — it can be built *on top of* a package later.

**Write directly into the user's existing repository.** Considered and
deferred. Needs filesystem and git integration and conflict handling, and it
makes "what does Atelier own?" ambiguous. A package has a clear boundary.

## Consequences

**Good.** Adoption risk is near zero and the answer to "what if you disappear"
is "nothing happens". Users can hand-edit, fork, vendor or publish. The output
is reviewable as ordinary code in ordinary pull requests.

**Bad.** Some duplication across generated components where a shared runtime
would have factored it out. We cannot ship a fix to existing output — a bug in
an emitter is fixed for new generations, and existing components need a re-run
the user chooses to do. Both are real costs, and both are preferable to the
alternative.

**Constraint on every emitter.** Templates must be self-contained. This is
checked, not trusted.
