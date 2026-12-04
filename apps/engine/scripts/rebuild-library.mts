/**
 * Regenerate the whole library from one charter, into one directory.
 *
 * Needed because a package generated before `runComponentPass` started
 * writing `charter.json` cannot say which rules it was built from — and the
 * workbench, correctly, refuses to regenerate a component against a charter
 * that did not build the others.
 *
 *     pnpm --filter @atelier/engine rebuild-library -- --out out/system
 *     pnpm --filter @atelier/engine rebuild-library -- --judge --only switch
 *
 * Named `rebuild-library` and not `rebuild`: `pnpm rebuild` is a built-in
 * that rebuilds native dependencies, so `pnpm --filter @atelier/engine
 * rebuild` quietly does that instead of this and reports success at it.
 *
 * ## `--judge`
 *
 * Adds tier 2, which costs **one model call per component**. It is a flag
 * here rather than a script of its own because judging is not something that
 * can be done to a package already sitting on disk: the judge looks at
 * screenshots, the screenshots are captured while the gate runs, and the gate
 * runs during a pass. "Judge the library" is therefore "rebuild it with the
 * judge on", and a separate script would mean a second code path that
 * re-renders everything and calls itself something else.
 *
 * What it buys is a baseline. Until a component carries a score, the first
 * refinement of it can only report "judged, but there is nothing to compare
 * it with" ([ADR-0030](../../../docs/adr/0030-a-score-travels-with-the-component.md)).
 */
// Side effect: loads apps/engine/.env before anything reads process.env.
import '../src/env.js'
import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { workspaceRoot } from '../src/paths.js'
import { runComponentPass } from '@atelier/pipeline'
import { judgeFromEnv } from '../src/judge.js'
import { sharedLedger } from '../src/cost/recorder.js'

const root = workspaceRoot()
const arg = (name: string, fallback: string) => {
  const index = process.argv.indexOf(`--${name}`)
  return index >= 0 ? process.argv[index + 1]! : fallback
}

const charterPath = resolve(root, arg('charter', 'out/charter.json'))
const outDir = resolve(root, arg('out', 'out/system'))
const from = resolve(root, arg('from', 'out/system'))
const packageName = arg('package', '@northwind/ui')
const judging = process.argv.includes('--judge')

// `--only switch,radio` narrows it. Worth having because with `--judge` the
// cost is per component: re-scoring one after a change to its recipe is one
// call, and re-scoring the library to find out is eight.
const only = new Set(
  arg('only', '')
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean),
)

// The briefs come from the package being replaced, so the rebuild produces
// the same library rather than a new one.
const briefs = readdirSync(join(from, 'src'), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .filter((entry) => only.size === 0 || only.has(entry.name))
  .map((entry) => {
    const meta = JSON.parse(
      readFileSync(join(from, 'src', entry.name, 'meta.json'), 'utf8'),
    ) as { brief?: string; name: string }
    return meta.brief ?? meta.name
  })

if (!briefs.length) {
  console.error(`Nothing to build. --only matched no component in ${join(from, 'src')}.`)
  process.exit(1)
}

const { judge, note } = judgeFromEnv(process.env, {
  workflow: 'library',
  step: 'judge/rebuild',
})

console.log(`charter ${charterPath}`)
console.log(`out     ${outDir}`)
if (judging) console.log(`judge   ${note}`)
console.log(`${briefs.length} components\n`)

let failed = 0
for (const brief of briefs) {
  const started = Date.now()
  const result = await runComponentPass({
    charterPath,
    brief,
    outDir,
    packageName,
    tier2: judging ? { judge } : undefined,
  })
  const seconds = ((Date.now() - started) / 1000).toFixed(1)
  if (result.ok) {
    const verdict = result.verdict
    const scored =
      verdict?.source === 'judge'
        ? `  ${String(verdict.score).padStart(3)}/100  ` +
          `h${verdict.hierarchy} c${verdict.clarity} c${verdict.craft}`
        : verdict
          ? '  not judged'
          : ''
    console.log(`  ok    ${(result.plan?.name ?? '').padEnd(10)} (${seconds}s)${scored}`)
  } else {
    failed++
    console.log(`  FAIL  ${brief} (${seconds}s)`)
    for (const finding of result.findings.filter((f) => f.severity <= 1)) {
      console.log(`        ${finding.rule}: ${finding.message}`)
    }
  }
}

console.log(`\n${briefs.length - failed}/${briefs.length} written`)

// What it cost, read back from the rows rather than estimated (ADR-0029).
if (judging) {
  const ledger = await sharedLedger()
  const mine = (await ledger.totals()).filter((row) => row.workflow === 'library')
  ledger.close()
  if (mine.length) {
    const calls = mine.reduce((sum, row) => sum + row.calls, 0)
    const cost = mine.reduce((sum, row) => sum + row.costUsd, 0)
    console.log(`${calls} judge call(s), $${cost.toFixed(4)} — $${(cost / calls).toFixed(4)} each.`)
  }
}

process.exit(failed ? 1 : 0)
