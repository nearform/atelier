/**
 * The rendered checks: build the component, put it in a real browser, and
 * measure it.
 *
 * Everything here is deterministic — no model is involved. Contrast is
 * arithmetic, target size is a measurement, ARIA conformance is axe. Those
 * questions have correct answers, and a language model would be slower,
 * costlier and occasionally wrong about them.
 */
import { build } from 'esbuild'
import { chromium, type Page } from 'playwright'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import type { Finding } from '../finding.js'
import { MEASURE_SOURCE } from './measure.js'

const require_ = createRequire(import.meta.url)

export type StorySpec = {
  id: string
  variant: string
  state: string
  pseudo?: 'hover' | 'focus-visible' | 'active'
}

export type RenderedCheckOptions = {
  /** Directory holding the emitted component (react.tsx, *.css, stories). */
  componentDir: string
  componentName: string
  /**
   * What to measure. For a compound component the root is only a container —
   * measuring it reports that hover and focus look identical, because on the
   * container they do. Defaults to the root's class.
   */
  selector?: string
  /** Compiled charter tokens, injected as a stylesheet. */
  tokensCss: string
  stories: StorySpec[]
  constraints: {
    normalText: number
    largeText: number
    nonText: number
    targetMinPx: number
  }
  schemes?: Array<'light' | 'dark'>
  /**
   * Write a PNG of each story here, named `<story>--<scheme>.png`.
   *
   * This is what a tier-2 judge is actually given. The names are derived, not
   * returned, so adding capture does not change what this function reports —
   * a check that also had to hand back artefacts would be two jobs.
   */
  screenshotDir?: string
}

/** The filename `screenshotDir` capture uses. Shared so callers need not guess. */
export const screenshotName = (storyId: string, scheme: string): string =>
  `${storyId}--${scheme}.png`

type Inspection = {
  text: string
  background: string
  contrast: number
  hasText: boolean
  fontSizePx: number
  opacity: number
  visibility: string
  display: string
  box: { width: number; height: number }
  signature: { outline: string; uaOutline: boolean; rest: string; transform: string }
  role: string
  ariaDisabled: string | null
  disabled: boolean
  tabIndex: number
}

/**
 * Bundle the stories into one IIFE plus the component's own CSS.
 *
 * The CSS comes back as a separate output rather than inlined, so the page
 * gets the real stylesheet the package ships — not a JS-injected
 * approximation of it.
 */
async function bundleStories(
  opts: RenderedCheckOptions,
): Promise<{ js: string; css: string }> {
  const entry = `
    import { createRoot } from 'react-dom/client'
    import { stories } from ${JSON.stringify(
      resolve(opts.componentDir, `${opts.componentName}.stories.js`),
    )}
    const mount = document.getElementById('mount')
    let root = null
    window.__render = (id) => {
      const story = stories.find((s) => s.id === id)
      if (!story) throw new Error('no story ' + id)
      if (root) root.unmount()
      mount.innerHTML = ''
      root = createRoot(mount)
      root.render(story.render())
    }
    window.__storyIds = stories.map((s) => s.id)
  `
  const result = await build({
    stdin: {
      contents: entry,
      resolveDir: opts.componentDir,
      loader: 'tsx',
      sourcefile: 'atelier-harness.tsx',
    },
    bundle: true,
    format: 'iife',
    jsx: 'automatic',
    write: false,
    // A CSS import needs somewhere to go, even when nothing is written.
    outdir: 'atelier-out',
    platform: 'browser',
    // Generated code is UNTRUSTED (ADR-0007). esbuild only transforms it; it
    // is never executed here, and the page it runs in has no network.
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

const AXE_SOURCE = () =>
  readFileSync(require_.resolve('axe-core/axe.min.js'), 'utf8')

/**
 * Axe rules that judge a PAGE, not a component.
 *
 * These are real requirements — a page does need landmarks, a title and a lang
 * — but a single component rendered in a harness can never satisfy them, and a
 * check that fails on every component for a reason the component cannot fix is
 * noise that teaches people to ignore the output. They belong to whoever
 * assembles the page, which is explicitly not what Atelier builds (docs/01).
 */
const PAGE_SCOPE_RULES = [
  'region',
  'bypass',
  'landmark-one-main',
  'landmark-unique',
  'landmark-complementary-is-top-level',
  'page-has-heading-one',
  'html-has-lang',
  'html-lang-valid',
  'html-xml-lang-mismatch',
  'document-title',
  'meta-viewport',
  'frame-title',
]

function harnessHtml(tokensCss: string, scheme: 'light' | 'dark'): string {
  return `<!doctype html><html lang="en" data-scheme="${scheme}"><head>
<meta charset="utf-8"><title>atelier harness</title>
<style>${tokensCss}</style>
<style>
  body { margin: 0; padding: 24px; background: var(--at-surface); color: var(--at-text);
         font-family: var(--at-font-body); }
  #mount { display: inline-block; }
</style>
</head><body><div id="mount"></div></body></html>`
}

async function inspect(page: Page, selector: string): Promise<Inspection | null> {
  return page.evaluate(
    (sel) => (window as never as { __atelier: { inspect: (s: string) => Inspection | null } })
      .__atelier.inspect(sel),
    selector,
  ) as Promise<Inspection | null>
}

export async function checkRendered(opts: RenderedCheckOptions): Promise<Finding[]> {
  const findings: Finding[] = []
  const schemes = opts.schemes ?? ['light', 'dark']
  const selector = opts.selector ?? `.at-${opts.componentName}`

  let bundle: { js: string; css: string }
  try {
    bundle = await bundleStories(opts)
  } catch (error) {
    // A build failure is a finding, not a crash: the caller is a gate and
    // should report it like any other P0.
    return [
      {
        rule: 'build',
        severity: 0,
        message: `The component does not bundle: ${(error as Error).message.split('\n')[0]}`,
        fix: 'Fix the emitter so the generated source builds.',
        file: `${opts.componentName}/react.tsx`,
      },
    ]
  }
  const axe = AXE_SOURCE()

  const browser = await chromium.launch()
  try {
    for (const scheme of schemes) {
      const page = await browser.newPage({ colorScheme: scheme })
      // The sandbox has no network: generated code cannot phone home.
      await page.route('**/*', (route) =>
        route.request().url().startsWith('data:') ? route.continue() : route.abort(),
      )
      await page.setContent(harnessHtml(opts.tokensCss, scheme))
      if (bundle.css) await page.addStyleTag({ content: bundle.css })
      await page.addScriptTag({ content: bundle.js })
      await page.addScriptTag({ content: MEASURE_SOURCE })
      await page.addScriptTag({ content: axe })
      await page.evaluate(() => (window as never as { __atelier: { disableMotion(): void } })
        .__atelier.disableMotion())

      /** Signatures per variant, so focus-visible can be compared with hover. */
      const signatures = new Map<string, Inspection['signature']>()

      for (const story of opts.stories) {
        await page.evaluate(
          (id) => (window as never as { __render: (s: string) => void }).__render(id),
          story.id,
        )
        // Park the pointer away from the component first: Playwright keeps the
        // mouse where the last story left it, so a 'focus-visible' story
        // measured straight after a 'hover' one is quietly measuring both.
        await page.mouse.move(0, 0)

        const target = page.locator(selector).first()
        if ((await target.count()) === 0) {
          findings.push({
            rule: 'render',
            severity: 0,
            message: `Story \`${story.id}\` rendered nothing matching \`${selector}\`.`,
            fix: 'Check the adapter applies the component class.',
            file: `${opts.componentName}/${opts.componentName}.stories.tsx`,
          })
          continue
        }

        // Real interactions rather than forced pseudo-classes: a forced
        // :hover can style an element the user could never actually hover.
        if (story.pseudo === 'hover') await target.hover()
        if (story.pseudo === 'active') {
          await target.hover()
          await page.mouse.down()
        }
        if (story.pseudo === 'focus-visible') {
          // Tab, not .focus(): :focus-visible only matches keyboard focus on
          // elements that are also mouse-focusable, so .focus() would measure
          // a state the user never sees.
          await page.keyboard.press('Tab')
        }

        const seen = await inspect(page, selector)

        if (opts.screenshotDir) {
          // Captured with the state still applied — an 'active' story
          // screenshotted after the mouse comes up is a picture of rest.
          await page
            .locator('#mount')
            .screenshot({
              path: join(opts.screenshotDir, screenshotName(story.id, scheme)),
            })
            .catch(() => undefined)
        }

        if (story.pseudo === 'active') await page.mouse.up()
        if (!seen) continue

        const where = `${story.id} · ${scheme}`
        signatures.set(`${story.variant}:${story.state}`, seen.signature)

        // --- content-visible -------------------------------------------
        if (seen.opacity === 0 || seen.visibility === 'hidden' || seen.display === 'none') {
          findings.push({
            rule: 'content-visible',
            severity: 1,
            message: `${where}: rendered but not visible (opacity ${seen.opacity}, ${seen.visibility}).`,
            fix: 'Animate from a visible baseline so a failed animation cannot hide content.',
          })
        }

        // --- contrast ----------------------------------------------------
        // Disabled controls are exempt from AA by WCAG 1.4.3, and styling them
        // to pass makes them look enabled — the opposite of the intent.
        const exempt = seen.disabled || seen.ariaDisabled === 'true' || !seen.hasText
        if (!exempt) {
          const large = seen.fontSizePx >= 24 || seen.fontSizePx >= 18.66
          const required = large ? opts.constraints.largeText : opts.constraints.normalText
          if (seen.contrast < required) {
            findings.push({
              rule: 'contrast',
              severity: 0,
              message:
                `${where}: text is ${seen.contrast}:1 against its real background ` +
                `(${seen.background}), needs ${required}:1.`,
              fix: 'Point the component’s foreground token at a stronger semantic token.',
            })
          }
        }

        // --- target-size ---------------------------------------------------
        const interactive = ['button', 'a', 'input', 'switch', 'checkbox', 'radio']
          .includes(seen.role)
        if (interactive) {
          const { width, height } = seen.box
          const min = opts.constraints.targetMinPx
          if (width < min || height < min) {
            findings.push({
              rule: 'target-size',
              severity: 0,
              message: `${where}: target is ${width}×${height}px, below the ${min}px minimum.`,
              fix: 'Raise the component’s min-height / padding tokens.',
            })
          }
        }

        // --- aria-conformance ----------------------------------------------
        // Scoped to the whole body, not to the mount point. A dialog, a
        // select popup and a tooltip all PORTAL their content out of the tree
        // they were rendered in — scoping axe to the mount silently skips
        // exactly the parts with the hardest ARIA to get right. The harness
        // body holds nothing but the mount, so there is no noise to exclude.
        const axeResult = (await page.evaluate(async (excluded: string[]) => {
          const api = (window as never as { axe: { run: (c: unknown, o: unknown) => Promise<unknown> } }).axe
          return api.run(document.body, {
            resultTypes: ['violations'],
            rules: Object.fromEntries(excluded.map((id) => [id, { enabled: false }])),
          })
        }, PAGE_SCOPE_RULES)) as { violations: Array<{ id: string; impact: string; help: string; nodes: Array<{ failureSummary?: string }> }> }

        for (const violation of axeResult.violations) {
          // Colour contrast is measured above against the REAL background;
          // axe's own check double-reports it and is weaker on custom
          // properties, so it is excluded here.
          if (violation.id === 'color-contrast') continue
          findings.push({
            rule: 'aria-conformance',
            severity: violation.impact === 'minor' ? 2 : 0,
            message: `${where}: ${violation.help} (axe: ${violation.id}).`,
            fix: violation.nodes[0]?.failureSummary?.split('\n').slice(-1)[0]?.trim()
              ?? 'See the axe rule for the required attributes.',
          })
        }
      }

      // --- focus-visible distinct from hover -------------------------------
      for (const story of opts.stories) {
        if (story.state !== 'focus-visible') continue
        const focus = signatures.get(`${story.variant}:focus-visible`)
        const hover = signatures.get(`${story.variant}:hover`)
        if (!focus || !hover) continue

        const sameAuthoredStyle = focus.rest === hover.rest
        const noOwnRing = focus.uaOutline || focus.outline === hover.outline

        if (sameAuthoredStyle && noOwnRing) {
          findings.push({
            rule: 'focus-visible',
            severity: 0,
            message:
              `${story.variant} · ${scheme}: focus-visible is styled identical to ` +
              `hover, with no focus ring of its own` +
              `${focus.uaOutline ? ' (only the browser default is drawn)' : ''}. ` +
              `They are different events with different meanings.`,
            fix: 'Give focus-visible its own outline token; hover alone is not a focus indicator.',
          })
        } else if (focus.uaOutline && !sameAuthoredStyle) {
          findings.push({
            rule: 'focus-visible',
            severity: 1,
            message:
              `${story.variant} · ${scheme}: the component draws no focus ring of ` +
              `its own and falls back to the browser default.`,
            fix: 'Set an outline from --at-focus-ring so the indicator is part of the system.',
          })
        }
      }

      // --- pressed distinct from the state it is pressed from --------------
      //
      // A mouse press happens with the pointer already over the control, so
      // the state a press has to be told apart from is *hover*, not rest.
      //
      // This check exists because of what its absence cost. The Button
      // declared a pressed state, rendered it, screenshotted it — and the
      // recipe had no `:active` rule at all, so every press was a picture of
      // hover. Nothing noticed for seven milestones. There was a check that
      // focus-visible differs from hover, sitting directly above this one,
      // and no one thought to write its twin. The tier-2 judge found it the
      // first time the sampler let it see the state
      // ([ADR-0031](../../../../docs/adr/0031-the-sampler-covers-the-matrix.md)),
      // which is the clearest argument for having a judge that this project
      // has produced.
      for (const story of opts.stories) {
        if (story.pseudo !== 'active') continue
        const pressed = signatures.get(`${story.variant}:${story.state}`)
        if (!pressed) continue

        // Hover when there is one; otherwise whatever this variant looks like
        // at rest, which is what a keyboard activation is pressed from.
        const resting = opts.stories.find((s) => s.variant === story.variant && !s.pseudo)
        const against = signatures.get(`${story.variant}:hover`)
        const comparedWith = against
          ? 'hover'
          : resting
            ? resting.state
            : undefined
        const baseline =
          against ?? (resting ? signatures.get(`${story.variant}:${resting.state}`) : undefined)
        if (!baseline || !comparedWith) continue

        const identical =
          pressed.rest === baseline.rest &&
          pressed.outline === baseline.outline &&
          pressed.transform === baseline.transform

        if (identical) {
          findings.push({
            rule: 'pressed',
            severity: 1,
            message:
              `${story.variant} · ${scheme}: pressed renders identically to ` +
              `${comparedWith}, so pressing this control shows nothing. ` +
              `Background, border, shadow, outline and transform are all unchanged.`,
            fix:
              'Give :active its own background token — the next step along the ' +
              'ramp, which is what --at-*-solid-active is for — and declare it ' +
              'after the :hover rule so it wins at equal specificity.',
          })
        }
      }

      await page.close()
    }
  } finally {
    await browser.close()
  }

  return findings
}
