/**
 * M0 probe C — the SAME bespoke primitive through the web-components adapter.
 * The portability claim under test: one primitive, two frameworks, no change
 * to the primitive itself.
 */
import { createParts, wrappedButton } from '@ui-sdk/web'
import { tonePicker, type ToneOption } from './bespoke.js'

createParts(tonePicker, {
  root: { tag: 'ui-tone-picker', display: 'block', api: ['select'] },
  item: { tag: 'ui-tone-item', display: 'contents', target: wrappedButton },
})

const TONES: ToneOption[] = [
  { value: 'quiet', label: 'Quiet' },
  { value: 'grounded', label: 'Grounded' },
  { value: 'expressive', label: 'Expressive' },
  { value: 'loud', label: 'Loud', disabled: true },
]

// PropKind "value" cannot arrive as an attribute — it is set as a property.
const el = document.querySelector('ui-tone-picker') as HTMLElement & {
  options?: ToneOption[]
}
if (el) el.options = TONES
