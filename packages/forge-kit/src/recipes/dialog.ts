import type { Recipe } from './types.js'

/**
 * A dialog is for one focused decision. A three-column settings panel in a
 * modal is in the anti-pattern catalogue for a reason — if it needs that much
 * room it wants a page.
 */
export const dialog: Recipe = {
  defaultVariants: ['default'],
  tokens: [
    { name: '--at-dialog-bg', value: 'var(--at-surface-raised)' },
    { name: '--at-dialog-fg', value: 'var(--at-text)' },
    { name: '--at-dialog-border', value: 'var(--at-border-subtle)' },
    { name: '--at-dialog-radius', value: 'var(--at-radius-surface)' },
    { name: '--at-dialog-pad', value: 'var(--at-pad-card)' },
    { name: '--at-dialog-gap', value: 'var(--at-gap-loose)' },
    { name: '--at-dialog-width', value: 'var(--at-width-md)' },
    { name: '--at-dialog-title-size', value: 'var(--at-type-h3)' },
    { name: '--at-dialog-title-weight', value: 'var(--at-weight-heading)' },
    { name: '--at-dialog-body-size', value: 'var(--at-type-body)' },
    { name: '--at-dialog-muted', value: 'var(--at-text-muted)' },
    { name: '--at-dialog-backdrop', value: 'var(--at-scrim)' },
    { name: '--at-dialog-duration', value: 'var(--at-duration-normal)' },
    { name: '--at-dialog-ease', value: 'var(--at-ease-standard)' },
    { name: '--at-dialog-focus-ring', value: 'var(--at-focus-ring)' },
    { name: '--at-dialog-ring-width', value: 'var(--at-focus-ring-width)' },
    { name: '--at-dialog-ring-offset', value: 'var(--at-focus-ring-offset)' },
    { name: '--at-dialog-control-pad-x', value: 'var(--at-pad-control-x)' },
    { name: '--at-dialog-control-pad-y', value: 'var(--at-pad-control-y)' },
    { name: '--at-dialog-control-radius', value: 'var(--at-radius-control)' },
    { name: '--at-dialog-control-border', value: 'var(--at-border-strong)' },
    { name: '--at-dialog-min-target', value: 'var(--at-target-min)' },
  ],
  variants: {
    default: { description: 'One decision, one surface.', tokens: {} },
  },
  styles: [
    {
      selector: '.at-dialog-backdrop',
      note: 'Dimmed, not blurred: glassmorphism here is decoration, not depth.',
      declarations: {
        position: 'fixed',
        inset: '0',
        background: 'var(--at-dialog-backdrop)',
        opacity: '0.45',
      },
    },
    {
      selector: '.at-dialog-content',
      note:
        'Centred when it owns the viewport; `inline` content stays in flow,\n   which is what makes it showable in a specimen beside other components.',
      declarations: {
        position: 'fixed',
        top: '50%',
        left: '50%',
        transform: 'translate(-50%, -50%)',
        display: 'flex',
        'flex-direction': 'column',
        gap: 'var(--at-dialog-gap)',
        width: 'var(--at-dialog-width)',
        'max-width': 'calc(100% - var(--at-gap-section))',
        padding: 'var(--at-dialog-pad)',
        border: '1px solid var(--at-dialog-border)',
        'border-radius': 'var(--at-dialog-radius)',
        background: 'var(--at-dialog-bg)',
        color: 'var(--at-dialog-fg)',
        'font-family': 'var(--at-font-body)',
        'font-size': 'var(--at-dialog-body-size)',
        'line-height': 'var(--at-leading-body)',
      },
    },
    {
      selector: '.at-dialog-content[data-inline]',
      declarations: {
        position: 'static',
        transform: 'none',
        width: '100%',
      },
    },
    {
      selector: '.at-dialog-title',
      declarations: {
        margin: '0',
        'font-size': 'var(--at-dialog-title-size)',
        'font-weight': 'var(--at-dialog-title-weight)',
        'line-height': 'var(--at-leading-heading)',
      },
    },
    {
      selector: '.at-dialog-description',
      declarations: {
        margin: '0',
        color: 'var(--at-dialog-muted)',
        'max-width': 'var(--at-measure)',
      },
    },
    {
      selector: '.at-dialog-trigger, .at-dialog-close',
      declarations: {
        display: 'inline-flex',
        'align-items': 'center',
        'justify-content': 'center',
        'align-self': 'flex-start',
        'min-height': 'var(--at-dialog-min-target)',
        padding: 'var(--at-dialog-control-pad-y) var(--at-dialog-control-pad-x)',
        border: '1px solid var(--at-dialog-control-border)',
        'border-radius': 'var(--at-dialog-control-radius)',
        background: 'var(--at-surface)',
        color: 'var(--at-text)',
        'font-family': 'var(--at-font-body)',
        'font-size': 'var(--at-dialog-body-size)',
        'line-height': 'var(--at-leading-control)',
        cursor: 'pointer',
      },
    },
    {
      selector: '.at-dialog-trigger:hover, .at-dialog-close:hover',
      declarations: { background: 'var(--at-surface-hover)' },
    },
    {
      selector:
        '.at-dialog-trigger:focus-visible, .at-dialog-close:focus-visible, ' +
        '.at-dialog-content:focus-visible',
      declarations: {
        outline: 'var(--at-dialog-ring-width) solid var(--at-dialog-focus-ring)',
        'outline-offset': 'var(--at-dialog-ring-offset)',
      },
    },
  ],
}
