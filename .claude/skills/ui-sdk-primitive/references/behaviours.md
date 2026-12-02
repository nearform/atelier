# Reference — behaviour compositions

Common components, the behaviours they compose, the ARIA pattern they claim, and
the states a correct implementation must handle.

Verify against the installed `@ui-sdk/core` before relying on any of this — the
library is beta and this table is a design aid, not an API reference.

## Button / Toggle

**Behaviours:** none required beyond slots. `createChange` for a toggle.
**Pattern:** `button`, with `aria-pressed` for a toggle.
**States:** default, hover, focus-visible, active, disabled, loading.
**Watch:** loading must keep the element in the DOM and announce the change —
swapping the label for a spinner silently is a screen-reader dead end. Disabled
needs a distinct treatment, not just lower opacity.

## Checkbox / Radio group

**Behaviours:** `createChange`; `createRovingFocus` for a radio group.
**Pattern:** `checkbox` (tri-state needs `aria-checked="mixed"`), `radiogroup`.
**States:** unchecked, checked, indeterminate, disabled, invalid, required.
**Watch:** a radio group is **one** tab stop with arrow traversal inside it —
that is `createRovingFocus`, not a keydown handler. The label must be part of
the target, not adjacent to it.

## Select / Listbox

**Behaviours:** `createPopup` + `createListbox` + `createRovingFocus` +
`createSelection`; `createTypeahead` where the list is long.
**Pattern:** `combobox` with `listbox` popup, or a native `select`.
**States:** closed, open, selected, no options, loading, disabled, invalid.
**Watch:** the active option is tracked with `aria-activedescendant`, with DOM
focus staying on the trigger. Focus returns to the trigger on close, every time
— including on Escape and on outside click.

## Combobox (autocomplete)

**Behaviours:** `createPopup` + `createListbox` + `createTypeahead` +
`createRovingFocus` + `createChange`; `createVirtualizer` for large result sets.
**Pattern:** `combobox`, list autocomplete.
**States:** empty, typing, loading, results, no results, selected, cleared,
disabled, invalid.
**Watch:** async results must `announce` the count, or a screen-reader user has
no idea anything arrived. "No results" is a designed state, not an empty box. A
clear button is a separate target and needs its own 24px minimum — which usually
means it is a sibling of the input, not crammed inside it.

## Dialog / Sheet

**Behaviours:** `createPopup` with modal focus trapping.
**Pattern:** `dialog`, `aria-modal="true"`.
**States:** closed, opening, open, closing.
**Watch:** focus moves to the dialog on open and returns to the trigger on
close. Escape closes. Background scroll is locked. The `closing` state exists so
the exit animation can run — content must not vanish before it.

## Popover / Dropdown menu

**Behaviours:** `createPopup` + `createRovingFocus`; `createTypeahead` for a
long menu.
**Pattern:** `menu` with `menuitem`, or a non-modal `dialog` for a popover.
**States:** closed, open, item hover, item focus, submenu open, disabled item.
**Watch:** a menu is not modal — focus moves into it but the background is not
inert. Arrow keys traverse, Escape closes and returns focus. Disabled items stay
focusable so they can be announced.

## Tabs

**Behaviours:** `createRovingFocus` + `createSelection`.
**Pattern:** `tablist` / `tab` / `tabpanel`.
**States:** selected, unselected, disabled, overflowing.
**Watch:** one tab stop for the list, arrows between tabs. Decide automatic vs
manual activation deliberately — automatic is friendlier with a mouse and
hostile with a keyboard when panels are expensive to load. Overflow is a real
state and needs a real answer.

## Table / Data grid

**Behaviours:** `createSelection` + `createRovingFocus` + `createVirtualizer`;
`createReorder` for column reordering; `createResize` for column widths.
**Pattern:** `table`, or `grid` when cells are interactive.
**States:** empty, loading, populated, sorted, selected rows, overflowing.
**Watch:** `grid` and `table` have different keyboard contracts — claim the one
you actually implement. Sticky headers must not break the focus ring. Row height
comes from the charter's density, not from whatever looked right.

## Tooltip

**Behaviours:** `createPopup`, non-modal, no focus movement.
**Pattern:** `tooltip`, referenced by `aria-describedby`.
**States:** hidden, delayed, visible.
**Watch:** a tooltip must be reachable on keyboard focus, not hover alone, and
must not contain interactive content — if it does, it is a popover. It never
takes focus.

## Slider

**Behaviours:** `createChange`; `spatialMove` for a range with two thumbs.
**Pattern:** `slider`, or `aria-valuetext` where the number needs a unit.
**States:** default, dragging, focused, disabled, at min, at max.
**Watch:** arrows step, Page Up/Down jump, Home/End go to the ends. The thumb's
hit target is usually larger than its visual size — that is deliberate, and the
`target-size` check measures the hit target.

## Toast / Notification

**Behaviours:** `announce` with the right politeness; `createPopup` for layering.
**Pattern:** `status` (polite) or `alert` (assertive).
**States:** entering, visible, exiting, paused on hover.
**Watch:** auto-dismiss must pause on hover and on focus, or a keyboard user can
never reach the action inside it. Assertive politeness interrupts a screen
reader — use it only for errors that genuinely warrant interruption.
