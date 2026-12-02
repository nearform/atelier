# ADR-0005 — Human-in-the-loop via durable workflow suspension

**Status:** Accepted · 2026-12-02

## Context

The product's core interaction is: the agent proposes, the human chooses. That
choice happens several times inside one component pass, and the pauses are not
short. A user may look at three button variants, get pulled into a meeting, and
come back after lunch. Some decisions sit overnight.

So the pause must survive a browser refresh, a laptop closing, and a deploy of
the engine. It cannot live in a websocket, in React state, or in a process's
memory.

## Decision

Model every human decision as a **Mastra workflow suspension**.

A decision step declares a `suspendSchema` — what the studio needs in order to
render the decision — and a `resumeSchema` — what the studio may send back. It
calls `return await suspend({...})`, Mastra persists the run snapshot to
storage, and the run's status becomes `suspended`.

The studio renders from `suspendPayload`, switching on a `kind` discriminator.
Resuming is an HTTP call with `resumeData` validated against `resumeSchema`.
Because the snapshot is in storage, the resume can come from a different
process, after a restart, days later.

**The studio holds no workflow state.** It renders whatever the current snapshot
says. Refreshing loses nothing because there is nothing in the browser to lose.

## Alternatives considered

**Websocket with in-memory run state.** Simplest to build, and every
disconnection loses a run. Rejected on the first realistic user story.

**Our own "pending decision" table, with the workflow polling it.** Workable,
and it reimplements durable suspension badly — we would own resume semantics,
schema validation and snapshot consistency ourselves.

**Split the workflow into separate runs per decision, stitched by a session
record.** No suspension needed, and the workflow stops being a workflow: no
graph, no replay, no single run to observe, and all the intermediate state has
to be threaded through by hand.

**Agent-level tool approval** (`requireApproval` on a tool, or Mastra's built-in
`askUserTool`). A good fit for yes/no confirmations. A poor fit here: our
decisions carry rendered previews, critique verdicts and a recommendation, which
is a typed payload, not a question in a chat.

## Consequences

**Good.** The interaction model is a framework feature rather than
infrastructure we maintain. Durability is real and testable. Adding a new kind
of decision is a new `suspendSchema` variant plus a card component in the
studio — the workflow and the transport do not change. Mastra Studio's
time-travel replay lets us debug a decision point without re-running the model
calls that produced it.

**Bad.** It couples the product's central mechanic to one framework's API.
Mitigated by `__contract__.test.ts`, which asserts the suspend and resume
surface explicitly, so a Mastra upgrade that moves it fails in CI rather than in
production.

**Operational.** Snapshots live in the `workflows` storage domain. In-memory
storage loses them on exit, so a real storage adapter is mandatory in every
environment, development included. Snapshots are assumed readable by anyone with
database access, so no secrets ever enter workflow state.
