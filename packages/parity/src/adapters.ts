/**
 * The same primitive, five ways.
 *
 * [ADR-0002](../../docs/adr/0002-ui-sdk-as-component-substrate.md) bets that a
 * UI SDK primitive holds all the behaviour, and that an adapter is a thin
 * rendering layer over it — so multi-framework export is a mechanical step
 * rather than N independent code generations. This file is where that bet is
 * either kept or broken, because the fixtures below are deliberately the
 * *idiomatic* way to write the component in each framework, not a lowest
 * common denominator.
 *
 * Two of them are written without JSX on purpose. Vue uses `h` and Solid uses
 * `createComponent`, because Solid's JSX is a compile-time transform that
 * needs babel, and a parity harness that drags in a second compiler per
 * framework is a harness nobody will run. The components themselves are the
 * adapters' own compiled output either way.
 */
import type { BuildOptions } from 'esbuild'

export type AdapterId = 'react' | 'vue' | 'svelte' | 'solid' | 'web'
export type FixtureId = 'button' | 'switch' | 'tabs'

export type Adapter = {
  id: AdapterId
  label: string
  /** The npm package a generated component would import from. */
  packageName: string
  /** Harness source that mounts the fixture into `#mount`. */
  source(fixture: FixtureId): string
  /** How this framework has to be built. */
  build: Partial<BuildOptions>
  /** The loader for the harness itself. Only React's fixtures use JSX. */
  stdinLoader?: 'js' | 'jsx'
  /**
   * Entry goes through a file rather than stdin.
   *
   * Svelte's plugin resolves imports relative to the importer, and esbuild's
   * stdin has no path to resolve from.
   */
  entryViaFile?: boolean
}

// --- React ----------------------------------------------------------------

const react = (fixture: FixtureId): string =>
  ({
    button: `
      import { createRoot } from 'react-dom/client'
      import { Button } from '@ui-sdk/react/button'
      createRoot(document.getElementById('mount')).render(<Button>Press me</Button>)
    `,
    switch: `
      import { createRoot } from 'react-dom/client'
      import { Switch, SwitchThumb } from '@ui-sdk/react/switch'
      createRoot(document.getElementById('mount')).render(
        <Switch aria-label="Notifications"><SwitchThumb /></Switch>,
      )
    `,
    tabs: `
      import { createRoot } from 'react-dom/client'
      import { Tabs, TabsList, TabsTab, TabsPanel } from '@ui-sdk/react/tabs'
      createRoot(document.getElementById('mount')).render(
        <Tabs defaultValue="a">
          <TabsList>
            <TabsTab value="a">Overview</TabsTab>
            <TabsTab value="b">Activity</TabsTab>
          </TabsList>
          <TabsPanel value="a">A panel</TabsPanel>
          <TabsPanel value="b">B panel</TabsPanel>
        </Tabs>,
      )
    `,
  })[fixture]

// --- Vue ------------------------------------------------------------------

const vue = (fixture: FixtureId): string =>
  ({
    button: `
      import { createApp, h } from 'vue'
      import { Button } from '@ui-sdk/vue/button'
      createApp({ render: () => h(Button, null, () => 'Press me') }).mount('#mount')
    `,
    switch: `
      import { createApp, h } from 'vue'
      import { Switch, SwitchThumb } from '@ui-sdk/vue/switch'
      createApp({
        render: () => h(Switch, { 'aria-label': 'Notifications' }, () => h(SwitchThumb)),
      }).mount('#mount')
    `,
    tabs: `
      import { createApp, h } from 'vue'
      import { Tabs, TabsList, TabsTab, TabsPanel } from '@ui-sdk/vue/tabs'
      createApp({
        render: () => h(Tabs, { defaultValue: 'a' }, () => [
          h(TabsList, null, () => [
            h(TabsTab, { value: 'a' }, () => 'Overview'),
            h(TabsTab, { value: 'b' }, () => 'Activity'),
          ]),
          h(TabsPanel, { value: 'a' }, () => 'A panel'),
          h(TabsPanel, { value: 'b' }, () => 'B panel'),
        ]),
      }).mount('#mount')
    `,
  })[fixture]

// --- Solid ----------------------------------------------------------------

const solid = (fixture: FixtureId): string =>
  ({
    button: `
      import { render } from '@solidjs/web'
      import { createComponent } from 'solid-js'
      import { Button } from '@ui-sdk/solid/button'
      render(
        () => createComponent(Button, { children: 'Press me' }),
        document.getElementById('mount'),
      )
    `,
    switch: `
      import { render } from '@solidjs/web'
      import { createComponent } from 'solid-js'
      import { Switch, SwitchThumb } from '@ui-sdk/solid/switch'
      render(
        () => createComponent(Switch, {
          'aria-label': 'Notifications',
          get children() { return createComponent(SwitchThumb, {}) },
        }),
        document.getElementById('mount'),
      )
    `,
    tabs: `
      import { render } from '@solidjs/web'
      import { createComponent } from 'solid-js'
      import { Tabs, TabsList, TabsTab, TabsPanel } from '@ui-sdk/solid/tabs'
      render(
        () => createComponent(Tabs, {
          defaultValue: 'a',
          get children() {
            return [
              createComponent(TabsList, {
                get children() {
                  return [
                    createComponent(TabsTab, { value: 'a', children: 'Overview' }),
                    createComponent(TabsTab, { value: 'b', children: 'Activity' }),
                  ]
                },
              }),
              createComponent(TabsPanel, { value: 'a', children: 'A panel' }),
              createComponent(TabsPanel, { value: 'b', children: 'B panel' }),
            ]
          },
        }),
        document.getElementById('mount'),
      )
    `,
  })[fixture]

// --- Svelte ---------------------------------------------------------------

const svelte = (fixture: FixtureId): string =>
  ({
    button: `
      import { mount, createRawSnippet } from 'svelte'
      import { Button } from '@ui-sdk/svelte/button'
      mount(Button, {
        target: document.getElementById('mount'),
        props: { children: createRawSnippet(() => ({ render: () => '<span>Press me</span>' })) },
      })
    `,
    switch: `
      import { mount } from 'svelte'
      import Harness from './switch-harness.svelte'
      mount(Harness, { target: document.getElementById('mount') })
    `,
    tabs: `
      import { mount } from 'svelte'
      import Harness from './tabs-harness.svelte'
      mount(Harness, { target: document.getElementById('mount') })
    `,
  })[fixture]

/**
 * Svelte's composed fixtures need real markup, so they need a component.
 *
 * The first version passed a raw snippet as `children` instead, and the probe
 * duly reported that Svelte was "missing the switch thumb" — which was true of
 * the fixture and false of the adapter. A probe that blames a framework for
 * the harness's mistake is worse than no probe, because it is believed.
 */
export const SVELTE_SWITCH_COMPONENT = `
<script>
  import { Switch, SwitchThumb } from '@ui-sdk/svelte/switch'
</script>

<Switch aria-label="Notifications"><SwitchThumb /></Switch>
`.trim()

export const SVELTE_TABS_COMPONENT = `
<script>
  import { Tabs, TabsList, TabsTab, TabsPanel } from '@ui-sdk/svelte/tabs'
</script>

<Tabs defaultValue="a">
  <TabsList>
    <TabsTab value="a">Overview</TabsTab>
    <TabsTab value="b">Activity</TabsTab>
  </TabsList>
  <TabsPanel value="a">A panel</TabsPanel>
  <TabsPanel value="b">B panel</TabsPanel>
</Tabs>
`.trim()

// --- Web components -------------------------------------------------------

const web = (fixture: FixtureId): string =>
  ({
    button: `
      import '@ui-sdk/web/button'
      document.getElementById('mount').innerHTML =
        '<ui-button><button>Press me</button></ui-button>'
    `,
    switch: `
      import '@ui-sdk/web/switch'
      document.getElementById('mount').innerHTML =
        '<ui-switch aria-label="Notifications"><button>' +
        '<ui-switch-thumb></ui-switch-thumb></button></ui-switch>'
    `,
    tabs: `
      import '@ui-sdk/web/tabs'
      document.getElementById('mount').innerHTML = [
        '<ui-tabs value="a">',
        '<ui-tabs-list>',
        '<ui-tabs-tab value="a"><button>Overview</button></ui-tabs-tab>',
        '<ui-tabs-tab value="b"><button>Activity</button></ui-tabs-tab>',
        '</ui-tabs-list>',
        '<ui-tabs-panel value="a">A panel</ui-tabs-panel>',
        '<ui-tabs-panel value="b">B panel</ui-tabs-panel>',
        '</ui-tabs>',
      ].join('')
    `,
  })[fixture]

export const ADAPTERS: Adapter[] = [
  {
    id: 'react',
    label: 'React',
    packageName: '@ui-sdk/react',
    source: react,
    build: { jsx: 'automatic' },
    stdinLoader: 'jsx',
  },
  {
    id: 'vue',
    label: 'Vue',
    packageName: '@ui-sdk/vue',
    source: vue,
    build: {
      define: {
        __VUE_OPTIONS_API__: 'true',
        __VUE_PROD_DEVTOOLS__: 'false',
        __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'false',
      },
    },
  },
  {
    id: 'svelte',
    label: 'Svelte',
    packageName: '@ui-sdk/svelte',
    source: svelte,
    build: { conditions: ['svelte', 'browser', 'import'] },
    entryViaFile: true,
  },
  {
    id: 'solid',
    label: 'Solid',
    packageName: '@ui-sdk/solid',
    source: solid,
    build: { conditions: ['browser', 'import'] },
  },
  {
    id: 'web',
    label: 'Web Components',
    packageName: '@ui-sdk/web',
    source: web,
    build: {},
  },
]

export const adapterById = (id: string): Adapter | undefined =>
  ADAPTERS.find((adapter) => adapter.id === id)

/** The ARIA pattern each fixture claims, so the contracts can be reused. */
export const FIXTURE_PATTERNS: Record<FixtureId, string> = {
  button: 'button',
  switch: 'switch',
  tabs: 'tabs',
}

/** The class prefix a contract looks for. Adapters use data-slot, not classes. */
export const FIXTURE_SELECTORS: Record<FixtureId, string> = {
  button: '[data-slot="button"]',
  switch: '[data-slot="switch"]',
  tabs: '[data-slot="tabs"]',
}
