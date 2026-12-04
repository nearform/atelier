import type { Recipe } from './types.js'

export const button: Recipe = {
  defaultVariants: ['primary'],
  tokens: [
    { name: '--at-button-bg', value: 'var(--at-brand-solid)' },
    { name: '--at-button-bg-hover', value: 'var(--at-brand-solid-hover)' },
    {
      name: '--at-button-bg-active',
      value: 'var(--at-brand-solid-active)',
      note: 'Pressed. It has to differ from hover, or a press shows nothing.',
    },
    { name: '--at-button-fg', value: 'var(--at-brand-text-on-solid)' },
    { name: '--at-button-border', value: 'transparent' },
    { name: '--at-button-radius', value: 'var(--at-radius-control)' },
    { name: '--at-button-pad-x', value: 'var(--at-pad-control-x)' },
    { name: '--at-button-pad-y', value: 'var(--at-pad-control-y)' },
    { name: '--at-button-gap', value: 'var(--at-gap)' },
    { name: '--at-button-font-size', value: 'var(--at-type-body)' },
    { name: '--at-button-weight', value: 'var(--at-weight-emphasis)' },
    { name: '--at-button-duration', value: 'var(--at-duration-fast)' },
    { name: '--at-button-ease', value: 'var(--at-ease-standard)' },
    {
      name: '--at-button-min-height',
      value: 'var(--at-target-min)',
      note: 'The charter’s minimum target size. Never set below it.',
    },
    { name: '--at-button-focus-ring', value: 'var(--at-focus-ring)' },
    { name: '--at-button-ring-width', value: 'var(--at-focus-ring-width)' },
    { name: '--at-button-ring-offset', value: 'var(--at-focus-ring-offset)' },
    { name: '--at-button-disabled-bg', value: 'var(--at-surface-sunken)' },
    { name: '--at-button-disabled-fg', value: 'var(--at-text-subtle)' },
    { name: '--at-button-disabled-border', value: 'var(--at-border-subtle)' },
  ],
  variants: {
    primary: {
      description: 'The one obvious action. At most one per view.',
      tokens: {
        '--at-button-bg': 'var(--at-brand-solid)',
        '--at-button-bg-hover': 'var(--at-brand-solid-hover)',
        '--at-button-bg-active': 'var(--at-brand-solid-active)',
        '--at-button-fg': 'var(--at-brand-text-on-solid)',
        '--at-button-border': 'transparent',
      },
    },
    secondary: {
      description: 'The common action. Carries an edge, not a fill.',
      tokens: {
        '--at-button-bg': 'var(--at-surface)',
        '--at-button-bg-hover': 'var(--at-surface-hover)',
        '--at-button-bg-active': 'var(--at-surface-active)',
        '--at-button-fg': 'var(--at-text)',
        '--at-button-border': 'var(--at-border-strong)',
      },
    },
    ghost: {
      description: 'Low emphasis. No edge until hovered.',
      tokens: {
        '--at-button-bg': 'transparent',
        '--at-button-bg-hover': 'var(--at-brand-surface)',
        '--at-button-bg-active': 'var(--at-brand-surface-hover)',
        '--at-button-fg': 'var(--at-brand-text)',
        '--at-button-border': 'transparent',
      },
    },
    danger: {
      description: 'A destructive action. Rare, and never the default.',
      tokens: {
        '--at-button-bg': 'var(--at-critical-solid)',
        '--at-button-bg-hover': 'var(--at-critical-solid-hover)',
        '--at-button-bg-active': 'var(--at-critical-solid-active)',
        '--at-button-fg': 'var(--at-critical-text-on-solid)',
        '--at-button-border': 'transparent',
      },
    },
  },
  styles: [
    {
      selector: '.at-button',
      note: 'Base. Every value is a tier-3 token.',
      declarations: {
        display: 'inline-flex',
        'align-items': 'center',
        'justify-content': 'center',
        gap: 'var(--at-button-gap)',
        'min-height': 'var(--at-button-min-height)',
        padding: 'var(--at-button-pad-y) var(--at-button-pad-x)',
        border: '1px solid var(--at-button-border)',
        'border-radius': 'var(--at-button-radius)',
        background: 'var(--at-button-bg)',
        color: 'var(--at-button-fg)',
        'font-family': 'var(--at-font-body)',
        'font-size': 'var(--at-button-font-size)',
        'font-weight': 'var(--at-button-weight)',
        'line-height': 'var(--at-leading-control)',
        cursor: 'pointer',
        transition:
          'background var(--at-button-duration) var(--at-button-ease), ' +
          'border-color var(--at-button-duration) var(--at-button-ease)',
      },
    },
    {
      selector: '.at-button:hover:not([disabled]):not([data-pending])',
      declarations: { background: 'var(--at-button-bg-hover)' },
    },
    {
      // After hover, and deliberately: the two selectors have the same
      // specificity, so source order is the only thing that makes a press
      // visible while the pointer is still over the button — which is every
      // press made with a mouse.
      selector: '.at-button:active:not([disabled]):not([data-pending])',
      note: 'Pressed. Distinct from hover, or the press is invisible.',
      declarations: { background: 'var(--at-button-bg-active)' },
    },
    {
      selector: '.at-button:focus-visible',
      note: 'Distinct from hover by construction — a shared style is a P0.',
      declarations: {
        outline: 'var(--at-button-ring-width) solid var(--at-button-focus-ring)',
        'outline-offset': 'var(--at-button-ring-offset)',
      },
    },
    {
      selector: '.at-button[disabled]',
      note: 'A real treatment, not just lower opacity.',
      declarations: {
        background: 'var(--at-button-disabled-bg)',
        color: 'var(--at-button-disabled-fg)',
        'border-color': 'var(--at-button-disabled-border)',
        cursor: 'not-allowed',
      },
    },
    { selector: '.at-button[data-pending]', declarations: { cursor: 'progress' } },
  ],
}
