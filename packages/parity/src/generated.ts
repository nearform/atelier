/**
 * Parity for the components this product *generates*, not just the primitives
 * it builds on.
 *
 * The probes answer "does UI SDK's own Vue adapter match its React one". This
 * answers the question that follows and matters more here: **does the Vue
 * file we emit match the React file we emit**. They are produced from one
 * `ComponentPlan` by two templates, and a template can be wrong on its own —
 * a missing nested part, a class that is overwritten instead of merged, a
 * variant attribute on the wrong element.
 *
 * This is `adapter-parity` from docs/06, finally pointed at our own output.
 */
import { build } from 'esbuild'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { chromium, type Browser } from 'playwright'
import { bySlot, contractFor, type Finding } from '@atelier/critic'
import { SIGNATURE_SOURCE, type Signature } from './signature.js'

const require_ = createRequire(import.meta.url)
const modulesDir = (): string =>
  resolve(require_.resolve('@atelier/parity/package.json'), '..', 'node_modules')

export type GeneratedProbe = {
  framework: 'react' | 'vue'
  ok: boolean
  error?: string
  signature: Signature
  contract: Finding[]
}

const HARNESS = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"></head>
<body><div id="mount"></div></body></html>`

/**
 * Render one generated component in one framework.
 *
 * `componentDir` is a directory the component pass wrote: it holds
 * `react.tsx`, `vue.ts` and the CSS they import.
 */
export async function probeGenerated(opts: {
  componentDir: string
  componentName: string
  framework: 'react' | 'vue'
  /** JSX for React, an `h(...)` expression for Vue. */
  markup: string
  browser: Browser
}): Promise<GeneratedProbe> {
  const { componentDir, componentName, framework, markup } = opts

  const entry =
    framework === 'react'
      ? `
        import { createRoot } from 'react-dom/client'
        import * as C from ${JSON.stringify(join(componentDir, 'react.js'))}
        createRoot(document.getElementById('mount')).render(${markup})
      `
      : `
        import { createApp, h } from 'vue'
        import * as C from ${JSON.stringify(join(componentDir, 'vue.js'))}
        createApp({ render: () => ${markup} }).mount('#mount')
      `

  const empty: GeneratedProbe = { framework, ok: false, signature: [], contract: [] }

  let js: string
  try {
    const result = await build({
      stdin: {
        contents: entry,
        resolveDir: componentDir,
        loader: framework === 'react' ? 'jsx' : 'js',
        sourcefile: `generated-${framework}.${framework === 'react' ? 'jsx' : 'js'}`,
      },
      bundle: true,
      format: 'iife',
      write: false,
      // The generated adapters import their own stylesheet, which needs
      // somewhere to go even when nothing is written.
      outdir: 'generated-out',
      platform: 'browser',
      jsx: 'automatic',
      nodePaths: [modulesDir()],
      define: {
        'process.env.NODE_ENV': '"production"',
        __VUE_OPTIONS_API__: 'true',
        __VUE_PROD_DEVTOOLS__: 'false',
        __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'false',
      },
      logLevel: 'silent',
    })
    js = result.outputFiles!.find((file) => file.path.endsWith('.js'))!.text
  } catch (error) {
    return { ...empty, error: `does not build: ${(error as Error).message.split('\n')[1] ?? ''}` }
  }

  const page = await opts.browser.newPage()
  try {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message.split('\n')[0] ?? 'error'))

    await page.setContent(HARNESS)
    await page.addScriptTag({ content: js })
    await page.addScriptTag({ content: SIGNATURE_SOURCE })
    await page.waitForTimeout(250)

    if (errors.length) return { ...empty, error: `threw on mount: ${errors[0]}` }

    const signature = (await page.evaluate(
      (selector) =>
        (window as never as { __atelierSignature: (s: string) => Signature | null })
          .__atelierSignature(selector),
      `.at-${componentName}`,
    )) as Signature | null

    if (!signature) return { ...empty, error: `nothing matched .at-${componentName}` }

    const contract = contractFor(componentName)
    const findings = contract
      ? await contract.run({ ...bySlot(componentName), page, scheme: 'light' })
      : []

    return { framework, ok: true, signature, contract: findings }
  } finally {
    await page.close()
  }
}

export { chromium }
