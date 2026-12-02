# ADR-0021 — The judge is wired, and a model failure is never a score

**Status:** Accepted · 2026-12-02 · implements [ADR-0016](0016-the-judge-abstains.md)

## Context

Four milestones were built with the judge as a seam: a `Judge` interface, a
rubric written as instructions, and an abstaining implementation that returns
no scores at all. [ADR-0016](0016-the-judge-abstains.md) argued that was the
honest state to be in without a model, and it was — but it left the entire
model-facing surface unwritten. Not one line of prompt assembly, image
selection, response parsing or failure handling existed.

That is a worse position than it looks. "There is a seam" and "the code behind
the seam works" are very different claims, and the gap between them is where
the interesting failures live: a judge that returns prose instead of an
object, scores of 97 out of 10, a refusal, a hang, forty screenshots diluting
the question.

## Decision

Write the whole model path, and hold it to one rule:

> **A model failure never becomes a score.**

Every way the call can go wrong — malformed output, a score off the scale, a
refusal, a timeout, a network error, no screenshot readable — returns an
*abstention carrying the reason*. Never a zero, never a default of 7, never
the last good answer. A fabricated score is worse than no score: the
recommendation ranks on it, the studio prints it beside the word "Hierarchy",
and nothing downstream can tell it from a judgement.

Three structural choices follow:

**No provider package in `@atelier/critic`.** The model arrives as a two-field
interface (`id`, `generate`). The deterministic checks — the part that must
run in CI with no key — stay free of API clients, and every failure path is
testable with a scripted double. The adapter lives in `apps/engine`, where
agents belong (docs/02).

**A model named by string.** Mastra resolves `anthropic/claude-opus-5-5`
itself, so there is no `@ai-sdk/*` dependency to keep current. The capable
model, because judgement is the whole job.

**A screenshot budget, deterministically chosen.** A component with four
variants across six states in two schemes is 48 images. `selectStories` takes
eight, resting states first — that is where hierarchy and clarity live — and
the same component is always shown the same pictures, so a difference between
two runs is the judge's and not the sampler's. That property is what makes
measuring stability meaningful at all.

**Scores are refused, not clamped.** A judge returning 97 for hierarchy has
not understood the scale; clamping it to 10 turns that into "this component is
perfect".

## What is verified, and what is not

This was built against a key that did not authenticate, so the honest account
matters more than usual.

**Verified, by running it:** Mastra resolves the model string with no provider
package; the agent is instructed with the rubric itself; the request is
assembled with the rubric as `system`, the prompt and all selected screenshots
as multimodal `messages`, and the schema as `output_config`; it reaches
Anthropic's API; and the rejection comes back through the adapter and becomes
a clean abstention naming the cause, with the pass continuing.

**Verified, with a scripted double** (17 tests): every failure path above, the
image budget, the determinism of the sampler, and that the prompt contains no
trace of the direction's label, rationale, brief or the recommendation — the
blinding rule from docs/06, now checked against the real prompt builder rather
than asserted.

**Not verified:** that a real model's answer parses into the verdict schema.
The request is accepted all the way to the API boundary; the response has
never been seen. The first thing to do with a working key is
`pnpm --filter @atelier/engine judge`.

## Alternatives considered

**Wait for a working key.** Leaves the seam empty and the failure handling
unwritten, which is the part that needs care. Nothing about the error paths
requires a live model to design or to test.

**Call the Anthropic API directly.** Fewer moving parts than Mastra, and it
abandons ADR-0003 for the one agent in the product — losing the scorer
registration that makes verdicts queryable history.

**Clamp out-of-range scores and carry on.** Fewer abstentions, and it converts
a judge that has misunderstood the rubric into a confident verdict.

**Send every screenshot.** More complete, several times the cost, and it
judges worse: forty pictures of a button is an invitation to comment on
whichever one happened to be last.

## Consequences

**Good.** The product can judge the moment a valid key exists, and when it
cannot, it says so in the same words everywhere. The one place that decides —
`judgeFromEnv` — returns the judge *and* the sentence explaining it, so a run
that did not judge can never look like one that did.

**Bad.** The response-parsing path is the one thing untested against reality,
and it is the likeliest thing to be wrong — `structuredOutput` returns an
object in some Mastra versions and JSON text in others. The adapter handles
both, which is a guess about a surface rather than knowledge of it.

**Bad.** The scorer and the judge reach the same judgement by two routes, and
only the judge degrades gracefully. A scorer failure is an observability
failure, which is survivable, but the duplication is real and will drift.

**Unknown.** Whether the judge is stable enough to drive the refine loop —
open question 3 — is still unanswered. The harness that answers it now exists
and reports the spread per axis; it needs a key and five minutes.
