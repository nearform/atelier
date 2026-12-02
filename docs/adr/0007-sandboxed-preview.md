# ADR-0007 — Generated code renders in a separate-origin sandbox

**Status:** Accepted · 2026-12-02

## Context

The product's value depends on showing the user the real, rendered component —
a design decision made from a JSON diff is not a design decision. So model-
generated code must execute in a browser the user is looking at.

That code is untrusted. Not because the model is adversarial, but because its
input may be: a component brief can carry text from a brand asset the user
uploaded, from a URL, or from a model's own hallucination. Prompt injection via
an uploaded PDF producing a component that reads the session cookie and posts it
somewhere is not an exotic threat, it is the obvious one.

## Decision

Generated code renders in an iframe served from a **different origin** to the
studio.

- **Origin separation is the primary boundary.** Same-origin policy is enforced
  by the browser and does not depend on us writing a CSP string correctly.
- **CSP on the sandbox document is defence in depth**: no `connect-src`, no
  `form-action`, `script-src` restricted to the generated bundle. A generated
  component cannot phone home even if it tries.
- **`postMessage` only**, with a Zod-validated schema in `packages/contracts`.
  Nothing arriving from the sandbox is treated as a command — only as data for a
  known message type.
- **Bundling is transformation, never execution.** esbuild runs in a worker with
  no network and no filesystem access beyond the declared inputs. Generated code
  is not executed during the build.
- **Static gates come first.** `tsc --noEmit`, lint, and the critic's source
  checks run before anything is bundled. Code that does not typecheck never
  reaches a browser.
- **Nothing is written to the user's workspace until the whole component
  passes.** Writes stage in a temp directory and move atomically, and
  `writeToWorkspace` refuses any path outside the workspace root.

## Alternatives considered

**Render in the studio's origin, behind a CSP.** One origin, simpler
infrastructure. One CSP mistake, or one browser quirk, and generated code is
running next to the user's session. The gap between "we wrote a strict CSP" and
"the browser enforces origin separation" is the entire point.

**Server-side screenshots only.** Safe, and it destroys the product. You cannot
judge hover, focus, keyboard traversal or motion from a PNG, and those are
exactly the things a design system has to get right.

**A hosted sandbox service** (CodeSandbox, StackBlitz WebContainers). Real
isolation without running the infrastructure. Adds a third-party dependency on
the critical path, sends the user's unreleased design system to someone else,
and makes local-only operation impossible.

## Consequences

**Good.** The blast radius of malicious generated code is an iframe that cannot
reach the network, the studio's DOM, or the user's session. The boundary is
enforced by the browser, not by our configuration. Local-first operation is
preserved.

**Bad.** Two origins in development, which means CORS configuration, a second
dev server, and a slightly more awkward local setup. Communication across the
boundary costs a serialisation step and some latency. Debugging a component
inside a sandboxed iframe is more annoying than debugging it in place.

All of that is cheap next to executing model output in the application's origin.
