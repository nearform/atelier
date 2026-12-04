/**
 * The judge, when there is a model behind it.
 *
 * ## The rule this file exists to enforce
 *
 * **A model failure never becomes a score.** Every way this can go wrong —
 * malformed output, scores outside the scale, a refusal, a timeout, a network
 * error, no screenshots to look at — returns an *abstention carrying the
 * reason*. Not a zero, not a default of 7, not last-known-good.
 *
 * That is ADR-0016 applied to the implementation rather than to the absence of
 * one. A fabricated score is worse than no score, because the recommendation
 * ranks on it and the studio prints it next to the word "Hierarchy", and
 * nobody downstream can tell it apart from a judgement.
 *
 * ## No provider in here
 *
 * The model arrives as a narrow interface. `@atelier/critic` has no API client
 * and no provider dependency, which keeps the deterministic checks — the part
 * that must run in CI with no key — free of all of it, and makes every path
 * below testable with a scripted double.
 */
import { JudgedVerdictSchema, type Verdict } from '@atelier/contracts'
import { readFileSync } from 'node:fs'
import { extname } from 'node:path'
import type { Judge, JudgeInput, JudgeStory } from './judge.js'
import { CRITIC_INSTRUCTIONS } from './rubric.js'

export type JudgeImage = { mediaType: string; base64: string; caption: string }

export type JudgeModelRequest = {
  /** The rubric. Stable across calls, so a provider can cache it. */
  instructions: string
  /** What to look at, and what it is. */
  images: JudgeImage[]
  /** The facts that are not in the pictures. */
  prompt: string
  /**
   * What is being judged, for whoever is keeping books on the adapter.
   *
   * The critic has no use for it — the component name is already in the
   * prompt. It is here so the adapter can label a cost row without parsing
   * the prompt back apart, which is the kind of thing that works until a
   * sentence is reworded.
   */
  subject: string
}

/**
 * Whatever can look at images and return an object.
 *
 * Deliberately not a Mastra agent, an AI SDK model, or an HTTP client. The
 * adapter lives in `apps/engine`, where the provider dependency belongs.
 */
export type JudgeModel = {
  id: string
  generate(request: JudgeModelRequest): Promise<unknown>
}

export type ModelJudgeOptions = {
  model: JudgeModel
  /**
   * How many screenshots to send.
   *
   * There is still a budget: forty pictures of a button is an invitation to
   * comment on whichever one happened to be last. But the budget is no longer
   * eight. Eight was chosen to control cost, and ADR-0029 measured that
   * images are not where the cost is — output is about four fifths of a call,
   * and a screenshot of a button is worth roughly fifty input tokens.
   *
   * Sixteen is what full coverage of the largest component in the catalogue
   * costs: a Button is four variants at rest in two schemes (8) plus its four
   * other states in two schemes (8). Every other component's entire matrix is
   * twelve pictures or fewer, so sixteen shows all of it.
   */
  maxImages?: number
  /** Abstain rather than hang. The loop has a person waiting at the end of it. */
  timeoutMs?: number
}

const DEFAULT_MAX_IMAGES = 16
const DEFAULT_TIMEOUT_MS = 90_000

const MEDIA_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
}

const abstain = (reason: string): Verdict => ({
  source: 'abstained',
  reason,
  findings: [],
})

/** The component untouched: the state it sits in before anyone does anything. */
const RESTING = new Set(['default', 'off', 'unchecked', 'empty'])

/**
 * How badly a state wants to be seen, once resting states are covered.
 *
 * Disabled and focus-visible first because the rubric's own bands say that is
 * where the marks are lost. Everything else after, alphabetically, so the
 * choice is reproducible rather than source-order dependent.
 */
const urgency = (state: string): number =>
  state === 'disabled' ? 0 : state === 'focus-visible' ? 1 : 2

/**
 * Which stories to show.
 *
 * **This is a coverage problem, not a ranking problem**, and treating it as a
 * ranking is what the first version got wrong. It sorted every story by how
 * interesting its state was and took the first eight. For a Button — four
 * variants, two schemes — the eight resting shots filled the budget exactly,
 * so hover, focus, active and disabled were never sent. For a Switch, the
 * casualty was `on`. The judge was shown a switch that is never on and asked
 * whether it reads clearly.
 *
 * It said what you would expect. Three refinement judgements out of three
 * docked clarity and craft because *"only the default state was rendered"* —
 * which was false, and which nothing in the request contradicted. That is the
 * sampler's finding, not the component's.
 *
 * So the budget is spent on two coverage goals instead:
 *
 * 1. **Every variant at rest, in both schemes.** Hierarchy is a comparison
 *    between variants; you cannot make it from one picture.
 * 2. **Every other state, in both schemes, once.** One variant is enough to
 *    answer "is there a focus ring and does it differ from hover" — repeating
 *    it per variant buys nothing.
 *
 * When both fit, both are taken whole and anything left over is filled in
 * rank order. When they do not, neither may starve the other: each is
 * guaranteed half the budget, and whichever needs less than half gives its
 * surplus to the other. Under the old code the first goal took everything and
 * the second got nothing, silently.
 *
 * Deterministic throughout, so two runs on the same component look at the
 * same pictures and a difference in score is the judge's, not the sampler's.
 */
export function selectStories(stories: JudgeStory[], limit: number): JudgeStory[] {
  if (limit <= 0) return []

  const resting = stories.filter((story) => RESTING.has(story.state))
  const rest = stories.filter((story) => !RESTING.has(story.state))

  // Order within each goal. Resting goes variant-major so that a budget too
  // small for every variant still shows the ones it does show in *both*
  // schemes — a verdict on one scheme is half a verdict.
  const restingOrder = [...resting].sort(
    (a, b) =>
      a.variant.localeCompare(b.variant) ||
      a.scheme.localeCompare(b.scheme) ||
      a.id.localeCompare(b.id),
  )

  // One representative per state per scheme, most-wanted state first.
  const seen = new Set<string>()
  const stateOrder = [...rest]
    .sort(
      (a, b) =>
        urgency(a.state) - urgency(b.state) ||
        a.state.localeCompare(b.state) ||
        a.scheme.localeCompare(b.scheme) ||
        a.variant.localeCompare(b.variant) ||
        a.id.localeCompare(b.id),
    )
    .filter((story) => {
      const key = `${story.state}--${story.scheme}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })

  // Split the budget. The max() is what stops either goal starving the other:
  // a goal is cut to half the budget only when the other one actually needs
  // the room, and never below half.
  const half = Math.floor(limit / 2)
  const restingBudget = Math.min(
    restingOrder.length,
    Math.max(half, limit - stateOrder.length),
  )
  const stateBudget = limit - restingBudget

  const picked = [...restingOrder.slice(0, restingBudget), ...stateOrder.slice(0, stateBudget)]

  // Whatever is still unspent goes to the stories neither goal reached —
  // the same state on another variant, usually. Better a full budget than a
  // tidy one.
  if (picked.length < limit) {
    const taken = new Set(picked.map((story) => `${story.id}--${story.scheme}`))
    for (const story of [...restingOrder, ...rest]) {
      if (picked.length >= limit) break
      const key = `${story.id}--${story.scheme}`
      if (taken.has(key)) continue
      taken.add(key)
      picked.push(story)
    }
  }

  // Resting first in what the judge actually sees: the eye goes to the first
  // picture, and the first picture should be the component at rest.
  return picked.sort(
    (a, b) =>
      Number(!RESTING.has(a.state)) - Number(!RESTING.has(b.state)) ||
      urgency(a.state) - urgency(b.state) ||
      a.variant.localeCompare(b.variant) ||
      a.scheme.localeCompare(b.scheme) ||
      a.id.localeCompare(b.id),
  )
}

function loadImages(stories: JudgeStory[]): { images: JudgeImage[]; missing: number } {
  const images: JudgeImage[] = []
  let missing = 0

  for (const story of stories) {
    const mediaType = MEDIA_TYPES[extname(story.screenshot).toLowerCase()]
    if (!mediaType) {
      missing += 1
      continue
    }
    try {
      images.push({
        mediaType,
        base64: readFileSync(story.screenshot).toString('base64'),
        caption: `${story.variant} · ${story.state} · ${story.scheme}`,
      })
    } catch {
      // A screenshot that is not on disk is a gap in what the judge saw, and
      // the judge is told how many rather than silently shown fewer.
      missing += 1
    }
  }

  return { images, missing }
}

/**
 * The facts that are not visible in a screenshot.
 *
 * Including, since the sampler was measured, **how much of the matrix the
 * pictures represent**. The prompt used to say only how many states were in
 * front of the judge, never how many existed, so a judge shown eight resting
 * shots had no way to know that thirty-two others had been rendered and had
 * passed. It concluded, reasonably, that they had not been — and marked the
 * component down for it, every time. The sentence below is the correction,
 * and it is cheap: a judge told what it cannot see stops inventing a reason
 * for the gap.
 */
export function renderPrompt(input: JudgeInput, shown: number, missing: number): string {
  const floor = Object.entries(input.charter.qualityFloor)
    .map(([axis, value]) => `${axis} ${value}`)
    .join(', ')

  const rendered = input.stories.length
  const unseen = Math.max(0, rendered - shown)

  return [
    `Component: ${input.component}`,
    `Claimed ARIA pattern: ${input.ariaPattern}`,
    `Design system: ${input.charter.name}`,
    input.charter.density ? `Intended density: ${input.charter.density}` : '',
    `The system's quality floor is ${floor} out of 10.`,
    '',
    `This component was rendered in ${rendered} state(s) across both colour ` +
      `schemes, and every one of them cleared the blocking deterministic ` +
      `checks: contrast, target size, focus indicators, token discipline and ` +
      `its keyboard contract.`,
    `You are shown ${shown} of them.`,
    unseen
      ? `The other ${unseen} were rendered and checked; they are simply not in ` +
        `front of you. Judge what you can see. Do not mark the component down ` +
        `for states you were not shown.`
      : '',
    missing ? `A further ${missing} could not be captured at all.` : '',
    '',
    'The component resolves these tokens. Every value is a reference into the',
    'design system, never a literal:',
    ...input.tokens.map((token) => `  ${token.name}: ${token.value}`),
  ]
    .filter(Boolean)
    .join('\n')
}

/**
 * A judge backed by a model.
 *
 * Returns a `Verdict`, and the only way it returns a scored one is if a model
 * produced scores that parse and sit in range.
 */
export function createModelJudge(opts: ModelJudgeOptions): Judge {
  const maxImages = opts.maxImages ?? DEFAULT_MAX_IMAGES
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS

  return {
    id: `model:${opts.model.id}`,

    async judge(input: JudgeInput): Promise<Verdict> {
      const chosen = selectStories(input.stories, maxImages)
      const { images, missing } = loadImages(chosen)

      if (images.length === 0) {
        // Nothing was rendered, so there is nothing to have an opinion about.
        return abstain(
          'No screenshot of this component could be read, so there was nothing ' +
            'for a judge to look at. The deterministic gate still passed.',
        )
      }

      const request: JudgeModelRequest = {
        instructions: CRITIC_INSTRUCTIONS,
        images,
        prompt: renderPrompt(input, images.length, missing),
        subject: input.component,
      }

      let raw: unknown
      try {
        raw = await withTimeout(opts.model.generate(request), timeoutMs)
      } catch (error) {
        return abstain(
          `The judge did not answer (${(error as Error).message}). Everything ` +
            `shown here still cleared the deterministic gate; the taste ` +
            `judgement simply did not happen.`,
        )
      }

      const parsed = JudgedVerdictSchema.safeParse(
        typeof raw === 'object' && raw !== null ? { source: 'judge', ...raw } : raw,
      )
      if (!parsed.success) {
        // Including scores outside 0–10: a judge that returns 97 for hierarchy
        // has not understood the scale, and averaging it in would be worse
        // than not having asked.
        return abstain(
          `The judge's answer did not fit the rubric ` +
            `(${parsed.error.issues[0]?.message ?? 'unparseable'}), so it is ` +
            `not being shown as a score.`,
        )
      }

      return parsed.data
    },
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out after ${ms}ms`)), ms)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error) => {
        clearTimeout(timer)
        reject(error as Error)
      },
    )
  })
}
