/**
 * The screenshots in the README, regenerated rather than remembered.
 *
 *     pnpm --filter @atelier/studio screenshots
 *     ATELIER_STUDIO_ORIGIN=http://localhost:3100 pnpm --filter @atelier/studio screenshots
 *
 * A screenshot in a README is a claim about what the software looks like, and
 * it is the one kind of claim that nothing in a test suite can keep honest.
 * This exists so the answer to "is that still what it looks like?" is a
 * command rather than an argument.
 *
 * It photographs a *running* studio — start the engine and the studio first.
 * The pages it visits are the four a reader needs to understand what this is:
 * the library it produces, a component in it, the workbench that changes one,
 * and what the model calls behind all of that cost.
 */
import { mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const studioRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const repoRoot = resolve(studioRoot, '..', '..')
const outDir = join(repoRoot, 'docs', 'images')

const origin = (process.env.ATELIER_STUDIO_ORIGIN ?? 'http://localhost:3000').replace(/\/$/, '')

type Shot = {
  file: string
  path: string
  what: string
  /** A selector that must be on the page before the shutter opens. */
  settleOn?: string
}

const SHOTS: Shot[] = [
  {
    file: 'library.png',
    path: '/',
    what: 'the library: every generated component',
  },
  {
    file: 'component.png',
    path: '/components/button?tab=canvas',
    what: 'a component, rendered from the code that was actually generated',
    settleOn: 'iframe',
  },
  {
    file: 'refine.png',
    path: '/components/switch?tab=refine',
    what: 'the workbench: notes in, a plan out, nothing written yet',
  },
  {
    file: 'cost.png',
    path: '/cost',
    what: 'what the judging cost, read back from the rows',
  },
]

mkdirSync(outDir, { recursive: true })

const browser = await chromium.launch()
const page = await browser.newPage({
  viewport: { width: 1440, height: 900 },
  // The studio is dark by default; ask for it explicitly so a machine with a
  // light system theme does not produce a different-looking set.
  colorScheme: 'dark',
})

console.log(`studio ${origin}`)
console.log(`out    docs/images\n`)

let failed = 0
for (const shot of SHOTS) {
  const url = `${origin}${shot.path}`
  try {
    const response = await page.goto(url, { waitUntil: 'networkidle', timeout: 30_000 })
    if (!response?.ok()) throw new Error(`HTTP ${response?.status() ?? '—'}`)
    if (shot.settleOn) {
      await page.waitForSelector(shot.settleOn, { timeout: 15_000 }).catch(() => {
        // A missing preview is worth a visible screenshot, not a crash: the
        // picture will show the fallback the studio actually renders.
      })
    }
    // Previews are iframes on another origin and fonts load late. A beat here
    // is the difference between a screenshot of the app and one of its
    // skeleton.
    await page.waitForTimeout(1_200)
    await page.screenshot({ path: join(outDir, shot.file) })
    console.log(`  ok   ${shot.file.padEnd(16)} ${shot.what}`)
  } catch (error) {
    failed += 1
    console.log(`  FAIL ${shot.file.padEnd(16)} ${(error as Error).message}`)
  }
}

await browser.close()

if (failed) {
  console.log(`\n${failed} of ${SHOTS.length} failed. Is the studio running at ${origin}?`)
  process.exit(1)
}
console.log(`\n${SHOTS.length} written.`)
