/**
 * One direction, applied to every component, all or nothing.
 *
 * Refining components one at a time is atomic *per component*: each either
 * clears every gate and is written, or is not written at all. Applied eight
 * times in a row that guarantee is worth much less than it sounds. If the
 * seventh fails, six components have moved and two have not, every individual
 * pass reported success, and the library is quietly incoherent — which is
 * precisely the state a design system exists to prevent.
 *
 * So the unit of atomicity follows the unit of the decision. "Make the whole
 * system tighter" is one decision, and it either happens or it does not.
 * Every component is staged and checked first; nothing reaches the package
 * unless all of them clear.
 *
 * The cost is honest and worth naming: staging holds every component's files
 * in memory and runs every gate before a single byte is written, so the whole
 * thing takes as long as the slowest sum rather than failing fast. A library
 * of hundreds would want batching. Eight does not.
 */
import { rmSync } from 'node:fs'
import { loadMemory, type ProjectMemory } from '@atelier/memory'
import type { Direction } from '@atelier/forge-kit'
import type { Verdict } from '@atelier/contracts'
import type { Finding, Judge } from '@atelier/critic'
import { commitStaged, loadCharter, stageComponent } from './component-pass.js'

export type SystemRefineItem = {
  name: string
  brief: string
  /** Where this component should end up. One per component, not one shared. */
  direction: Direction
}

export type SystemRefineOutcome = {
  name: string
  ok: boolean
  /** Only the blocking ones; the rest are advice and do not stop a write. */
  findings: Finding[]
  /** Tier 2 on this component's new rendering, when a judge was given. */
  verdict?: Verdict
}

export type SystemRefineResult = {
  ok: boolean
  components: SystemRefineOutcome[]
  written: string[]
  /**
   * Set when every component was staged and none was written.
   *
   * The package is untouched. This is the whole point of the module and the
   * studio says it in those words.
   */
  abandoned?: string
}

export async function refineSystem(opts: {
  charterPath: string
  outDir: string
  packageName: string
  items: SystemRefineItem[]
  skipRendered?: boolean
  /** Read before committing, so the decisions it holds reach `DESIGN.md`. */
  memory?: { path: string; system: string }
  /**
   * Tier 2 on every component, one model call each.
   *
   * Named rather than inferred because the multiplication is the point: a
   * system refinement over eight components is eight judge calls, and that
   * is a decision the caller makes with its eyes open. Judging happens during
   * staging, so a system that is abandoned has still been judged — the calls
   * are spent either way, which is the honest cost of finding out whether the
   * change was an improvement before writing it.
   */
  judge?: Judge
  log?: (line: string) => void
}): Promise<SystemRefineResult> {
  const log = opts.log ?? (() => {})

  const loaded = loadCharter(opts.charterPath)
  if (!loaded.ok) {
    return {
      ok: false,
      components: [],
      written: [],
      abandoned: loaded.findings[0]?.message ?? 'The charter cannot be used.',
    }
  }
  const { charter, compiled } = loaded

  const staged = []
  const outcomes: SystemRefineOutcome[] = []

  try {
    for (const item of opts.items) {
      log(`stage     ${item.name}`)
      const result = await stageComponent({
        charter,
        compiled,
        brief: item.brief,
        direction: item.direction,
        outDir: opts.outDir,
        packageName: opts.packageName,
        skipRendered: opts.skipRendered,
        tier2: opts.judge ? { judge: opts.judge } : undefined,
      })
      staged.push(result)
      outcomes.push({
        name: item.name,
        ok: result.ok,
        findings: result.findings.filter((f) => f.severity <= 1),
        verdict: result.verdict,
      })
    }

    const failed = outcomes.filter((outcome) => !outcome.ok)
    if (failed.length) {
      return {
        ok: false,
        components: outcomes,
        written: [],
        abandoned:
          `${failed.length} of ${opts.items.length} component(s) did not clear the gate ` +
          `(${failed.map((f) => f.name).join(', ')}), so nothing was written. The package ` +
          `is exactly as it was.`,
      }
    }

    const memory = opts.memory
      ? loadMemory(opts.memory.path, opts.memory.system).memory
      : undefined

    // One commit for the whole system: every component's files, then the two
    // documents that describe the package as a whole.
    const written = commitStaged({
      outDir: opts.outDir,
      charter,
      files: staged.flatMap((result) => result.files),
      memory,
    })

    return { ok: true, components: outcomes, written }
  } finally {
    for (const result of staged) {
      if (result.dir) rmSync(result.dir, { recursive: true, force: true })
    }
  }
}

/** Rewrite `DESIGN.md` alone, after a decision has been recorded. */
export function refreshDesignDoc(opts: {
  outDir: string
  charterPath: string
  memory: ProjectMemory
}): boolean {
  const loaded = loadCharter(opts.charterPath)
  if (!loaded.ok) return false
  commitStaged({ outDir: opts.outDir, charter: loaded.charter, files: [], memory: opts.memory })
  return true
}
