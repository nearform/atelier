/**
 * `criticAgent` — the only agent in this product that has an opinion.
 *
 * Its instructions are the rubric from `@atelier/critic`, not a copy of it:
 * the scorer, the studio's explanation of what a score means, and
 * docs/06 all read the same text, because three copies of a rubric is three
 * rubrics.
 *
 * The model is addressed by string, so there is no provider package in this
 * repository and no API client to keep up to date. Mastra resolves it and
 * reads `ANTHROPIC_API_KEY` from the environment.
 *
 * > **Verified against a live model on 2026-12-03.** `pnpm --filter
 * > @atelier/engine judge 5` put the same 30 captured states to
 * > `claude-opus-5-5` five times: zero spread on hierarchy, clarity and craft,
 * > one point on the composite. So the call works, the schema holds, and the
 * > judge does not wobble when asked twice — docs/08 open question 3.
 * >
 * > The failure paths are still only exercised by a scripted double in
 * > `packages/critic/test/model-judge.test.ts` — malformed output, scores off
 * > the scale, refusals, timeouts — and all of them abstain rather than
 * > inventing a score. A live refusal has never been seen.
 */
import { Agent } from '@mastra/core/agent'
import { z } from 'zod'
import {
  CRITIC_INSTRUCTIONS,
  type JudgeImage, type JudgeModel, type JudgeModelRequest,
} from '@atelier/critic'

/** Judgement is the whole job, so this is the one place to spend the capable model. */
export const DEFAULT_JUDGE_MODEL = 'anthropic/claude-opus-5-5'

/** What the judge must return. Checked again in the critic, against the rubric. */
export const VerdictOutputSchema = z.object({
  hierarchy: z.number().min(0).max(10),
  clarity: z.number().min(0).max(10),
  craft: z.number().min(0).max(10),
  score: z.number().min(0).max(100),
  reason: z.string(),
  findings: z
    .array(
      z.object({
        rule: z.string(),
        severity: z.number().int().min(0).max(3),
        message: z.string(),
        fix: z.string(),
      }),
    )
    .default([]),
})

/**
 * The rubric, marked cacheable.
 *
 * It is the one byte-identical thing in every judge call and the largest
 * single piece of the prompt — about 840 of roughly 2,100 input tokens. Above
 * Claude Opus 5.5's 512-token minimum, so it caches; below it the marker
 * would be accepted and silently do nothing.
 *
 * Caching is a *prefix* match, so this only works while the rubric stays the
 * leading, unchanging part of the request. A timestamp, a run id or a per-call
 * line added anywhere before or inside it would invalidate every call without
 * raising anything. The defence is not vigilance: `model_call.cached_input_tokens`
 * is recorded per call and both readers report a zero as a finding.
 *
 * The 5-minute TTL is the right one for how the judge is used — a pass judges
 * its surviving directions back to back — and it breaks even at two calls,
 * where the 1-hour TTL would need three.
 */
export function createCriticAgent(model: string = DEFAULT_JUDGE_MODEL): Agent {
  return new Agent({
    id: 'critic',
    name: 'critic',
    instructions: {
      role: 'system',
      content: CRITIC_INSTRUCTIONS,
      providerOptions: { anthropic: { cacheControl: { type: 'ephemeral' } } },
    },
    model,
  })
}

/**
 * Told after every attempt on the provider, successful or not.
 *
 * `result` is the raw generate result, so the recorder — not this file — owns
 * the question of where usage lives on it. That keeps the provider shape in
 * one place (`cost/usage.ts`) instead of two.
 */
export type CallRecorder = (attempt: {
  model: string
  subject: string
  ok: boolean
  error?: string
  ms: number
  result?: unknown
}) => Promise<void>

/**
 * Adapt a Mastra agent to the narrow interface `@atelier/critic` asks for.
 *
 * This is the whole provider surface of the product: one `generate` call with
 * images and a schema. Keeping it this small is what lets the judge be
 * swapped, stubbed or removed without touching a check.
 *
 * It is also the only place that knows a call happened, which is why the
 * ledger hangs here rather than in the critic: `@atelier/critic` must not
 * learn what a token costs.
 *
 * A failed call is recorded too, then rethrown unchanged — the critic turns
 * it into an abstention. A ledger that only saw successes would report a run
 * that spent four minutes failing as a run that cost nothing.
 */
export function judgeModelFromAgent(
  agent: Agent,
  id: string,
  record?: CallRecorder,
): JudgeModel {
  return {
    id,
    async generate(request: JudgeModelRequest): Promise<unknown> {
      const started = Date.now()
      const book = async (ok: boolean, result?: unknown, error?: unknown) => {
        if (!record) return
        try {
          await record({
            model: id,
            subject: request.subject,
            ok,
            error: error === undefined ? undefined : String((error as Error)?.message ?? error),
            ms: Date.now() - started,
            result,
          })
        } catch (bookError) {
          // A verdict already paid for must not be thrown away because the
          // ledger would not write. Loud on stderr, because a dropped row is
          // otherwise invisible: nothing downstream can tell the difference
          // between a call that was never made and one that was never booked.
          console.error(
            `[cost] failed to record a ${id} call for ${request.subject}: ` +
              `${(bookError as Error).message}`,
          )
        }
      }

      let result: { object?: unknown; text?: string }
      try {
        result = (await agent.generate(
          [
            {
              role: 'user',
              content: [
                { type: 'text', text: request.prompt },
                ...request.images.flatMap((image: JudgeImage) => [
                  { type: 'text', text: image.caption },
                  {
                    type: 'image',
                    image: `data:${image.mediaType};base64,${image.base64}`,
                    mimeType: image.mediaType,
                  },
                ]),
              ],
            },
          ] as never,
          { structuredOutput: { schema: VerdictOutputSchema } } as never,
        )) as { object?: unknown; text?: string }
      } catch (error) {
        await book(false, undefined, error)
        throw error
      }

      await book(true, result)

      // Prefer the parsed object; fall back to the text. Both shapes exist
      // across Mastra versions, and a judge whose answer is unreadable must
      // reach the critic as *unreadable* — where it becomes an abstention —
      // rather than being thrown here as a crash in the middle of a pass.
      if (result.object !== undefined) return result.object
      if (typeof result.text === 'string') {
        try {
          return JSON.parse(result.text)
        } catch {
          return result.text
        }
      }
      return result
    },
  }
}
