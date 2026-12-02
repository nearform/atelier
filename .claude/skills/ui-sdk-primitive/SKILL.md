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

> **UI SDK is beta.** Its own docs say APIs may change. Versions are pinned
> exactly, all usage goes through `forge-kit` templates, and
> `__contract__.test.ts` asserts the surface we depend on. If something here
> contradicts the installed version, the installed version wins — and fix this
> file.

## Shape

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
| `createPopup` | Anchoring, dismissal, focus trap and return, layering |
| `createRovingFocus` | Arrow traversal with one tab stop |
| `createSelection` | Single, multiple, range selection |
| `createListbox` | Listbox semantics, active descendant |
| `createTypeahead` | Type-to-find in a collection |
| `createReorder` | Drag and keyboard reordering |
| `createResize` | Resize handles and constraints |
| `createViewport`, `createVirtualizer` | Scroll windows, large collections |
| `createChange` | Controlled and uncontrolled value plumbing |

Helpers: `popupTrigger`, `popupContent`, `popupState`, `selects`, `spatialMove`,
`announce`, `css`, `fuzzyScore`.

Common compositions and the ARIA pattern each claims are in
[`references/behaviours.md`](references/behaviours.md).

**If you are writing a keydown handler that moves focus, stop.** That is
`createRovingFocus`. The same goes for outside-click dismissal (`createPopup`),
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

## Adapters are templates, not generated code

Adapters are emitted from `packages/forge-kit` templates. A model never writes
one.

There is no judgement in an adapter — it is a mapping from slots to elements. A
template is testable, diffable and fixable in one place. A model writing four
adapters produces four subtly different ones, and the differences surface as
"it works in React but not in Vue" bug reports months later.

**Only React is verified.** Other frameworks are gated behind capability probes
in CI; an emitter ships only when its probe passes. See
`docs/adr/0004-react-first-export.md`.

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
8. Does the CSS reference only tier-3 tokens?

## Styling contract

Component CSS references **only tier-3 tokens**. No literals except border
widths. Styling hooks are `data-slot` and state attributes.

UI SDK components are unstyled by design and ship no token system — that gap is
Atelier's whole visual layer. See the `design-charter` skill.
