# ADR-0008 — Two-tier critique: deterministic gate, then LLM judge

**Status:** Accepted · 2026-12-02

## Context

Generated design is only as good as the thing judging it, and the judge runs on
every variant of every component. It has to be fast, cheap, trustworthy, and
able to assess things that are genuinely matters of judgement.

No single mechanism does all four. A language model asked to check a contrast
ratio will estimate, be wrong sometimes, and can be talked out of its answer. A
rule engine asked whether a card's hierarchy reads correctly will produce a
number that means nothing.

## Decision

Split the critique by what kind of question is being asked.

**Tier 1 — deterministic.** No model. Contrast computed against the real
rendered background. Token escapes found by parsing CSS. Target size measured.
ARIA checked with axe-core. Focus order walked. Typecheck and lint. The verdict
is PASS or FAIL, it is not an opinion, and it is not negotiable. **A variant
with an unrepaired P0 is never shown to the user.**

**Tier 2 — judgement.** `criticAgent` scores the rendered variant on Hierarchy,
Clarity and Craft, 0–10 each, with findings at P0–P3. Advisory: it drives the
recommendation and the refine loop, and the user can override it.

Tier 1 runs first, so broken variants are never judged — judging something that
will be dropped is pure waste.

The judge is given the rendered variant, the charter and the state matrix. It is
**not** given the variant's label, the brief, the recommendation, or which agent
produced it.

## Alternatives considered

**LLM judge only.** Much less code. Unreliable on exactly the questions that
have correct answers, non-deterministic on re-runs, and expensive per variant.

**Deterministic checks only.** Trustworthy and cheap, and it cannot tell the
difference between a component that is correct and one that is good. Everything
would pass and look generic, which is the failure mode this product exists to
avoid.

**A human judges everything.** That is the current state of the world, and the
reason design systems take a year.

**Multi-judge consensus from the start.** Better signal, three times the cost.
Held in reserve for if the single judge proves unstable across runs — an open
question in the [roadmap](../08-roadmap.md).

## Consequences

**Good.** The quality floor does not depend on a model: accessibility and
token discipline are guaranteed by arithmetic. The model is spent only where
judgement is actually required. Findings are specific and actionable because
tier 1 knows the rule it checked and tier 2 is required to name a location and a
fix.

**Bad.** Two systems to maintain, and the boundary needs policing — there will
be pressure to move a fuzzy check into tier 1 because it is cheaper there, and
the result would be a rule that produces confident nonsense.

**Also bad.** Tier 2's scores are not stable across runs, so the refine loop may
chase noise. It needs measurement on a golden set before the loop is trusted to
drive anything, and the loop is bounded regardless — see
[ADR-0011](0011-bounded-refinement-loop.md).

**Prior art.** The source / rendered / judgement split, and the Hierarchy ·
Clarity · Craft framing, follow [Impeccable](https://impeccable.style/) by Paul
Bakaus. The adaptation to a token-governed system, and the P0 gate before the
judge, are ours.
