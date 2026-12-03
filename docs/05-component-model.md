# 05 — Component Model

## The primitive is the product

A UI SDK primitive is a plain TypeScript object produced by `definePrimitive`.
It holds the component's state, its imperative API, and its slots — including
every ARIA attribute and every interaction binding. It imports no framework.

```ts
const muteButton = definePrimitive({
  name: 'mute-button',
  state: () => ({ muted: false }),
  api: (context) => ({
    toggle: () => context.store.set({ muted: !context.store.get().muted }),
  }),
  slots: (slot) => ({
    root: slot({
      attrs: (state) => ({ type: 'button', 'aria-pressed': String(state.muted) }),
      press: ({ api }) => api.toggle(),
    }),
  }),
})
```

A framework adapter renders it. In React:

```ts
const { Root: MuteButton } = createParts(muteButton, { root: 'button' })
```

Everything Atelier does follows from this. **One artifact carries all the
behaviour, and it is framework-free.** The agent has exactly one hard thing to
get right, and multi-framework output is a mechanical consequence rather than
N independent generations that drift apart. See
[ADR-0002](adr/0002-ui-sdk-as-component-substrate.md).

## Step zero: is this component already in the box?

`@ui-sdk/core` ships **~60 complete primitives** — combobox, calendar, tree,
command palette, date picker, colour picker, carousel, OTP input and more — each
with parts in every adapter. The first question of every component pass is
whether one of them fits.

| Answer | What Atelier does |
| --- | --- |
| A shipped primitive fits | Style and configure it. No behaviour composition at all |
| One nearly fits | Use it, extend through its options and slots. Never fork it |
| None fits | Compose a bespoke primitive from behaviours, as below |

See [ADR-0013](adr/0013-prefer-shipped-primitives.md). The rest of this document
describes the bespoke path, which is the minority case.

## Behaviours are chosen, not written

UI SDK ships the hard parts as composable behaviours. Atelier's
`behaviourAgent` selects from them; it does not reimplement them.

| Behaviour | Handles |
| --- | --- |
| `createRovingFocus` | Arrow-key traversal with a single tab stop |
| `createSelection` | Single and multiple selection, range selection |
| `createListbox` | Listbox semantics and the active-descendant relationship |
| `createTypeahead` | Type-to-find inside a collection |
| `createReorder` | Drag and keyboard reordering |
| `createResize` | Resize handles and constraints |
| `createViewport`, `createVirtualizer` | Scroll windows, large collections |
| `createChange` | Controlled and uncontrolled value plumbing |

Helpers: `selects`, `spatialMove`, `announce`, `css`, `fuzzyScore`.

> **Popups are not a root-level behaviour.** `createPopup` is internal and is
> not exported from `@ui-sdk/core`. Anchoring, dismissal and focus return are
> reached through the `popover` primitive, `popoverPreset`, or
> `createPopoverController`. ([M0](09-m0-findings.md))

The `behaviourAgent`'s output is a **BehaviourPlan** — which behaviours, how they
compose, what the state surface is, and which ARIA pattern the result claims to
implement. It is reviewed and locked before any styling happens, because the
behaviour decides the state surface, and the state surface decides what can
possibly be styled.

> A component that composes the wrong behaviours cannot be rescued by styling.
> This is why behaviour selection is step 3 of the workflow and variant styling
> is step 5, and not the other way round.

## File shape of a generated component

```
src/combobox/
  primitive.ts           definePrimitive — the portable truth, no framework
  combobox.css           styles. Tier-3 tokens only. No literals
  tokens.ts              the component's tier-3 token declarations
  react.tsx              generated adapter
  vue.ts                 generated adapter
  solid.ts               generated adapter
  Combobox.svelte        generated adapter        (one file per part)
  svelte.ts              the Svelte index
  angular.ts             generated adapter        (attribute-selector)
  web-component.ts       generated adapter        (probed, not emitted)
  combobox.stories.tsx   one story per state in the matrix
  combobox.test.ts       behaviour + accessibility assertions
  meta.json              provenance
```

### `meta.json` — provenance, not metadata

```jsonc
{
  "name": "combobox",
  "brief": "Single select, async options, clearable",
  "charterVersion": 3,
  "path": "shipped",
  "primitive": "@ui-sdk/core/combobox",
  "behaviours": [],
  "consideredBespoke": false,
  "ariaPattern": "combobox (WAI-ARIA 1.2, list autocomplete)",
  "chosenVariant": { "id": "b", "label": "Grounded" },
  "rejected": [
    { "label": "Expressive", "reason": "accent border read as an error state" }
  ],
  "verdict": { "hierarchy": 9, "clarity": 9, "craft": 9, "score": 91 },
  "decisions": [
    "Option rows 36px per charter density, not the 32px first proposed.",
    "Clear button is a sibling of the input, not inside it — 24px target floor."
  ],
  "generatedAt": "2026-12-02T14:22:10Z",
  "uiSdkVersion": "0.4.2"
}
```

`rejected` and `decisions` are fed back into agent memory. They are why the
system stops re-proposing a direction you already turned down, and why "medium
density" means the same thing in the fortieth component as in the first.

## Multi-framework export

### How it works

The primitive is framework-free, so an adapter is a thin, mechanical file:
import the primitive, call the framework's `createParts` equivalent, map slots
to elements, re-export with types.

```
                    primitive.ts
               (state · api · slots · ARIA)
                          │
      ┌───────────┬───────┴────────┬───────────────┐
      ▼           ▼                ▼               ▼
  react.tsx    vue.ts         svelte.ts     web-component.ts
      │           │                │               │
      └───────────┴───────┬────────┴───────────────┘
                          │
                   combobox.css
              (framework-agnostic, token-only)
```

Adapters are emitted from templates in `packages/forge-kit`, not written by a
model. There is no judgement in an adapter — it is a mapping — and a template
is testable, diffable and fixable in one place. A model writing four adapters
produces four subtly different ones.

### The honest status

All six adapters exist on npm, published together at `0.1.0-beta.23`:
`@ui-sdk/react`, `@ui-sdk/vue`, `@ui-sdk/svelte`, `@ui-sdk/solid`,
`@ui-sdk/angular`, `@ui-sdk/web`.

**Verified by running them: all six.** M5's probes render `button`, `switch`
and `tabs` through React, Vue, Svelte, Solid, Web Components and Angular, and
compare them with React on the accessibility tree and on the pattern's own
behavioural contract. Zero differences, zero findings
([ADR-0022](adr/0022-parity-is-the-accessibility-tree.md)).

Angular was the one this document expected to fail, and the expectation was
wrong: its adapter ships directives rather than templated components, so there
is no template in the library to compile, and Angular 21 runs zoneless.

**Emitted today: React, Vue, Solid, Svelte and Angular.** Web Components are
proven and not generated, because there is no file to generate — a custom
element is registered by importing it.

Angular's is shaped differently from the rest: its adapter is directives, so
ours is a component with an attribute selector that attaches to the same host
element rather than wrapping anything.

An emitter is a separate promise from a probe, and the two should not be
confused: a probe says the library works, an emitter says *our template*
produces a correct component through it, which is a claim about our code and
needs its own evidence. `packages/parity` provides it, by rendering every
adapter the pass emits side by side and comparing them — on the accessibility
tree, and on the attribute names of the decorative markup the accessibility
tree cannot see.

The probe is a correctness check, not a packaging check: it is the kind of
thing that caught the `sync` bug in [M0](09-m0-findings.md), which typechecked
and passed every React test.

See [ADR-0014](adr/0014-multi-framework-export-confirmed.md).

## The state matrix

`harden` generates every state as a story, and the critic checks each one.
Skipping states is how generated components end up looking fine in a screenshot
and broken in use.

| Axis | Values |
| --- | --- |
| Interaction | default, hover, focus-visible, active, disabled |
| Data | empty, loading, populated, overflowing, error |
| Validation | valid, invalid, required |
| Scheme | light, dark |
| Direction | ltr, rtl |
| Motion | normal, `prefers-reduced-motion: reduce` |

Not a cross product. `forge-kit` generates the meaningful combinations per
component archetype, from a table rather than from a model's judgement.

Two rules the critic enforces on every component:

- **`focus-visible` must be visually distinct from `hover`.** They are different
  events with different meanings and a shared style is a real accessibility
  failure, not a nitpick.
- **Content is visible by default.** If an entrance animation fails, nothing may
  be left at `opacity: 0`. Animate from a visible baseline.

## Styling contract

- Component CSS references **only tier-3 tokens**. Enforced by a parse of the
  emitted CSS, not by review.
- Slots carry `data-slot` attributes; state is exposed through ARIA attributes
  and `data-*`. Styling hooks off those, never off structure.
- No literal values except border widths. No magic numbers, ever.
- Default styles ship as plain CSS. A Tailwind preset is generated from the same
  charter for teams who want it, from the same tokens, so the two cannot drift.

UI SDK components are unstyled by design and it ships no token system. That gap
is exactly what Atelier fills, which is why [03 — Design Charter](03-design-charter.md)
is the longest document in this repo.

## What the output never contains

- No import of any `@atelier/*` package.
- No call home, no telemetry, no licence check.
- No generated code that needs Atelier to be regenerated or maintained.

The output is an ordinary design-system package whose git history happens to
have been written by agents. If the user stops using Atelier tomorrow, the
package keeps working and keeps being editable by hand. This is a hard
constraint on every emitter.
