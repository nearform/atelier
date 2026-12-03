import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium, type Browser } from 'playwright'
import { charterFromBrief } from '@atelier/charter'
import { runComponentPass } from '@atelier/pipeline'
import {
  compareDecoration, compareSignatures, probeGenerated, type GeneratedFramework,
} from '../src/index.js'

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

type Case = {
  brief: string
  name: string
  markup: Record<GeneratedFramework, string>
  /** Angular needs every directive its template uses in `imports`. */
  angularImports: string
}

const CASES: Case[] = [
  {
    brief: 'Button: primary, secondary',
    name: 'button',
    markup: {
      react: '<C.Button variant="primary">Press me</C.Button>',
      vue: "h(C.Button, { variant: 'primary' }, () => 'Press me')",
      solid: "createComponent(C.Button, { variant: 'primary', children: 'Press me' })",
      svelte: '<C.Button variant="primary">Press me</C.Button>',
      // Ours and the primitive's, side by side on the host.
      angular: '<button uiButton atButton variant="primary">Press me</button>',
    },
    angularImports: 'C.Button, U.Button',
  },
  {
    // The one with decorative markup: a checkmark that is `aria-hidden`, so
    // the accessibility comparison cannot see it at all.
    brief: 'Checkbox',
    name: 'checkbox',
    markup: {
      react: '<C.Checkbox aria-label="Accept" defaultChecked />',
      vue: "h(C.Checkbox, { 'aria-label': 'Accept', defaultChecked: true })",
      solid: "createComponent(C.Checkbox, { 'aria-label': 'Accept', defaultChecked: true })",
      svelte: '<C.Checkbox aria-label="Accept" defaultChecked />',
      angular:
        '<button uiCheckbox atCheckbox aria-label="Accept" [defaultChecked]="true"></button>',
    },
    angularImports: 'C.Checkbox, U.Checkbox',
  },
  {
    // The compound case: parts the consumer arranges, with required props.
    brief: 'Tabs',
    name: 'tabs',
    markup: {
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
      solid:
        "createComponent(C.Tabs, { defaultValue: 'a', get children() { return [" +
        "createComponent(C.TabsList, { get children() { return [" +
        "createComponent(C.TabsTab, { value: 'a', children: 'Overview' })," +
        "createComponent(C.TabsTab, { value: 'b', children: 'Activity' })] } })," +
        "createComponent(C.TabsPanel, { value: 'a', children: 'A panel' })," +
        "createComponent(C.TabsPanel, { value: 'b', children: 'B panel' })] } })",
      svelte:
        '<C.Tabs defaultValue="a">' +
        '<C.TabsList><C.TabsTab value="a">Overview</C.TabsTab>' +
        '<C.TabsTab value="b">Activity</C.TabsTab></C.TabsList>' +
        '<C.TabsPanel value="a">A panel</C.TabsPanel>' +
        '<C.TabsPanel value="b">B panel</C.TabsPanel></C.Tabs>',
      angular:
        '<div uiTabs atTabs value="a">' +
        '<div uiTabsList atTabsList>' +
        '<button uiTabsTab atTabsTab value="a">Overview</button>' +
        '<button uiTabsTab atTabsTab value="b">Activity</button>' +
        '</div>' +
        '<div uiTabsPanel atTabsPanel value="a">A panel</div>' +
        '<div uiTabsPanel atTabsPanel value="b">B panel</div>' +
        '</div>',
    },
    angularImports:
      'C.Tabs, C.TabsList, C.TabsTab, C.TabsPanel, ' +
      'U.Tabs, U.TabsList, U.TabsTab, U.TabsPanel',
  },
]

const OTHERS: GeneratedFramework[] = ['vue', 'solid', 'svelte', 'angular']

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

describe.each(CASES)('$name', ({ name, markup, angularImports }) => {
  test('the React file we emit renders, and is the reference', async () => {
    const result = await probeGenerated({
      componentDir: join(systemDir, 'src', name),
      componentName: name,
      framework: 'react',
      markup: markup.react,
      angularImports,
      browser,
    })
    expect(result.ok, result.error).toBe(true)
    expect(result.signature.length).toBeGreaterThan(0)
  }, 300_000)

  test.each(OTHERS)('the %s file we emit renders the same component', async (framework) => {
    const componentDir = join(systemDir, 'src', name)
    const reference = await probeGenerated({
      componentDir, componentName: name, framework: 'react', markup: markup.react,
      angularImports, browser,
    })
    const actual = await probeGenerated({
      componentDir, componentName: name, framework, markup: markup[framework],
      angularImports, browser,
    })

    expect(actual.ok, actual.error).toBe(true)

    const differences = compareSignatures(reference.signature, actual.signature)
    expect(
      differences
        .map((d) => `${d.where} ${d.field}: react "${d.reference}" vs "${d.actual}"`)
        .join('\n'),
    ).toBe('')
  }, 300_000)

  test.each(OTHERS)('%s renders decorative markup the same way too', async (framework) => {
    // The accessibility tree is the wrong instrument here. A checkmark is
    // `aria-hidden`, so it is correctly absent from that comparison — and an
    // adapter can render it with mangled attribute names without anything
    // noticing. This compares the attribute *names* per tag.
    //
    // It is not hypothetical: the first Vue emitter put a JSX string through
    // `innerHTML`, and the checkbox's tick rendered with `strokewidth="{2}"`
    // instead of `stroke-width="2"` — the wrong weight, in silence.
    const componentDir = join(systemDir, 'src', name)
    const reference = await probeGenerated({
      componentDir, componentName: name, framework: 'react', markup: markup.react,
      angularImports, browser,
    })
    const actual = await probeGenerated({
      componentDir, componentName: name, framework, markup: markup[framework],
      angularImports, browser,
    })

    expect(actual.ok, actual.error).toBe(true)

    const differences = compareDecoration(reference.signature, actual.signature)
    expect(
      differences
        .map(
          (d) =>
            `<${d.tag}> react only: [${d.onlyInReference.join(', ')}] ` +
            `${framework} only: [${d.onlyInActual.join(', ')}]`,
        )
        .join('\n'),
    ).toBe('')
  }, 300_000)
})
