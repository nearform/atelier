import type { Recipe } from './types.js'

export const input: Recipe = {
  defaultVariants: ['default'],
  tokens: [
    { name: '--at-input-bg', value: 'var(--at-surface)' },
    { name: '--at-input-fg', value: 'var(--at-text)' },
    { name: '--at-input-placeholder', value: 'var(--at-text-subtle)' },
    { name: '--at-input-border', value: 'var(--at-border)' },
    { name: '--at-input-border-hover', value: 'var(--at-border-strong)' },
    { name: '--at-input-border-invalid', value: 'var(--at-critical-solid)' },
    { name: '--at-input-radius', value: 'var(--at-radius-control)' },
    { name: '--at-input-pad-x', value: 'var(--at-pad-control-x)' },
    { name: '--at-input-pad-y', value: 'var(--at-pad-control-y)' },
    { name: '--at-input-min-height', value: 'var(--at-target-min)' },
    { name: '--at-input-font-size', value: 'var(--at-type-body)' },
    { name: '--at-input-duration', value: 'var(--at-duration-fast)' },
    { name: '--at-input-ease', value: 'var(--at-ease-standard)' },
    { name: '--at-input-focus-ring', value: 'var(--at-focus-ring)' },
    { name: '--at-input-ring-width', value: 'var(--at-focus-ring-width)' },
    { name: '--at-input-ring-offset', value: 'var(--at-focus-ring-offset)' },
    { name: '--at-input-disabled-bg', value: 'var(--at-surface-sunken)' },
    { name: '--at-input-disabled-fg', value: 'var(--at-text-subtle)' },
  ],
  variants: {
    default: { description: 'A text field. Validity is a state, not a variant.', tokens: {} },
  },
  styles: [
    {
      selector: '.at-input',
      declarations: {
        display: 'block',
        width: '100%',
        'min-height': 'var(--at-input-min-height)',
        padding: 'var(--at-input-pad-y) var(--at-input-pad-x)',
        border: '1px solid var(--at-input-border)',
        'border-radius': 'var(--at-input-radius)',
        background: 'var(--at-input-bg)',
        color: 'var(--at-input-fg)',
        'font-family': 'var(--at-font-body)',
        'font-size': 'var(--at-input-font-size)',
        'line-height': 'var(--at-leading-control)',
        transition: 'border-color var(--at-input-duration) var(--at-input-ease)',
      },
    },
    {
      selector: '.at-input::placeholder',
      note: 'Placeholder is a hint, never a label — it disappears when typing starts.',
      declarations: { color: 'var(--at-input-placeholder)' },
    },
    {
      selector: '.at-input:hover:not([disabled])',
      declarations: { 'border-color': 'var(--at-input-border-hover)' },
    },
    {
      selector: '.at-input:focus-visible',
      declarations: {
        outline: 'var(--at-input-ring-width) solid var(--at-input-focus-ring)',
        'outline-offset': 'var(--at-input-ring-offset)',
        'border-color': 'var(--at-input-focus-ring)',
      },
    },
    {
      selector: '.at-input[aria-invalid="true"]',
      note: 'Paired with an error message; colour alone never carries meaning.',
      declarations: { 'border-color': 'var(--at-input-border-invalid)' },
    },
    {
      selector: '.at-input[disabled]',
      declarations: {
        background: 'var(--at-input-disabled-bg)',
        color: 'var(--at-input-disabled-fg)',
        cursor: 'not-allowed',
      },
    },
  ],
}
