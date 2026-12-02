# 04 — Agent Workflows

Everything agentic lives in `apps/engine` and is built on Mastra. This document
is the design of that engine: the agents, the tools, and the two workflows.

> **Verified in [M0](09-m0-findings.md)** against `@mastra/core` 1.86.0 and
> `@mastra/libsql` 1.32.0: a suspending step, snapshot persistence, and resume
> from a cold process via `createRun({ runId })`. One correction — `suspendPayload`
> is **keyed by step id**, not the bare payload.
>
> API note. The Mastra APIs used here — `createWorkflow`, `createStep`,
> `.then` / `.parallel` / `.branch` / `.dountil` / `.foreach` / `.map`,
> `suspend()` with `suspendSchema` and `resumeSchema`, `run.resume({ step,
> resumeData })`, `structuredOutput`, `createTool`, `createScorer` — were read
> from the Mastra docs on 2026-12-02. Mastra moves quickly. The engine pins a
> minor version and `apps/engine/src/mastra/__contract__.test.ts` asserts the
> surface we depend on, so an upgrade that moves it fails loudly.

## Principles

**Agents decide, tools act.** Anything with an effect — writing a file,
compiling tokens, bundling a preview, running a check — is a tool or plain
TypeScript in a step. An agent never writes to disk. This keeps the effectful
surface small, testable and auditable.

**Deterministic beats agentic wherever it can.** Contrast is arithmetic. Token
escapes are a parse. Focus order is a DOM walk. None of that goes near a model:
it is faster, free, and it cannot be talked out of a verdict. Models are used
for the things that genuinely need judgement — mapping a brief to behaviours,
writing code, and critiquing a design.

**Every step is small and individually testable.** A step takes typed input and
returns typed output. Steps that call an agent are thin wrappers around a
`generate` with a schema, so the interesting logic is always testable without a
model in the loop.

**Structure the output, always.** Every agent call that feeds a later step uses
`structuredOutput` with a Zod schema. Free-text parsing between steps is banned.

## The agents

| Agent | Job | Output shape | Notes |
| --- | --- | --- | --- |
| `charterAgent` | Turn a loose brief into three coherent, *distinct* looks | `CharterProposal[]` | The hardest prompt in the product. Three variations of one idea is a failure |
| `selectorAgent` | Decide whether a shipped primitive fits the brief, or a bespoke one is needed | `PrimitiveChoice` | Runs first. See [ADR-0013](adr/0013-prefer-shipped-primitives.md) |
| `behaviourAgent` | Map a component brief to UI SDK behaviours and a state surface | `BehaviourPlan` | Only on the bespoke path. Pure semantics, never styling |
| `primitiveAgent` | Write the `definePrimitive` source | `{ source: string }` | Has the `ui-sdk-primitive` skill as instructions |
| `stylistAgent` | Write component CSS against tier-3 tokens | `{ css, tokens }` | Receives the charter and the token list; cannot emit literals |
| `criticAgent` | Judge a rendered variant on hierarchy, clarity, craft | `Verdict` | **Built.** Runs as a Mastra scorer. Never sees who made it |
| `scribeAgent` | Write the `DESIGN.md` entry and the component docs | `{ markdown }` | Cheap model; prose only |

`criticAgent` is deliberately given the rendered result and the charter, and
**not** the brief, the variant label, or the recommendation. A judge that knows
which option the system prefers is not a judge.

## The tools

```ts
// apps/engine/src/mastra/tools/compile-tokens.ts
import { createTool } from '@mastra/core/tools'
import { z } from 'zod'
import { compile } from '@atelier/charter'

export const compileTokensTool = createTool({
  id: 'compile-tokens',
  description:
    'Compile a Design Charter into the three-tier CSS custom property set. ' +
    'Returns the generated CSS and the list of semantic and component token ' +
    'names that component CSS is allowed to reference.',
  inputSchema: z.object({ charter: CharterSchema }),
  outputSchema: z.object({
    css: z.string(),
    semanticTokens: z.array(z.string()),
    contrastReport: z.array(
      z.object({ pair: z.string(), ratio: z.number(), passes: z.boolean() }),
    ),
  }),
  execute: async ({ charter }) => compile(charter),
})
```

The full set: `readCharter`, `compileTokens`, `listBehaviours`, `emitComponent`,
`runChecks`, `buildPreview`, `writeToWorkspace`, `recallDecisions`.

`writeToWorkspace` is the only tool that writes outside a temp directory, and it
is guarded: it refuses paths outside the configured workspace root, refuses to
write a component that has not passed the P0 gate, and records every write.

## Workflow 1 — the system pass

Built in M4. The shape that exists:

```ts
// apps/engine/src/mastra/workflows/system-pass.ts
export const systemPass = createWorkflow({
  id: 'system-pass',
  inputSchema: SystemInputSchema,
  outputSchema: SystemOutputSchema,
})
  .then(propose)                                       // 3 looks + a specimen each
  .dountil(chooseLook, async ({ inputData }) => inputData.done)
  .then(lock)                                          // writes charter.json
  .commit()
```

`renderSpecimens` matters more than it looks, and that turned out to be an
understatement. A charter proposal shown as JSON cannot be judged. Shown as a
page with real headings, real body copy at the real measure, a real form field
and a real table row, it can be judged in seconds — and it is the only way the
difference between a 1.15 and a 1.333 type scale means anything to anybody.

Three things the sketch above used to get wrong:

**Looks are seeded archetypes, not open generation.** Each commits across five
families at once — type, shape, space, colour, motion — and the distinctness
is *measured*, because "three variations of one idea" is the failure this step
has to avoid ([ADR-0018](adr/0018-looks-are-seeded-archetypes.md)). The step
takes `looks` whole as an alternative, which is the seam a `charterAgent`
plugs into.

**A look is gated before it is shown.** `compile` verifies every contrast pair
the charter promises; one that fails is not an option with a caveat, it is a
bug with a label on it. Dropped looks are reported, not silently omitted.

**`regenerate` says why it changed nothing.** With seeded archetypes there is
nothing new to produce, so the loop goes round with the same payload carrying
the reason. A dead end dressed as a button is worse than a plain no.

**The chosen charter is carried in the snapshot**, not recomputed on resume.
Archetypes would reproduce exactly; a model-produced look would not — and
locking a different charter from the one somebody looked at is the worst bug
this product could have.

## Workflow 2 — the component pass

This is the core of the product, and as of M3 it is built. What follows is the
shape that exists, not a sketch.

```ts
// apps/engine/src/mastra/workflows/component-pass.ts
export const componentPass = createWorkflow({
  id: 'component-pass',
  inputSchema: PassInputSchema,
  outputSchema: PassOutputSchema,
})
  .then(fanOut)                                        // 3 directions, full gate
  .dountil(decide, async ({ inputData }) => inputData.done)
  .then(resolveStall)                                  // ← suspends, only if stalled
  .then(write)
  .commit()
```

Three differences from the sketch this document used to carry, each for a
reason worth keeping.

**It is `choose-direction`, not `chooseVariant`.** By M2 "variant" meant
something concrete — a button's primary, secondary, ghost and danger, which
live inside one plan. A *direction* is a whole plan: its own shape language,
density, weight and motion, with all those variants inside it. You choose a
direction and keep every variant. Two meanings of one word in one payload is
how a studio renders the wrong list.

**The stall is its own step, not a second `suspend` inside the loop.** A step
executes twice around a suspension — once to ask, once with `resumeData` to
answer — and asking a *second* question in the answering half makes the resume
semantics ambiguous. `decide` therefore either asks or answers, never both,
and sets `stalled` for `resolveStall` to raise. `resolveStall` passes straight
through when nothing stalled.

**The expensive work is on the answering side.** `fanOut` runs the first round;
a `revise-all` runs the next one inside `decide`'s answering half. The asking
half only suspends with state it already has, so someone returning to a waiting
run gets the question instantly rather than waiting for a re-render.

### The decision point, in full

```ts
const decide = createStep({
  id: 'choose-direction',
  inputSchema: PassStateSchema,
  outputSchema: PassStateSchema,
  suspendSchema: ChooseDirectionSuspendSchema,   // from @atelier/contracts
  resumeSchema: ChooseDirectionResumeSchema,

  execute: async ({ inputData, resumeData, suspend, writer }) => {
    // Never ask a question with no answers in it.
    if (inputData.done || inputData.failed) return inputData

    if (!resumeData) return await suspend(inputData.payload)

    const chosenId = resumeData.directionId ?? inputData.payload.recommendation.directionId
    const nudges = interpretNotes(resumeData.notes ?? '')

    if (resumeData.action === 'accept') {
      return { ...inputData, done: true, chosenId }
    }

    if (resumeData.action === 'accept-with-notes') {
      // This one, nudged, done — not another round of three.
      return { ...inputData, done: true, chosenId, /* …rungs moved… */ }
    }

    // revise-all: three ways to stop, and they are not the same.
    if (nudges.length === 0)     return stall(inputData, 'nothing to act on')
    if (!anyMoved)               return stall(inputData, 'end of the scale')
    if (round >= maxRounds)      return stall(inputData, 'the cap')

    return stateFromFanOut(/* …re-planned at the nudged rungs… */)
  },
})
```

The studio never invents this UI. It reads `suspendPayload`, parses it against
`DecisionSchema`, switches on `kind` and renders the matching card. Adding a
decision is a new arm in that union plus a card — no workflow change on the
studio's side. The step that raises a decision shares its `kind` as an id, so
resuming never needs a mapping that could drift.

### The refine loop, and its three ways of stopping

ADR-0011 gives the loop a cap. Building it showed the cap is only one of three
reasons to stop, and reporting the wrong one is worse than not reporting:

| Stop | What happened | Why it is not "the cap" |
| --- | --- | --- |
| Out of rounds | Three automatic rounds | — |
| Out of scale | Every option is already as square as the radius ladder goes | Rounds remain. There is nowhere to go, and saying "try again later" is a lie |
| Nothing to act on | No word in the notes is one this planner moves on | No round was spent. Spending one to re-render the same three options would be charging for nothing |

All three produce a `refine-stalled` suspension carrying every attempt and
what it did — a question, not an error. The user takes the best attempt or
walks away.

### Writing is a re-run, not a cached directory

`write` calls the whole pass again with the chosen direction, rather than
keeping the fan-out's staging directory alive across the suspension. The pause
may last until tomorrow and `/tmp` is not a promise anyone keeps. Planning is
pure, so re-planning produces the same component — and re-running means nothing
is written that has not *just* cleared every gate, rendered checks included.

### The planner seam

The fan-out takes its directions as an argument and the deterministic planner
produces plans from them, so the whole loop runs with no model and no API key
— which is docs/07's rule that a model call never gates a pull request. An
agent-backed planner is one more caller of `planDirections`.

## Critique as a Mastra scorer

The judge is registered as a scorer so its results land in storage and become
queryable history rather than a log line.

```ts
// apps/engine/src/mastra/scorers/design-quality.ts
import { createScorer } from '@mastra/core/evals'

export const designQualityScorer = createScorer({
  id: 'design-quality',
  description: 'Judges a rendered component variant on hierarchy, clarity and craft.',
  judge: { model: 'anthropic/claude-sonnet-5-5', instructions: CRITIC_INSTRUCTIONS },
})
  .analyze({
    description: 'Score the variant and list findings with severities.',
    outputSchema: z.object({
      hierarchy: z.number().min(0).max(10),
      clarity:   z.number().min(0).max(10),
      craft:     z.number().min(0).max(10),
      findings:  z.array(Finding),
    }),
    createPrompt: ({ run }) => renderCritiquePrompt(run.input),
  })
  .generateScore(({ results }) => {
    const { hierarchy, clarity, craft } = results.analyzeStepResult
    return Math.round(((hierarchy + clarity + craft) / 30) * 100)
  })
  .generateReason(({ results }) => summariseFindings(results.analyzeStepResult.findings))
```

The rubric itself — what the three axes mean, and the severity scale — is in
[06 — Critique & Quality](06-critique-and-quality.md) and in the
`component-critique` skill. It is written once and used by the scorer, by the
studio's display, and by anyone reviewing this repo in Claude Code.

## Model assignment

Per-agent, in config, never hardcoded in a step.

| Agent | Model class | Why |
| --- | --- | --- |
| `charterAgent` | Most capable | Runs once per project, defines everything downstream. The wrong economy to make |
| `behaviourAgent` | Mid | Constrained mapping problem over a known behaviour catalogue |
| `primitiveAgent` | Most capable | Writing correct stateful, accessible code |
| `stylistAgent` | Mid | Constrained by the token list; the schema does most of the work |
| `criticAgent` | Most capable | Judgement is the whole job |
| `scribeAgent` | Cheap | Prose from structured input |

## Observability

Mastra Studio at `:4111` during development gives the workflow graph, per-step
inputs and outputs, and time-travel replay of a suspended run. That last one is
how you debug a decision point without re-running six model calls to get back to
it. In production, runs and scores are queried from storage.
