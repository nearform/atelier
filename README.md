# Atelier

An agentic workshop for building design systems for the web.

You give Atelier a set of design rules — typography, colour, shape, density, the
general look and feel you are after. It turns those rules into a **Design
Charter**, then walks each component of your system through an agentic design
workflow that proposes options, critiques its own work, and stops to ask you to
choose. What comes out the other end is a real, buildable, publishable design
system package.

Two libraries do the heavy lifting:

| Concern | Library |
| --- | --- |
| Component substrate — behaviour, state, accessibility, framework adapters | [UI SDK](https://ui-sdk.dev/) (`@ui-sdk/core`, `@ui-sdk/react`) |
| Agent orchestration — agents, tools, durable workflows, human-in-the-loop | [Mastra](https://mastra.ai/docs) |

## The idea in one picture

```
   design rules                 ┌──────────────────┐
   (typography, colour,  ──────▶│  System Pass     │──▶  Design Charter
    shape, density,             │  3 looks, you    │     (tokens + constraints
    voice)                      │  pick one        │      + preferences)
                                └──────────────────┘
                                         │
                      ┌──────────────────┴──────────────────┐
                      ▼                                     ▼
            ┌──────────────────┐                  ┌──────────────────┐
            │ Component Pass   │       ...        │ Component Pass   │
            │ Button           │                  │ Combobox         │
            │                  │                  │                  │
            │ behaviours →     │                  │ behaviours →     │
            │ primitive →      │                  │ primitive →      │
            │ 3 variants →     │                  │ 3 variants →     │
            │ critique →       │                  │ critique →       │
            │ YOU CHOOSE →     │                  │ YOU CHOOSE →     │
            │ refine → harden  │                  │ refine → harden  │
            └──────────────────┘                  └──────────────────┘
                      │                                     │
                      └──────────────────┬──────────────────┘
                                         ▼
                             publishable package
                             primitive.ts + tokens.css
                             + react / vue / svelte / wc adapters
                             + stories + a11y tests + DESIGN.md
```

## Why these two choices decide everything

**UI SDK gives us a portable component.** A UI SDK primitive is a plain
TypeScript object — `definePrimitive({ name, state, api, slots })` — that holds
all the behaviour, state and ARIA wiring, with no framework in it. Framework
adapters render the same primitive. That means the agent has exactly one
artifact to get right, and multi-framework export is a thin mechanical step
rather than N independent code generations. See
[ADR-0002](docs/adr/0002-ui-sdk-as-component-substrate.md).

**Mastra gives us a workflow that can stop and wait for a human.** A Mastra step
can call `suspend()`, persist a snapshot to storage, and be resumed later from a
different process with `run.resume({ step, resumeData })`. That is precisely the
shape of "show me three buttons and let me pick one" — and it survives a browser
refresh, a server restart, and a lunch break. See
[ADR-0005](docs/adr/0005-human-in-the-loop-via-workflow-suspend.md).

## Documentation

Read in this order.

| Doc | What it covers |
| --- | --- |
| [01 — Product](docs/01-product.md) | Who this is for, the two passes, the user journey, what is explicitly out of scope |
| [02 — Architecture](docs/02-architecture.md) | Monorepo layout, services, data flow, preview sandbox, security model |
| [03 — Design Charter](docs/03-design-charter.md) | The design-rules model: constraints vs preferences vs tokens, the three token tiers |
| [04 — Agent Workflows](docs/04-agent-workflows.md) | The Mastra agents, tools, steps and the component workflow in full |
| [05 — Component Model](docs/05-component-model.md) | UI SDK primitives, the file shape of a generated component, multi-framework export |
| [06 — Critique & Quality](docs/06-critique-and-quality.md) | The two-tier review: deterministic checks, then the LLM judge rubric |
| [07 — Engineering Standards](docs/07-engineering-standards.md) | Conventions, testing, codegen rules, how generated code is validated |
| [08 — Roadmap](docs/08-roadmap.md) | Milestones, what we build first, open questions |
| [09 — M0 findings](docs/09-m0-findings.md) | **What the substrate spike actually proved**, and what it corrected |
| [ADRs](docs/adr/) | Seventeen decisions, each with context, alternatives and consequences |

## Skills

Atelier ships four Claude skills in [`.claude/skills/`](.claude/skills/). They
are the taste and the house rules, written down so that both the product's
agents and anyone working on this repo in Claude Code apply the same standards.

| Skill | Use it when |
| --- | --- |
| [`design-charter`](.claude/skills/design-charter/SKILL.md) | Authoring, reviewing or changing a Design Charter; anything about tokens, type scales or palettes |
| [`component-critique`](.claude/skills/component-critique/SKILL.md) | Judging a component's design — the rubric, the severity scale, the deterministic checks |
| [`ui-sdk-primitive`](.claude/skills/ui-sdk-primitive/SKILL.md) | Writing or reviewing a `definePrimitive` — behaviours, slots, ARIA, adapters |
| [`mastra-workflow`](.claude/skills/mastra-workflow/SKILL.md) | Writing or changing an agent, tool, step or workflow in `apps/engine` |

### Prior art and credit

The critique rubric, the severity scale and a good part of the taste rules in
`design-charter` and `component-critique` are informed by
[**Impeccable**](https://impeccable.style/) by Paul Bakaus
([`pbakaus/impeccable`](https://github.com/pbakaus/impeccable)), which in turn
builds on Anthropic's frontend-design skill. Atelier's skills are written from
scratch for this codebase and adapted to a token-governed system, but the debt
is real and worth stating. If you want a general-purpose design review skill for
arbitrary frontend work, use Impeccable — it is better at that than anything
here, because that is what it is for.

> Before copying any text from the Impeccable repository into this one, check
> its LICENSE. We have not done so; nothing here is a verbatim copy.

## Status

**M0 through M3 complete** (2026-12-02). The substrate is proven, the charter
pipeline is built, the component pass generates verified components, and the
human-in-the-loop studio runs end to end.

```bash
atelier charter init --name Northwind --brand '#5b5bd6'
atelier charter compile charter.json --out tokens.css
atelier specimen charter.json --out specimen.html
```

```bash
atelier component charter.json "Button: primary, secondary, ghost, danger"
# plan → emit → static → typecheck → rendered → behaviour → write
# 20 stories × 2 schemes · 0 findings
```

```bash
atelier directions charter.json "Button: primary, secondary"
# three takes on one component, each through the full gate
atelier component charter.json "Button: primary, secondary" --direction expressive
```

```bash
pnpm dev     # engine on :4111, previews on :4312, studio on :3000
```

The studio shows the three directions as cards with **live previews**, each one
an iframe on a separate origin running the code that was actually generated.
You pick one, ask for changes in a small vocabulary, or take the best attempt
when the loop admits it is stuck.

Eight components generate clean today — **Button, Switch, Checkbox, Input,
Tabs, RadioGroup, Slider, Dialog** — covering the three compositions a design
system needs (one element, a fixed inner structure, parts the consumer
arranges) plus parts nested inside parts, four-level structures, and roots that
render no element at all.

Behaviour is checked too, not just markup. A component that **claims** an ARIA
pattern is driven against that pattern's contract: a modal must trap focus and
return it, Escape must dismiss, a tablist must have one tab stop, a slider's
arrows must step, a button must answer to Space *and* Enter, a switch's
`aria-checked` must follow its styling. Every pattern in the catalogue has a
contract, and each ships a fixture that renders correctly and behaves wrongly —
because a contract that never fires looks exactly like one that passes.

| Package | What it does | Tests |
| --- | --- | --- |
| `charter` | Charter schema, OKLCH palettes, three-tier token compiler, contrast verification | 209 |
| `contracts` | The schemas that cross the studio/engine boundary: decisions, verdicts, findings | 9 |
| `critic` | Token discipline, rendered checks in Chromium via Playwright + axe, behavioural contracts | 58 |
| `forge-kit` | The `ComponentPlan` contract, the catalogue, design directions, emitters | 47 |
| `preview` | esbuild → a sandboxed document on its own origin, and a server that refuses everything else | 10 |
| `pipeline` | plan → emit → check → write, and the three-direction fan-out | 9 |
| `engine` | The `componentPass` workflow, its suspensions, and the narrow API the studio calls | 17 |
| `studio` | Next.js: session view, choice cards, live preview, resume | 8 |
| `cli` | `charter`, `specimen`, `check`, `component`, `directions` | 6 |

**Still no agents.** This environment has no model API key, so rather than
write five agent files that have never been run against a model, M3 built the
**seams**: a `Judge` interface whose instructions are the rubric from docs/06,
and a fan-out that takes its directions as an argument. Both are one
implementation away.

What that costs is stated rather than hidden: with no judge configured, tier 2
**abstains**. It does not estimate a score from things it can count, because a
number like that reads exactly like judgement and carries none. The
recommendation ranks on countable facts and says so, and the studio heads it
*"Listed first"* rather than *"Recommended"*.
See [ADR-0016](docs/adr/0016-the-judge-abstains.md).

Every one of the 373 tests runs with no model call, which is
[docs/07](docs/07-engineering-standards.md)'s rule that a model call never
gates a pull request.

What M0 settled:

- **Multi-framework export is real.** All six adapters exist on npm. The same
  bespoke primitive ran through React and Web Components with *no change to the
  primitive*. [ADR-0014](docs/adr/0014-multi-framework-export-confirmed.md)
- **Mastra's durable suspend/resume works.** A cold process recovered a
  suspended run from LibSQL and resumed it to completion.
- **UI SDK ships ~60 complete primitives**, which changes the product: most
  components are a styling problem, not a code-generation problem.
  [ADR-0013](docs/adr/0013-prefer-shipped-primitives.md)

### Known risks carried into implementation

1. **UI SDK is beta** (`0.1.0-beta.23`, first published 2026-11-12). We pin
   exact versions, funnel all usage through `forge-kit` templates, and keep a
   contract test. [ADR-0002](docs/adr/0002-ui-sdk-as-component-substrate.md)
2. **Four adapters are unproven.** Vue, Svelte, Solid and Angular exist but have
   not been run. They ship when their probe passes — and probes find real bugs:
   the one M0 caught typechecked and passed every React test.
   [ADR-0014](docs/adr/0014-multi-framework-export-confirmed.md)
3. **UI SDK has no design-token system.** That gap is Atelier's job, which is
   why the Charter and the token compiler are first-class.
   [ADR-0006](docs/adr/0006-tokens-as-compiled-artifact.md)
4. **The LLM judge is still unmeasured.** Nothing here has called a model.
   Whether the judge is stable enough to drive a refine loop is untested and
   needs a golden set before it is trusted to rank anything. Until then it
   abstains, which is a smaller claim and an honest one.
5. **The direction axes are four.** Radius, density, weight, motion. A
   component whose character lives elsewhere gets a weak fan-out — a Switch's
   three directions differ by one of its seventeen tokens. The fan-out measures
   this and says so rather than presenting a non-choice as a choice, which is
   mitigation, not a fix.
   [ADR-0015](docs/adr/0015-directions-are-ladder-positions.md)
