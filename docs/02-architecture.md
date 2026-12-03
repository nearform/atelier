# 02 — Architecture

## Shape of the system

Two deployable units and a set of libraries they share.

```
┌─────────────────────────────────────────────────────────────────────┐
│  apps/studio          Next.js 15, React 19                          │
│                                                                     │
│   ┌──────────────┐  ┌───────────────┐  ┌────────────────────────┐   │
│   │ Session view │  │ Choice cards  │  │ Preview host           │   │
│   │ stream of    │  │ rendered from │  │ <iframe sandbox>       │   │
│   │ workflow     │  │ suspend       │  │ separate origin        │   │
│   │ events       │  │ payloads      │  │                        │   │
│   └──────────────┘  └───────────────┘  └────────────────────────┘   │
└───────────────────────────┬─────────────────────────────────────────┘
                            │ @mastra/client-js  (HTTP + SSE)
                            │ start / stream / resume
┌───────────────────────────▼─────────────────────────────────────────┐
│  apps/engine          Mastra server (Hono), port 4111               │
│                                                                     │
│   agents: charter · behaviour · primitive · stylist · critic        │
│   workflows: systemPass · componentPass                             │
│   tools: readCharter · compileTokens · emitComponent · runChecks    │
│          · buildPreview · writeToWorkspace                          │
│                                                                     │
│   storage: LibSQL (dev) / Postgres (prod) — workflow snapshots,     │
│            memory, scorer results                                   │
└───────────────────────────┬─────────────────────────────────────────┘
                            │ in-process imports
     ┌──────────────────────┼──────────────────────┬─────────────────┐
     ▼                      ▼                      ▼                 ▼
┌──────────┐      ┌──────────────┐      ┌──────────────┐    ┌──────────────┐
│ charter  │      │ forge-kit    │      │ critic       │    │ contracts    │
│ zod      │      │ codegen:     │      │ deterministic│    │ shared types │
│ schemas  │      │ primitive    │      │ checks:      │    │ + suspend/   │
│ + token  │      │ templates,   │      │ contrast,    │    │ resume       │
│ compiler │      │ adapter      │      │ tokens, axe, │    │ payload      │
│          │      │ emitters,    │      │ focus order  │    │ schemas      │
│          │      │ scaffolder   │      │              │    │              │
└──────────┘      └──────────────┘      └──────────────┘    └──────────────┘
                            │
                            ▼
                  ┌────────────────────┐
                  │ packages/preview   │
                  │ esbuild → bundle   │
                  │ served to sandbox  │
                  │ iframe origin      │
                  └────────────────────┘
                            │
                            ▼
                  ┌────────────────────┐
                  │  user workspace    │
                  │  the generated     │
                  │  design-system     │
                  │  package on disk   │
                  └────────────────────┘
```

## Monorepo layout

pnpm workspaces, Turborepo for task graph and caching.

```
atelier/
  apps/
    studio/          Next.js app — the only thing a user looks at
    engine/          Mastra service — agents, workflows, tools
  packages/
    charter/         DesignCharter zod schemas, token compiler, look archetypes
    forge-kit/       component codegen, design directions, package scaffolding
    critic/          deterministic design and a11y checks, behavioural contracts
    preview/         sandboxed build-and-serve for generated components
    memory/          this project's decisions, as a file anyone can read
    parity/          the same primitive in five frameworks, compared
    contracts/       schemas shared across the HTTP boundary
  docs/
  .claude/skills/
```

> **Amended by M3.** Two things in the drawing above are now different in the
> code, both deliberately.
>
> The studio does **not** reach the engine through `@mastra/client-js` on
> `:4111`. It calls three endpoints in `apps/engine/src/server.ts` — start,
> read, resume — where both ends parse `@atelier/contracts`, so a payload
> mismatch between the two services is a 400 with the Zod issues in it rather
> than a card that renders blank. Mastra still owns the suspension, the
> snapshot, the storage and the resume, and `mastra dev` is still how you get
> Mastra Studio's graph and time-travel replay.
> See [ADR-0017](adr/0017-narrow-engine-api.md).
>
> The decision step is `choose-direction`, not `chooseVariant`. A *variant* is
> a button's primary and ghost, inside one plan; a *direction* is a whole plan.
> See [08 — Roadmap](08-roadmap.md).

> **Amended by M6.** The studio's home is the **library**, not a run. A
> permanent sidebar lists every generated component; each one has a page with
> three tabs — Canvas (the sandboxed preview, with a story picker and a
> light/dark control), Code (every emitted file, grouped by adapter) and
> Tokens. Starting a pass moved to `/new`, and the run console is where you
> land after starting one.
>
> That needed the engine to serve the **system on disk** as well as run
> records, so it gained four read-only routes — `GET /system`,
> `GET /system/:name`, `GET /system/:name/file?path=` and
> `POST /system/:name/preview`, which builds a sandbox for a component on
> demand. Paths are resolved inside the system root and rejected if they
> escape it. Which system is served is `ATELIER_SYSTEM_DIR`, one at a time.
> See [ADR-0024](adr/0024-the-studio-is-a-library-browser.md).

> **Amended by M7.** The studio writes. Two routes change the workspace —
> `POST /system/charter` and `POST /system/:name/refine` with `apply: true` —
> and each has a planning twin that writes nothing: `/system/charter/preview`
> returns the three verdicts, and the refine route without `apply` returns the
> plan. `apply` defaults to false.
>
> A successful component pass now writes `charter.json` into the package
> beside `DESIGN.md`, so the package is self-describing, and the engine checks
> that the charter it found compiles to the package's own `tokens.css`. The
> check has three answers — `matches`, `ahead` (the package's own charter,
> edited since) and `foreign` (found beside it, never built it) — and only
> `foreign` refuses.
> See [ADR-0026](adr/0026-the-studio-writes.md) and
> [ADR-0027](adr/0027-a-package-carries-its-own-charter.md).

Why two apps rather than one Next.js app with the agents inside it: the agent
workflows are long-running and stateful, and Next.js route handlers are a hostile
environment for that. Mastra's own server already gives us durable runs, SSE
streaming, an OpenAPI surface and Studio for debugging. Taking it is strictly
cheaper than rebuilding it inside Next. See
[ADR-0009](adr/0009-two-services-not-one.md).

## Data flow for one component pass

```
studio                     engine                      packages
  │                          │                            │
  ├─ POST /workflows/        │                            │
  │  componentPass/start ───▶│                            │
  │                          ├─ step: selectBehaviours     │
  │                          │   behaviourAgent.generate   │
  │                          │   (structuredOutput)        │
  │                          │                            │
  │                          ├─ step: synthesisePrimitive ─┼─▶ forge-kit
  │                          │                            │   renders primitive.ts
  │                          │                            │
  │                          ├─ .foreach(variant, {3}) ────┼─▶ stylistAgent
  │                          │                            │   + forge-kit → css
  │                          │                            │
  │                          ├─ step: check ──────────────┼─▶ critic
  │                          │                            │   deterministic, P0 gate
  │                          │                            │
  │                          ├─ step: judge ───────────────┤   criticAgent scorer
  │                          │                            │
  │                          ├─ step: buildPreviews ───────┼─▶ preview
  │◀── SSE: variants ready ──┤                            │   bundle per variant
  │                          │                            │
  │                          ├─ step: chooseDirection      │
  │                          │   → suspend({ kind:        │
  │                          │      'choose-direction',   │
  │                          │      variants, verdicts }) │
  │                          │   [snapshot persisted]     │
  │◀── status: suspended ────┤                            │
  │                          │                            │
  │  ... user looks at it, closes the laptop, comes back tomorrow ...
  │                          │                            │
  ├─ POST /workflows/run/    │                            │
  │  :runId/resume ─────────▶│  resumeData:               │
  │  { choice:'B',           │  { choice, notes }         │
  │    notes:'tighter' }     │                            │
  │                          ├─ .dountil(refine, accepted)│
  │                          ├─ step: harden              │
  │                          ├─ step: export ─────────────┼─▶ forge-kit emitters
  │                          └─ step: write ──────────────┼─▶ workspace on disk
  │◀── status: success ──────┤                            │
```

The important property: **the suspension is durable**. Mastra persists the
workflow snapshot to the configured storage provider, so a resume can come from
a different process, after a restart, days later. The studio holds no workflow
state of its own — it renders whatever the run's current snapshot says. Refreshing
the browser loses nothing. See [ADR-0005](adr/0005-human-in-the-loop-via-workflow-suspend.md).

## The preview sandbox

Generated component code is **model output and therefore untrusted**. It is
never evaluated in the studio's origin.

```
  studio origin                        preview origin
  app.atelier.local                    sandbox.atelier.local  (distinct origin)
  ┌────────────────────┐               ┌────────────────────────────────┐
  │                    │               │  <iframe sandbox="allow-scripts│
  │  session UI        │               │    allow-same-origin">          │
  │  choice cards      │               │                                 │
  │                    │  postMessage  │   bundle built by esbuild from  │
  │  ┌──────────────┐  │◀─────────────▶│   primitive.ts + variant.css    │
  │  │ preview host │  │   typed, no   │   + @ui-sdk/react               │
  │  └──────────────┘  │   eval, no    │                                 │
  │                    │   DOM access  │   no network, no storage        │
  └────────────────────┘   across      └────────────────────────────────┘
                           origins
```

Rules, all enforced in code:

- The sandbox iframe is served from a **different origin**, so same-origin
  policy — not a CSP string we might get wrong — is the primary boundary.
- CSP on the sandbox document: no `connect-src`, no `form-action`, `script-src`
  limited to the generated bundle. A generated component cannot phone home.
- Communication is `postMessage` only, with a Zod-validated message schema in
  `packages/contracts`. Nothing from the sandbox is trusted as a command.
- The bundle is produced by **esbuild in a worker with no filesystem or network
  access to anything outside the build inputs**. Generated code is not executed
  during the build; it is only transformed.
- Before anything is bundled it must pass `tsc --noEmit` and the critic's static
  checks. Code that does not typecheck never reaches a browser.

See [ADR-0007](adr/0007-sandboxed-preview.md).

## Where state lives

| State | Home | Lifetime |
| --- | --- | --- |
| Workflow run + suspension snapshot | Mastra storage (`workflows` domain) | Until the run completes or is discarded |
| Design Charter | `charter.json` in the user's workspace, git-tracked | Forever; versioned |
| Generated component source | The user's workspace on disk | Forever; git-tracked by the user |
| Critique verdicts and scores | Mastra storage (`scores` domain) + `meta.json` per component | Verdicts in `meta.json` are permanent; the scorer table is operational |
| Agent memory — decisions and rejected directions for this system | Mastra `Memory`, scoped to the design-system id | Lifetime of the project |
| Preview bundles | Content-addressed cache, ephemeral | Evicted freely |

The workspace on disk is the source of truth for anything the user owns. The
database holds orchestration state. If the database is lost, the user's design
system is intact and only in-flight runs are lost. That asymmetry is deliberate.

## Agent memory, and why it matters

Each design system gets a Mastra `Memory` resource. What goes in it:

- Decisions the user made and the reasons attached to them.
- Directions the user explicitly rejected. **This is the valuable half.** An
  agent that re-proposes the thing you turned down two components ago is
  exhausting, and it is the single most common failure mode in iterative
  design tools.
- Per-component charter interpretations, so "medium density" means the same
  number of pixels in the tenth component as it did in the first.

This is what makes the "50% of components accepted with no refine loop by the
tenth component" target in [01 — Product](01-product.md) achievable rather than
aspirational.

## External dependencies and their risk

| Dependency | Role | Risk | Mitigation |
| --- | --- | --- | --- |
| `@ui-sdk/core`, `@ui-sdk/react` | Component substrate | Beta; documented as subject to change | Exact version pins, no ranges. All UI SDK usage goes through `forge-kit` templates, so a breaking change is a template edit, not a rewrite. A contract test suite asserts the primitive API surface we rely on |
| Non-React UI SDK adapters | Multi-framework export | Listed as supported; package names unverified | React-first. Each additional framework ships behind a capability probe that is run and recorded before the emitter is enabled. [ADR-0004](adr/0004-react-first-export.md) |
| Mastra | Orchestration | Fast-moving; some APIs we rely on are newer | Pin minor. Workflow definitions are plain data — steps are small and individually testable without the framework |
| Model providers | All agent work | Cost, latency, availability | Model choice is per-agent config, never hardcoded in a step. Deterministic checks never call a model, so the quality floor does not depend on one |

## Local development

```bash
pnpm install
pnpm dev
```

Starts: engine on `:4111` (with Mastra Studio for workflow inspection and
time-travel replay), studio on `:3000`, preview origin on `:3001`.
Storage is LibSQL at `./.atelier/atelier.db` — real persistence, so suspend and
resume behave locally exactly as they do in production.

> Mastra defaults to in-memory storage and warns when none is configured.
> In-memory storage loses workflow snapshots on exit, which silently breaks
> suspend/resume. Configuring LibSQL from the first commit is not optional.
