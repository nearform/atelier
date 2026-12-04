/**
 * Open question 3, measured: **is the LLM judge stable enough to drive a loop?**
 *
 *   pnpm --filter @atelier/engine judge [runs]
 *
 * docs/08 has carried this since M0, and ADR-0008 says the refine loop may
 * not be trusted to a judge that scores the same variant 6 one minute and 9
 * the next — a loop chasing noise is worse than no loop, because it is
 * expensive and looks like progress.
 *
 * So: generate one component for real, render it, and ask the same judge the
 * same question N times on the same pictures. The sampler is deterministic
 * (`selectStories`), so any spread is the judge's.
 *
 * What counts as stable is a judgement, and the number to watch is the spread
 * per axis. A quality floor of 7 with an axis that swings ±2 means the loop's
 * accept/refine decision is a coin toss near the boundary.
 */
// Side effect: loads apps/engine/.env before anything reads process.env.
import '../src/env.js'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { charterFromBrief } from '@atelier/charter'
import { screenshotName, type JudgeStory } from '@atelier/critic'
import { runFanOut } from '@atelier/pipeline'
import { judgeFromEnv } from '../src/judge.js'

const runs = Number(process.argv[2] ?? 5)
const { judge, note } = judgeFromEnv(process.env, {
  workflow: 'measure-judge',
  step: 'stability',
})

if (judge.id === 'abstaining') {
  console.error(
    `\n${note}\n\n` +
      `This measurement needs a working key: it is asking a model the same\n` +
      `question ${runs} times and reporting the spread. Put one in\n` +
      `apps/engine/.env and run it again.\n`,
  )
  process.exit(1)
}

const dir = mkdtempSync(join(tmpdir(), 'atelier-judge-'))
const charterPath = join(dir, 'charter.json')
writeFileSync(
  charterPath,
  JSON.stringify(charterFromBrief({ name: 'Northwind', brand: '#5b5bd6' }), null, 2),
)

console.log(`${note}\n`)
console.log('Generating and rendering one component to judge…')

// Rendered for real: the judge is shown screenshots, so skipping the render
// would be measuring the stability of an empty page.
const fan = await runFanOut({
  charterPath,
  brief: 'Button: primary, secondary, ghost',
  outDir: join(dir, 'system'),
  packageName: '@measure/ui',
  artefactRoot: join(dir, 'artefacts'),
  log: () => {},
})

if (!fan.ok || !fan.surviving.length) {
  console.error(`Could not generate a component to judge: ${fan.reason ?? 'no survivors'}`)
  process.exit(1)
}

const candidate = fan.surviving[0]!

// The pictures the fan-out captured, named the way the rendered check names
// them. The judge's own sampler then picks a deterministic subset, so any
// spread below is the judge's and not the sampler's.
const stories: JudgeStory[] = candidate.plan.variants.flatMap((variant) =>
  candidate.plan.states.flatMap((state) =>
    (['light', 'dark'] as const).map((scheme) => ({
      id: `${variant.name}--${state.name}`,
      variant: variant.name,
      state: state.name,
      scheme,
      screenshot: join(
        candidate.artefactDir,
        'shots',
        screenshotName(`${variant.name}--${state.name}`, scheme),
      ),
    })),
  ),
)

console.log(
  `Judging "${candidate.directionId}" ${runs} times on the same ` +
    `${stories.length} captured state(s).\n`,
)

type Row = { hierarchy: number; clarity: number; craft: number; score: number }
const rows: Row[] = []

for (let i = 0; i < runs; i += 1) {
  const verdict = await judge.judge({
    component: candidate.plan.name,
    ariaPattern: candidate.plan.ariaPattern,
    charter: {
      name: 'Northwind',
      density: '',
      qualityFloor: { hierarchy: 7, clarity: 7, craft: 7 },
    },
    stories,
    tokens: candidate.plan.tokens.map((t) => ({ name: t.name, value: t.value })),
  })

  if (verdict.source !== 'judge') {
    console.log(`  run ${i + 1}: abstained — ${verdict.reason}`)
    continue
  }
  rows.push(verdict)
  console.log(
    `  run ${i + 1}: hierarchy ${verdict.hierarchy} · clarity ${verdict.clarity} · ` +
      `craft ${verdict.craft} · ${verdict.score}/100`,
  )
}

if (rows.length < 2) {
  console.error('\nNot enough scored runs to say anything about stability.')
  rmSync(dir, { recursive: true, force: true })
  process.exit(1)
}

const spread = (key: keyof Row) => {
  const values = rows.map((row) => row[key])
  const min = Math.min(...values)
  const max = Math.max(...values)
  const mean = values.reduce((a, b) => a + b, 0) / values.length
  return { min, max, mean: Math.round(mean * 10) / 10, spread: max - min }
}

console.log(`\n  axis        min   max   mean   spread`)
for (const axis of ['hierarchy', 'clarity', 'craft', 'score'] as const) {
  const s = spread(axis)
  console.log(
    `  ${axis.padEnd(10)} ${String(s.min).padStart(4)}  ${String(s.max).padStart(4)}  ` +
      `${String(s.mean).padStart(5)}  ${String(s.spread).padStart(6)}`,
  )
}

const worst = Math.max(
  ...(['hierarchy', 'clarity', 'craft'] as const).map((axis) => spread(axis).spread),
)
console.log(
  `\n  Worst axis spread: ${worst} point(s) over ${rows.length} runs.` +
    (worst >= 2
      ? `\n  That is wide enough that an accept/refine decision near the quality` +
        `\n  floor is close to a coin toss. The loop should not be trusted to it` +
        `\n  without a multi-judge consensus (ADR-0008's held-back fallback).`
      : `\n  Narrow enough to drive a decision against a floor of 7.`),
)

rmSync(dir, { recursive: true, force: true })
