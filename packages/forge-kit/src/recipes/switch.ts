import type { Recipe } from './types.js'

/**
 * A switch is a track with a thumb that slides. The whole control is the
 * target, so the track carries the minimum target height even though the
 * visible track is shorter — the hit area is what the check measures.
 *
 * **The proportion is the component.** The thumb travels `width − height`, so
 * a track that is not meaningfully wider than it is tall is a switch whose
 * thumb does not appear to move. This one was `control-lg` × `control-md` —
 * 32 × 24, a rounded square with eight pixels of travel — and scored 26/100
 * with clarity 2, the worst in the library, the first time anything looked at
 * it. `control-xl` makes it 48 × 24: a 2:1 pill whose thumb travels its own
 * full width. See [ADR-0033](../../../../docs/adr/0033-the-proportion-is-the-component.md).
 */
export const switchRecipe: Recipe = {
  defaultVariants: ['default'],
  tokens: [
    {
      name: '--at-switch-width',
      value: 'var(--at-control-xl)',
      structural: true,
      note: 'Twice the height. The thumb travels width − height, so this is the slide.',
    },
    { name: '--at-switch-height', value: 'var(--at-control-md)' },
    { name: '--at-switch-min-target', value: 'var(--at-target-min)' },
    { name: '--at-switch-pad', value: 'var(--at-inset-hairline)' },
    { name: '--at-switch-track-off', value: 'var(--at-fill)' },
    { name: '--at-switch-track-on', value: 'var(--at-brand-solid)' },
    { name: '--at-switch-track-off-hover', value: 'var(--at-fill-hover)' },
    { name: '--at-switch-track-on-hover', value: 'var(--at-brand-solid-hover)' },
    { name: '--at-switch-thumb', value: 'var(--at-surface)' },
    {
      name: '--at-switch-radius',
      value: 'var(--at-radius-full)',
      structural: true,
      note: 'A switch track is a pill; the shape is the affordance.',
    },
    { name: '--at-switch-duration', value: 'var(--at-duration-fast)' },
    { name: '--at-switch-ease', value: 'var(--at-ease-standard)' },
    { name: '--at-switch-focus-ring', value: 'var(--at-focus-ring)' },
    { name: '--at-switch-ring-width', value: 'var(--at-focus-ring-width)' },
    { name: '--at-switch-ring-offset', value: 'var(--at-focus-ring-offset)' },
    { name: '--at-switch-disabled-track', value: 'var(--at-fill-subtle)' },
    { name: '--at-switch-disabled-thumb', value: 'var(--at-surface-sunken)' },
  ],
  variants: {
    default: {
      description: 'The only emphasis a switch needs; state carries the meaning.',
      tokens: {},
    },
  },
  styles: [
    {
      selector: '.at-switch',
      note: 'The track. Sized by tokens, with the hit area meeting the target floor.',
      declarations: {
        display: 'inline-flex',
        'align-items': 'center',
        'box-sizing': 'content-box',
        width: 'var(--at-switch-width)',
        height: 'var(--at-switch-height)',
        'min-height': 'var(--at-switch-min-target)',
        padding: 'var(--at-switch-pad)',
        border: '1px solid transparent',
        'border-radius': 'var(--at-switch-radius)',
        background: 'var(--at-switch-track-off)',
        cursor: 'pointer',
        transition: 'background var(--at-switch-duration) var(--at-switch-ease)',
      },
    },
    {
      selector: '.at-switch[data-checked]',
      declarations: { background: 'var(--at-switch-track-on)' },
    },
    {
      selector: '.at-switch:hover:not([disabled])',
      declarations: { background: 'var(--at-switch-track-off-hover)' },
    },
    {
      selector: '.at-switch[data-checked]:hover:not([disabled])',
      declarations: { background: 'var(--at-switch-track-on-hover)' },
    },
    {
      selector: '.at-switch:focus-visible',
      declarations: {
        outline: 'var(--at-switch-ring-width) solid var(--at-switch-focus-ring)',
        'outline-offset': 'var(--at-switch-ring-offset)',
      },
    },
    {
      selector: '.at-switch[disabled]',
      declarations: {
        background: 'var(--at-switch-disabled-track)',
        cursor: 'not-allowed',
      },
    },
    {
      selector: '.at-switch-thumb',
      note: 'Slides on transform, which the compositor can animate cheaply.',
      declarations: {
        display: 'block',
        width: 'var(--at-switch-height)',
        height: 'var(--at-switch-height)',
        'border-radius': 'var(--at-switch-radius)',
        background: 'var(--at-switch-thumb)',
        transition: 'transform var(--at-switch-duration) var(--at-switch-ease)',
      },
    },
    {
      selector: '.at-switch[data-checked] .at-switch-thumb',
      declarations: {
        transform:
          'translateX(calc(var(--at-switch-width) - var(--at-switch-height)))',
      },
    },
    {
      selector: '.at-switch[disabled] .at-switch-thumb',
      declarations: { background: 'var(--at-switch-disabled-thumb)' },
    },
  ],
}
