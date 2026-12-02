# 01 — Product

## What Atelier is

A web app in which a designer or a design-system engineer builds the components
of a web design system by collaborating with agents. The agents do the drafting;
the human sets the rules and makes the calls.

It is not a chat window that emits code. The unit of work is a **component pass**
— a durable, resumable workflow with named decision points where the app stops
and shows you real, rendered options.

## Who it is for

**Primary: the design-system owner.** One or two people responsible for a
component library used by several product teams. They have taste and opinions,
not time. They can judge a button in three seconds but cannot spend two days
writing its focus management, its ARIA wiring and its Vue adapter.

**Secondary: the product engineer with no designer.** They need a system that
is coherent and accessible, and they need it to stop being a decision they make
badly forty separate times.

**Explicitly not for:** generating one-off marketing pages. That is a different
problem with different constraints and Impeccable already does it well.

## The two passes

### System pass — run once, revisited rarely

Input: whatever the user has. A brand guideline PDF, a hex code, a font name,
three adjectives, a competitor's site, or nothing at all.

The `charter` agent turns that into **three distinct, coherent looks**, not
three variations of one look. Each is a complete proposal: type pairing and
scale, palette with tinted neutrals, shape language, spacing rhythm, motion
character, density. Each is rendered as a one-page specimen — headings, body,
buttons, a form field, a card, a table row — so the choice is made by eye, not
by reading a JSON file.

The user picks one, edits it in place, and locks it. The result is a
**Design Charter**: a versioned, typed, machine-checkable document. Everything
downstream is governed by it. See [03 — Design Charter](03-design-charter.md).

> The reason this is a separate pass is that a design system's coherence is
> decided here and nowhere else. If the charter is vague, every component pass
> re-litigates the same questions and the system drifts. Locking it early is the
> single highest-leverage constraint in the product.

### Component pass — run once per component

Input: the locked charter plus a brief. The brief can be as short as `"Combobox:
single select, async options, clearable"`.

The pass runs the workflow in [04 — Agent Workflows](04-agent-workflows.md).
Its shape:

1. **Behaviour selection.** Map the brief to UI SDK behaviours — a combobox is
   `createPopup` + `createListbox` + `createTypeahead` + `createRovingFocus`.
   This is a semantics problem, not a styling problem, and it is solved first
   because it determines the component's entire state surface.
2. **Primitive synthesis.** Write the `definePrimitive` — state, api, slots,
   ARIA attributes. One artifact, framework-free.
3. **Variant fan-out.** Three *styling* variants against the same primitive,
   generated in parallel. The behaviour is already settled, so the variants
   differ only in what the charter leaves open: emphasis, density, how far the
   shape language is pushed.
4. **Automatic critique.** Every variant is checked before a human sees it —
   deterministic checks first (contrast, token escapes, target size, ARIA,
   focus order), then an LLM judge on hierarchy, clarity and craft. Variants
   that fail a P0 check are repaired or dropped, never shown.
5. **Human choice.** The workflow suspends. The user sees the surviving
   variants rendered live, with the critique attached, and either picks one,
   picks one with notes, or sends them all back with direction.
6. **Refine loop.** If the user asked for changes, the refine step runs and
   loops until the judge's score clears the charter's threshold or the user
   accepts. Bounded — see the loop-cap rule in [ADR-0011](adr/0011-bounded-refinement-loop.md).
7. **Harden.** Generate the full state matrix (hover, focus-visible, active,
   disabled, loading, invalid, RTL, dark), the stories, the a11y tests.
8. **Export.** Emit adapters for the configured frameworks.

Output: files on disk in the user's design-system package, plus an entry in
`DESIGN.md` recording what was decided and why.

## What the user actually does

The interaction model is **steer, don't type**. At every decision point the app
presents rendered choices with a recommendation and a reason. The user's job is
to accept, adjust, or redirect — and they can always drop to free text.

```
┌──────────────────────────────────┬────────────────────────────────────────┐
│  Combobox · step 5 of 8          │  Preview                    ▦ ◧ ◨  ☾ ☀ │
│                                  │                                        │
│  Three variants passed review.   │   ┌──────────────────────────────┐     │
│                                  │   │ Framework ▾                  │     │
│  ○ A  Quiet                      │   ├──────────────────────────────┤     │
│       hairline, 6px radius       │   │ ▸ Next.js                    │     │
│       Hierarchy 8 Clarity 9      │   │   Remix                      │     │
│       Craft 8 · 83/100           │   │   SvelteKit                  │     │
│                                  │   └──────────────────────────────┘     │
│  ● B  Grounded     ← recommended │                                        │
│       filled, 10px, soft shadow  │   states: ▸ default  hover  focus      │
│       Hierarchy 9 Clarity 9      │           open  loading  invalid       │
│       Craft 9 · 91/100           │                                        │
│                                  │   ⚠ 1 advisory                         │
│  ○ C  Expressive                 │   P2 · option row 32px, charter        │
│       14px, accent border        │        density says 36px               │
│       Hierarchy 7 Clarity 7      │                                        │
│       Craft 8 · 74/100           │                                        │
│                                  │                                        │
│  [ Accept B ]  [ Accept with notes ]  [ Send all back ]                    │
└──────────────────────────────────┴────────────────────────────────────────┘
```

Recommendation is a first-class feature. An agent that presents three options
with no opinion has pushed its work onto the user. The judge's score produces
the recommendation and the reason is always shown.

## What gets produced

A **publishable package repository**. Per component:

```
src/combobox/
  primitive.ts          the definePrimitive — the portable truth
  combobox.css          styles, referencing only charter tokens
  react.tsx             generated adapter
  vue.ts                generated adapter (when enabled)
  web-component.ts      generated adapter (when enabled)
  combobox.stories.tsx  one story per state in the matrix
  combobox.test.ts      behaviour + a11y assertions
  meta.json             brief, behaviours, decisions, critique history
```

Plus, at the root: `tokens.css` (compiled from the charter), `charter.json`,
`DESIGN.md` (human-readable system documentation, regenerated on every accept),
and a working `package.json` with per-framework export entries.

The user owns this. They can `npm publish` it, fork it, or stop using Atelier
entirely and the package keeps working. **No runtime dependency on Atelier is
ever emitted into the output.** That is a hard constraint, not an aspiration.

## Out of scope

Stated plainly so it stays out.

- **Figma sync.** Interesting, large, and a different product. The charter is
  designed so that a Figma variables exporter is possible later, but it is not
  v1.
- **Page and layout composition.** Atelier builds the components. Assembling
  them into screens is the consumer's job.
- **Brand identity generation.** Logos, illustration, photography direction.
- **A hosted component registry.** The output is a package. If someone wants
  shadcn-style distribution they can build it on top of the package.
- **Non-web targets.** React Native, SwiftUI. The whole substrate choice assumes
  the DOM.

## How we will know it works

| Signal | Target |
| --- | --- |
| Human decisions per component | ≤ 3 — if the user is answering ten questions per button, the charter is not doing its job |
| Components reaching accept without a refine loop | ≥ 50% by the tenth component of a system |
| P0 critique findings in accepted output | 0 — a P0 reaching the user is a bug in the critique tier, not a design choice |
| Token escapes in generated CSS | 0 — enforced by a check, not by taste |
| Time from brief to accepted component | under 10 minutes for a standard control |

The second metric is the real one. A system that learns its own charter gets
faster as it goes; one that does not is just a code generator with extra steps.
