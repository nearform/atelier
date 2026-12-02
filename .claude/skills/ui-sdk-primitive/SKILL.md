---
name: ui-sdk-primitive
description: Write or review a UI SDK definePrimitive for Atelier — behaviours, state, api, slots, ARIA wiring, and framework adapters. Use when authoring a component primitive, choosing which UI SDK behaviours a component needs, writing forge-kit templates or adapter emitters, or reviewing generated component code.
---

# UI SDK Primitive

A primitive is the portable truth of a component: state, imperative API, and
slots carrying every ARIA attribute and interaction binding — with no framework
in it. Framework adapters render it. Everything Atelier does follows from this.

Full context: `docs/05-component-model.md` and
`docs/adr/0002-ui-sdk-as-component-substrate.md`.

> **UI SDK is beta.** Versions are pinned exactly, all usage goes through
> `forge-kit` templates, and `__contract__.test.ts` asserts the surface we
> depend on. If something here contradicts the installed version, the installed
> version wins — and fix this file.
>
> Everything below was verified against `0.1.0-beta.23` in
> [M0](../../../docs/09-m0-findings.md).

## First: do not write one

`@ui-sdk/core` ships **~60 complete primitives**. Before composing anything,
check the catalogue — combobox, calendar, tree, command, date-picker,
colour-picker, carousel, OTP input and more, each with parts in every adapter.

Style and configure a shipped primitive when one fits; extend it through its
options and slots when one nearly fits; compose a bespoke primitive only when
none does. See [ADR-0013](../../../docs/adr/0013-prefer-shipped-primitives.md).
The rest of this skill is the bespoke path.

Two traps when using a shipped primitive, both found by running them:

- The root component is a **logical wrapper, not an element**. It takes no
  `className`. Style the parts, or wrap it yourself.
- Passing `items` to the root **renders and filters the list for you**. Mapping
  the item part by hand bypasses the filtered list and throws at runtime.

## Shape

```ts
const muteButton = definePrimitive({
  name: 'mute-button',
  // REQUIRED: every option needs a PropKind so adapters know how to read it.
  // "value" and "callback" cannot come from an attribute.
  options: { muted: 'boolean', defaultMuted: 'boolean', onMutedChange: 'callback' },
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

Rendered in React:

```ts
const { Root: MuteButton } = createParts(muteButton, { root: 'button' })
```

Fields: `name`, `state`, `api`, `slots`, plus `options` and `sync` for advanced
cases. Slot options include `attrs`, `press`, `on`, `state`, `props`, `selects`,
`bind`, `present`.

## Compose behaviours — never reimplement them

The hard parts ship as behaviours. Select from them; do not write your own
focus management.

| Behaviour | Handles |
| --- | --- |
| `createRovingFocus` | Arrow traversal with one tab stop |
| `createSelection` | Single, multiple, range selection |
| `createListbox` | Listbox semantics, active descendant |
| `createTypeahead` | Type-to-find in a collection |
| `createReorder` | Drag and keyboard reordering |
| `createResize` | Resize handles and constraints |
| `createViewport`, `createVirtualizer` | Scroll windows, large collections |
| `createChange` | Controlled and uncontrolled value plumbing |

Helpers: `selects`, `spatialMove`, `announce`, `css`, `fuzzyScore`. Also
exported and useful: `createGridFocus`, `createCellRange`, `createTransfer`,
`createSpans`, `createInlineEdit`, `createStickToBottom`.

> **There is no `createPopup`.** It is internal and not exported from
> `@ui-sdk/core`. Popup behaviour — anchoring, dismissal, focus return — comes
> from the `popover` primitive, `popoverPreset`, or `createPopoverController`.

**`createRovingFocus` takes a slot name and a state key, not an items array**,
and `orientation` and `loop` are *functions*:

```ts
const roving = createRovingFocus(context, {
  slot: 'item',                      // the item slot's name
  key: 'focused',                    // a state key, started at null
  orientation: () => 'horizontal',
  loop: () => context.store.get().loop,
  preferred: ({ key }) => context.store.get().value === key,
})
```

Wire the item slot with all four of `selects`, `attrs` (`roving.tabIndex`),
`on.keydown` and `bind` (`roving.bind`). Three of the four is a silent failure.

Common compositions and the ARIA pattern each claims are in
[`references/behaviours.md`](references/behaviours.md).

**If you are writing a keydown handler that moves focus, stop.** That is
`createRovingFocus`. The same goes for outside-click dismissal (popover composition),
and for controlled/uncontrolled value logic (`createChange`). Hand-rolling these
is the single most likely source of a subtly broken component, and it is exactly
what the substrate was chosen to prevent.

## Rules

**Behaviour before styling, always.** The behaviour plan decides the state
surface, and the state surface decides what can be styled. A component composing
the wrong behaviours cannot be rescued by CSS. This is why behaviour selection
is step 3 of the component pass and variant styling is step 5.

**Claim an ARIA pattern and then honour it.** `meta.json` records which
WAI-ARIA pattern the component implements. The `aria-conformance` check verifies
the required attributes and relationships for that pattern. A component that
claims `combobox` and omits `aria-expanded` fails at P0.

**State is derived from behaviour, not invented.** If a behaviour already owns
`open`, do not keep a second `isOpen` in `state`. Two sources of truth for one
fact is the bug you will spend an afternoon on.

**Anything in `state` derived from an option must be re-derived in `sync`.**
Reading it once in `state` works in React, because React passes options on the
first render — and silently breaks in custom elements, which receive object
props after construction. The component renders, focus moves, and the derived
state never updates. This bug typechecks and passes every React test; only
`adapter-parity` finds it. ([M0](../../../docs/09-m0-findings.md))

**A disabled item stays focusable but must not be selectable.** Roving focus
moves onto disabled items on purpose — that is correct ARIA. Guard the
*selection*, not the focus.

**`api` is the only mutation surface.** Slots call `api` methods. Slots never
write to the store directly.

**Slots expose state through attributes.** ARIA attributes for anything
semantic; `data-*` for anything purely visual. CSS hooks off those, never off
structure — so a styling change cannot break a selector and a DOM change cannot
break a style.

**No framework import in `primitive.ts`.** No React, no `useState`, no DOM
globals assumed at module scope. If a framework type is needed, the file is in
the wrong place. Checked by lint.

**Per-entry imports.** `import { Button } from '@ui-sdk/react/button'` — there
is no root import from `@ui-sdk/react`. React 19 or newer is required.

**Never import a named props type.** UI SDK names them inconsistently: Button
exports `ButtonProps`, Switch exports `SwitchOptions`, Checkbox exports none at
all. Derive them instead, which is correct for every component and survives the
library renaming anything:

```ts
export type ButtonProps = ComponentProps<typeof Base> & { variant?: Variant }
```

## Adapters are templates, not generated code

Adapters are emitted from `packages/forge-kit` templates. A model never writes
one.

There is no judgement in an adapter — it is a mapping from slots to elements. A
template is testable, diffable and fixable in one place. A model writing four
adapters produces four subtly different ones, and the differences surface as
"it works in React but not in Vue" bug reports months later.

**React and Web Components are verified**; the same primitive runs through both
with no change to the primitive file. Vue, Svelte, Solid and Angular exist on
npm but have not been run — they ship when their probe passes. See
[ADR-0014](../../../docs/adr/0014-multi-framework-export-confirmed.md).

## Reviewing a primitive

1. Does it compose the right behaviours, or reimplement one?
2. Does the claimed ARIA pattern match the attributes actually emitted?
3. Is every interactive slot keyboard-reachable, and is the tab order the
   visual order?
4. Is there exactly one source of truth per piece of state?
5. Does focus go somewhere sensible on open, and return on close?
6. Are loading, empty, error and disabled real states in the primitive, or
   styling afterthoughts?
7. Does `primitive.ts` import any framework? It must not.
8. Is every option-derived piece of state re-derived in `sync`?
9. Does every option have a `PropKind` in the `options` schema?
8. Does the CSS reference only tier-3 tokens?

## Styling contract

Component CSS references **only tier-3 tokens**. No literals except border
widths. Styling hooks are `data-slot` and state attributes.

UI SDK components are unstyled by design and ship no token system — that gap is
Atelier's whole visual layer. See the `design-charter` skill.
