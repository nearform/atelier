/**
 * What `@ui-sdk/core` already ships.
 *
 * ADR-0013: the first question of every component pass is whether a shipped
 * primitive fits. This is the table that answers it. Every claim here is
 * checked against the installed package by `test/catalogue.test.ts` — a
 * catalogue that has drifted from the library is worse than no catalogue.
 */
import type { ComponentPart, Composition, StateCase } from './plan.js'

export type CatalogueEntry = {
  /** kebab-case key, and the package sub-path: `@ui-sdk/core/<name>`. */
  name: string
  displayName: string
  /** The React adapter's root export. */
  reactExport: string
  /** The WAI-ARIA pattern a correct implementation claims. */
  ariaPattern: string
  keywords: string[]
  composition: Composition
  /** Root first. */
  parts: ComponentPart[]
  states: StateCase[]
  /** JSX per story. `__VARIANT__` and `__PROPS__` are substituted. */
  storyTemplate: string
  /** What the rendered checks measure. Defaults to the root's class. */
  checkSelector?: string
}

export const CATALOGUE: readonly CatalogueEntry[] = [
  {
    name: 'button',
    displayName: 'Button',
    reactExport: 'Button',
    ariaPattern: 'button',
    keywords: ['button', 'cta', 'action', 'submit'],
    composition: 'single',
    parts: [
      { source: 'Button', as: 'Button', className: 'at-button', carriesVariant: true },
    ],
    storyTemplate: '<Button variant="__VARIANT__"__PROPS__>Button</Button>',
    states: [
      { name: 'default' },
      { name: 'hover', pseudo: 'hover' },
      { name: 'focus-visible', pseudo: 'focus-visible', note: 'Must differ from hover.' },
      { name: 'active', pseudo: 'active' },
      { name: 'disabled', props: { disabled: true } },
    ],
  },

  {
    name: 'switch',
    displayName: 'Switch',
    reactExport: 'Switch',
    ariaPattern: 'switch',
    keywords: ['switch', 'toggle'],
    // The thumb has exactly one correct place to be, so the wrapper renders it.
    composition: 'composed',
    parts: [
      { source: 'Switch', as: 'Switch', className: 'at-switch', carriesVariant: true },
      { source: 'SwitchThumb', as: 'SwitchThumb', className: 'at-switch-thumb', nested: true },
    ],
    storyTemplate: '<Switch variant="__VARIANT__"__PROPS__ aria-label="Notifications" />',
    states: [
      { name: 'off' },
      { name: 'on', props: { defaultChecked: true } },
      { name: 'hover', pseudo: 'hover' },
      { name: 'focus-visible', pseudo: 'focus-visible' },
      { name: 'disabled', props: { disabled: true } },
      { name: 'on-disabled', props: { defaultChecked: true, disabled: true } },
    ],
  },

  {
    name: 'checkbox',
    displayName: 'Checkbox',
    reactExport: 'Checkbox',
    ariaPattern: 'checkbox',
    keywords: ['checkbox', 'check', 'tick'],
    composition: 'composed',
    parts: [
      { source: 'Checkbox', as: 'Checkbox', className: 'at-checkbox', carriesVariant: true },
      {
        source: 'CheckboxIndicator',
        as: 'CheckboxIndicator',
        className: 'at-checkbox-indicator',
        nested: true,
        // A checked box with no mark conveys its state by colour alone, which
        // fails for colour-blind users and in greyscale — and is in our own
        // anti-pattern catalogue. The glyph is the state; the fill is emphasis.
        children:
          '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false" ' +
          'width="100%" height="100%" fill="none" stroke="currentColor" ' +
          'strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">' +
          '<path d="M3.5 8.5 6.5 11.5 12.5 4.5" /></svg>',
      },
    ],
    storyTemplate: '<Checkbox variant="__VARIANT__"__PROPS__ aria-label="Accept terms" />',
    states: [
      { name: 'unchecked' },
      { name: 'checked', props: { defaultChecked: true } },
      { name: 'hover', pseudo: 'hover' },
      { name: 'focus-visible', pseudo: 'focus-visible' },
      { name: 'disabled', props: { disabled: true } },
      { name: 'checked-disabled', props: { defaultChecked: true, disabled: true } },
    ],
  },

  {
    name: 'input',
    displayName: 'Input',
    reactExport: 'Input',
    ariaPattern: 'textbox',
    keywords: ['input', 'textbox', 'textfield', 'text'],
    composition: 'single',
    parts: [
      { source: 'Input', as: 'Input', className: 'at-input', carriesVariant: true },
    ],
    storyTemplate:
      '<Input variant="__VARIANT__"__PROPS__ aria-label="Email" placeholder="you@example.com" />',
    states: [
      { name: 'empty' },
      { name: 'filled', props: { defaultValue: 'ada@example.com' } },
      { name: 'hover', pseudo: 'hover' },
      { name: 'focus-visible', pseudo: 'focus-visible' },
      { name: 'invalid', props: { 'aria-invalid': 'true' } },
      { name: 'disabled', props: { disabled: true } },
    ],
  },

  {
    name: 'tabs',
    displayName: 'Tabs',
    reactExport: 'Tabs',
    ariaPattern: 'tabs (tablist / tab / tabpanel)',
    keywords: ['tabs', 'tab', 'tablist'],
    // The consumer decides how many tabs and what goes in each panel. Rendering
    // that for them would take away the only thing they need to control.
    composition: 'compound',
    parts: [
      { source: 'Tabs', as: 'Tabs', className: 'at-tabs', carriesVariant: true },
      { source: 'TabsList', as: 'TabsList', className: 'at-tabs-list' },
      { source: 'TabsTab', as: 'TabsTab', className: 'at-tabs-tab' },
      { source: 'TabsPanel', as: 'TabsPanel', className: 'at-tabs-panel' },
    ],
    storyTemplate: `<Tabs variant="__VARIANT__"__PROPS__>
      <TabsList aria-label="Sections">
        <TabsTab value="overview">Overview</TabsTab>
        <TabsTab value="activity">Activity</TabsTab>
        <TabsTab value="archive" disabled>Archive</TabsTab>
      </TabsList>
      <TabsPanel value="overview">Overview panel</TabsPanel>
      <TabsPanel value="activity">Activity panel</TabsPanel>
      <TabsPanel value="archive">Archive panel</TabsPanel>
    </Tabs>`,
    checkSelector: '.at-tabs-tab',
    states: [
      // Every state sets defaultValue: a prop the template also hard-coded
      // would collide, and a duplicate JSX attribute is a compile error.
      { name: 'default', props: { defaultValue: 'overview' } },
      { name: 'hover', props: { defaultValue: 'overview' }, pseudo: 'hover' },
      {
        name: 'focus-visible',
        props: { defaultValue: 'overview' },
        pseudo: 'focus-visible',
      },
      { name: 'second-selected', props: { defaultValue: 'activity' } },
    ],
  },
]

export function findInCatalogue(brief: string): CatalogueEntry | undefined {
  const words: string[] = brief.toLowerCase().match(/[a-z]+/g) ?? []
  // Longest keyword match wins, so a future "button group" would beat "button".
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
