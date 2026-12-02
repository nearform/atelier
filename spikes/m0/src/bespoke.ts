/**
 * M0 probe A — a BESPOKE primitive, hand-composed from raw @ui-sdk/core
 * behaviours. This is the path Atelier's `primitiveAgent` generates when no
 * shipped primitive fits.
 *
 * Exercises: the options schema, controlled/uncontrolled state via
 * createChange, roving focus wired through a state key, `selects` narrowing,
 * and the role-driven ARIA typing.
 */
import { definePrimitive, createChange, createRovingFocus, selects } from '@ui-sdk/core'
import type { ChangeDetails } from '@ui-sdk/core'

export type ToneOption = { value: string; label: string; disabled?: boolean }

type ToneOptions = {
  options: ToneOption[]
  value?: string
  defaultValue?: string
  loop?: boolean
  onValueChange?: (value: string, details: ChangeDetails<'item-press' | 'key-move'>) => void
}

export const tonePicker = definePrimitive({
  name: 'tone-picker',

  options: {
    options: 'value',
    value: 'string',
    defaultValue: 'string',
    loop: 'boolean',
    onValueChange: 'callback',
  },

  state: (options: ToneOptions) => ({
    // `options` is PropKind "value": React passes it as a prop, but a custom
    // element can only receive it as a property set from script. Default it so
    // the element renders before that happens.
    options: options.options ?? [],
    loop: options.loop ?? true,
    value: options.value ?? options.defaultValue ?? options.options?.[0]?.value ?? '',
    // The roving tab stop. null = focus has not been in the group yet.
    focused: null as string | null,
  }),

  // `focused` changes often and never changes what renders.
  live: ['focused'],

  // Runs whenever options change. Anything in `state` that is DERIVED from an
  // option must be re-derived here, not just read once in `state`. React
  // passes `options` on the first render so a missing sync is invisible there;
  // a custom element receives object props after construction, where the same
  // omission silently freezes the list. Cross-framework bug, caught only by
  // rendering both.
  sync: (options: ToneOptions) => ({
    options: options.options ?? [],
    loop: options.loop ?? true,
    ...(options.value === undefined ? {} : { value: options.value }),
  }),

  api: (context) => {
    const change = createChange(context)

    const roving = createRovingFocus(context, {
      slot: 'item',
      key: 'focused',
      orientation: () => 'horizontal',
      loop: () => context.store.get().loop,
      disabled: ({ key }) =>
        Boolean(context.store.get().options.find((o) => o.value === key)?.disabled),
      // Before focus enters, the stop sits on the checked item — as WAI-ARIA
      // asks of a radio group.
      preferred: ({ key }) => context.store.get().value === key,
      claims: (state, item) => state.value === item.key,
    })

    return {
      roving,
      select: (value: string, event?: Event) =>
        change('value', value, { reason: 'item-press', event }),
      moveTo: (value: string, event?: Event) =>
        change('value', value, { reason: 'key-move', event }),
    }
  },

  slots: (slot) => ({
    root: slot({
      attrs: () => ({ role: 'radiogroup' }),
    }),

    item: slot<{ value: string }, { selected: boolean; disabled: boolean }>({
      props: { value: 'string' },

      // Only re-render the parts whose focus state actually changed.
      selects: selects({ focused: ({ key }) => [key, null] }),

      attrs: (state, part) => {
        const option = state.options.find((o) => o.value === part.props.value)
        return {
          role: 'radio',
          'aria-checked': String(state.value === part.props.value),
          'aria-disabled': option?.disabled ? 'true' : undefined,
          tabindex: part.api.roving.tabIndex(state, part),
        }
      },

      state: (state, { props }) => ({
        selected: state.value === props.value,
        disabled: Boolean(state.options.find((o) => o.value === props.value)?.disabled),
      }),

      press: ({ api, props }, event) => api.select(props.value, event),

      on: {
        keydown: (event, { api, el, store }) => {
          if (!el) return
          const moved = api.roving.keydown(event, el)
          if (!moved) return
          // Radio-group semantics: moving the stop also moves the selection —
          // but a disabled radio stays focusable and must NOT become checked.
          const target = store.get().options.find((o) => o.value === moved.key)
          if (target && !target.disabled) api.moveTo(moved.key, event)
        },
      },

      bind: (el, part) => part.api.roving.bind(el, part),
    }),
  }),
})
