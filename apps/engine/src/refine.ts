/**
 * Refining a component that is already in the package.
 *
 * The studio's inspector was a window: you could look at what had been
 * generated and not touch it. This is the seam that makes it a workbench, and
 * it deliberately reuses the one the refinement loop already runs on — notes
 * in the revision vocabulary, interpreted into ladder movements, applied to a
 * direction, re-planned and re-run through every gate.
 *
 * Two properties matter more than the feature:
 *
 * **Planning is separate from applying.** A plan says what would change —
 * which words were understood, which were not, which axes are already at the
 * end of their ladder — and writes nothing. The studio shows it before the
 * button is pressed, so "apply" is never a guess.
 *
 * **Applying re-runs the whole pass.** Nothing is patched. The component is
 * re-planned from the charter and the new direction and put through the same
 * gates as a first generation, so what lands has just passed them. This is
 * the same reasoning as `ComponentRunOptions.directionId` (ADR-0011).
 */
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import {
  AXES, DIRECTIONS, LADDER_LENGTH, applyNudges, directionById, interpretNotes,
  REVISION_VOCABULARY, type Axis, type Direction, type Nudge, type Rungs,
} from '@atelier/forge-kit'
import { loadMemory, remember, saveMemory } from '@atelier/memory'
import { movementBetween, type Movement, type RecordedVerdict } from '@atelier/contracts'
import {
  refineSystem, refreshDesignDoc, runComponentPass,
  type ComponentRunResult, type SystemRefineResult,
} from '@atelier/pipeline'
import { judgeFromEnv, type JudgeChoice } from './judge.js'
import { readComponent, readSystem } from './system.js'

/**
 * How a refinement turned out, in tier 2's terms.
 *
 * A refinement is the one place in this product where "did that help?" has a
 * checkable answer. The component existed, it had a score, a person asked for
 * it to be rounder, and the thing that came back can be scored the same way.
 * Until this existed the answer was a shrug: the judge ran once, when the
 * component was born, and every refinement after that was unmeasured.
 *
 * `movement` is null whenever either side abstained — including the common
 * case of a component generated before anything recorded a verdict. A null
 * says "no comparison", which is different from "no change".
 */
export type RefineJudgement = {
  /** What it scored before this refinement, as the package recorded it. */
  before: RecordedVerdict | null
  /** What it scores now, read back from what was actually written. */
  after: RecordedVerdict | null
  movement: Movement | null
  /** Why there is or is not a score — the same sentence every surface uses. */
  note: string
}

/** Words the vocabulary does not contain. Reported, never silently dropped. */
function unrecognised(notes: string): string[] {
  const seen = new Set<string>()
  return notes
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((word) => word.length >= 3 && !REVISION_VOCABULARY[word] && !seen.has(word))
    .filter((word) => (seen.add(word), true))
}

/**
 * A recorded direction we can actually start from, or null.
 *
 * "Recorded" is not enough: it has to carry a finite rung on every axis.
 */
function usableDirection(recorded: unknown): Direction | null {
  if (!recorded || typeof recorded !== 'object') return null
  const candidate = recorded as Partial<Direction>
  const rungs = candidate.rungs
  if (!rungs || typeof rungs !== 'object') return null
  if (!AXES.every((axis) => Number.isFinite(rungs[axis]))) return null

  return {
    id: String(candidate.id ?? 'recorded'),
    label: String(candidate.label ?? 'Recorded'),
    rationale: String(candidate.rationale ?? ''),
    rungs: Object.fromEntries(AXES.map((axis) => [axis, rungs[axis]!])) as Rungs,
  }
}

export type RefinePlan = {
  component: string
  /** Where the component sits now, if that was ever recorded. */
  from: Direction | null
  /**
   * Why `from` may be null, in words the studio can show.
   *
   * A component generated without a direction — straight from the charter's
   * own values — has no ladder position, so there is nothing to nudge. That
   * is most of this library, and saying so is better than inventing a rung.
   */
  note: string
  understood: Nudge[]
  unrecognised: string[]
  /** Axes asked to move that were already at the end of their ladder. */
  clamped: Array<{ axis: Axis; delta: number }>
  /** Where it would end up. Null when there is no starting point. */
  to: Direction | null
  /** False when nothing would change — the honest no-op. */
  moved: boolean
  ladders: Record<Axis, number>
  /**
   * Every word this planner understands, sent with the plan.
   *
   * The studio shows it, and showing a word the engine does not recognise is
   * exactly the drift ADR-0025 is about — so the list the studio renders is
   * the list the engine reads, not a copy of it.
   */
  vocabulary: Record<string, { axis: Axis; delta: number }>
  /** The directions to offer when there is nothing recorded to start from. */
  catalogue: Direction[]
}

const describe = (rungs: Rungs): string =>
  AXES.map((axis) => `${axis} ${rungs[axis]}`).join(', ')

export type RefineRequest = {
  systemDir: string
  component: string
  notes?: string
  /** Start from a catalogue direction instead of the recorded one. */
  fromDirectionId?: string
  /** Set the rungs outright, rather than nudging them. */
  rungs?: Partial<Rungs>
}

export function planRefinement(request: RefineRequest): RefinePlan | null {
  const component = readComponent(request.systemDir, request.component)
  if (!component) return null

  // Validated, not cast. A package generated before directions carried their
  // rungs records the *name* of a direction and not its position, and a cast
  // turns that into `NaN` four function calls later — which is what it did.
  const recorded = usableDirection(component.direction)
  const chosen = request.fromDirectionId ? directionById(request.fromDirectionId) : null

  const from = chosen ?? recorded
  const note = from
    ? chosen
      ? `Starting from the ${chosen.label} direction rather than what is on disk.`
      : `Starting from the direction recorded when this component was generated.`
    : component.direction
      ? `This component records the "${component.direction.label}" direction but not ` +
        'where it sits on the ladders, so there is nothing to nudge. It was generated ' +
        'before the package started recording that. Choose a direction to start from; ' +
        'regenerating records the position as well as the name.'
      : 'This component has no recorded design direction — it was generated from the ' +
      'charter’s own values rather than a position on the ladders, so there is ' +
      'nothing to nudge. Choose a direction to start from; once you do, the choice ' +
      'is recorded and later notes work from it.'

  const nudges = from && request.notes ? interpretNotes(request.notes) : []
  const base: RefinePlan = {
    component: request.component,
    from,
    note,
    understood: nudges,
    unrecognised: request.notes ? unrecognised(request.notes) : [],
    clamped: [],
    to: null,
    moved: false,
    ladders: LADDER_LENGTH,
    vocabulary: REVISION_VOCABULARY,
    catalogue: DIRECTIONS,
  }

  if (!from) return base

  // Explicit rungs win over notes: a slider that disagrees with a sentence is
  // the person correcting the sentence.
  if (request.rungs) {
    const to: Rungs = { ...from.rungs }
    const clamped: RefinePlan['clamped'] = []
    for (const axis of AXES) {
      const wanted = request.rungs[axis]
      if (wanted === undefined) continue
      const bounded = Math.min(Math.max(Math.round(wanted), 0), LADDER_LENGTH[axis] - 1)
      if (bounded !== wanted) clamped.push({ axis, delta: Math.sign(wanted - bounded) })
      to[axis] = bounded
    }
    const moved = AXES.some((axis) => to[axis] !== from.rungs[axis])
    return {
      ...base,
      clamped,
      moved,
      to: {
        id: 'refined',
        label: 'Refined',
        rationale: `Set by hand from ${from.label.toLowerCase()}: ${describe(to)}.`,
        rungs: to,
      },
    }
  }

  const result = applyNudges(from.rungs, nudges)
  return {
    ...base,
    clamped: result.clamped,
    moved: result.moved,
    to: {
      id: 'refined',
      label: 'Refined',
      rationale: nudges.length
        ? `${from.label} made ${nudges.map((n) => n.word).join(', ')}.`
        : `${from.label}, unchanged.`,
      rungs: result.rungs,
    },
  }
}

export type RefineApplyResult = {
  plan: RefinePlan
  run?: {
    ok: boolean
    written: string[]
    findings: ComponentRunResult['findings']
    /** Where the decision was recorded, when it was. */
    remembered?: string
    /** Tier 2 on what this refinement produced, against what it replaced. */
    judged: RefineJudgement
  }
  /** Why the run did not happen, when it did not. */
  refused?: string
}

/** Apply a refinement: re-plan and re-run the component into the package. */
export async function applyRefinement(
  request: RefineRequest & {
    charterPath?: string
    /** How the charter stands relative to the package. */
    charterCheck?: { verdict: 'matches' | 'ahead' | 'foreign'; matches: boolean; reason?: string }
    memoryPath?: string
    /**
     * The judge, when the caller has one.
     *
     * Defaults to whatever the environment configures. It is injectable
     * because a refinement now *costs money*, and a seam that only reads
     * `process.env` leaves the arithmetic on top of it — the comparison
     * between two scores — testable only by paying for it. The scripted
     * double is the point, exactly as it is in `@atelier/critic`.
     */
    judge?: JudgeChoice
  },
): Promise<RefineApplyResult | null> {
  const plan = planRefinement(request)
  if (!plan) return null

  // Refusals in order of specificity: what you asked for, then whether this
  // system is in a state to do it. A note nobody understood is refused the
  // same way whether or not a charter happens to be missing.
  if (!plan.to) return { plan, refused: 'Choose a direction to start from.' }
  if (!plan.moved) {
    return {
      plan,
      refused:
        'Nothing would change. Every axis you asked to move is already at the end of ' +
        'its ladder, or no note was understood.',
    }
  }

  // Only a charter that never built this package is refused. One that has
  // been edited *since* is the normal state of a workbench, and applying it
  // is how the package catches up.
  if (request.charterCheck?.verdict === 'foreign') {
    return {
      plan,
      refused: `${request.charterCheck.reason} Regenerating is refused until they agree.`,
    }
  }

  const component = readComponent(request.systemDir, request.component)!
  const root = resolve(request.systemDir)
  let packageName = '@atelier/ui'
  try {
    packageName =
      (JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { name?: string }).name ??
      packageName
  } catch {
    /* a package without a name still regenerates; it just keeps the default */
  }

  if (!request.charterPath) {
    return { plan, refused: 'No charter found for this system. A pass cannot run without one.' }
  }
  const charterPath = resolve(request.charterPath)
  if (!existsSync(charterPath)) {
    return { plan, refused: `No charter at ${charterPath}. A pass cannot run without one.` }
  }

  // The score the component carries *now*, read before anything overwrites
  // it. This is the only moment it exists: the pass is about to replace it.
  const before = component.judged ?? null

  const { judge, note } =
    request.judge ?? judgeFromEnv(process.env, { workflow: 'refine', step: 'judge/refine' })

  const run = await runComponentPass({
    charterPath,
    brief: component.brief ?? component.displayName,
    outDir: root,
    packageName,
    direction: plan.to,
    tier2: { judge },
    memory: request.memoryPath
      ? { path: request.memoryPath, system: packageName }
      : undefined,
  })

  // Read back rather than reported back. `run.verdict` is what the judge
  // returned; this is what the package records, which is what the *next*
  // refinement will compare against. If those two ever disagree the
  // comparison is the one that matters, so it is the one shown.
  const after = run.ok ? (readComponent(request.systemDir, request.component)?.judged ?? null) : null
  const judged: RefineJudgement = {
    before,
    after,
    movement: movementBetween(before, after),
    note,
  }

  // A refinement is a decision, and the whole premise of project memory is
  // that the system learns what you keep choosing (ADR-0019). Wiring the path
  // through without recording anything would make the engine's startup line
  // a lie: `runComponentPass` only *reads* memory, for DESIGN.md.
  let remembered: string | undefined
  if (run.ok && request.memoryPath) {
    const loaded = loadMemory(request.memoryPath, packageName)
    const memory = remember(loaded.memory, {
      component: request.component,
      chosen: plan.to.id,
      rungs: plan.to.rungs,
      // Nothing was offered and passed over: this is a direct instruction,
      // not a choice between candidates. Recording an empty list says that.
      rejected: [],
      rounds: 1,
      notes: request.notes?.trim() || undefined,
    })
    remembered = saveMemory(request.memoryPath, memory)

    // The pass wrote DESIGN.md from memory *before* this decision existed, so
    // the document it just rewrote was missing the very refinement that
    // produced it — every time, by one. Rewriting it here is the cheap fix;
    // the system route avoids the problem by recording before it commits.
    refreshDesignDoc({ outDir: root, charterPath, memory })
  }

  return {
    plan,
    run: { ok: run.ok, written: run.written, findings: run.findings, remembered, judged },
  }
}

// --- the whole system at once --------------------------------------------

export type SystemPlanEntry = {
  name: string
  displayName: string
  plan: RefinePlan
}

export type SystemRefinePlan = {
  /** Every component, with its own plan. */
  entries: SystemPlanEntry[]
  /** Those that would actually change. */
  moving: string[]
  /** Those already where the notes would put them. */
  settled: string[]
  /** Those with no ladder position to start from, so nothing to nudge. */
  blocked: string[]
  vocabulary: Record<string, { axis: Axis; delta: number }>
  catalogue: Direction[]
  ladders: Record<Axis, number>
}

/**
 * Plan the same change across every component.
 *
 * Each component is planned individually and from *its own* starting point,
 * so "tighter" means one step down from wherever each one sits rather than a
 * single shared destination. Giving a `fromDirectionId` is what makes it a
 * shared destination, and that is the usual intent of a system-wide change.
 */
export function planSystemRefinement(request: Omit<RefineRequest, 'component'>): SystemRefinePlan {
  const system = readSystem(request.systemDir)

  const entries = system.components.flatMap((component) => {
    const plan = planRefinement({ ...request, component: component.name })
    return plan ? [{ name: component.name, displayName: component.displayName, plan }] : []
  })

  return {
    entries,
    moving: entries.filter((e) => e.plan.to && e.plan.moved).map((e) => e.name),
    settled: entries.filter((e) => e.plan.from && !e.plan.moved).map((e) => e.name),
    blocked: entries.filter((e) => !e.plan.from).map((e) => e.name),
    vocabulary: REVISION_VOCABULARY,
    catalogue: DIRECTIONS,
    ladders: LADDER_LENGTH,
  }
}

export type SystemRefineApplyResult = {
  plan: SystemRefinePlan
  run?: SystemRefineResult
  /**
   * One judgement per component that moved.
   *
   * A system refinement is one decision, so it gets one answer per thing it
   * changed rather than an average. "Tighter" can lift six components and
   * cost the seventh four points, and a mean of those is the number that
   * hides it.
   */
  judged?: Array<{ name: string; displayName: string } & RefineJudgement>
  refused?: string
}

/** Apply one change to every component that can take it. All, or none. */
export async function applySystemRefinement(
  request: Omit<RefineRequest, 'component'> & {
    charterPath?: string
    charterCheck?: { verdict: 'matches' | 'ahead' | 'foreign'; matches: boolean; reason?: string }
    memoryPath?: string
    /** As on `applyRefinement`, and for the same reason. */
    judge?: JudgeChoice
  },
): Promise<SystemRefineApplyResult> {
  const plan = planSystemRefinement(request)

  const movers = plan.entries.filter((entry) => entry.plan.to && entry.plan.moved)
  if (!movers.length) {
    return {
      plan,
      refused: plan.blocked.length === plan.entries.length
        ? 'No component has a ladder position to start from. Choose a direction to start from.'
        : 'Nothing would change. Every component is already where this would put it, or no ' +
          'note was understood.',
    }
  }

  if (request.charterCheck?.verdict === 'foreign') {
    return { plan, refused: `${request.charterCheck.reason} Regenerating is refused.` }
  }
  if (!request.charterPath) {
    return { plan, refused: 'No charter found for this system. A pass cannot run without one.' }
  }

  const root = resolve(request.systemDir)
  let packageName = '@atelier/ui'
  try {
    packageName =
      (JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { name?: string }).name ??
      packageName
  } catch {
    /* a package without a name still regenerates; it keeps the default */
  }

  // Record the decisions *before* committing, so `DESIGN.md` — which is
  // written from memory at commit time — describes the run that produced it.
  // Writing it first and recording after is an off-by-one that leaves every
  // refinement's own decision out of the document it just rewrote.
  if (request.memoryPath) {
    const loaded = loadMemory(request.memoryPath, packageName)
    let memory = loaded.memory
    for (const entry of movers) {
      memory = remember(memory, {
        component: entry.name,
        chosen: entry.plan.to!.id,
        rungs: entry.plan.to!.rungs,
        rejected: [],
        rounds: 1,
        notes: request.notes?.trim() || undefined,
      })
    }
    saveMemory(request.memoryPath, memory)
  }

  // Every score about to be overwritten, captured first and keyed by name.
  const before = new Map<string, RecordedVerdict | null>(
    movers.map((entry) => [entry.name, readComponent(request.systemDir, entry.name)?.judged ?? null]),
  )

  const { judge, note } =
    request.judge ?? judgeFromEnv(process.env, { workflow: 'systemRefine', step: 'judge/refine' })

  const run = await refineSystem({
    charterPath: resolve(request.charterPath),
    outDir: root,
    packageName,
    items: movers.map((entry) => ({
      name: entry.name,
      brief: readComponent(request.systemDir, entry.name)?.brief ?? entry.displayName,
      direction: entry.plan.to!,
    })),
    judge,
    memory: request.memoryPath ? { path: request.memoryPath, system: packageName } : undefined,
  })

  // Nothing is written unless everything cleared, so there is nothing to read
  // back from an abandoned run — and the judge calls were still spent. Saying
  // that is better than reporting the scores of a library that was not kept.
  const judged = movers.map((entry) => {
    const was = before.get(entry.name) ?? null
    const now = run.ok ? (readComponent(request.systemDir, entry.name)?.judged ?? null) : null
    return {
      name: entry.name,
      displayName: entry.displayName,
      before: was,
      after: now,
      movement: movementBetween(was, now),
      note: run.ok
        ? note
        : 'Judged during staging, but the system was abandoned, so nothing was written ' +
          'and there is no new rendering for the score to describe.',
    }
  })

  return { plan, run, judged }
}
