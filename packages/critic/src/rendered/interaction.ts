/**
 * The interaction check.
 *
 * `aria-conformance` asks whether the markup carries the attributes a pattern
 * requires. This asks whether the component DOES what the pattern requires —
 * traps focus, dismisses on Escape, gives a tablist one tab stop. Those are
 * the parts a keyboard or screen-reader user actually meets, and they are
 * invisible to every other check in the suite.
 *
 * The component opts in by claiming an ARIA pattern. Claiming one it does not
 * honour is the thing this exists to catch.
 */
import { build } from 'esbuild'
import { chromium } from 'playwright'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import type { Finding } from '../finding.js'
import { contractFor } from './patterns/index.js'
import { byClass } from './patterns/contract.js'

const require_ = createRequire(import.meta.url)

export type InteractionCheckOptions = {
  componentDir: string
  componentName: string
  /** The plan's claimed ARIA pattern. No contract for it means nothing to run. */
  ariaPattern: string
  tokensCss: string
  schemes?: Array<'light' | 'dark'>
}

export type InteractionOutcome = {
  findings: Finding[]
  /** Null when no contract is registered for the claimed pattern. */
  contract: string | null
}

async function bundleScenario(
  opts: InteractionCheckOptions,
): Promise<{ js: string; css: string } | null> {
  const entry = `
    import { createElement } from 'react'
    import { createRoot } from 'react-dom/client'
    import * as mod from ${JSON.stringify(
      resolve(opts.componentDir, `${opts.componentName}.stories.js`),
    )}
    window.__mountError = null
    if (typeof mod.interaction === 'function') {
      try {
        // createElement, NOT mod.interaction(): the scenario is a component,
        // and calling it directly makes any hook inside it an invalid hook
        // call. That failure is silent from the outside — the page simply
        // stays empty — which is how a contract can pass by never running.
        createRoot(document.getElementById('mount')).render(
          createElement(mod.interaction),
        )
        window.__mounted = true
      } catch (error) {
        window.__mounted = false
        window.__mountError = String(error && error.message ? error.message : error)
      }
    } else {
      window.__mounted = false
      window.__mountError = '__NO_SCENARIO__'
    }
  `
  const result = await build({
    stdin: {
      contents: entry,
      resolveDir: opts.componentDir,
      loader: 'tsx',
      sourcefile: 'atelier-interaction.tsx',
    },
    bundle: true,
    format: 'iife',
    jsx: 'automatic',
    write: false,
    outdir: 'atelier-out',
    platform: 'browser',
    nodePaths: [resolve(require_.resolve('react/package.json'), '../..')],
    define: { 'process.env.NODE_ENV': '"production"' },
    logLevel: 'silent',
  })
  const files = result.outputFiles ?? []
  return {
    js: files.find((f) => f.path.endsWith('.js'))?.text ?? '',
    css: files.find((f) => f.path.endsWith('.css'))?.text ?? '',
  }
}

export async function checkInteractions(
  opts: InteractionCheckOptions,
): Promise<InteractionOutcome> {
  const contract = contractFor(opts.ariaPattern)
  if (!contract) return { findings: [], contract: null }

  let bundle: { js: string; css: string } | null
  try {
    bundle = await bundleScenario(opts)
  } catch (error) {
    return {
      contract: contract.pattern,
      findings: [
        {
          rule: 'interaction',
          severity: 0,
          message: `The interaction scenario does not bundle: ${(error as Error).message.split('\n')[0]}`,
          fix: 'Fix the emitter so the generated scenario builds.',
        },
      ],
    }
  }
  if (!bundle) return { findings: [], contract: contract.pattern }

  const findings: Finding[] = []
  const schemes = opts.schemes ?? ['light']
  const browser = await chromium.launch()
  try {
    for (const scheme of schemes) {
      const page = await browser.newPage({ colorScheme: scheme })
      await page.route('**/*', (route) =>
        route.request().url().startsWith('data:') ? route.continue() : route.abort(),
      )
      await page.setContent(
        `<!doctype html><html lang="en" data-scheme="${scheme}"><head>` +
          `<meta charset="utf-8"><title>atelier interaction</title>` +
          `<style>${opts.tokensCss}</style>` +
          `<style>body{margin:0;padding:24px;background:var(--at-surface);` +
          `color:var(--at-text);font-family:var(--at-font-body)}</style>` +
          `</head><body><div id="mount"></div></body></html>`,
      )
      if (bundle.css) await page.addStyleTag({ content: bundle.css })
      await page.addScriptTag({ content: bundle.js })

      // Transitions are left ON here, deliberately: this check is about what
      // happens over time, and an open/close animation is part of it. The
      // contracts wait rather than sampling a frame.
      // React logs a render error asynchronously, so give it a tick before
      // deciding whether anything is on the page.
      await page.waitForTimeout(50)
      const mount = await page.evaluate(() => {
        const w = window as never as { __mounted?: boolean; __mountError?: string | null }
        return {
          ok: w.__mounted === true && document.getElementById('mount')!.childElementCount > 0,
          error: w.__mountError ?? null,
        }
      })
      if (!mount.ok) {
        // Never skip quietly. A scenario that does not render is a scenario
        // whose contract never ran, and silence there reads exactly like a
        // pass. A MISSING scenario is a different problem from a broken one,
        // so say which.
        const missing = mount.error === '__NO_SCENARIO__'
        findings.push({
          rule: 'interaction',
          severity: 0,
          message: missing
            ? `Claims the "${opts.ariaPattern}" pattern, which has a behavioural ` +
              `contract, but provides no interaction scenario · ${scheme}`
            : `The interaction scenario rendered nothing · ${scheme}` +
              `${mount.error ? `: ${mount.error}` : ''}`,
          fix: missing
            ? 'Add an `interactionTemplate` to the catalogue entry — the real arrangement, not the specimen.'
            : 'Fix the scenario so it mounts; until it does, the contract is unchecked.',
        })
        await page.close()
        continue
      }

      findings.push(
        ...(await contract.run({ ...byClass(`at-${opts.componentName}`), page, scheme })),
      )
      await page.close()
    }
  } finally {
    await browser.close()
  }

  return { findings, contract: contract.pattern }
}
