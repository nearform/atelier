/**
 * Does a refinement's score move, and does it move the way the change did?
 *
 *   pnpm --filter @atelier/engine refine-score [component] [steps] [notes]
 *
 * The judge used to run once per component, in the fan-out, when the
 * component was born. Everything a person did to it afterwards — "rounder",
 * "tighter", twice more — was unmeasured, so "did that help?" had no answer
 * at all. Tier 2 now runs on what a refinement writes, and the score travels
 * with the component, which makes the question answerable.
 *
 * Answerable is not answered. This walks one component up a ladder a step at
 * a time, judging each rendering, and prints the curve. Three outcomes are
 * all informative and only one is good:
 *
 * - the score tracks the change (the judge is reading the design),
 * - the score wanders (it is reading noise, and ADR-0008's condition fails),
 * - the score never moves (it is reading the brief, not the pictures).
 *
 * It works on its own copy of the library, so the one the studio is showing
 * is not touched.
 */
// Side effect: loads apps/engine/.env before anything reads process.env.
import '../src/env.js'
import { cpSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { workspaceRoot } from '../src/paths.js'
import { applyRefinement } from '../src/refine.js'
import { checkCharterMatches, findCharter, readCharterFile } from '../src/charter-file.js'
import { readComponent } from '../src/system.js'
import { sharedLedger } from '../src/cost/recorder.js'

const root = workspaceRoot()
const component = process.argv[2] ?? 'button'
const steps = Number(process.argv[3] ?? 3)
const notes = process.argv[4] ?? 'rounder'

const source = resolve(root, 'out/system-rebuilt')
const systemDir = resolve(root, 'out/system-judged')

if (!existsSync(source)) {
  console.error(`No library at ${source}. Run \`pnpm --filter @atelier/engine rebuild-library\` first.`)
  process.exit(1)
}

// A fresh copy each run, so a second run is not comparing against the first
// run's last step. `force: false` would leave the old files in place, which
// is exactly the kind of stale state this measurement must not have.
cpSync(source, systemDir, { recursive: true, force: true })

const located = findCharter(systemDir, {})
if (!located) {
  console.error(`No charter beside ${systemDir}.`)
  process.exit(1)
}
const onFile = readCharterFile(located.path)!
const charterCheck = checkCharterMatches(systemDir, onFile, located.via)

console.log(`\n  ${component} · "${notes}" × ${steps}`)
console.log(`  charter ${located.path} (${charterCheck.verdict})`)
console.log(`  copy    ${systemDir}\n`)

const rungsOf = (name: string) => {
  const rungs = readComponent(systemDir, name)?.direction?.rungs
  return rungs
    ? Object.entries(rungs)
        .map(([key, value]) => `${key} ${value}`)
        .join(', ')
    : '—'
}

for (let step = 1; step <= steps; step++) {
  const started = Date.now()
  const result = await applyRefinement({
    systemDir,
    component,
    notes,
    // The first step has nowhere to start from on a package generated before
    // directions recorded their rungs, so it is given one. Later steps start
    // from what the previous step recorded.
    fromDirectionId: step === 1 ? 'quiet' : undefined,
    charterPath: located.path,
    charterCheck,
  })

  const seconds = ((Date.now() - started) / 1000).toFixed(1)

  if (!result) {
    console.log(`  ${step}  no such component.`)
    break
  }
  if (result.refused) {
    console.log(`  ${step}  refused — ${result.refused}`)
    break
  }
  if (!result.run?.ok) {
    console.log(`  ${step}  the gate refused it; nothing written. (${seconds}s)`)
    break
  }

  const { after, movement, note } = result.run.judged
  const scored =
    after?.source === 'judge'
      ? `${after.score}/100  hierarchy ${after.hierarchy}, clarity ${after.clarity}, ` +
        `craft ${after.craft}`
      : `not judged — ${note}`

  const gutter = ''.padEnd(5)
  console.log(`  ${step}  ${rungsOf(component).padEnd(44)} ${scored}   (${seconds}s)`)
  if (movement) {
    const sign = movement.delta > 0 ? '+' : ''
    console.log(
      `${gutter}${''.padEnd(44)} ${movement.before} → ${movement.after} ` +
        `(${sign}${movement.delta}) ${movement.direction} · ` +
        movement.axes
          .map((axis) => `${axis.axis[0]}${axis.delta > 0 ? '+' : ''}${axis.delta}`)
          .join(' '),
    )
  }
  if (after?.source === 'judge') console.log(`${gutter}${''.padEnd(44)} ${after.reason}`)
  console.log()
}

const ledger = await sharedLedger()
const totals = await ledger.totals()
const refine = totals.filter((row) => row.workflow === 'refine')
if (refine.length) {
  const calls = refine.reduce((sum, row) => sum + row.calls, 0)
  const cost = refine.reduce((sum, row) => sum + row.costUsd, 0)
  console.log(
    `  ${calls} judge call(s) on refinements so far, $${cost.toFixed(4)} — ` +
      `$${(cost / calls).toFixed(4)} each.\n`,
  )
}
ledger.close()
