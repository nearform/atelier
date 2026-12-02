/**
 * What `@ui-sdk/core` already ships.
 *
 * ADR-0013: the first question of every component pass is whether a shipped
 * primitive fits. This is the table that answers it. Entries are verified
 * against the installed package by `test/catalogue.test.ts` — a catalogue that
 * drifts from the library is worse than no catalogue.
 */
export type CatalogueEntry = {
  /** kebab-case key, and the package sub-path: `@ui-sdk/core/<name>`. */
  name: string
  displayName: string
  /** The React adapter's main export. */
  reactExport: string
  /** The WAI-ARIA pattern a correct implementation claims. */
  ariaPattern: string
  /** Words in a brief that point at this component. */
  keywords: string[]
  /** States worth rendering and checking for this archetype. */
  states: Array<{ name: string; props?: Record<string, string | boolean | number>; pseudo?: 'hover' | 'focus-visible' | 'active'; note?: string }>
  /** Whether the component renders its own text child. */
  takesChildren: boolean
}

export const CATALOGUE: readonly CatalogueEntry[] = [
  {
    name: 'button',
    displayName: 'Button',
    reactExport: 'Button',
    ariaPattern: 'button',
    keywords: ['button', 'cta', 'action', 'submit'],
    takesChildren: true,
    states: [
      { name: 'default' },
      { name: 'hover', pseudo: 'hover' },
      { name: 'focus-visible', pseudo: 'focus-visible', note: 'Must differ from hover.' },
      { name: 'active', pseudo: 'active' },
      { name: 'disabled', props: { disabled: true } },
      {
        name: 'pending',
        props: { 'data-pending': 'true' },
        note: 'UI SDK sets aria-busy and data-pending while an async onClick settles.',
      },
    ],
  },
  {
    name: 'switch',
    displayName: 'Switch',
    reactExport: 'Switch',
    ariaPattern: 'switch',
    keywords: ['switch', 'toggle'],
    takesChildren: false,
    states: [
      { name: 'off' },
      { name: 'on', props: { defaultChecked: true } },
      { name: 'focus-visible', pseudo: 'focus-visible' },
      { name: 'disabled', props: { disabled: true } },
    ],
  },
  {
    name: 'checkbox',
    displayName: 'Checkbox',
    reactExport: 'Checkbox',
    ariaPattern: 'checkbox',
    keywords: ['checkbox', 'check', 'tick'],
    takesChildren: false,
    states: [
      { name: 'unchecked' },
      { name: 'checked', props: { defaultChecked: true } },
      { name: 'indeterminate', props: { defaultChecked: 'mixed' } },
      { name: 'focus-visible', pseudo: 'focus-visible' },
      { name: 'disabled', props: { disabled: true } },
    ],
  },
]

export function findInCatalogue(brief: string): CatalogueEntry | undefined {
  const words: string[] = brief.toLowerCase().match(/[a-z]+/g) ?? []
  // Longest keyword match wins, so "icon button" still finds button and a
  // future "button group" entry would beat it.
  let best: { entry: CatalogueEntry; score: number } | undefined
  for (const entry of CATALOGUE) {
    for (const keyword of entry.keywords) {
      if (words.includes(keyword) && (!best || keyword.length > best.score)) {
        best = { entry, score: keyword.length }
      }
    }
  }
  return best?.entry
}
