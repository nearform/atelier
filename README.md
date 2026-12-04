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

![The Atelier studio, showing a generated library of eight components](docs/images/library.png)

*Eight components, each generated, typechecked, rendered in both schemes and
driven against the contract for the ARIA pattern it claims. Regenerate these
pictures with `pnpm --filter @atelier/studio screenshots`.*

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
| [ADRs](docs/adr/) | Thirty-three decisions, each with context, alternatives and consequences |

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

**M0 through M7** (2026-12-04). The substrate is proven, the charter
pipeline is built, components are generated and verified in five frameworks,
the human-in-the-loop studio runs end to end, the system learns what a project
keeps choosing — and the result is a library you can browse, and change.

Since M7 the judge has been wired all the way through: every model call is
priced into a ledger, a refinement is scored against the version it replaced,
and every component in the library carries a baseline. That was enough to find
two real defects in the generator that no deterministic check was ever going
to catch — see [ADR-0032](docs/adr/0032-a-press-has-to-show-something.md) and
[ADR-0033](docs/adr/0033-the-proportion-is-the-component.md).

```bash
pnpm dev     # engine on :4111, previews on :4312, studio on :3000

# Point the studio at a generated system.
ATELIER_SYSTEM_DIR=out/system pnpm dev
```

The studio opens on the **library**: every generated component, with a page
each showing the live preview (story by story, light or dark), every emitted
file across all five adapters, and the tokens that component declares.

![A component page: four Button variants rendered live, with the badges that say how it was verified](docs/images/component.png)

*The preview is an iframe on a separate origin running the code that was
actually generated — not a mock-up of it. The badges say how it was verified,
and `judged 72/100` is the tier-2 score for this exact rendering.*

It also **writes**. The Charter page edits the design rules and shows what the
edit would do to every component you have already built — unaffected, advisory
or breaking — before you save it. A component's **Refine** tab takes notes in
the revision vocabulary (`rounder`, `tighter`, `snappier`), says which words it
understood and which axes are already at the end of their ladder, and then
re-runs the whole pass through every gate. **Refine system** applies one change
to every component at once — staged through every gate first and written all
together or not at all, so a single failure leaves the package exactly as it
was. Every write has a planning twin that writes nothing, and the planning one
is what runs as you type.

![The Refine tab: where the component sits now, the vocabulary it understands, and what would happen](docs/images/refine.png)

*Planning writes nothing. The panel on the right says what the notes would do
before the button is pressed, so "apply" is never a guess.*

Every model call is written to a ledger with the four rates used to price it,
and both the CLI (`pnpm --filter @atelier/engine cost`) and the studio read it
back. It is deliberately not a dashboard: it shows a number **and the reasons
it might be wrong** — calls on a model with no rate card, token splits that did
not reconcile, and the four things the rate table does not model.

![The Cost page: what every model call cost, with the caveats that make it honest](docs/images/cost.png)

*Where the money goes is computed from the rows, never written down in prose.
The first version of this page asserted that the prompt cache was the biggest
lever; measurement put it at about 14% of a call, and output at 81%
([ADR-0029](docs/adr/0029-a-rate-is-recorded-with-the-call.md)).*

```bash
# A system: three looks, a specimen each, one locked charter.
atelier looks --name Northwind --brand '#5b5bd6' --lock canvas

# A component: three directions, each through the full gate.
atelier directions charter.json "Button: primary, secondary"
atelier component  charter.json "Button: primary, secondary" --direction expressive

# An edit: what it does to what you have already built.
atelier charter diff charter.json edited.json --system out/system
```

The studio shows each decision as cards with **live previews** — a specimen
per look, a rendered component per direction — every one an iframe on a
separate origin running the code that was actually generated.

### What it will not do

This is the part worth reading first.

**It will not pretend to have judged.** With no model configured, tier 2
abstains: the verdict has *no scores on it at all*, the recommendation ranks
on countable facts and says so, and the studio heads it "Listed first" rather
than "Recommended" ([ADR-0016](docs/adr/0016-the-judge-abstains.md)). With one
configured, a model *failure* is not a score either — malformed output, a
score off the scale, a refusal, a timeout and a dead key all abstain with the
reason, and an out-of-range score is refused rather than clamped
([ADR-0021](docs/adr/0021-the-judge-is-wired.md)).

**It will not claim a check it did not run.** The generated package records
how it was verified, and `DESIGN.md` reads that — with rendering skipped it
says in bold that contrast and keyboard behaviour are unverified, and how to
check them.

**It will not offer a choice that is not one.** Options that are identical
collapse to one, options that are nearly identical say so above the cards, and
a direction that fails the deterministic gate is dropped — and the drop is
reported, rather than quietly showing two.

**It will not spend a round on nothing.** Asked to revise with words it cannot
act on, or in a direction the charter's own scales cannot go, it stops and
says which, instead of re-rendering the same three options.

### Eight components, every pattern covered

**Button, Switch, Checkbox, Input, Tabs, RadioGroup, Slider, Dialog** —
covering the three compositions a design system needs, plus parts nested
inside parts, four-level structures, and roots that render no element at all.

Behaviour is checked, not just markup. A component that **claims** an ARIA
pattern is driven against that pattern's contract: a modal must trap focus and
return it, a tablist must have one tab stop, a button must answer to Space
*and* Enter, a switch's `aria-checked` must follow its styling. Every pattern
in the catalogue has one, and each ships a fixture that renders correctly,
passes axe, and is broken — because a contract that never fires looks exactly
like one that passes.

### It learns what you keep choosing

```
ten components, one scripted person, one fixed taste
  without memory : 3 3 3 3 3 3 3 3 3 3  (30 rounds)
  with memory    : 3 1 1 1 1 1 1 1 1 1  (12 rounds)
```

The taste scripted there — full-round corners, snug density, body weight — is
deliberately *not* one of the three directions the catalogue offers. No fixed
catalogue can ever offer it. Decisions live in a plain JSON file beside the
charter, so you can read it, edit it, delete it or commit it
([ADR-0019](docs/adr/0019-memory-is-a-file-of-decisions.md)).

| Package | What it does | Tests |
| --- | --- | --- |
| `charter` | Schema, OKLCH palettes, token compiler, look archetypes, edit diff | 217 |
| `contracts` | The schemas that cross the studio/engine boundary | 9 |
| `critic` | Token discipline, rendered checks, behavioural contracts, the judge | 75 |
| `forge-kit` | The `ComponentPlan`, the catalogue, design directions, four emitters | 47 |
| `memory` | A project's decisions, and what they suggest next | 11 |
| `parity` | Six frameworks and five emitted adapters, compared | 71 |
| `preview` | esbuild → a sandboxed document on its own origin | 11 |
| `pipeline` | The two passes, the fan-out, the edit report, `DESIGN.md` | 30 |
| `engine` | Both workflows, their suspensions, `criticAgent`, and the studio's API | 37 |
| `studio` | Next.js: session view, choice cards, live preview, resume | 8 |
| `cli` | `charter`, `specimen`, `check`, `component`, `directions`, `looks` | 6 |

### Six frameworks, one component

```
            button        switch        tabs
react       ✓ reference   ✓ reference   ✓ reference
vue         ✓ 0 diff      ✓ 0 diff      ✓ 0 diff
svelte      ✓ 0 diff      ✓ 0 diff      ✓ 0 diff
solid       ✓ 0 diff      ✓ 0 diff      ✓ 0 diff
web         ✓ 0 diff      ✓ 0 diff      ✓ 0 diff
angular     ✓ 0 diff      ✓ 0 diff      ✓ 0 diff
```

The same UI SDK primitive, rendered the idiomatic way in each, compared on
what assistive technology and a keyboard can tell apart — and held to the same
behavioural contract. Not the HTML: a web component must wrap its control in a
host element, and that host says `role="none"` precisely so it is not in the
accessibility tree.

The pass emits **React, Vue, Solid, Svelte and Angular** — `@acme/ui/button`,
`@acme/ui/vue/button`, and so on — with every peer but the core optional,
because a package that ships five frameworks must not make a Vue app install
React to use a button. Each one is rendered and compared against React's
before it is believed.

Angular's adapter is shaped differently, because UI SDK's is: it ships
directives, so ours is a component with an *attribute selector* that attaches
to the same host — `<button uiButton atButton>` — leaving no extra node in the
DOM.

Web Components are probed and not emitted: there is no file to generate, since
a custom element is registered by importing it.

Angular is where [the roadmap](docs/08-roadmap.md) records an estimate that
was wrong. It said twice that probing Angular needed a toolchain an order of
magnitude heavier than the rest; it passed on the first attempt, because
directives have no templates to compile and Angular 21 runs zoneless.

Writing the second non-React adapter found a bug in the first. A checkbox's
tick was stored as JSX, so Vue's `innerHTML` rendered it as
`strokewidth="{2}"` — the wrong weight, silently, because the glyph is
`aria-hidden` and therefore invisible to every check in the suite. There is a
second instrument for that now
([ADR-0023](docs/adr/0023-decorative-markup-needs-its-own-instrument.md)).

### The judge

```bash
echo 'ANTHROPIC_API_KEY=sk-ant-...' > apps/engine/.env   # gitignored
pnpm --filter @atelier/engine judge                      # does it score the same thing twice?
```

`criticAgent` is built. It is shown eight deterministically-chosen
screenshots, instructed with the rubric from docs/06 *itself* rather than a
copy, and told nothing that would reveal the preferred answer — no label, no
rationale, no brief, no recommendation, checked against the real prompt
builder.

**What has actually run**: Mastra resolving the model string with no provider
package, the request assembled with the rubric as `system`, the screenshots as
multimodal content and the schema as `output_config`, sent to Anthropic, and
its rejection becoming a clean abstention with the pass carrying on. **What has
not**: a real answer parsing into the verdict schema. The key available while
this was built did not authenticate, and that is written down rather than
glossed ([ADR-0021](docs/adr/0021-the-judge-is-wired.md)).

`charterAgent`, `scribeAgent`, `behaviourAgent`, `primitiveAgent` and
`stylistAgent` remain seams: a fan-out that takes directions as an argument, a
system pass that takes whole looks, and an emitter that writes the structure
prose would go into. All **524 tests** run with no model call — which is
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
