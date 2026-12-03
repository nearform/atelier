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
import { build, type Plugin } from 'esbuild'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { chromium, type Browser } from 'playwright'
import { bySlot, contractFor, type Finding } from '@atelier/critic'
import { SIGNATURE_SOURCE, type Signature } from './signature.js'

const require_ = createRequire(import.meta.url)
const modulesDir = (): string =>
  resolve(require_.resolve('@atelier/parity/package.json'), '..', 'node_modules')

export type GeneratedFramework = 'react' | 'vue' | 'solid' | 'svelte' | 'angular'

export type GeneratedProbe = {
  framework: GeneratedFramework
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
  framework: GeneratedFramework
  /**
   * How to write this component in that framework.
   *
   * JSX for React, an `h(...)` expression for Vue, a `createComponent(...)`
   * expression for Solid, and markup for Svelte and Angular — Svelte because
   * a component is a file, Angular because a template is one.
   */
  markup: string
  /**
   * Angular only: the directives its template uses, as an expression.
   *
   * Both ours and the primitive's, because they sit side by side on the host
   * — `<button uiCheckbox atCheckbox>` — and Angular needs every directive in
   * a standalone component's `imports`.
   */
  angularImports?: string
  browser: Browser
}): Promise<GeneratedProbe> {
  const { componentDir, componentName, framework, markup } = opts

  const sveltePlugin: Plugin = {
    name: 'svelte',
    setup(esbuild) {
      esbuild.onLoad({ filter: /\.svelte$/ }, async (args) => {
        const { compile } = await import('svelte/compiler')
        return {
          contents: compile(readFileSync(args.path, 'utf8'), {
            filename: args.path,
            generate: 'client',
          }).js.code,
          loader: 'js',
        }
      })
      // Svelte 5 rune modules: a plain `.js` using `$state`, marked only by
      // the `.svelte.js` suffix. Miss it and the bundle builds, then fails in
      // the browser with `$state is not defined`.
      esbuild.onLoad({ filter: /\.svelte\.(js|ts)$/ }, async (args) => {
        const { compileModule } = await import('svelte/compiler')
        return {
          contents: compileModule(readFileSync(args.path, 'utf8'), {
            filename: args.path,
            generate: 'client',
          }).js.code,
          loader: 'js',
        }
      })
    },
  }

  const entries: Record<GeneratedFramework, string> = {
    react: `
      import { createRoot } from 'react-dom/client'
      import * as C from ${JSON.stringify(join(componentDir, 'react.js'))}
      createRoot(document.getElementById('mount')).render(${markup})
    `,
    vue: `
      import { createApp, h } from 'vue'
      import * as C from ${JSON.stringify(join(componentDir, 'vue.js'))}
      createApp({ render: () => ${markup} }).mount('#mount')
    `,
    solid: `
      import { render } from '@solidjs/web'
      import { createComponent } from 'solid-js'
      import * as C from ${JSON.stringify(join(componentDir, 'solid.js'))}
      render(() => ${markup}, document.getElementById('mount'))
    `,
    svelte: `
      import { mount } from 'svelte'
      import Harness from './harness.svelte'
      mount(Harness, { target: document.getElementById('mount') })
    `,
    angular: `
      import '@angular/compiler'
      import { Component, provideZonelessChangeDetection } from '@angular/core'
      import { bootstrapApplication } from '@angular/platform-browser'
      import * as C from ${JSON.stringify(join(componentDir, 'angular.js'))}
      import * as U from ${JSON.stringify(`@ui-sdk/angular/${componentName}`)}

      @Component({
        selector: 'app-root',
        standalone: true,
        imports: [${opts.angularImports ?? ''}],
        template: ${JSON.stringify(markup)},
      })
      class App {}

      document.getElementById('mount').innerHTML = '<app-root></app-root>'
      bootstrapApplication(App, { providers: [provideZonelessChangeDetection()] })
    `,
  }
  const entry = entries[framework]

  const empty: GeneratedProbe = { framework, ok: false, signature: [], contract: [] }

  let js: string
  let scratch: string | null = null
  try {
    if (framework === 'svelte') {
      // A Svelte component is a file, so the harness is one too. It imports
      // the generated index by absolute path.
      scratch = mkdtempSync(join(tmpdir(), 'atelier-svelte-'))
      writeFileSync(
        join(scratch, 'harness.svelte'),
        `<script>\n  import * as C from ${JSON.stringify(join(componentDir, 'svelte.js'))}\n</script>\n\n${markup}\n`,
        'utf8',
      )
      writeFileSync(join(scratch, 'main.js'), entry, 'utf8')
    }

    const result = await build({
      ...(framework === 'svelte'
        ? { entryPoints: [join(scratch!, 'main.js')] }
        : {
            stdin: {
              contents: entry,
              resolveDir: componentDir,
              loader:
                framework === 'react'
                  ? ('jsx' as const)
                  : framework === 'angular'
                    ? ('ts' as const)
                    : ('js' as const),
              sourcefile: `generated-${framework}.ts`,
            },
          }),
      plugins: [sveltePlugin],
      conditions:
        framework === 'svelte'
          ? ['svelte', 'browser', 'import']
          : ['browser', 'import'],
      bundle: true,
      format: 'iife',
      write: false,
      // The generated adapters import their own stylesheet, which needs
      // somewhere to go even when nothing is written.
      outdir: 'generated-out',
      platform: 'browser',
      jsx: 'automatic',
      nodePaths: [modulesDir()],
      // Angular's decorators are the legacy TypeScript kind, and its JIT
      // compiler reflects on what they emit.
      tsconfigRaw: {
        compilerOptions: { experimentalDecorators: true, useDefineForClassFields: false },
      },
      define: {
        'process.env.NODE_ENV': '"production"',
        __VUE_OPTIONS_API__: 'true',
        __VUE_PROD_DEVTOOLS__: 'false',
        __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'false',
        ngDevMode: 'false',
        ngJitMode: 'true',
      },
      logLevel: 'silent',
    })
    js = result.outputFiles!.find((file) => file.path.endsWith('.js'))!.text
  } catch (error) {
    return { ...empty, error: `does not build: ${(error as Error).message.split('\n')[1] ?? ''}` }
  } finally {
    if (scratch) rmSync(scratch, { recursive: true, force: true })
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
