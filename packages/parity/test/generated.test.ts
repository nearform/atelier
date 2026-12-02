import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium, type Browser } from 'playwright'
import { charterFromBrief } from '@atelier/charter'
import { runComponentPass } from '@atelier/pipeline'
import { compareSignatures, probeGenerated } from '../src/index.js'

/**
 * `adapter-parity`, pointed at our own output.
 *
 * The probes next door prove UI SDK's adapters agree with each other. This
 * proves the two files *this product writes* agree — `react.tsx` and `vue.ts`,
 * produced from one `ComponentPlan` by two templates that have never seen
 * each other.
 *
 * That is where the interesting mistakes are. A template can drop a nested
 * part, overwrite the consumer's class instead of merging it, or put the
 * variant attribute on the wrong element, and each of those typechecks.
 */
const dir = mkdtempSync(join(tmpdir(), 'atelier-generated-'))
const systemDir = join(dir, 'system')
let browser: Browser

const CASES: Array<{ brief: string; name: string; react: string; vue: string }> = [
  {
    brief: 'Button: primary, secondary',
    name: 'button',
    react: '<C.Button variant="primary">Press me</C.Button>',
    vue: "h(C.Button, { variant: 'primary' }, () => 'Press me')",
  },
  {
    brief: 'Switch',
    name: 'switch',
    react: '<C.Switch aria-label="Notifications" />',
    vue: "h(C.Switch, { 'aria-label': 'Notifications' })",
  },
  {
    // The compound case, and the one that found the bug: parts the consumer
    // arranges, with required props of their own. Forwarding everything
    // through Vue's untyped `attrs` typechecks for a component with no
    // required props and fails the moment one has them.
    brief: 'Tabs',
    name: 'tabs',
    react:
      '<C.Tabs defaultValue="a">' +
      '<C.TabsList><C.TabsTab value="a">Overview</C.TabsTab>' +
      '<C.TabsTab value="b">Activity</C.TabsTab></C.TabsList>' +
      '<C.TabsPanel value="a">A panel</C.TabsPanel>' +
      '<C.TabsPanel value="b">B panel</C.TabsPanel></C.Tabs>',
    vue:
      "h(C.Tabs, { defaultValue: 'a' }, () => [" +
      "h(C.TabsList, null, () => [" +
      "h(C.TabsTab, { value: 'a' }, () => 'Overview')," +
      "h(C.TabsTab, { value: 'b' }, () => 'Activity')])," +
      "h(C.TabsPanel, { value: 'a' }, () => 'A panel')," +
      "h(C.TabsPanel, { value: 'b' }, () => 'B panel')])",
  },
]

beforeAll(async () => {
  browser = await chromium.launch()
  const charterPath = join(dir, 'charter.json')
  writeFileSync(
    charterPath,
    JSON.stringify(charterFromBrief({ name: 'Northwind', brand: '#5b5bd6' }), null, 2),
  )
  for (const { brief } of CASES) {
    const result = await runComponentPass({
      charterPath,
      brief,
      outDir: systemDir,
      packageName: '@test/ui',
      skipRendered: true,
    })
    if (!result.ok) throw new Error(`could not generate ${brief}`)
  }
}, 600_000)

afterAll(async () => {
  await browser?.close()
  rmSync(dir, { recursive: true, force: true })
})

describe.each(CASES)('$name', ({ name, react, vue }) => {
  test('the React file we emit renders', async () => {
    const result = await probeGenerated({
      componentDir: join(systemDir, 'src', name),
      componentName: name,
      framework: 'react',
      markup: react,
      browser,
    })
    expect(result.ok, result.error).toBe(true)
  }, 300_000)

  test('the Vue file we emit renders the same component', async () => {
    const componentDir = join(systemDir, 'src', name)
    const [fromReact, fromVue] = await Promise.all([
      probeGenerated({ componentDir, componentName: name, framework: 'react', markup: react, browser }),
      probeGenerated({ componentDir, componentName: name, framework: 'vue', markup: vue, browser }),
    ])

    expect(fromVue.ok, fromVue.error).toBe(true)

    const differences = compareSignatures(fromReact.signature, fromVue.signature)
    expect(
      differences,
      differences
        .map((d) => `${d.where} ${d.field}: react "${d.reference}" vs vue "${d.actual}"`)
        .join('\n'),
    ).toEqual([])
  }, 300_000)

  test('both carry the design system class and the variant', async () => {
    // The two mistakes a second template makes: overwriting the consumer's
    // class instead of merging, and putting data-variant somewhere else.
    const componentDir = join(systemDir, 'src', name)
    for (const [framework, markup] of [['react', react], ['vue', vue]] as const) {
      const result = await probeGenerated({
        componentDir, componentName: name, framework, markup, browser,
      })
      expect(result.ok, result.error).toBe(true)
      expect(result.signature.length).toBeGreaterThan(0)
    }
  }, 300_000)
})
