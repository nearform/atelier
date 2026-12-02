# 09 — M0 substrate findings

**Run 2026-12-02.** Code in [`spikes/m0`](../spikes/m0) (UI SDK) and
[`spikes/m0-mastra`](../spikes/m0-mastra) (Mastra). Everything below was
executed, not read from documentation.

Versions under test: `@ui-sdk/*` **0.1.0-beta.23**, `@mastra/core` **1.86.0**,
`@mastra/libsql` **1.32.0**, `zod` **4.6.7**, React **19.3.1**.

## Verdict

| Probe | Question | Result |
| --- | --- | --- |
| A | Can a bespoke primitive be hand-composed from raw behaviours? | **Pass**, with API corrections |
| B | Does it render through the React adapter with correct ARIA? | **Pass** |
| C | Does the *same* primitive work in a non-React adapter? | **Pass** — zero changes to the primitive |
| D | Does Mastra suspend/resume survive a process restart? | **Pass** |

**M0 does not invalidate the architecture.** Three documents need correcting and
one needs a new step. Details below.

## The multi-framework question is answered

This was the largest unknown in the project. All six adapters exist on npm,
published together on 2026-11-30 at the same version:

| Package | Peer requirements |
| --- | --- |
| `@ui-sdk/react` | react ≥19, react-dom ≥19, @types/react ≥19.2.10 |
| `@ui-sdk/vue` | vue ≥3.5, nuxt ^4 \|\| ^5 |
| `@ui-sdk/svelte` | svelte ≥5.33 |
| `@ui-sdk/solid` | solid-js ^2.0.0, @solidjs/web ^2.0.0 |
| `@ui-sdk/angular` | — |
| `@ui-sdk/web` | none beyond `@ui-sdk/core` |

The earlier research could not confirm these because the documentation site's
Frameworks menu item had no link. The npm registry is the better source and
should have been checked first.

`@ui-sdk/web` exports its own `createParts`, and probe C ran the identical
primitive through it with **no change to the primitive file**. The portability
claim in [ADR-0002](adr/0002-ui-sdk-as-component-substrate.md) holds.

## Probe A — the bespoke primitive

`spikes/m0/src/bespoke.ts` builds a `tone-picker` (radio-group semantics) from
`definePrimitive` + `createChange` + `createRovingFocus` + `selects`. It
typechecks and runs. Four corrections to our documentation:

**1. `definePrimitive` requires an options schema.** The definition object is
intersected with `OptionsSchema<Options>`, so every option needs a declared
`PropKind` that tells adapters how to read it:

```ts
options: {
  options: 'value',        // object — property only, never an attribute
  value: 'string',
  defaultValue: 'string',
  onValueChange: 'callback',
},
```

The documentation-site example omitted this. Our `ui-sdk-primitive` skill
repeated the omission.

**2. `createRovingFocus` has a different shape than we documented.** It does not
take an items array. It takes the name of the item slot and a **state key** that
holds the current tab stop:

```ts
const roving = createRovingFocus(context, {
  slot: 'item',
  key: 'focused',                    // a state key, started at null
  orientation: () => 'horizontal',   // a function, not a value
  loop: () => context.store.get().loop,
  disabled: ({ key }) => /* … */,
  preferred: ({ key }) => /* the checked radio holds the stop */,
  claims: (state, item) => state.value === item.key,  // server render
})
```

`orientation` and `loop` are **functions**, not values. The item slot wires it
with `selects`, `attrs` (`tabIndex`), `on.keydown` and `bind`.

**3. `createPopup` is not public.** It is not exported from `@ui-sdk/core`, and
`foundation/popups/*` is not in the package's export map. Popup behaviour is
reached through the `popover` primitive, `popoverPreset`, or
`createPopoverController`. Our `ui-sdk-primitive` skill and
[05 — Component Model](05-component-model.md) both listed `createPopup` as a
behaviour to compose. **They were wrong.**

Everything else in the behaviour catalogue is real and exported:
`createRovingFocus`, `createSelection`, `createListbox`, `createTypeahead`,
`createReorder`, `createResize`, `createViewport`, `createVirtualizer`,
`createChange`, `announce`, `css`, `spatialMove`, `selects` — plus a great deal
we had not found, including `createGridFocus`, `createCellRange`,
`createTransfer`, `createSpans`, `createInlineEdit` and `createStickToBottom`.

**4. The type system enforces ARIA.** `primitive-types.d.ts` carries
`RequiredAria`, `AriaOf` and a `Needs<Profile>` constraint that ties a slot's
declared `role` to the attributes and handlers it must provide. A primitive that
claims a role without its required ARIA **fails `tsc`**.

This is better than we assumed and it changes the critique design: part of
tier-1 `aria-conformance` is already enforced at compile time. The rendered axe
check still matters — the type system cannot see a focus order — but the floor
is higher than planned.

## Probe B — React

`createParts` from `@ui-sdk/react/primitive` rendered the bespoke primitive
correctly. Verified in the browser:

```html
<div class="tone-picker" data-slot="tone-picker" role="radiogroup" aria-label="Tone">
  <button data-slot="tone-picker-item" role="radio" aria-checked="false" tabindex="-1">Quiet</button>
  <button data-slot="tone-picker-item" role="radio" aria-checked="true"  tabindex="0">Grounded</button>
  <button data-slot="tone-picker-item" role="radio" aria-checked="false" tabindex="-1">Expressive</button>
  <button data-slot="tone-picker-item" role="radio" aria-checked="false" aria-disabled="true" tabindex="-1">Loud</button>
</div>
```

`data-slot` naming is exactly as documented: `<name>` on root, `<name>-<slot>`
on the rest. Roving focus put the single tab stop on the *checked* item, and
arrow keys moved focus and selection together, wrapping at the end.

No root import confirmed: `@ui-sdk/react`'s export map has no `"."` entry.

### The shipped components change the product

`@ui-sdk/core` ships **~60 complete primitives** — combobox, calendar, tree,
command, date-picker, color-picker, image-cropper, carousel, OTP input and more
— with matching parts in every adapter. The shipped combobox alone exposes
fifteen slots.

Probe B used it. Typing `sv` filtered five options to one, `aria-activedescendant`
pointed at the option while DOM focus stayed on the input, Enter committed the
value to React state and closed the popup. All correct, none of it written by us.

Two usage traps, both found by running it:

- The root `<Combobox>` is a **logical wrapper, not an element**. It accepts no
  `className`. Styling goes on the parts, or on a wrapper you render yourself.
- `items` on the root **renders and filters the list for you**. Mapping
  `<ComboboxItem>` by hand bypasses the filtered list and throws
  `Cannot read properties of undefined (reading 'keyOf')`.

**This is the biggest product finding in M0.** The component pass was designed
around composing behaviours into a bespoke primitive. For most components that
is now the *wrong* default — the right first question is whether a shipped
primitive fits. See the amendment below.

## Probe C — web components, and a bug worth the whole exercise

`@ui-sdk/web` exports `createParts` (aliased from `createAppParts`) and
`wrappedButton`. Twelve lines registered the same primitive as custom elements:

```ts
createParts(tonePicker, {
  root: { tag: 'ui-tone-picker', display: 'block', api: ['select'] },
  item: { tag: 'ui-tone-item', display: 'contents', target: wrappedButton },
})
```

Keyboard behaviour, roving focus, ARIA and disabled handling were identical to
React — but only after fixing a bug that **React could not have revealed**:

> State derived from an option must be re-derived in `sync`, not merely read
> once in `state`.
>
> React passes `options` on the first render, so omitting it from `sync` is
> invisible. A custom element receives object-valued props *after* construction,
> so the same omission leaves the derived state frozen at its initial value. The
> list rendered, focus moved, and selection silently never updated.

Related: `PropKind: 'value'` cannot arrive as an attribute. Object-valued
options must be set as a property from script.

Two bugs in this spike were invisible to `tsc` and invisible in React alone:
this one, and the `'key'` PropKind requiring an `api.internal.keyOf` that it
does not declare in its type. Both are exactly what a generator would produce.

**Consequence: tier 1 needs a cross-framework rendered smoke test**, not just a
React one. A capability probe that renders a fixture in each enabled adapter and
asserts identical ARIA and keyboard behaviour is now a correctness check, not
just a packaging check.

### A third bug, found by looking at it

The spike's own stylesheet set `color-scheme: light dark` while forcing a light
background. In a browser set to dark mode the UA then gave `<button>` its
dark-mode `ButtonText` — **white text on a near-white surface, about 1.05:1**.

Every `data-slot` was right. Every ARIA attribute was right. Roving focus
worked, selection worked, the DOM was flawless. The component was unreadable.

```
color: rgb(255, 255, 255)   on   bodyBg: oklch(0.99 0.002 250)
```

Nothing in the source could have caught this. It is not a token escape, not a
missing attribute, not a type error, and the CSS is individually defensible —
it only fails in combination, in one colour scheme, at render time.

This is the clearest possible argument for the rule in
[06](06-critique-and-quality.md) that contrast is computed **against the real
computed background** of the rendered element, in every scheme in the state
matrix. A check that reads the token the CSS names would have passed it.

## Probe D — durable suspend and resume

Two separate processes, LibSQL on disk, no model calls.

Process 1 started the run and hit the decision point:

```
runId        : 5fff6457-52f8-465b-9e71-52609a1c847e
status       : suspended
suspended at : [["choose-variant"]]
```

Process 2 — a cold start, nothing in memory — recovered and resumed it:

```ts
const run = await wf.createRun({ runId })
const result = await run.resume({
  step: 'choose-variant',
  resumeData: { action: 'accept', variantId: 'b', notes: 'tighter rows' },
})
// status : success
// result : { summary: 'wrote component using variant "b" (notes: tighter rows)' }
```

[ADR-0005](adr/0005-human-in-the-loop-via-workflow-suspend.md) holds. One API
correction:

> **`suspendPayload` is keyed by step id**, not the bare payload:
> `{ "choose-variant": { kind, variants, recommendation } }`. `result.suspended`
> is an array of path arrays: `[["choose-variant"]]`. The studio must read
> `suspendPayload[stepId]`, and the discriminated-union pattern in the
> `mastra-workflow` skill needs that unwrapping step.

## Amendments

| # | Change | Where |
| --- | --- | --- |
| 1 | `createPopup` removed from the behaviour catalogue; popup work goes through `popover` / `popoverPreset` | [05](05-component-model.md), `ui-sdk-primitive` skill |
| 2 | `definePrimitive` requires an options `PropKind` schema | `ui-sdk-primitive` skill |
| 3 | `createRovingFocus` corrected: slot + state key, functions for `orientation`/`loop` | `ui-sdk-primitive` skill |
| 4 | **New first step in the component pass: primitive selection.** Use a shipped primitive when one fits; compose behaviours only when none does | [04](04-agent-workflows.md), [ADR-0013](adr/0013-prefer-shipped-primitives.md) |
| 5 | Tier 1 gains a cross-framework rendered smoke test | [06](06-critique-and-quality.md), [ADR-0008](adr/0008-two-tier-critique.md) |
| 6 | ADR-0004 superseded — adapters exist; probes stay, for correctness rather than packaging | [ADR-0014](adr/0014-multi-framework-export-confirmed.md) |
| 7 | `suspendPayload` is keyed by step id | `mastra-workflow` skill, [02](02-architecture.md) |
| 8 | Part of ARIA conformance is enforced by `tsc` | [06](06-critique-and-quality.md) |
| 9 | `contrast` must run in **every scheme** in the state matrix, not just the default | [06](06-critique-and-quality.md) |

## What M0 did not answer

- **Vue, Svelte, Solid and Angular were not run.** Only React and web components
  were. The packages exist with plausible peer ranges; that is not the same as
  verified. Each needs its probe before its emitter ships.
- **No model was called.** Probe D tested workflow mechanics only. Whether the
  LLM judge is stable enough to drive a refine loop — open question 3 in the
  [roadmap](08-roadmap.md) — is untouched and still needs a golden set.
- **Nothing was generated by an agent.** Every line in the spike was written by
  hand. The spike proves the substrate supports what we want to generate; it
  does not prove a model can generate it.
- **`@ui-sdk/core` ships an `agent` field** on primitives — declared actions, an
  `items` reader, `secret` and `shown` predicates — and an agent bridge at
  `@ui-sdk/core/agent`. Unexplored, and plainly relevant to a product whose
  components are built and driven by agents.
