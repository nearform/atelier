import type { Recipe } from './types.js'

export const tabs: Recipe = {
  defaultVariants: ['underline'],
  tokens: [
    { name: '--at-tabs-gap', value: 'var(--at-gap)' },
    { name: '--at-tabs-list-border', value: 'var(--at-border-subtle)' },
    { name: '--at-tabs-tab-fg', value: 'var(--at-text-muted)' },
    { name: '--at-tabs-tab-fg-selected', value: 'var(--at-text)' },
    { name: '--at-tabs-tab-fg-disabled', value: 'var(--at-text-subtle)' },
    { name: '--at-tabs-tab-bg-hover', value: 'var(--at-surface-hover)' },
    { name: '--at-tabs-accent', value: 'var(--at-brand-solid)' },
    { name: '--at-tabs-pad-x', value: 'var(--at-pad-control-x)' },
    { name: '--at-tabs-pad-y', value: 'var(--at-pad-control-y)' },
    { name: '--at-tabs-min-height', value: 'var(--at-target-min)' },
    { name: '--at-tabs-radius', value: 'var(--at-radius-control)' },
    { name: '--at-tabs-font-size', value: 'var(--at-type-body)' },
    { name: '--at-tabs-weight', value: 'var(--at-weight-emphasis)' },
    { name: '--at-tabs-duration', value: 'var(--at-duration-fast)' },
    { name: '--at-tabs-ease', value: 'var(--at-ease-standard)' },
    { name: '--at-tabs-focus-ring', value: 'var(--at-focus-ring)' },
    { name: '--at-tabs-ring-width', value: 'var(--at-focus-ring-width)' },
    { name: '--at-tabs-ring-offset', value: 'var(--at-focus-ring-offset)' },
    { name: '--at-tabs-panel-pad', value: 'var(--at-pad-card)' },
  ],
  variants: {
    underline: {
      description: 'A rule under the selected tab. Quiet, and the usual choice.',
      tokens: {},
    },
  },
  styles: [
    { selector: '.at-tabs', declarations: { display: 'block' } },
    {
      selector: '.at-tabs-list',
      declarations: {
        display: 'flex',
        gap: 'var(--at-tabs-gap)',
        'border-bottom': '1px solid var(--at-tabs-list-border)',
      },
    },
    {
      selector: '.at-tabs-tab',
      declarations: {
        display: 'inline-flex',
        'align-items': 'center',
        'min-height': 'var(--at-tabs-min-height)',
        padding: 'var(--at-tabs-pad-y) var(--at-tabs-pad-x)',
        border: '0 solid transparent',
        'border-bottom-width': '2px',
        background: 'transparent',
        color: 'var(--at-tabs-tab-fg)',
        'font-family': 'var(--at-font-body)',
        'font-size': 'var(--at-tabs-font-size)',
        'font-weight': 'var(--at-tabs-weight)',
        'line-height': 'var(--at-leading-control)',
        cursor: 'pointer',
        transition:
          'color var(--at-tabs-duration) var(--at-tabs-ease), ' +
          'border-color var(--at-tabs-duration) var(--at-tabs-ease)',
      },
    },
    {
      selector: '.at-tabs-tab:hover:not([disabled])',
      declarations: {
        background: 'var(--at-tabs-tab-bg-hover)',
        color: 'var(--at-tabs-tab-fg-selected)',
      },
    },
    {
      selector: '.at-tabs-tab[data-selected]',
      note: 'Selection is weight and a rule, not colour alone.',
      declarations: {
        color: 'var(--at-tabs-tab-fg-selected)',
        'border-bottom-color': 'var(--at-tabs-accent)',
      },
    },
    {
      selector: '.at-tabs-tab:focus-visible',
      declarations: {
        outline: 'var(--at-tabs-ring-width) solid var(--at-tabs-focus-ring)',
        'outline-offset': 'var(--at-tabs-ring-offset)',
      },
    },
    {
      selector: '.at-tabs-tab[disabled]',
      note: 'Stays focusable, as the tabs pattern asks, but cannot be selected.',
      declarations: {
        color: 'var(--at-tabs-tab-fg-disabled)',
        cursor: 'not-allowed',
      },
    },
    {
      selector: '.at-tabs-panel',
      declarations: {
        padding: 'var(--at-tabs-panel-pad) 0',
        color: 'var(--at-text)',
        'font-size': 'var(--at-type-body)',
        'line-height': 'var(--at-leading-body)',
      },
    },
    {
      selector: '.at-tabs-panel:focus-visible',
      declarations: {
        outline: 'var(--at-tabs-ring-width) solid var(--at-tabs-focus-ring)',
        'outline-offset': 'var(--at-tabs-ring-offset)',
      },
    },
  ],
}
