/**
 * The system pass: one brief, three looks, a specimen each, and a lock.
 *
 * Structurally the component fan-out one level up — propose, gate, measure how
 * different the options really are, recommend with a stated basis — and the
 * same honesty rules apply. The difference is what a mistake costs: a
 * component can be regenerated, but every component generated afterwards is an
 * expression of the charter chosen here.
 *
 * **`renderSpecimens` matters more than it looks.** A charter shown as JSON
 * cannot be judged. Shown as a page with real headings, real body copy at the
 * real measure, a form field and a table row, it can be judged in seconds —
 * which is the entire reason this step exists rather than printing a diff.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import {
  ARCHETYPES, compile, emitCss, emitSpecimen, lookDistinctness, proposeLooks,
  type Archetype, type Brief, type Charter, type Look, type LookDistinctness,
} from '@atelier/charter'
import type { Recommendation } from '@atelier/contracts'

export type LookCandidate = {
  id: string
  label: string
  rationale: string
  charter: Charter
  /** Where the specimen was written, when one was rendered. */
  specimenPath?: string
  specimenUrl?: string
}

export type SystemPassOptions = {
  brief: Brief
  /** Durable home for specimens across the suspension. */
  artefactRoot: string
  archetypes?: Archetype[]
  /**
   * Looks given whole, instead of built from archetypes.
   *
   * The seam a model-backed system pass uses: `charterAgent` produces charters
   * directly, and seeded archetypes are the deterministic implementation of
   * the same step — exactly as `planDirections` takes directions.
   */
  looks?: Look[]
  /**
   * Render a specimen per look and address it on the sandbox origin.
   *
   * A specimen is one self-contained document — that is the right shape for
   * `atelier specimen --out specimen.html`, a file someone opens or emails —
   * so the server must allow it inline style and script. It is still served
   * from the sandbox origin, never the studio's.
   */
  specimens?: { origin: string; root: string }
  log?: (line: string) => void
}

export type SystemPassResult = {
  ok: boolean
  looks: LookCandidate[]
  dropped: Array<{ id: string; label: string; reason: string; problems: string[] }>
  distinctness: LookDistinctness
  recommendation?: Recommendation
  reason?: string
}

/**
 * The charter-level gate.
 *
 * `compile` verifies every contrast pair the charter promises. A look whose
 * own constraints do not hold is not an option with a caveat — it is a bug
 * with a label on it, and showing it would ask someone to choose a system
 * that cannot be built.
 */
export function runSystemPass(opts: SystemPassOptions): SystemPassResult {
  const log = opts.log ?? (() => {})
  const looks = opts.looks ?? proposeLooks(opts.brief, opts.archetypes ?? ARCHETYPES)
  const root = resolve(opts.artefactRoot)
  mkdirSync(root, { recursive: true })

  log(`looks     ${looks.length} archetypes · ${opts.brief.name}`)

  const kept: LookCandidate[] = []
  const dropped: SystemPassResult['dropped'] = []

  for (const look of looks) {
    const compiled = compile(look.charter)
    if (compiled.problems.length) {
      dropped.push({
        id: look.archetype.id,
        label: look.archetype.label,
        reason:
          `${compiled.problems.length} constraint(s) this look cannot satisfy. ` +
          `A system that cannot be built is not a choice.`,
        problems: compiled.problems,
      })
      continue
    }

    const candidate: LookCandidate = {
      id: look.archetype.id,
      label: look.archetype.label,
      rationale: look.archetype.rationale,
      charter: look.charter,
    }

    if (opts.specimens) {
      const dir = join(root, 'looks', look.archetype.id)
      mkdirSync(dir, { recursive: true })
      const path = join(dir, 'index.html')
      writeFileSync(path, emitSpecimen(compiled), 'utf8')
      // Beside it, so a chosen look's tokens can be read without recompiling.
      writeFileSync(join(dir, 'tokens.css'), emitCss(compiled), 'utf8')
      candidate.specimenPath = path

      const served = relative(resolve(opts.specimens.root), dir)
        .split(/[\\/]/)
        .join('/')
      candidate.specimenUrl =
        `${opts.specimens.origin.replace(/\/$/, '')}/${served}/index.html`
    }

    kept.push(candidate)
  }

  const distinctness = lookDistinctness(
    looks.filter((look) => kept.some((k) => k.id === look.archetype.id)),
  )
  log(
    `gate      ${kept.length} of ${looks.length} looks cleared · ` +
      `${distinctness.families.length} families differ`,
  )

  if (!kept.length) {
    return {
      ok: false,
      looks: kept,
      dropped,
      distinctness,
      reason: 'No look satisfied its own constraints. Nothing is shown rather than something broken.',
    }
  }

  return {
    ok: true,
    looks: kept,
    dropped,
    distinctness,
    recommendation: recommendLook(kept, distinctness),
  }
}

/**
 * Which look to list first, and why.
 *
 * With no judge this is not a taste call and must not read like one. The
 * balanced archetype is listed first because it is the least committed
 * reading of the brief — the one that forecloses the fewest later decisions —
 * and the reason text says exactly that.
 */
function recommendLook(
  looks: LookCandidate[],
  distinctness: LookDistinctness,
): Recommendation {
  const balanced = looks.find((look) => look.id === 'canvas') ?? looks[0]!
  const families = distinctness.families.join(', ')
  return {
    directionId: balanced.id,
    reason:
      `${balanced.label} is the least committed reading of the brief, so it ` +
      `forecloses the fewest decisions later. The three differ in ${families}. ` +
      `No tier-2 judge ran, so this is not a view about which is better — ` +
      `look at the specimens.`,
    basis: 'deterministic',
  }
}

/** Write the chosen charter where every later component pass will read it. */
export function lockCharter(charter: Charter, path: string): string {
  const full = resolve(path)
  mkdirSync(resolve(full, '..'), { recursive: true })
  writeFileSync(full, `${JSON.stringify(charter, null, 2)}\n`, 'utf8')
  return full
}
