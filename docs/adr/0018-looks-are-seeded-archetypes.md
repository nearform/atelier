# ADR-0018 — Three looks are seeded archetypes, varying five families at once

**Status:** Accepted · 2026-12-02 · answers open question 2 in [08](../08-roadmap.md)

## Context

The system pass offers three looks and asks someone to choose. The roadmap
carried this as an open question from the beginning:

> **How distinct can three charter proposals actually be?** Three variations of
> one idea is a failed system pass. If the model cannot reliably produce three
> genuinely different coherent looks, the system pass needs a different
> mechanism — possibly seeded archetypes rather than open generation.

The failure mode is specific and it is not "the looks are ugly". It is that
three charters differing only in corner radius get presented as a choice about
a design system. Someone spends real attention on it, picks one, and finds out
a week later that the decision they thought they made was never on the table.

## Decision

Three **seeded archetypes**, each committing across **five families at once** —
type, shape, space, colour and motion — and the distinctness is **measured**,
not asserted.

| | Instrument | Canvas | Editorial |
| --- | --- | --- | --- |
| For | software people live in all day | the balanced reading | products that are mostly reading |
| Type scale | 1.15 | 1.2 | 1.333 |
| Shape | 2/4/6 | 8/12/16 | 14/20/26 |
| Grid | 4px | 4px | **5px** |
| Neutrals | 0.003 chroma | 0.006 | 0.012 |
| Motion | 60–240ms | 80–320ms | 100–420ms |

`lookDistinctness` reports which families actually move. A set that moves
fewer than three says so in the payload, and the studio shows it above the
cards. A set that moves none collapses to one option, because three names for
one design is not a choice.

Archetypes are a **seam, not a ceiling**: `runSystemPass` takes `looks` whole
as an alternative to archetypes, which is what a model-backed `charterAgent`
will produce. The archetypes are the deterministic implementation of that
step, exactly as `planDirections` is for component directions.

## Measuring it honestly

The first measurement said 82% of declarations were shared between looks and
looked damning. It was the wrong measurement twice over.

**Tier 2 is supposed to be identical.** Three charters agreeing that
`--at-radius-control` means `--at-radius-1` is the token system working. Only
tier 1 holds values.

**The accent ramps are the user's, not the look's.** Brand, positive and
critical come from the brief, and all three looks honour the same brand
colour. Counting them makes every possible look set look alike.

On the values a look actually owns, 63–78% differ between any two. That is the
number in the test, with the exclusions written down beside it.

## Alternatives considered

**Open generation by a model.** The original plan, and still the better answer
when a model is available — a model can produce a look nobody anticipated,
which three fixed archetypes by definition cannot. It is not available here,
and more importantly it cannot be *relied on* for distinctness without
measuring it, which is the mechanism this ADR adds either way.

**One axis, three settings** (three radii, say). Trivial to build, and it is
the failure the open question named.

**More than three looks.** More ground covered, and a worse decision: the
point of the step is to make a commitment, and six specimens is a survey.

**Random sampling of the charter space.** Produces incoherent systems. A look
is a set of decisions that agree with each other; sampling five families
independently gives you a 1.333 type scale on a 4px grid with instant motion,
which is nothing.

## Consequences

**Good.** The question is answered with a check rather than an opinion, and
the check survives whatever produces the looks later. A deterministic system
pass runs with no API key, like everything else here.

**Bad.** Three fixed archetypes cannot surprise anyone. They are a floor —
coherent, distinct, verified — not a design process, and a team whose brand
needs something none of them is near gets nothing useful from this step until
there is a model behind it.

**Bad.** The archetypes are opinions presented as neutral infrastructure.
"Instrument", "Canvas" and "Editorial" are three readings of what software
looks like in 2026, written by one author in an afternoon. They should be
treated as a starting catalogue to be replaced, not a taxonomy.

**Also bad.** `space.base: 5` in Editorial is a genuinely different grid, and
nothing downstream knows that. Every component inherits it correctly because
everything is compiled, but a consumer with their own 4px-grid layout code
will find the two do not line up.
