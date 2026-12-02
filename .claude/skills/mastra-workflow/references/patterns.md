# Reference — workflow patterns and failure modes

Patterns used in `apps/engine`, and the mistakes each one prevents.

## Fan-out, gate, judge

The ordering that matters: **check before you judge**.

```ts
.foreach(styleVariant, { concurrency: 3 })
.then(checkVariants)     // deterministic. P0 repaired or dropped
.then(judgeVariants)     // only survivors reach the model
```

Judging a variant that will be dropped is pure waste. And a user shown a broken
variant spends attention on a question the machine already answered.

`concurrency` is the cost ceiling as much as the speed setting. It is explicit
because the default is 1 and silently sequential fan-out looks like a hang.

## Typed failure inside parallel work

`.parallel` and `.foreach` propagate a throw: one failed model call kills the
whole block. For independent work, catch inside the step.

```ts
execute: async ({ inputData }) => {
  try {
    return { ok: true as const, variant: await generate(inputData) }
  } catch (error) {
    return { ok: false as const, reason: describe(error) }
  }
}
```

Downstream filters on `ok`. Two variants out of three is a usable decision; zero
variants because one call timed out is not.

## Discriminated suspension payloads

Every suspension carries a `kind` literal. The studio switches on it.

```ts
type SuspendPayload =
  | { kind: 'choose-look';     looks: LookCard[];       recommendation: Rec }
  | { kind: 'choose-direction'; directions: DirectionCard[]; recommendation: Rec }
  | { kind: 'refine-stalled';  round: number; attempts: Attempt[]; diagnosis: Finding[] }
  | { kind: 'confirm-write';   files: FileSummary[] }
```

Adding a decision is a new member plus a card component. The studio never learns
anything about the workflow's shape, and the workflow never learns anything
about the UI.

A *direction* is a whole component plan — its own shape language, density,
weight and motion. A *variant* is a button's primary and ghost, which live
inside one plan and ship together. Keeping the two words apart in the payload
is what stops a studio rendering the wrong list.

## Resume from anywhere

The studio is stateless with respect to a run. On load it fetches the run by id
and renders whatever the snapshot says.

```ts
const run = await workflow.createRun({ runId })   // recover from storage
await run.resume({ step: 'choose-direction', resumeData })   // step id === kind
```

This is what makes "close the laptop, come back tomorrow" work, and it is why no
run state may live in React.

## Stage then move

Nothing reaches the user's workspace until the whole component passes.

```
temp dir → typecheck → lint → critic → P0 gate → atomic move into workspace
```

A half-written component in someone's design system after a failed run is worse
than no component.

## Memory of rejections

After every accept, record what was chosen *and what was turned down, with the
reason*, scoped to the project.

```ts
await recallDecisions.remember({
  projectId,
  decision: 'Option rows 36px per charter density',
  rejected: [{ label: 'Expressive', reason: 'accent border read as an error state' }],
})
```

The rejections are the valuable half. An agent that re-proposes the direction
you turned down two components ago is exhausting, and it is the most common
failure mode in iterative design tools. This is also what makes later components
converge in fewer rounds than earlier ones — the metric the product is measured
on.

## Failure modes to watch for

**The unbounded loop.** `.dountil` with a condition the agent cannot satisfy.
Every loop carries a cap; see the main skill.

**The silently sequential fan-out.** `.foreach` without `concurrency`. Defaults
to 1 and looks like a hang.

**The overlapping branch.** `.branch` runs *every* true condition. Conditions
must be mutually exclusive or two steps run and the second one's output wins.

**The schema that grew to fit its neighbour.** A step's `outputSchema` widened
because the next step wanted a differently shaped object. Use `.map`.

**The free-text branch.** `if (result.text.includes('approved'))`. Breaks the
first time the model is polite about it. Branch on structured fields.

**In-memory storage.** Works perfectly until the first restart, then loses every
suspended run. Configure real storage everywhere, development included.

**Secrets in a snapshot.** Workflow state is persisted and readable. Keys come
from the environment and never from step input.
