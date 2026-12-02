/**
 * The fan-out: one brief, three directions, a deterministic gate, and a
 * recommendation that says what it rests on.
 *
 * Tier 1 runs before tier 2 on purpose — judging a variant that is about to be
 * dropped is pure waste (ADR-0008) — and a direction with an unrepaired P0 is
 * never shown at all. The user is still *told* it was dropped and why: two
 * real options beat three where one is broken, but silently showing two is how
 * a tool loses someone's trust.
 */
import { cpSync, mkdirSync, rmSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { emitCss } from '@atelier/charter'
import { buildPreview } from '@atelier/preview'
import type { Charter, Compiled } from '@atelier/charter'
import {
  DIRECTIONS, planComponent, planDirections,
  type ComponentPlan, type Direction, type Rungs,
} from '@atelier/forge-kit'
import {
  abstainingJudge, buildJudgeInput, type Finding, type Judge,
} from '@atelier/critic'
import type { Recommendation, Verdict } from '@atelier/contracts'
import {
  directionsFromPreference, loadMemory, recallPreference, rememberedRecommendation,
  type Preference,
} from '@atelier/memory'
import { loadCharter } from './component-pass.js'
import { stageAndCheck, toolingModules } from './stage.js'

export type Candidate = {
  directionId: string
  label: string
  rationale: string
  /**
   * The ladder position this option actually is.
   *
   * Carried rather than looked up by id. A caller that rebuilt it from a map
   * of the catalogue's ids would silently get the wrong answer for any
   * direction that did not come from the catalogue — a refinement, or one
   * re-centred on what the project remembers — and would then record a
   * decision nobody made.
   */
  rungs: Rungs
  plan: ComponentPlan
  /** P0 and P1. A candidate with any of these is dropped. */
  blocking: Finding[]
  /** P2 and P3. Shown beside the option, never hidden. */
  advisories: Finding[]
  verdict: Verdict
  /** Where the emitted sources and screenshots were kept for the studio. */
  artefactDir: string
  /** The sandboxed document, when previews were built. */
  previewUrl?: string
  /** Set when this option's preview could not be built. Shown, not hidden. */
  previewError?: string
  /** How far this direction moved from the recipe's own values. */
  distanceFromBaseline: number
}

export type FanOutOptions = {
  charterPath: string
  brief: string
  outDir: string
  packageName: string
  skipRendered?: boolean
  /**
   * A durable directory for emitted sources and screenshots.
   *
   * Not a temp directory: the run suspends here and may not be resumed until
   * tomorrow, and `/tmp` is not a promise anyone keeps.
   */
  artefactRoot: string
  judge?: Judge
  directions?: Direction[]
  /**
   * Build a sandboxed preview per surviving option.
   *
   * `root` is the directory the preview server serves and `origin` is where
   * it serves them — a *different* origin from the studio's, which is the
   * actual security boundary (ADR-0007). `frameAncestors` is who may embed
   * the result, and it is the caller's job to say: the pipeline has no idea
   * where the studio lives. Omit the whole thing and no previews are built —
   * the CLI has a terminal, not an iframe.
   */
  preview?: { origin: string; root: string; frameAncestors?: string[] }
  /**
   * What this project has already decided.
   *
   * With history, the three offers re-centre on it — which is the only way a
   * taste that sits between the catalogue's fixed points can ever be shown.
   * Without, the catalogue's own directions are used and nothing changes.
   * Explicit `directions` always win: a refinement round is steering, and
   * memory must not quietly pull it back toward the average.
   */
  memory?: { path: string; system: string }
  log?: (line: string) => void
}

export type FanOutResult = {
  ok: boolean
  component?: string
  displayName?: string
  /** Set when the brief could not be planned at all. */
  reason?: string
  surviving: Candidate[]
  dropped: Array<{ id: string; label: string; reason: string; blocking: Finding[] }>
  recommendation?: Recommendation
  /** How much daylight there actually is between the options. */
  distinctness?: Distinctness
  /** What the project's history suggested, when it was consulted. */
  preference?: Preference
  /** A memory file that existed but could not be used. Surfaced, not hidden. */
  memoryWarning?: string
}

export type Distinctness = {
  /** Token names whose value differs across at least two surviving options. */
  tokens: number
  /** Said to the user when the options are too close to be a real choice. */
  note?: string
}

/**
 * Measure how different the options really are.
 *
 * A switch has no padding surface, no weight surface, and a radius that is
 * structural — so three directions move exactly one of its seventeen tokens.
 * Presenting that as a choice between three looks is not a small cosmetic
 * problem: it spends someone's attention on a decision that does not exist,
 * and it teaches them that the choices here are theatre.
 *
 * So it is measured and said out loud, in the same spirit as telling the user
 * a direction was dropped rather than quietly showing two.
 */
function measureDistinctness(candidates: Candidate[]): Distinctness {
  if (candidates.length < 2) return { tokens: 0 }

  const names = new Set(candidates.flatMap((c) => c.plan.tokens.map((t) => t.name)))
  let differing = 0
  for (const name of names) {
    const values = new Set(
      candidates.map((c) => c.plan.tokens.find((t) => t.name === name)?.value),
    )
    if (values.size > 1) differing += 1
  }

  if (differing === 0) {
    return {
      tokens: 0,
      note:
        'These directions produce identical output for this component — it has ' +
        'no surface for them to act on. Shown as one option, because three ' +
        'names for one design is not a choice.',
    }
  }
  if (differing < 3) {
    return {
      tokens: differing,
      note:
        `These directions differ by only ${differing} token(s). This component's ` +
        `shape is largely structural — a switch is a pill whatever else is ` +
        `decided — so there is less here to choose between than the three ` +
        `cards suggest.`,
    }
  }
  return { tokens: differing }
}

/** Tokens whose value this direction changed from the recipe's own. */
function distanceFrom(baseline: ComponentPlan, plan: ComponentPlan): number {
  const base = new Map(baseline.tokens.map((t) => [t.name, t.value]))
  return plan.tokens.filter((t) => base.get(t.name) !== t.value).length
}

/**
 * Pick one, and be explicit about what the pick rests on.
 *
 * With a judge: the scores decide. Without one: countable facts decide, and
 * `basis` says so — so the studio can present it as an ordering rather than as
 * taste. Inventing a tier-2 score from tier-1 counts would read exactly like
 * judgement and carry none of it.
 */
function recommend(candidates: Candidate[]): Recommendation {
  const judged = candidates.filter((c) => c.verdict.source === 'judge')

  if (judged.length === candidates.length && candidates.length > 0) {
    const ranked = [...candidates].sort((a, b) => {
      const scoreA = a.verdict.source === 'judge' ? a.verdict.score : 0
      const scoreB = b.verdict.source === 'judge' ? b.verdict.score : 0
      return scoreB - scoreA || a.advisories.length - b.advisories.length
    })
    const best = ranked[0]!
    const score = best.verdict.source === 'judge' ? best.verdict.score : 0
    return {
      directionId: best.directionId,
      reason:
        `${best.label} scored ${score}/100 on hierarchy, clarity and craft — ` +
        `the highest of the ${candidates.length} that cleared the gate.`,
      basis: 'judge',
    }
  }

  const ranked = [...candidates].sort(
    (a, b) =>
      a.advisories.length - b.advisories.length ||
      a.distanceFromBaseline - b.distanceFromBaseline ||
      a.directionId.localeCompare(b.directionId),
  )
  const best = ranked[0]!
  return {
    directionId: best.directionId,
    reason:
      `${best.label} carries ${best.advisories.length} advisory finding(s) and ` +
      `departs least from the charter's own values ` +
      `(${best.distanceFromBaseline} of ${best.plan.tokens.length} tokens changed). ` +
      `No tier-2 judge ran, so this is an ordering by countable facts, not taste — ` +
      `the design decision is yours.`,
    basis: 'deterministic',
  }
}

export async function runFanOut(opts: FanOutOptions): Promise<FanOutResult> {
  const log = opts.log ?? (() => {})
  const judge = opts.judge ?? abstainingJudge

  const loaded = loadCharter(opts.charterPath)
  if (!loaded.ok) {
    return { ok: false, reason: loaded.findings[0]!.message, surviving: [], dropped: [] }
  }
  const { charter, compiled }: { charter: Charter; compiled: Compiled } = loaded

  // Explicit directions beat memory beats the catalogue. A refinement round
  // passes directions, and having memory drag it back toward the average
  // would make "rounder" mean "rounder, mostly, unless you usually don't".
  let preference: Preference | undefined
  let memoryWarning: string | undefined
  let remembered: Direction[] | undefined

  if (!opts.directions && opts.memory) {
    const loaded = loadMemory(opts.memory.path, opts.memory.system)
    memoryWarning = loaded.warning
    const recalled = recallPreference(loaded.memory)
    if (recalled) {
      preference = recalled
      remembered = directionsFromPreference(recalled) ?? undefined
      log(
        `memory    ${recalled.samples} past decision(s) · offers re-centred on ` +
          Object.entries(recalled.rungs)
            .map(([axis, rung]) => `${axis} ${rung}`)
            .join(', '),
      )
    }
  }
  if (memoryWarning) log(`memory    ${memoryWarning}`)

  const directions = opts.directions ?? remembered ?? DIRECTIONS
  const fan = planDirections({ brief: opts.brief, compiled }, directions)
  if (!fan.ok) return { ok: false, reason: fan.reason, surviving: [], dropped: [] }

  // The recipe's own values — the charter's neutral reading of this component.
  const baseline = planComponent({ brief: opts.brief, compiled })
  const baselinePlan = baseline.ok ? baseline.plan : fan.candidates[0]!.plan

  log(`fan-out   ${fan.candidates.length} directions · ${fan.candidates[0]!.plan.displayName}`)

  const surviving: Candidate[] = []
  const dropped: FanOutResult['dropped'] = []
  const root = resolve(opts.artefactRoot)
  mkdirSync(root, { recursive: true })

  for (const { direction, plan } of fan.candidates) {
    const artefactDir = join(root, direction.id)
    rmSync(artefactDir, { recursive: true, force: true })
    mkdirSync(artefactDir, { recursive: true })

    const staged = await stageAndCheck({
      plan,
      charter,
      compiled,
      outDir: opts.outDir,
      packageName: opts.packageName,
      skipRendered: opts.skipRendered,
      screenshotDir: join(artefactDir, 'shots'),
      log: (line) => log(`  ${direction.id.padEnd(11)} ${line}`),
    })

    try {
      const blocking = staged.findings.filter((f) => f.severity <= 1)
      const advisories = staged.findings.filter((f) => f.severity > 1)

      if (blocking.length) {
        dropped.push({
          id: direction.id,
          label: direction.label,
          reason:
            `${blocking.length} blocking finding(s) that could not be repaired. ` +
            `An option nobody can use is not an option.`,
          blocking,
        })
        rmSync(artefactDir, { recursive: true, force: true })
        continue
      }

      // Keep the sources: the preview is built from them, and the run may not
      // be resumed until tomorrow.
      cpSync(join(staged.dir, 'src'), join(artefactDir, 'src'), { recursive: true })

      // Tier 2 only ever sees survivors.
      const verdict = await judge.judge(
        buildJudgeInput({
          component: plan.name,
          ariaPattern: plan.ariaPattern,
          charter: {
            name: charter.name,
            density: charter.intent.density,
            qualityFloor: charter.constraints.qualityFloor,
          },
          stories: staged.stories.flatMap((story) =>
            charter.color.schemes.map((scheme) => ({
              ...story,
              scheme,
              screenshot: join(artefactDir, 'shots', `${story.id}--${scheme}.png`),
            })),
          ),
          tokens: plan.tokens.map((t) => ({ name: t.name, value: t.value })),
        }),
      )

      let previewUrl: string | undefined
      let previewError: string | undefined
      if (opts.preview) {
        const built = await buildPreview({
          componentDir: join(artefactDir, 'src', plan.name),
          componentName: plan.name,
          tokensCss: emitCss(compiled),
          outDir: join(artefactDir, 'preview'),
          modulesDir: toolingModules(),
          frameAncestors: opts.preview.frameAncestors ?? ["'self'"],
        })
        previewError = built.error
        if (!built.error) {
          const path = relative(resolve(opts.preview.root), join(artefactDir, 'preview'))
            .split(/[\\/]/)
            .join('/')
          previewUrl = `${opts.preview.origin.replace(/\/$/, '')}/${path}/index.html`
        }
      }

      surviving.push({
        directionId: direction.id,
        rungs: direction.rungs,
        previewUrl,
        previewError,
        label: direction.label,
        rationale: direction.rationale,
        plan,
        blocking,
        advisories,
        verdict,
        artefactDir,
        distanceFromBaseline: distanceFrom(baselinePlan, plan),
      })
    } finally {
      rmSync(staged.dir, { recursive: true, force: true })
    }
  }

  log(`gate      ${surviving.length} of ${fan.candidates.length} directions cleared`)

  if (!surviving.length) {
    return {
      ok: false,
      component: baselinePlan.name,
      displayName: baselinePlan.displayName,
      reason:
        'Every direction failed the deterministic gate. Nothing is shown rather ' +
        'than something broken.',
      surviving,
      dropped,
    }
  }

  const distinctness = measureDistinctness(surviving)

  // Identical options are not options. Collapse rather than ask.
  const offered =
    distinctness.tokens === 0 && surviving.length > 1 ? [surviving[0]!] : surviving

  log(
    `distinct  ${distinctness.tokens} token(s) differ across ${offered.length} option(s)`,
  )

  return {
    ok: true,
    component: baselinePlan.name,
    displayName: baselinePlan.displayName,
    surviving: offered,
    dropped,
    // The remembered position leads, when it is still on the table. It is a
    // record of what this project chose, never a claim that it is right.
    recommendation:
      preference && offered.some((c) => c.directionId === 'remembered')
        ? { ...rememberedRecommendation(preference), basis: 'deterministic' as const }
        : recommend(offered),
    distinctness,
    preference,
    memoryWarning,
  }
}
