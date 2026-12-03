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
  /** The real arrangement, for the interaction check. See `ComponentPlan`. */
  interactionTemplate?: string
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
    // Enabled, with a label: the contract presses Space and Enter on it and
    // watches for the click the platform is supposed to synthesise.
    interactionTemplate: '<Button variant="primary">Save changes</Button>',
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
    // Starts off, so a Space that toggles it has somewhere to go and the
    // round trip back to off is a real second assertion.
    interactionTemplate: '<Switch aria-label="Notifications" />',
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
          'stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
          '<path d="M3.5 8.5 6.5 11.5 12.5 4.5" /></svg>',
      },
    ],
    storyTemplate: '<Checkbox variant="__VARIANT__"__PROPS__ aria-label="Accept terms" />',
    interactionTemplate: '<Checkbox aria-label="Accept terms" />',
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
    // Empty on purpose: the contract types into it and compares, and a field
    // that already has a value can hide input being dropped.
    interactionTemplate: '<Input aria-label="Email" placeholder="you@example.com" />',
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
    interactionTemplate: `<Tabs defaultValue="overview">
      <TabsList aria-label="Sections">
        <TabsTab value="overview">Overview</TabsTab>
        <TabsTab value="activity">Activity</TabsTab>
        <TabsTab value="archive" disabled>Archive</TabsTab>
        <TabsTab value="settings">Settings</TabsTab>
      </TabsList>
      <TabsPanel value="overview">Overview panel</TabsPanel>
      <TabsPanel value="activity">Activity panel</TabsPanel>
      <TabsPanel value="archive">Archive panel</TabsPanel>
      <TabsPanel value="settings">Settings panel</TabsPanel>
    </Tabs>`,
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

  {
    name: 'radio',
    displayName: 'RadioGroup',
    reactExport: 'RadioGroup',
    ariaPattern: 'radiogroup / radio',
    keywords: ['radio', 'radiogroup'],
    // The consumer supplies the options; the indicator inside each Radio is
    // fixed, which is what `nestedIn` is for.
    composition: 'compound',
    parts: [
      { source: 'RadioGroup', as: 'RadioGroup', className: 'at-radio-group', carriesVariant: true },
      { source: 'Radio', as: 'Radio', className: 'at-radio' },
      {
        source: 'RadioIndicator',
        as: 'RadioIndicator',
        className: 'at-radio-indicator',
        nested: true,
        nestedIn: 'Radio',
        before: true,
      },
    ],
    storyTemplate: `<RadioGroup variant="__VARIANT__"__PROPS__ aria-label="Plan">
      <Radio value="free">Free</Radio>
      <Radio value="pro">Pro</Radio>
      <Radio value="team" disabled>Team</Radio>
    </RadioGroup>`,
    checkSelector: '.at-radio',
    interactionTemplate: `<RadioGroup defaultValue="free" aria-label="Plan">
      <Radio value="free">Free</Radio>
      <Radio value="pro">Pro</Radio>
      <Radio value="team">Team</Radio>
    </RadioGroup>`,
    states: [
      { name: 'default', props: { defaultValue: 'free' } },
      { name: 'hover', props: { defaultValue: 'free' }, pseudo: 'hover' },
      { name: 'focus-visible', props: { defaultValue: 'free' }, pseudo: 'focus-visible' },
      { name: 'second-selected', props: { defaultValue: 'pro' } },
      { name: 'group-disabled', props: { defaultValue: 'free', disabled: true } },
    ],
  },

  {
    name: 'slider',
    displayName: 'Slider',
    reactExport: 'Slider',
    ariaPattern: 'slider',
    keywords: ['slider', 'range'],
    // Four levels with exactly one correct arrangement.
    composition: 'composed',
    parts: [
      { source: 'Slider', as: 'Slider', className: 'at-slider', carriesVariant: true },
      {
        source: 'SliderControl', as: 'SliderControl', className: 'at-slider-control',
        nested: true,
      },
      {
        source: 'SliderTrack', as: 'SliderTrack', className: 'at-slider-track',
        nested: true, nestedIn: 'SliderControl',
      },
      {
        source: 'SliderIndicator', as: 'SliderIndicator', className: 'at-slider-indicator',
        nested: true, nestedIn: 'SliderTrack',
      },
      {
        source: 'SliderThumb', as: 'SliderThumb', className: 'at-slider-thumb',
        nested: true, nestedIn: 'SliderControl',
        // The hidden <input role="slider"> lives in here and is what needs
        // the accessible name.
        forwardProps: ['aria-label', 'aria-labelledby'],
      },
    ],
    storyTemplate: '<Slider variant="__VARIANT__"__PROPS__ aria-label="Volume" />',
    checkSelector: '.at-slider-thumb',
    // Mid-range on purpose: starting at an end hides a stepping bug in one
    // direction, because the clamp produces the same value as doing nothing.
    interactionTemplate:
      '<Slider defaultValue={40} min={0} max={100} step={1} aria-label="Volume" />',
    states: [
      { name: 'default', props: { defaultValue: 40 } },
      { name: 'min', props: { defaultValue: 0 } },
      { name: 'max', props: { defaultValue: 100 } },
      { name: 'focus-visible', props: { defaultValue: 40 }, pseudo: 'focus-visible' },
      { name: 'hover', props: { defaultValue: 40 }, pseudo: 'hover' },
      { name: 'disabled', props: { defaultValue: 40, disabled: true } },
    ],
  },

  {
    name: 'dialog',
    displayName: 'Dialog',
    reactExport: 'Dialog',
    ariaPattern: 'dialog (modal)',
    keywords: ['dialog', 'modal'],
    composition: 'compound',
    parts: [
      // Renders no element of its own — styling it would be a no-op.
      { source: 'Dialog', as: 'Dialog', className: '', logical: true },
      { source: 'DialogTrigger', as: 'DialogTrigger', className: 'at-dialog-trigger' },
      { source: 'DialogBackdrop', as: 'DialogBackdrop', className: 'at-dialog-backdrop' },
      {
        source: 'DialogContent', as: 'DialogContent', className: 'at-dialog-content',
        carriesVariant: true,
      },
      { source: 'DialogTitle', as: 'DialogTitle', className: 'at-dialog-title' },
      {
        source: 'DialogDescription', as: 'DialogDescription',
        className: 'at-dialog-description',
      },
      { source: 'DialogClose', as: 'DialogClose', className: 'at-dialog-close' },
    ],
    // `inline` keeps the content in place instead of portalling it to <body>.
    // UI SDK does not position the content or mark it as inline — placement is
    // ours — so the specimen says `data-inline` itself and the recipe takes
    // it out of the fixed, viewport-centred layout a real modal needs.
    // A story is a specimen: one that takes over the whole page cannot be
    // shown beside others, and a modal measured on top of every other story
    // measures the wrong thing.
    //
    // The backdrop is left out of the specimen for the same reason: it is
    // `position: fixed; inset: 0`, so in a page of specimens it dims every
    // other component rather than this one.
    //
    // The cost is real and worth stating plainly: the portal, the backdrop,
    // the focus trap and the dismissal behaviour are NOT covered by the
    // rendered checks. They need an interaction check that opens the dialog
    // from its trigger and measures the result on its own page — the first
    // thing to add after the human-in-the-loop step. `DialogBackdrop` is still
    // exported and styled; it is simply not exercised.
    storyTemplate: `<Dialog__PROPS__>
      <DialogTrigger>Open</DialogTrigger>
      <DialogContent inline data-inline variant="__VARIANT__">
        <DialogTitle>Delete workspace</DialogTitle>
        <DialogDescription>
          This removes every project in it. It cannot be undone.
        </DialogDescription>
        <DialogClose>Cancel</DialogClose>
      </DialogContent>
    </Dialog>`,
    checkSelector: '.at-dialog-content',
    // Closed, portalled, with the backdrop: everything the specimen leaves out.
    interactionTemplate: `<Dialog>
      <DialogTrigger>Open</DialogTrigger>
      <DialogBackdrop />
      <DialogContent>
        <DialogTitle>Delete workspace</DialogTitle>
        <DialogDescription>This cannot be undone.</DialogDescription>
        <DialogClose>Cancel</DialogClose>
      </DialogContent>
    </Dialog>`,
    states: [
      // Every story opens it: a dialog measured closed is a dialog not measured.
      { name: 'open', props: { defaultOpen: true } },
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