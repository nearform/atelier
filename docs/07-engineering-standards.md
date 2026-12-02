# 07 — Engineering Standards

Conventions for Atelier's own code. Standards for the code Atelier *generates*
are in [05 — Component Model](05-component-model.md) and enforced by
`packages/critic`.

## Stack

| | |
| --- | --- |
| Language | TypeScript, `strict: true`, no `any` without a comment explaining why |
| Runtime | Node 22 LTS, ESM only (`"type": "module"` — Mastra requires it) |
| Package manager | pnpm workspaces |
| Task graph | Turborepo |
| Web | Next.js 15, React 19 (UI SDK requires React 19+) |
| Agents | Mastra, pinned minor |
| Validation | Zod — one schema per boundary, inferred types never hand-written |
| Test | Vitest, Playwright for rendered checks |
| Lint/format | ESLint flat config, Prettier |

## Repository rules

**No barrel files.** `index.ts` re-export files defeat tree-shaking, create
import cycles, and make it impossible to see what actually depends on what.
Import from the module.

**One schema, one home.** Every type crossing a boundary is a Zod schema in
`packages/contracts`, with the TypeScript type inferred from it. There is never
a hand-written interface mirroring a schema; they drift within a week.

**Effects live in tools and steps.** Agents do not write files, call APIs or
mutate state. `packages/charter`, `critic` and `forge-kit` are pure given their
inputs, with the single exception of `forge-kit`'s writer, which takes an
explicit target directory.

**Generated code is untrusted input.** Treat every byte from a model as hostile
until it has passed typecheck, lint and the critic's static checks. It is never
`eval`'d, never imported into the engine's process, and never run anywhere but
the sandbox origin. See [ADR-0007](adr/0007-sandboxed-preview.md).

## Testing

| Layer | Approach |
| --- | --- |
| `charter` | Property tests on the token compiler: every emitted semantic pair meets its contrast constraint; every tier-3 token resolves through tier 2 to tier 1; scales are monotonic |
| `critic` | Fixture-driven. Each check has a passing and a failing fixture. A check without a failing fixture is not a check |
| `forge-kit` | Snapshot tests on emitted files, plus a real `tsc` compile of every snapshot. A snapshot that does not compile is a failing test |
| Steps | Unit tested with agent calls stubbed. The step's logic is tested; the model's output is not |
| Agents | Mastra scorers over a small golden set, run on a schedule rather than per-commit. Model output is not deterministic and must not gate CI |
| Workflows | Integration tests with stubbed agents, asserting the control flow — including that `choose-direction` suspends, that a cold engine instance resumes it, and that the refine loop stops three different ways |
| Studio | Playwright against a seeded engine. The critical path is: start a pass, reach a suspension, resume, reach success |
| UI SDK contract | `__contract__.test.ts` asserts the UI SDK and Mastra API surfaces we depend on. Upgrades fail here first, deliberately |

**The rule about model tests:** a model call never gates a pull request. Agent
quality is tracked with scorers over golden sets and watched as a trend. CI that
fails because a model phrased something differently trains people to ignore CI.

## Prompts

Agent instructions live in `apps/engine/src/mastra/agents/*/instructions.md`,
not in template literals in TypeScript. They are prose, they are long, and they
are reviewed as prose by people who are not reading them through quote escaping.

Where an agent's instructions and a skill in `.claude/skills/` cover the same
ground — the taste rules, the rubric — **the skill is the source and the agent
instructions import it at build time**. One copy. A rule that exists twice is a
rule that will be two different rules by next month.

## Error handling

- `suspend()` is for decisions, not for failures. A failure that needs a human
  surfaces as a `kind: '*-stalled'` suspension with a diagnosis attached, never
  as a silent retry loop.
- Every retry has a cap and the cap is visible to the user.
- A tool that fails returns a typed error in its output; it does not throw into
  the workflow unless the run genuinely cannot continue. In `.parallel`, one
  thrown error fails the whole block, which is rarely what we want for three
  independent variants.
- Nothing is written to the user's workspace unless the whole component passed.
  Writes are staged in a temp directory and moved atomically.

## Cost and latency

A component pass runs a dozen model calls. Both are product concerns.

- The variant fan-out is the expensive step. `concurrency: 3` is a cost ceiling,
  not just a speed setting.
- Deterministic checks run **before** the judge, so broken variants are never
  judged. Judging a variant that will be dropped is pure waste.
- Model class is per-agent config. Nobody hardcodes a model in a step.
- Token usage per pass is recorded in `meta.json`. If a pass costs more than it
  saves, we want to know from data.

## Security

- **Workspace writes are path-confined.** `writeToWorkspace` resolves and
  verifies every path against the workspace root; symlinks are refused.
- **The preview origin is distinct from the studio origin.** Same-origin policy
  is the boundary, with CSP as defence in depth, not the other way round.
- **No secrets reach an agent.** Provider keys are read from the environment by
  Mastra and never appear in instructions, tool inputs or workflow state. Run
  snapshots are persisted to a database and are assumed to be readable.
- **Brand assets uploaded by a user are untrusted files.** Parsed in a worker
  with no network, extracted to a per-run temp directory, never executed.
- **Model output is never a command.** Text coming back from an agent is data.
  No step branches on free text; branches read structured fields from a
  validated schema.

## Commits and review

Conventional commits. Scope is the package: `feat(critic): add focus-order check`.

A pull request that changes a `.claude/skills/` file is a change to the
product's behaviour, because those skills are compiled into agent instructions.
It is reviewed with the same care as a change to a workflow — and if the change
alters the rubric, the golden-set scorer run is expected to move. If it does not
move, either the change did nothing or the golden set is too small.
