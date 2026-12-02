import type { Recipe } from './types.js'

export const radio: Recipe = {
  defaultVariants: ['default'],
  tokens: [
    { name: '--at-radio-gap', value: 'var(--at-gap)' },
    { name: '--at-radio-size', value: 'var(--at-control-sm)' },
    { name: '--at-radio-min-target', value: 'var(--at-target-min)' },
    { name: '--at-radio-label-gap', value: 'var(--at-gap)' },
    { name: '--at-radio-bg', value: 'var(--at-surface)' },
    { name: '--at-radio-bg-hover', value: 'var(--at-surface-hover)' },
    { name: '--at-radio-border', value: 'var(--at-border-strong)' },
    { name: '--at-radio-border-checked', value: 'var(--at-brand-solid)' },
    { name: '--at-radio-dot', value: 'var(--at-brand-solid)' },
    { name: '--at-radio-fg', value: 'var(--at-text)' },
    { name: '--at-radio-font-size', value: 'var(--at-type-body)' },
    { name: '--at-radio-duration', value: 'var(--at-duration-fast)' },
    { name: '--at-radio-ease', value: 'var(--at-ease-standard)' },
    { name: '--at-radio-focus-ring', value: 'var(--at-focus-ring)' },
    { name: '--at-radio-ring-width', value: 'var(--at-focus-ring-width)' },
    { name: '--at-radio-ring-offset', value: 'var(--at-focus-ring-offset)' },
    {
      name: '--at-radio-radius',
      value: 'var(--at-radius-full)',
      structural: true,
      note: 'A radio is a circle. Square it and it reads as a checkbox.',
    },
    { name: '--at-radio-control-radius', value: 'var(--at-radius-control)' },
    { name: '--at-radio-pad-x', value: 'var(--at-pad-control-x)' },
    { name: '--at-radio-pad-y', value: 'var(--at-pad-control-y)' },
    { name: '--at-radio-disabled-fg', value: 'var(--at-text-subtle)' },
    { name: '--at-radio-disabled-border', value: 'var(--at-border-subtle)' },
  ],
  variants: {
    default: { description: 'One choice from a short, visible list.', tokens: {} },
  },
  styles: [
    {
      selector: '.at-radio-group',
      declarations: {
        display: 'flex',
        'flex-direction': 'column',
        gap: 'var(--at-radio-gap)',
      },
    },
    {
      selector: '.at-radio',
      note:
        'The label is part of the target, not adjacent to it.\n   Renders as a <button>, so the UA background, border and appearance are\n   reset explicitly — Chromium\u2019s dark-mode ButtonFace is a mid grey that\n   otherwise shows through and drops the label to 3.1:1.',
      declarations: {
        display: 'inline-flex',
        'align-items': 'center',
        gap: 'var(--at-radio-label-gap)',
        'min-height': 'var(--at-radio-min-target)',
        padding: 'var(--at-radio-pad-y) var(--at-radio-pad-x)',
        appearance: 'none',
        background: 'transparent',
        border: '0 solid transparent',
        'border-radius': 'var(--at-radio-control-radius)',
        'text-align': 'left',
        color: 'var(--at-radio-fg)',
        'font-family': 'var(--at-font-body)',
        'font-size': 'var(--at-radio-font-size)',
        'line-height': 'var(--at-leading-control)',
        cursor: 'pointer',
      },
    },
    {
      selector: '.at-radio:hover:not([disabled])',
      declarations: { background: 'var(--at-radio-bg-hover)' },
    },
    {
      selector: '.at-radio:focus-visible',
      declarations: {
        outline: 'var(--at-radio-ring-width) solid var(--at-radio-focus-ring)',
        'outline-offset': 'var(--at-radio-ring-offset)',
      },
    },
    {
      selector: '.at-radio[disabled]',
      note: 'Stays focusable — a disabled radio must still be discoverable.',
      declarations: {
        color: 'var(--at-radio-disabled-fg)',
        cursor: 'not-allowed',
      },
    },
    {
      selector: '.at-radio-indicator',
      note: 'The ring. The dot inside is drawn on the checked state.',
      declarations: {
        display: 'grid',
        'place-items': 'center',
        width: 'var(--at-radio-size)',
        height: 'var(--at-radio-size)',
        'flex-shrink': '0',
        border: '1px solid var(--at-radio-border)',
        'border-radius': 'var(--at-radio-radius)',
        background: 'var(--at-radio-bg)',
        transition: 'border-color var(--at-radio-duration) var(--at-radio-ease)',
      },
    },
    {
      selector: '.at-radio[data-checked] .at-radio-indicator',
      declarations: { 'border-color': 'var(--at-radio-border-checked)' },
    },
    {
      selector: '.at-radio[data-checked] .at-radio-indicator::after',
      note: 'A visible dot: selection must not rest on the ring colour alone.',
      declarations: {
        content: '""',
        display: 'block',
        width: '50%',
        height: '50%',
        'border-radius': 'var(--at-radio-radius)',
        background: 'var(--at-radio-dot)',
      },
    },
    {
      selector: '.at-radio[disabled] .at-radio-indicator',
      declarations: { 'border-color': 'var(--at-radio-disabled-border)' },
    },
  ],
}
