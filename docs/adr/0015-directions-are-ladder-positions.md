# ADR-0015 — A design direction is a position on a ladder, not a set of values

**Status:** Accepted · 2026-12-02

## Context

The component pass offers three takes on the same component and asks a person
to choose. Something has to say what makes them different.

The obvious shape is a map: a direction is `{ '--at-button-radius':
'var(--at-radius-full)', … }`, merged over the recipe. It is easy to write,
easy to read, and it is what the first implementation did.

Then the refine loop needs to exist, and "make it rounder" has to mean
something. With maps, "rounder" is a lookup from the current value to the next
one — a relation that lives nowhere, is defined per token, and has no end. And
the loop has to be able to **stop**: ADR-0011 requires it to admit defeat
rather than churn, which means distinguishing "that round changed nothing"
from "that round worked". With free-form maps the two are indistinguishable,
because a map that produces the same values is still a different map.

## Decision

A direction is a **position on an ordered ladder per axis**.

```ts
quiet:      { radius: 0, padding: 0, weight: 0, duration: 0 }
grounded:   { radius: 1, padding: 1, weight: 1, duration: 1 }
expressive: { radius: 3, padding: 2, weight: 2, duration: 2 }
```

Each rung is a **tier-2 token**. A direction is applied by matching a tier-3
token's role suffix — `--at-dialog-control-radius` has the role
`control-radius`, which ends in `radius`, so it is a radius decision.

Three things follow, and they are the reason for the shape:

**`token-escape` holds by construction.** A direction cannot introduce a
literal, because there is nothing to introduce: every rung is a tier-2 name,
and the ladders are asserted against the compiled charter in a test. The rule
is not enforced by the planner being careful.

**"Rounder" is a step, and the end of the ladder is a clamp.** A refinement
that cannot move says so. That is the signal the bounded loop needs, and it is
a different stop from running out of rounds — the user is told which.

**A value that is not a choice can opt out.** A switch track and a radio are a
pill and a circle *by definition*; their radius carries the affordance, not a
preference. Those tokens are marked `structural: true` and no direction
rewrites them. A "quiet" switch with square corners would not be a quieter
switch, it would be a broken one.

## Alternatives considered

**Token maps per direction.** Simplest, and it was the first implementation.
Rejected when the refine loop needed to detect a no-op; see above. It also
scales badly — every new component means writing three maps rather than
inheriting four ladders.

**A model picks the values.** That is the eventual story for a *model* planner,
and this is not in its way: `planDirections` takes directions as an argument.
What it cannot be is the only story, because then the fan-out does not work
without an API key, and neither do the tests.

**Continuous parameters** — a "roundness" from 0 to 1, mapped to a radius.
Expressive, and it lands between the charter's rungs, so it generates values
that are not on any scale. That is a `scale-conformance` failure by
construction, which is an odd thing to build on purpose.

## Consequences

**Good.** Directions are data, cheap to add, and impossible to write as an
escape. The refine loop gets a termination signal it can explain in words.
Components inherit direction support without writing anything.

**Bad.** The axes are fixed at four — radius, density, weight, motion — and a
component whose character lives elsewhere gets a weak fan-out. A switch is the
worst case in the current catalogue: three directions move **one** of its
seventeen tokens, because its radius is structural and it has no padding or
weight surface. The fan-out measures this and says so rather than presenting a
non-choice as a choice, which is mitigation, not a fix. Elevation is the
obvious missing axis and the charter has no elevation tokens yet.

**Bad.** Role matching is a suffix convention. `--at-foo-corner-radius` works;
`--at-foo-rounding` is silently not a radius. The convention is already how
every recipe names tokens, and a mismatch is visible — the direction simply
does nothing to that token — but nothing enforces it.
