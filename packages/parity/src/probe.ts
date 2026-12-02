/**
 * Render one fixture in one adapter, and find out what came out.
 *
 * The probe is the point of M5. [ADR-0014](../../docs/adr/0014-multi-framework-export-confirmed.md)
 * said these adapters exist and that the portability model works, and that
 * each probe "should be expected to find something" — because the one bug M0
 * found was framework-specific prop timing, which is exactly where adapters
 * differ and exactly what a React-only test suite cannot see.
 */
import { build, type BuildOptions, type Plugin } from 'esbuild'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createRequire } from 'node:module'
import { chromium, type Browser, type Page } from 'playwright'
import { bySlot, contractFor, type Finding } from '@atelier/critic'
import {
  FIXTURE_PATTERNS, FIXTURE_SELECTORS, SVELTE_SWITCH_COMPONENT, SVELTE_TABS_COMPONENT,
  type Adapter, type FixtureId,
} from './adapters.js'
import { SIGNATURE_SOURCE, type Signature } from './signature.js'

const require_ = createRequire(import.meta.url)

/**
 * Compile `.svelte` components and `.svelte.js` rune modules.
 *
 * Both, and that second one is easy to miss: Svelte 5 lets a plain `.js` file
 * use `$state`, and nothing but the filename says it has to go through the
 * compiler. Omitting it bundles cleanly and then fails in the browser with
 * `$state is not defined`, which looks like a runtime bug and is a build one.
 */
function sveltePlugin(): Plugin {
  return {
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
}

const HARNESS = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>parity</title></head>
<body><div id="mount"></div></body></html>`

export type ProbeResult = {
  adapter: string
  fixture: FixtureId
  /** False when it did not build or did not render anything. */
  ok: boolean
  /** Why not. A probe reports; it does not throw. */
  error?: string
  signature: Signature
  html: string
  /** Findings from the ARIA pattern's own behavioural contract. */
  contract: { name: string | null; findings: Finding[] }
}

/** Where this package's own node_modules live, for esbuild resolution. */
const modulesDir = (): string =>
  resolve(require_.resolve('@atelier/parity/package.json'), '..', 'node_modules')

async function bundle(adapter: Adapter, fixture: FixtureId): Promise<string> {
  const source = adapter.source(fixture)
  const shared: BuildOptions = {
    bundle: true,
    format: 'iife',
    write: false,
    outdir: 'parity-out',
    platform: 'browser',
    define: { 'process.env.NODE_ENV': '"production"' },
    nodePaths: [modulesDir()],
    logLevel: 'silent',
    ...adapter.build,
  }

  if (!adapter.entryViaFile) {
    const result = await build({
      ...shared,
      stdin: {
        contents: source,
        resolveDir: resolve(modulesDir(), '..'),
        loader: adapter.stdinLoader ?? 'js',
        sourcefile: `${adapter.id}-harness.${adapter.stdinLoader ?? 'js'}`,
      },
      plugins: [sveltePlugin()],
    })
    return result.outputFiles!.find((file) => file.path.endsWith('.js'))!.text
  }

  // Svelte resolves relative imports from the importer's path, and stdin has
  // no path to resolve from.
  const dir = mkdtempSync(join(tmpdir(), 'atelier-parity-'))
  try {
    writeFileSync(join(dir, 'tabs-harness.svelte'), SVELTE_TABS_COMPONENT, 'utf8')
    writeFileSync(join(dir, 'switch-harness.svelte'), SVELTE_SWITCH_COMPONENT, 'utf8')
    const entry = join(dir, 'main.js')
    writeFileSync(entry, source, 'utf8')

    const result = await build({
      ...shared,
      entryPoints: [entry],
      plugins: [sveltePlugin()],
    })
    return result.outputFiles!.find((file) => file.path.endsWith('.js'))!.text
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

async function mount(page: Page, js: string): Promise<string[]> {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message.split('\n')[0] ?? 'error'))

  await page.setContent(HARNESS)
  await page.addScriptTag({ content: js })
  await page.addScriptTag({ content: SIGNATURE_SOURCE })
  // Let a framework's first effects settle: adapters wire ARIA in mount hooks,
  // and measuring before that is measuring the wrong frame.
  await page.waitForTimeout(250)
  return errors
}

export async function probeAdapter(opts: {
  adapter: Adapter
  fixture: FixtureId
  browser?: Browser
}): Promise<ProbeResult> {
  const { adapter, fixture } = opts
  const empty: ProbeResult = {
    adapter: adapter.id,
    fixture,
    ok: false,
    signature: [],
    html: '',
    contract: { name: null, findings: [] },
  }

  let js: string
  try {
    js = await bundle(adapter, fixture)
  } catch (error) {
    // A framework that cannot be built is a probe result, not a crash. It is
    // the answer to "can we ship an emitter for this adapter".
    return { ...empty, error: `does not build: ${(error as Error).message.split('\n')[1] ?? (error as Error).message}` }
  }

  const browser = opts.browser ?? (await chromium.launch())
  const page = await browser.newPage()
  try {
    const errors = await mount(page, js)
    const html = await page.locator('#mount').innerHTML()

    if (errors.length) return { ...empty, html, error: `threw on mount: ${errors[0]}` }
    if (!html.trim()) return { ...empty, error: 'rendered nothing' }

    const signature = (await page.evaluate(
      (selector) =>
        (window as never as { __atelierSignature: (s: string) => Signature | null })
          .__atelierSignature(selector),
      FIXTURE_SELECTORS[fixture],
    )) as Signature | null

    if (!signature) {
      return {
        ...empty,
        html,
        error: `rendered, but nothing matched ${FIXTURE_SELECTORS[fixture]}`,
      }
    }

    // The same contract the generated React component is held to. Selectors
    // come from `data-slot`, which every adapter emits.
    const pattern = FIXTURE_PATTERNS[fixture]
    const contract = contractFor(pattern)
    const findings = contract
      ? await contract.run({ ...bySlot(pattern), page, scheme: 'light' })
      : []

    return {
      adapter: adapter.id,
      fixture,
      ok: true,
      signature,
      html,
      contract: { name: contract?.pattern ?? null, findings },
    }
  } finally {
    await page.close()
    if (!opts.browser) await browser.close()
  }
}
