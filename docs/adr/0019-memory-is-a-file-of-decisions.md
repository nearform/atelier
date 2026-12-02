# ADR-0019 — Memory is a readable file of decisions, and it moves the offer

**Status:** Accepted · 2026-12-02

## Context

M4 asked for "agent memory: decisions and rejected directions, scoped per
project", and set an exit criterion that is unusually honest for a roadmap
item: *are later components accepted with fewer rounds than earlier ones? If
not, the memory design is wrong and that is the thing to fix.*

The thing worth remembering is not obvious. A system could remember prose
about the project, embeddings of past briefs, or a model's summary of the
user's taste. All three are hard to verify and impossible to inspect.

What is clear is the failure to avoid. The catalogue's three directions are
fixed points on fixed ladders. A person whose taste sits *between* them —
rounder than Grounded, but snug and light — can never be offered it, however
many times they ask. They revise every component, forever, and the system
learns nothing from any of it.

## Decision

**Decisions, in a plain JSON file beside the charter.** What was chosen, the
ladder position behind it, what was on the table and passed over, how many
rounds it took, and the person's own note. Nothing about the person, nothing
from briefs that were not acted on, no free text but theirs. A record of
decisions, not a profile.

**And memory moves the offer.** After the first decision the three options
stop being the catalogue's and re-centre on the remembered position: that
position, one step quieter, one step bolder. The catalogue stops being the
centre of the world and the project becomes it.

The median rung, not the mean: a mean lands between rungs and has to be
rounded back, and one outlying choice drags it. A median is a rung somebody
actually picked.

Three rules that keep it from doing harm:

- **Only successful passes are recorded.** A component that did not clear the
  gate is not a decision about taste.
- **Explicit directions beat memory.** A refinement round is steering, and
  being pulled back toward the average would make "rounder" mean "rounder,
  mostly, unless you usually don't".
- **A file belonging to another system is refused**, and a corrupt one warns
  and starts fresh without being touched.

## The measurement

Ten components, one scripted person, one fixed taste that is deliberately not
one of the catalogue's three:

```
without memory : 3 3 3 3 3 3 3 3 3 3  (30 rounds)
with memory    : 3 1 1 1 1 1 1 1 1 1  (12 rounds)
```

The first costs full price, because there is no history yet.

**It is a scripted person, not a human study.** What it shows is that the
mechanism converges and how fast. Whether a real person's taste transfers
across components this way is untested, and the only way to find out is real
users.

**The measurement earned its keep immediately.** The first run came back
`3 1 3 1 3 1 3 1 3 1` — memory working, then forgetting, then working. The
workflow rebuilt each direction's rungs from a map keyed by the *catalogue's*
ids, so a memory-derived option fell through to `grounded`, and the project
recorded a decision nobody had made, poisoning the median every other
component. No test would have caught it: every individual pass was correct.

## Alternatives considered

**Mastra's memory.** Built, durable, and already in the stack. It is scoped to
agents and threads, and there are no agents here; it would also put the
decisions somewhere the user cannot read.

**A model summarising the user's taste in prose.** Expressive, and it cannot
be checked, cannot be diffed, and silently drifts. The failure mode is a
system that behaves differently for reasons nobody can see.

**Remember and auto-apply, with no cards.** Fewer clicks, and it takes away
the decision the product exists to offer. The remembered position is listed
first, with the other two one step either side; it is never applied unasked.

**Remember rejections as dislikes.** Tempting and wrong. A direction not
chosen once is not disliked — it was second place. Rejections are recorded for
the record and for `DESIGN.md`; they do not narrow what is offered.

## Consequences

**Good.** The user can read, edit, delete or commit their own memory. The
effect is measurable, and it is measured. The mechanism is four integers per
decision, which is small enough to reason about completely.

**Bad.** It converges, which is the same thing as narrowing. After ten
decisions the offers sit in a one-step neighbourhood of a median, and a
genuinely different suggestion — the thing a good collaborator sometimes
offers — never appears. There is no exploration term, and no way to say "show
me something else" except by editing the file.

**Bad.** Four integers is a small model of taste. It cannot record *why*, so a
person who chose roomy padding for a dialog and snug for a toolbar is averaged
into something neither of them wanted. Per-component or per-context memory is
the obvious next thing and is not built.

**Operational.** The file sits beside the charter, so it is shared by whoever
shares the repository. A team with disagreeing tastes will see the median of
the team, which is probably right and is certainly not what either of them
would choose.
