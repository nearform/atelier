# ADR-0003 — Mastra for agent orchestration

**Status:** Accepted · 2026-12-02

## Context

A component pass is a long-running, stateful, branching process that pauses for
human input, runs steps in parallel, loops until a quality bar is met, and must
survive a browser refresh and a server restart.

Written by hand, that is a workflow engine: state machine, durable snapshots,
resume semantics, streaming, retries, observability. All of it incidental to the
actual product, and all of it easy to get subtly wrong in ways that surface as
"my session disappeared".

## Decision

Use [Mastra](https://mastra.ai/docs) for agents, tools, workflows and durable
runs.

What we specifically rely on:

- `createWorkflow` / `createStep` with Zod input and output schemas.
- Control flow: `.then`, `.parallel`, `.branch`, `.dountil`, `.foreach`, `.map`.
- `suspend()` with `suspendSchema` and `resumeSchema`, and `run.resume({ step,
  resumeData })` — including resuming from a different process via
  `createRun({ runId })`.
- Snapshot persistence to a configured storage provider.
- `structuredOutput` on agent calls, so no step parses free text.
- `createScorer` for the design-quality judge, with results in storage.
- The Hono server, SSE streaming, and `@mastra/client-js` for the studio.
- Mastra Studio for workflow inspection and time-travel replay in development.

## Alternatives considered

**LangGraph.** Comparable model, strongest in Python. The TypeScript story is
weaker and our whole stack is TypeScript, including the code being generated.

**Temporal.** Better durability than anything else here, and the right answer if
this were a payments pipeline. Far too heavy for a design tool, and it brings no
agent, tool or evaluation abstractions.

**Roll our own on a job queue.** Two to three weeks to a worse version of
suspend/resume, then permanent maintenance of a thing that is not the product.

**Vercel AI SDK alone.** Excellent at the model call. Not a workflow engine —
no durable suspension, which is the one feature the product's interaction model
is built on.

## Consequences

**Good.** The interaction model in [01 — Product](../01-product.md) maps directly
onto a framework feature instead of onto bespoke infrastructure. Studio's
time-travel replay makes decision points debuggable without re-running the model
calls that led to them. Scorers give us quality history for free.

**Bad, and accepted.** Mastra moves quickly and some APIs we depend on are
recent. We pin a minor version and keep a contract test. Steps are deliberately
small and hold their logic in plain functions, so a migration touches the
wiring rather than the thinking.

**Operational.** Mastra defaults to in-memory storage and only warns. In-memory
storage loses workflow snapshots on exit, which silently breaks suspend and
resume — the product's core mechanic. LibSQL is configured from the first
commit, in development as well as production.
