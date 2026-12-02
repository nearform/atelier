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

## Behaviours are chosen, not written

UI SDK ships the hard parts as composable behaviours. Atelier's
`behaviourAgent` selects from them; it does not reimplement them.

| Behaviour | Handles |
| --- | --- |
| `createPopup` | Anchoring, dismissal, focus trapping and return, layering |
| `createRovingFocus` | Arrow-key traversal with a single tab stop |
| `createSelection` | Single and multiple selection, range selection |
| `createListbox` | Listbox semantics and the active-descendant relationship |
| `createTypeahead` | Type-to-find inside a collection |
| `createReorder` | Drag and keyboard reordering |
| `createResize` | Resize handles and constraints |
| `createViewport`, `createVirtualizer` | Scroll windows, large collections |
| `createChange` | Controlled and uncontrolled value plumbing |

Helpers: `popupTrigger`, `popupContent`, `popupState`, `selects`, `spatialMove`,
`announce`, `css`, `fuzzyScore`.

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
  vue.ts                 generated adapter        (when enabled)
  svelte.ts              generated adapter        (when enabled)
  web-component.ts       generated adapter        (when enabled)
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
  "behaviours": ["createPopup", "createListbox", "createTypeahead", "createRovingFocus"],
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

**React is the only adapter whose API we have verified** (`createParts` from
`@ui-sdk/react/primitive`, React 19+, per-entry imports such as
`import { Button } from '@ui-sdk/react/button'`).

Vue, Svelte, Solid, Angular and Web Components are listed by UI SDK as
supported, but at the time of writing their package names and entry points were
not documented in a form we could read. So:

- React ships in v1.
- Every other framework is gated behind a **capability probe**: a fixture
  primitive is rendered through the candidate adapter in CI. The emitter is
  enabled only when the probe passes, and the probe result is recorded in the
  repo. No framework is advertised on the strength of a marketing page.
- The emitter interface is designed so adding one is a template plus a probe.

See [ADR-0004](adr/0004-react-first-export.md). This is the biggest unknown in
the project and the roadmap treats it as such.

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
