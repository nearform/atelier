/**
 * The component pass, without the human step.
 *
 * plan → emit → static checks → typecheck → rendered checks → write
 *
 * Nothing reaches the output directory until every gate passes. A half-written
 * component in someone's design system after a failed run is worse than no
 * component (docs/07).
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { loadMemory, type ProjectMemory } from '@atelier/memory'
import { emitDesignDoc } from './design-doc.js'
import { compile, parseCharter, type Charter, type Compiled } from '@atelier/charter'
import {
  directionById, planComponent, planDirection, type ComponentPlan, type Direction,
} from '@atelier/forge-kit'
import { formatFinding, type Finding } from '@atelier/critic'
import { stageAndCheck, writeAll, type EmittedFile } from './stage.js'

export type ComponentRunOptions = {
  charterPath: string
  brief: string
  outDir: string
  packageName: string
  skipRendered?: boolean
  /**
   * Generate this design direction rather than the recipe's own values.
   *
   * This is how an accepted choice is written: the pass is re-run with the
   * chosen direction, rather than a temp directory being kept alive across a
   * suspension that may last days. Planning is pure, so re-planning produces
   * the same component — and re-running means nothing is written that has not
   * just cleared every gate, including the rendered ones.
   */
  directionId?: string
  /**
   * A direction given whole, rather than by name.
   *
   * A refined direction has no entry in `DIRECTIONS` — it is a set of rungs
   * someone arrived at by asking for "rounder, tighter" twice — so accepting
   * one has to be able to carry it.
   */
  direction?: Direction
  /**
   * The project's decision log, for `DESIGN.md`.
   *
   * Optional: the document is written either way, and with it the decisions
   * table is filled in — which is the part that explains why the system looks
   * the way it does, and the part normally lost.
   */
  memory?: { path: string; system: string }
}

export type ComponentRunResult = {
  ok: boolean
  plan?: ComponentPlan
  findings: Finding[]
  written: string[]
}

/** Load and compile the charter, or report why it cannot be used. */
export function loadCharter(
  charterPath: string,
): { ok: true; charter: Charter; compiled: Compiled } | { ok: false; findings: Finding[] } {
  const charter = parseCharter(JSON.parse(readFileSync(resolve(charterPath), 'utf8')))
  const compiled = compile(charter)
  if (compiled.problems.length) {
    return {
      ok: false,
      findings: compiled.problems.map((message) => ({
        rule: 'charter',
        severity: 0 as const,
        message,
        fix: 'Fix the charter before generating components against it.',
      })),
    }
  }
  return { ok: true, charter, compiled }
}

/**
 * Run the pass and return a result rather than an exit code, so the CLI, the
 * Mastra workflow and the tests can all share one implementation.
 */
export type StagedComponent = {
  ok: boolean
  plan?: ComponentPlan
  findings: Finding[]
  /** Ready to write, with `verified` already folded into `meta.json`. */
  files: EmittedFile[]
  /** The temp directory the caller must remove. */
  dir?: string
}

/**
 * Everything a pass does except write.
 *
 * Separated so that a *system* refinement can stage every component and write
 * none of them unless all of them clear. One component at a time is atomic
 * per component; eight components at a time has to be atomic across the eight,
 * or a single failure leaves a library where seven things agree and one does
 * not — silently, because each individual pass succeeded.
 */
export async function stageComponent(
  opts: Omit<ComponentRunOptions, 'charterPath' | 'memory'> & {
    charter: Charter
    compiled: Compiled
    log?: (line: string) => void
  },
): Promise<StagedComponent> {
  const log = opts.log ?? (() => {})
  const { charter, compiled } = opts

  const direction =
    opts.direction ?? (opts.directionId ? directionById(opts.directionId) : undefined)
  if (opts.directionId && !direction) {
    return {
      ok: false,
      findings: [
        {
          rule: 'plan',
          severity: 0,
          message: `Unknown design direction "${opts.directionId}".`,
          fix: 'Use a direction id from the fan-out that produced the choice.',
        },
      ],
      files: [],
    }
  }

  const planned = direction
    ? planDirection({ brief: opts.brief, compiled }, direction)
    : planComponent({ brief: opts.brief, compiled })

  if (!planned.ok) {
    return {
      ok: false,
      findings: [
        {
          rule: 'plan',
          severity: 0,
          message: planned.reason,
          fix: 'Add the component to the catalogue, or run with a model planner.',
        },
      ],
      files: [],
    }
  }

  const plan = planned.plan
  log(`plan      ${plan.displayName} · ${plan.path} · ${plan.shipped?.corePackage ?? 'bespoke'}`)
  log(
    `          ${plan.variants.length} variants × ${plan.states.length} states, ` +
      `${plan.tokens.length} tier-3 tokens` +
      (plan.direction ? ` · ${plan.direction.label.toLowerCase()}` : ''),
  )

  const staged = await stageAndCheck({
    plan,
    charter,
    compiled,
    outDir: opts.outDir,
    packageName: opts.packageName,
    skipRendered: opts.skipRendered,
    log,
  })

  const blocking = staged.findings.filter((f) => f.severity <= 1)
  if (blocking.length) {
    return { ok: false, plan, findings: staged.findings, files: [], dir: staged.dir }
  }

  // The package records how it was verified, so DESIGN.md can describe what
  // happened rather than what usually happens.
  const metaPath = join('src', plan.name, 'meta.json')
  const files = staged.files.map((file) =>
    file.path === metaPath
      ? {
          ...file,
          contents: `${JSON.stringify(
            { ...JSON.parse(file.contents), verified: staged.verified },
            null,
            2,
          )}\n`,
        }
      : file,
  )

  return { ok: true, plan, findings: staged.findings, files, dir: staged.dir }
}

/**
 * Write staged files, then the two documents derived from the whole package.
 *
 * `DESIGN.md` and `charter.json` describe the package rather than any one
 * component, so they are written once, after everything else, from whatever
 * is on disk at that moment.
 */
export function commitStaged(opts: {
  outDir: string
  charter: Charter
  files: EmittedFile[]
  /** Already loaded, so the caller can record a decision *before* this runs. */
  memory?: ProjectMemory
}): string[] {
  const outRoot = resolve(opts.outDir)
  mkdirSync(outRoot, { recursive: true })
  const written = writeAll(outRoot, opts.files)

  // Rewritten on every successful pass, so it cannot drift from the package
  // it describes. Every sentence in it is derived from a file beside it.
  writeFileSync(
    join(outRoot, 'DESIGN.md'),
    emitDesignDoc({ charter: opts.charter, systemDir: outRoot, memory: opts.memory }),
    'utf8',
  )
  written.push('DESIGN.md')

  // The package carries the charter that produced it.
  //
  // `tokens.css` is the *compiled* result and the compilation is one-way, so
  // without this the package cannot be regenerated, cannot be checked against
  // the rules it claims to follow, and a charter found lying next to it is a
  // guess. One was found lying next to this project's own output and it was
  // the wrong one — same name, different type scale — which nothing noticed
  // until something tried to regenerate from it.
  writeFileSync(
    join(outRoot, 'charter.json'),
    `${JSON.stringify(opts.charter, null, 2)}\n`,
    'utf8',
  )
  written.push('charter.json')

  return written
}

export async function runComponentPass(
  opts: ComponentRunOptions & { log?: (line: string) => void },
): Promise<ComponentRunResult> {
  const loaded = loadCharter(opts.charterPath)
  if (!loaded.ok) return { ok: false, findings: loaded.findings, written: [] }
  const { charter, compiled } = loaded

  const staged = await stageComponent({ ...opts, charter, compiled })
  try {
    if (!staged.ok) {
      return { ok: false, plan: staged.plan, findings: staged.findings, written: [] }
    }

    const memory = opts.memory
      ? loadMemory(opts.memory.path, opts.memory.system).memory
      : undefined
    const written = commitStaged({
      outDir: opts.outDir,
      charter,
      files: staged.files,
      memory,
    })

    return { ok: true, plan: staged.plan, findings: staged.findings, written }
  } finally {
    if (staged.dir) rmSync(staged.dir, { recursive: true, force: true })
  }
}

export async function runComponent(opts: ComponentRunOptions): Promise<number> {
  const result = await runComponentPass({ ...opts, log: (l) => console.log(l) })
  if (!result.ok) {
    const blocking = result.findings.filter((f) => f.severity <= 1)
    if (blocking.length) {
      console.log()
      for (const finding of result.findings) {
        console.log(formatFinding(finding))
        console.log()
      }
      console.error(
        `✗ ${blocking.length} blocking finding(s). Nothing written to ${opts.outDir}.`,
      )
    }
    return 1
  }
  if (result.findings.length) {
    console.log()
    for (const finding of result.findings) {
      console.log(formatFinding(finding))
      console.log()
    }
  }
  console.log(`\n✓ ${result.plan!.displayName} written to ${opts.outDir}`)
  for (const path of result.written) console.log(`    ${path}`)
  return 0
}
