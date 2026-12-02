/**
 * M0 probe B — the React adapter.
 *   1. createParts over the BESPOKE primitive (Atelier's generation path)
 *   2. the SHIPPED combobox parts (the compose-what-exists path)
 */
import { useState } from 'react'
import { createParts } from '@ui-sdk/react/primitive'
import {
  Combobox, ComboboxInput, ComboboxContent, ComboboxList,
  ComboboxEmpty, ComboboxClear,
} from '@ui-sdk/react/combobox'
import { tonePicker, type ToneOption } from './bespoke.js'

// 1 — bespoke primitive through the generic adapter
const { Root: TonePicker, Item: ToneItem } = createParts(tonePicker, {
  root: 'div',
  item: 'button',
})

const TONES: ToneOption[] = [
  { value: 'quiet', label: 'Quiet' },
  { value: 'grounded', label: 'Grounded' },
  { value: 'expressive', label: 'Expressive' },
  { value: 'loud', label: 'Loud', disabled: true },
]

const FRAMEWORKS = [
  { value: 'next', label: 'Next.js' },
  { value: 'remix', label: 'Remix' },
  { value: 'sveltekit', label: 'SvelteKit' },
  { value: 'nuxt', label: 'Nuxt' },
  { value: 'solid-start', label: 'SolidStart' },
]

export function App() {
  const [tone, setTone] = useState('grounded')
  const [picked, setPicked] = useState<string | null>(null)

  return (
    <main>
      <h1>Atelier M0 substrate probe</h1>

      <section>
        <h2>A · bespoke primitive <small>definePrimitive + createRovingFocus</small></h2>
        <TonePicker
          options={TONES}
          value={tone}
          onValueChange={(v) => setTone(v)}
          aria-label="Tone"
          className="tone-picker"
        >
          {TONES.map((t) => (
            <ToneItem key={t.value} value={t.value} className="tone-item">
              {t.label}
            </ToneItem>
          ))}
        </TonePicker>
        <p data-testid="tone-value">tone = {tone}</p>
      </section>

      <section>
        <h2>B · shipped primitive <small>@ui-sdk/react/combobox</small></h2>
        <div className="combobox">
          <Combobox
            items={FRAMEWORKS}
            onValueChange={(v) => setPicked(String(v))}
          >
            <ComboboxInput placeholder="Framework" className="combobox-input" />
            <ComboboxClear className="combobox-clear">×</ComboboxClear>
            <ComboboxContent className="combobox-content">
              <ComboboxList />
              <ComboboxEmpty>No matches</ComboboxEmpty>
            </ComboboxContent>
          </Combobox>
        </div>
        <p data-testid="combobox-value">picked = {picked ?? '—'}</p>
      </section>
    </main>
  )
}
