import type { Recipe } from './types.js'

export const checkbox: Recipe = {
  defaultVariants: ['default'],
  tokens: [
    { name: '--at-checkbox-size', value: 'var(--at-control-sm)' },
    { name: '--at-checkbox-min-target', value: 'var(--at-target-min)' },
    { name: '--at-checkbox-bg', value: 'var(--at-surface)' },
    { name: '--at-checkbox-bg-checked', value: 'var(--at-brand-solid)' },
    { name: '--at-checkbox-bg-hover', value: 'var(--at-surface-hover)' },
    { name: '--at-checkbox-border', value: 'var(--at-border-strong)' },
    { name: '--at-checkbox-border-checked', value: 'var(--at-brand-solid)' },
    { name: '--at-checkbox-mark', value: 'var(--at-brand-text-on-solid)' },
    { name: '--at-checkbox-radius', value: 'var(--at-radius-control)' },
    { name: '--at-checkbox-duration', value: 'var(--at-duration-fast)' },
    { name: '--at-checkbox-ease', value: 'var(--at-ease-standard)' },
    { name: '--at-checkbox-focus-ring', value: 'var(--at-focus-ring)' },
    { name: '--at-checkbox-ring-width', value: 'var(--at-focus-ring-width)' },
    { name: '--at-checkbox-ring-offset', value: 'var(--at-focus-ring-offset)' },
    { name: '--at-checkbox-disabled-bg', value: 'var(--at-surface-sunken)' },
    { name: '--at-checkbox-disabled-border', value: 'var(--at-border-subtle)' },
    { name: '--at-checkbox-disabled-mark', value: 'var(--at-text-subtle)' },
  ],
  variants: {
    default: { description: 'State carries the meaning; no emphasis levels.', tokens: {} },
  },
  styles: [
    {
      selector: '.at-checkbox',
      note: 'The box is small, so the hit area is grown to the target floor.',
      declarations: {
        display: 'inline-flex',
        'align-items': 'center',
        'justify-content': 'center',
        'box-sizing': 'content-box',
        width: 'var(--at-checkbox-size)',
        height: 'var(--at-checkbox-size)',
        'min-width': 'var(--at-checkbox-min-target)',
        'min-height': 'var(--at-checkbox-min-target)',
        border: '1px solid var(--at-checkbox-border)',
        'border-radius': 'var(--at-checkbox-radius)',
        background: 'var(--at-checkbox-bg)',
        color: 'var(--at-checkbox-mark)',
        cursor: 'pointer',
        transition:
          'background var(--at-checkbox-duration) var(--at-checkbox-ease), ' +
          'border-color var(--at-checkbox-duration) var(--at-checkbox-ease)',
      },
    },
    {
      selector: '.at-checkbox:hover:not([disabled])',
      declarations: { background: 'var(--at-checkbox-bg-hover)' },
    },
    {
      selector: '.at-checkbox[data-checked], .at-checkbox[data-indeterminate]',
      declarations: {
        background: 'var(--at-checkbox-bg-checked)',
        'border-color': 'var(--at-checkbox-border-checked)',
      },
    },
    {
      selector: '.at-checkbox:focus-visible',
      declarations: {
        outline: 'var(--at-checkbox-ring-width) solid var(--at-checkbox-focus-ring)',
        'outline-offset': 'var(--at-checkbox-ring-offset)',
      },
    },
    {
      selector: '.at-checkbox[disabled]',
      declarations: {
        background: 'var(--at-checkbox-disabled-bg)',
        'border-color': 'var(--at-checkbox-disabled-border)',
        color: 'var(--at-checkbox-disabled-mark)',
        cursor: 'not-allowed',
      },
    },
    {
      selector: '.at-checkbox-indicator',
      note: 'The mark itself. Hidden until checked, then shown outright — no\n   entrance animation, so a failed one cannot leave it invisible.',
      declarations: {
        display: 'grid',
        'place-items': 'center',
        width: 'var(--at-checkbox-size)',
        height: 'var(--at-checkbox-size)',
        color: 'currentColor',
        visibility: 'hidden',
      },
    },
    {
      selector:
        '.at-checkbox[data-checked] .at-checkbox-indicator, ' +
        '.at-checkbox[data-indeterminate] .at-checkbox-indicator',
      declarations: { visibility: 'visible' },
    },
  ],
}
