# ADR-0017 — The studio talks to a narrow API, not a generic workflow server

**Status:** Accepted · 2026-12-02 · amends [02 — Architecture](../02-architecture.md)

## Context

[ADR-0009](0009-two-services-not-one.md) put the agent workflows in their own
service. docs/02 then sketched the studio reaching it the obvious way: the
Mastra dev server on `:4111`, through `@mastra/client-js`, using the generic
workflow endpoints — start, stream, resume.

Building the studio in M3 made two things concrete.

**Everything crossing that boundary is ours.** Not a workflow run in the
abstract: a `choose-direction` payload with three cards, their verdicts and a
recommendation, or a `refine-stalled` payload with the attempts. A generic
workflow API hands the studio `Record<string, unknown>` for each of those. The
studio then either trusts it, or re-validates it against schemas the engine
already has — and the engine, which could be a different version, never
validates what it is about to send.

**`@mastra/core` 1.86 does not export a ready HTTP app.** `@mastra/core/server`
is auth and route-registration primitives; the mounted workflow routes live in
the `mastra` CLI and the deployer. Depending on them means depending on a
surface read from documentation rather than from types, for the three calls
this product makes.

## Decision

`apps/engine/src/server.ts` exposes exactly three endpoints:

```
POST /runs               start a pass        → RunView
GET  /runs/:runId        read it back        → RunView
POST /runs/:runId/resume answer a decision   → RunView
```

Both ends parse `@atelier/contracts`. A request that is not a valid pass input
is a 400. A resume aimed at a step that does not suspend is a 400. A payload
that does not match a decision schema never reaches a card.

`RunView` also carries `awaiting`, which is **always** `decision.kind` — each
decision's schema and the step that raises it share a name, so the studio never
maintains a mapping that could drift.

Mastra still owns everything that is hard: the suspension, the snapshot, the
storage, the resume, recovering a run by id in a cold process. `mastra dev`
remains the way to get Mastra Studio's graph view and time-travel replay in
development. Three endpoints is not a workflow engine.

## Alternatives considered

**`@mastra/client-js` against `mastra dev`.** What docs/02 assumed. It is the
right choice the moment this product needs the rest of that surface — agent
calls, streaming, scorer history. Today it buys one thing we do not have
(SSE progress) at the cost of the one thing we do (typed payloads at both
ends), and adds a CLI to the critical path of serving a UI.

**A tRPC or OpenAPI layer.** Correct for an API with a dozen endpoints. For
three, the generated plumbing is larger than the thing it generates.

**Server actions in the studio, calling the workflow in-process.** Removes the
network entirely — and the agent workflows go back inside Next.js, which is
precisely what ADR-0009 rejected, with reasons that have not changed.

## Consequences

**Good.** A payload mismatch between the two services is a 400 with the Zod
issues in it, not a card that renders blank. The engine's surface is small
enough to read in one sitting, and its CORS names one origin rather than `*`.
The studio can be tested against it without the Mastra CLI.

**Bad.** Progress during a pass is not streamed. The workflow writes progress
lines to the run's stream and nothing consumes them; the studio shows a
generating state and waits, which for a three-direction rendered pass is
thirty to sixty seconds of nothing. SSE over this API, or moving to
`client-js`, is the fix and neither is done.

**Bad.** It is a second thing to keep working as Mastra moves. The surface is
three calls and two of them are `createRun`/`resume`, which
`apps/engine/test/server.test.ts` exercises — but a Mastra change to
`getWorkflowRunById`'s shape would be found by that test rather than by a type
error, which is a weaker guarantee than using their client would give.

**Found by building it.** A live run result keys `suspendPayload` by step id;
a run read back from storage keeps it on the step, under `steps`. Two shapes
for one thing. The difference is absorbed in the server, because the studio
should not be able to tell whether a run came from memory or from disk.
