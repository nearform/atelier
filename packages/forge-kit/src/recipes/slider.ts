import type { Recipe } from './types.js'

export const slider: Recipe = {
  defaultVariants: ['default'],
  tokens: [
    { name: '--at-slider-height', value: 'var(--at-target-min)' },
    { name: '--at-slider-track-height', value: 'var(--at-inset-hairline)' },
    { name: '--at-slider-thumb-size', value: 'var(--at-control-sm)' },
    { name: '--at-slider-track', value: 'var(--at-fill-subtle)' },
    { name: '--at-slider-indicator', value: 'var(--at-brand-solid)' },
    { name: '--at-slider-thumb-bg', value: 'var(--at-surface)' },
    { name: '--at-slider-thumb-border', value: 'var(--at-brand-solid)' },
    {
      name: '--at-slider-radius',
      value: 'var(--at-radius-full)',
      structural: true,
      note: 'The track and thumb are pills; the shape says “slides”.',
    },
    { name: '--at-slider-duration', value: 'var(--at-duration-fast)' },
    { name: '--at-slider-ease', value: 'var(--at-ease-standard)' },
    { name: '--at-slider-focus-ring', value: 'var(--at-focus-ring)' },
    { name: '--at-slider-ring-width', value: 'var(--at-focus-ring-width)' },
    { name: '--at-slider-ring-offset', value: 'var(--at-focus-ring-offset)' },
    { name: '--at-slider-disabled-track', value: 'var(--at-fill-subtle)' },
    { name: '--at-slider-disabled-indicator', value: 'var(--at-fill)' },
    { name: '--at-slider-disabled-thumb', value: 'var(--at-surface-sunken)' },
    { name: '--at-slider-width', value: 'var(--at-width-sm)' },
  ],
  variants: {
    default: { description: 'A single value along a range.', tokens: {} },
  },
  styles: [
    {
      selector: '.at-slider',
      declarations: {
        display: 'block',
        width: 'var(--at-slider-width)',
        'max-width': '100%',
      },
    },
    {
      selector: '.at-slider-control',
      note: 'The full-height row is the hit area; the visible track is thinner.',
      declarations: {
        position: 'relative',
        display: 'flex',
        'align-items': 'center',
        height: 'var(--at-slider-height)',
      },
    },
    {
      selector: '.at-slider-track',
      declarations: {
        position: 'relative',
        width: '100%',
        height: 'var(--at-slider-track-height)',
        'border-radius': 'var(--at-slider-radius)',
        background: 'var(--at-slider-track)',
      },
    },
    {
      selector: '.at-slider-indicator',
      declarations: {
        position: 'absolute',
        height: '100%',
        'border-radius': 'var(--at-slider-radius)',
        background: 'var(--at-slider-indicator)',
      },
    },
    {
      selector: '.at-slider-thumb',
      declarations: {
        display: 'block',
        width: 'var(--at-slider-thumb-size)',
        height: 'var(--at-slider-thumb-size)',
        'border-radius': 'var(--at-slider-radius)',
        border: '2px solid var(--at-slider-thumb-border)',
        background: 'var(--at-slider-thumb-bg)',
        cursor: 'grab',
        transition: 'border-color var(--at-slider-duration) var(--at-slider-ease)',
      },
    },
    {
      selector: '.at-slider-thumb:has(:focus-visible)',
      note:
        'The focusable element is a visually-hidden <input role="slider">\n   inside the thumb, so the ring has to follow the input, not the thumb.',
      declarations: {
        outline: 'var(--at-slider-ring-width) solid var(--at-slider-focus-ring)',
        'outline-offset': 'var(--at-slider-ring-offset)',
      },
    },
    {
      selector: '.at-slider[data-disabled] .at-slider-track',
      declarations: { background: 'var(--at-slider-disabled-track)' },
    },
    {
      selector: '.at-slider[data-disabled] .at-slider-indicator',
      declarations: { background: 'var(--at-slider-disabled-indicator)' },
    },
    {
      selector: '.at-slider[data-disabled] .at-slider-thumb',
      declarations: {
        background: 'var(--at-slider-disabled-thumb)',
        'border-color': 'var(--at-slider-disabled-indicator)',
        cursor: 'not-allowed',
      },
    },
  ],
}
