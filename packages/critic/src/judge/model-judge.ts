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
   * A component with four variants across six states in two schemes is 48
   * images. Sending all of them costs a great deal and judges worse: the
   * signal for "does my eye go to the right place" is in the resting states,
   * and forty pictures of a button is an invitation to comment on whichever
   * one happened to be last.
   */
  maxImages?: number
  /** Abstain rather than hang. The loop has a person waiting at the end of it. */
  timeoutMs?: number
}

const DEFAULT_MAX_IMAGES = 8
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

/**
 * Which stories to show.
 *
 * Resting states first, one per variant per scheme, because that is where
 * hierarchy and clarity live. Then the states most often under-designed —
 * disabled, then focus-visible — which is where the rubric's own bands say
 * the marks are lost. Deterministic, so two runs on the same component look
 * at the same pictures and a difference in score is the judge's, not the
 * sampler's.
 */
export function selectStories(stories: JudgeStory[], limit: number): JudgeStory[] {
  const rank = (story: JudgeStory): number => {
    if (story.state === 'default' || story.state === 'off' || story.state === 'unchecked') return 0
    if (story.state === 'disabled') return 1
    if (story.state === 'focus-visible') return 2
    return 3
  }

  return [...stories]
    .sort(
      (a, b) =>
        rank(a) - rank(b) ||
        a.scheme.localeCompare(b.scheme) ||
        a.variant.localeCompare(b.variant) ||
        a.id.localeCompare(b.id),
    )
    .slice(0, limit)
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

/** The facts that are not visible in a screenshot. */
export function renderPrompt(input: JudgeInput, shown: number, missing: number): string {
  const floor = Object.entries(input.charter.qualityFloor)
    .map(([axis, value]) => `${axis} ${value}`)
    .join(', ')

  return [
    `Component: ${input.component}`,
    `Claimed ARIA pattern: ${input.ariaPattern}`,
    `Design system: ${input.charter.name}`,
    input.charter.density ? `Intended density: ${input.charter.density}` : '',
    `The system's quality floor is ${floor} out of 10.`,
    '',
    `You are shown ${shown} rendered state(s)` +
      (missing ? `; ${missing} could not be captured and are not in front of you.` : '.'),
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
