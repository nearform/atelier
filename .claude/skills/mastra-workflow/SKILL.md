---
name: mastra-workflow
description: Write or change a Mastra agent, tool, step, workflow or scorer in Atelier's apps/engine. Use when adding a decision point, wiring suspend/resume, defining structured agent output, adding a tool, writing a scorer, or debugging a workflow run. Covers the house conventions and the failure modes specific to durable, human-in-the-loop workflows.
---

# Mastra Workflows

Everything agentic lives in `apps/engine`. This skill is the house conventions.
The design is in `docs/04-agent-workflows.md`; the decision is in
`docs/adr/0003-mastra-for-orchestration.md`.

> **Verified in [M0](../../../docs/09-m0-findings.md)** against `@mastra/core`
> 1.86.0 and `@mastra/libsql` 1.32.0: a suspending step, snapshot persistence to
> disk, and resume from a cold process.
>
> **Mastra moves quickly.** The engine pins a minor version and
> `apps/engine/src/mastra/__contract__.test.ts` asserts the surface we depend
> on. If the installed version contradicts this file, the installed version
> wins — and fix this file.

## Four rules

**Agents decide, tools act.** Anything with an effect — writing a file,
compiling tokens, bundling a preview, running a check — is a tool or plain
TypeScript in a step. An agent never writes to disk. This keeps the effectful
surface small, testable and auditable.

**Deterministic beats agentic wherever it can.** Contrast is arithmetic. Token
escapes are a parse. Focus order is a DOM walk. None of that goes near a model:
faster, free, and it cannot be talked out of a verdict. Models are for mapping a
brief to behaviours, writing code, and judging a design.

**Structure every output.** Any agent call feeding a later step uses
`structuredOutput` with a Zod schema. Parsing free text between steps is banned
— it fails on the day the model phrases something differently, which is a day
you will not be watching.

**Model output is data, never a command.** No step branches on free text.
Branches read structured fields from a validated schema.

## Steps

```ts
export const selectBehaviours = createStep({
  id: 'select-behaviours',
  inputSchema: z.object({ brief: z.string(), charter: CharterSchema }),
  outputSchema: z.object({ plan: BehaviourPlan }),
  execute: async ({ inputData, mastra }) => {
    const res = await mastra!.getAgent('behaviourAgent').generate(
      renderBriefPrompt(inputData),
      { structuredOutput: { schema: BehaviourPlan } },
    )
    return { plan: res.object }
  },
})
```

Keep steps small and keep the thinking in plain functions. A step that calls an
agent should be a thin wrapper around one `generate`; the interesting logic
(`renderBriefPrompt`, `pickBest`, `clearsQualityFloor`) lives in testable
functions beside it. That way the step is unit-testable with the agent stubbed,
and a framework migration touches wiring rather than thinking.

## Decision points

Every human decision is a suspension. Never a websocket, never in-memory state.
See `docs/adr/0005-human-in-the-loop-via-workflow-suspend.md`.

```ts
suspendSchema: ChooseDirectionSuspendSchema,   // from @atelier/contracts
resumeSchema: ChooseDirectionResumeSchema,

// where the suspend schema is, in essence:
//   kind: z.literal('choose-direction')       the discriminator the studio switches on
//   directions: z.array(DirectionCardSchema)
//   dropped: z.array(DroppedDirectionSchema)  told, not quietly shown two
//   recommendation: { directionId, reason, basis: 'judge' | 'deterministic' }
// and the resume schema:
//   action: z.enum(['accept', 'accept-with-notes', 'revise-all'])
//   directionId?: string
//   notes?: string

execute: async ({ inputData, resumeData, suspend }) => {
  if (!resumeData) {
    return await suspend({ /* everything the studio needs to render this */ })
  }
  // resumeData is validated against resumeSchema by the time you see it
}
```

Rules for a decision point:

- **`kind` is a literal and it is required.** The studio switches on it to pick
  a card component. A new kind of decision is a new `suspendSchema` variant plus
  a card — never a change to the workflow in the studio.
- **Name the step after the `kind`.** `choose-direction` the decision is raised
  by `choose-direction` the step, so resuming never needs a lookup table that
  can drift out of date.
- **The schemas live in `@atelier/contracts`**, not beside the step. Both
  services parse the same ones, so a mismatch is a 400 with the Zod issues in
  it rather than a card that renders blank.
- **A step either asks or answers, never both.** A step runs twice around a
  suspension — once before, once with `resumeData`. Calling `suspend()` a
  *second* time in the answering half makes the resume ambiguous; raise a flag
  and let a later step suspend instead. Do the expensive work (a re-plan, a
  re-render) in the answering half, so someone returning to a waiting run gets
  the question instantly.
- **The payload carries everything needed to render.** The studio holds no
  workflow state and must not have to fetch anything to draw the decision.
- **Always include a recommendation with a reason.** Three options and no
  opinion is work pushed back onto the user.
- **`suspend()` is for decisions, not failures.** A failure that needs a human
  is a `kind: '*-stalled'` suspension carrying a diagnosis.

## Loops are bounded. Always.

```ts
.dountil(refine, async ({ inputData }) => inputData.accepted)
```

This does not terminate on its own. Every loop in the engine carries its own
cap, and the cap is visible to the user:

```ts
if (round >= MAX_AUTOMATIC_ROUNDS && !clearsQualityFloor(verdict)) {
  return await suspend({ kind: 'refine-stalled', round, attempts, diagnosis })
}
```

Stalling is informative, not an error. The user sees what was tried, what each
attempt scored, and what would not clear — and they usually know the one
constraint that unblocks it. See
`docs/adr/0011-bounded-refinement-loop.md`.

## Control flow

| | Use | Watch out |
| --- | --- | --- |
| `.then(step)` | Sequential | — |
| `.parallel([a, b])` | Independent work | **One thrown error fails the whole block.** Rarely what you want for independent variants — return typed errors instead |
| `.branch([[cond, step]])` | Conditional | **Every true condition runs.** Conditions must be mutually exclusive |
| `.foreach(step, { concurrency: n })` | Fan-out over an array | Default concurrency is **1**. Set it explicitly; it is also the cost ceiling |
| `.dountil(step, cond)` | Loop | Spelled `dountil`. Needs a cap |
| `.map(fn)` | Reshape between steps | Prefer it to widening a step's schema to fit its neighbour |

Note `.parallel`'s failure semantics. Three variants generating in parallel,
where one model call fails and kills the other two, is a bad afternoon. Catch
inside the step and return a typed failure.

## Tools

```ts
export const compileTokensTool = createTool({
  id: 'compile-tokens',
  description: '...',          // the model reads this. Write it for a reader, not as a label
  inputSchema: z.object({ charter: CharterSchema }),
  outputSchema: z.object({ css: z.string(), semanticTokens: z.array(z.string()) }),
  execute: async ({ charter }) => compile(charter),
})
```

- **Always `createTool`.** Plain object tool definitions fail silently.
- The `description` is prompt text. It is how the model decides whether to call
  the tool, and a vague one produces a tool that is never called or always
  called.
- **`writeToWorkspace` is the only tool that writes outside a temp directory**,
  and it is guarded: paths resolved against the workspace root, symlinks
  refused, no write for a component that has not passed the P0 gate, every write
  recorded.
- A failing tool returns a typed error in its output. It throws only when the
  run genuinely cannot continue.

## Storage is not optional

Mastra defaults to in-memory storage and only *warns*. In-memory storage loses
workflow snapshots on exit, which silently breaks suspend and resume — the
product's core mechanic.

LibSQL in development, Postgres in production, configured from the first commit.
A suspension that cannot be resumed after a restart is not a suspension.

**No secrets in workflow state.** Snapshots are persisted to a database and are
assumed readable. Provider keys come from the environment and never appear in
instructions, tool inputs or step output.

## Agent instructions

Instructions live in `apps/engine/src/mastra/agents/*/instructions.md`, as prose
files — not template literals in TypeScript. They are long, and they are
reviewed as writing by people who should not be reading them through quote
escaping.

**Where an agent's instructions and a `.claude/skills/` file cover the same
ground — the taste rules, the critique rubric — the skill is the source and the
instructions import it at build time.** One copy. A rule that exists in two
places is two rules by next month.

## Testing

| Layer | Approach |
| --- | --- |
| Steps | Unit, agent calls stubbed. Test the logic, not the model |
| Workflows | Integration with stubbed agents, asserting control flow — including that a decision step suspends and that loops cap |
| Agents | Scorers over a golden set, on a schedule |
| API surface | `__contract__.test.ts` |

**A model call never gates a pull request.** Agent quality is a tracked trend,
not a CI check. CI that fails because a model phrased something differently
trains people to ignore CI.

## Debugging

`npx mastra dev` gives Studio at `:4111`: the workflow graph, per-step inputs
and outputs, and **time-travel replay of a suspended run** — which is how you
debug a decision point without re-running six model calls to get back to it.

For a suspended run: `result.status === 'suspended'` and `result.suspended` is
an array of step *paths* — `[['choose-direction']]`, or `[['nested', 'step']]` for
a nested workflow.

**`result.suspendPayload` is keyed by step id**, not the bare payload:

```ts
// { "choose-direction": { kind: "choose-direction", directions, recommendation } }
const path = result.suspended[0]
const payload = result.suspendPayload[path[path.length - 1]]
switch (payload.kind) { /* … */ }
```

Unwrap before switching on `kind`. Recover a run from storage with
`wf.createRun({ runId })` — that is all a cold process needs.
