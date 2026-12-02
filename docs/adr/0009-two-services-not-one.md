# ADR-0009 — Two services, studio and engine, not one Next.js app

**Status:** Accepted · 2026-12-02

## Context

The obvious shape for a TypeScript product in 2026 is one Next.js application
with the agent logic in route handlers and server actions. One deployment, one
codebase, no HTTP boundary to design.

Atelier's workload does not fit it. A component pass runs for minutes, holds
state across suspensions that may last days, streams progress, and needs a
durable run identity. Next.js route handlers are request-scoped and optimised
for the opposite shape.

## Decision

Two deployable units.

- **`apps/studio`** — Next.js 15 + React 19. The only thing a user looks at.
  Renders workflow events, choice cards and previews. Holds no workflow state.
- **`apps/engine`** — the Mastra server (Hono, port 4111). Agents, tools,
  workflows, storage.

They communicate over HTTP and SSE via `@mastra/client-js`. The contract is Zod
schemas in `packages/contracts`.

## Alternatives considered

**One Next.js app, agents in route handlers.** Simplest deployment. Means
reimplementing durable runs, suspension, streaming and replay inside a framework
built for request/response — and losing Mastra Studio, which is the main
debugging tool for a workflow that pauses.

**One app with a background job queue.** Closer to right, and now there are
three things to operate instead of two, plus the serialisation problem of
getting workflow state in and out of jobs.

**Engine as a library imported into Next.js.** Tempting — no HTTP boundary. But
long-running, stateful work in a serverless-shaped runtime fights the platform,
and the resume-from-another-process story stops working the moment the app runs
on more than one instance.

## Consequences

**Good.** Each side uses a runtime suited to its job. Mastra Studio works out of
the box for inspecting and replaying runs. The engine can be scaled, restarted
and deployed independently of the UI — and because suspensions are durable, an
engine deploy does not interrupt a user's half-finished component. The HTTP
contract also means the engine has a second consumer available for free: a CLI,
or CI.

**Bad.** Two services to run locally, CORS to configure, a typed boundary to
keep in sync, and a slightly higher barrier for a new contributor. `pnpm dev`
starts everything, and `packages/contracts` makes the boundary a compile error
rather than a runtime surprise.
