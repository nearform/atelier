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
 * > **Not verified against a live model.** Every path *around* this call is
 * > exercised by `packages/critic/test/model-judge.test.ts` with a scripted
 * > double — malformed output, scores off the scale, refusals, timeouts — and
 * > all of them abstain rather than inventing a score. What has never run is
 * > the call itself: the environment this was built in had no working key.
 * > The first thing to do with one is `pnpm --filter @atelier/engine judge`.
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

export function createCriticAgent(model: string = DEFAULT_JUDGE_MODEL): Agent {
  return new Agent({
    id: 'critic',
    name: 'critic',
    instructions: CRITIC_INSTRUCTIONS,
    model,
  })
}

/**
 * Adapt a Mastra agent to the narrow interface `@atelier/critic` asks for.
 *
 * This is the whole provider surface of the product: one `generate` call with
 * images and a schema. Keeping it this small is what lets the judge be
 * swapped, stubbed or removed without touching a check.
 */
export function judgeModelFromAgent(agent: Agent, id: string): JudgeModel {
  return {
    id,
    async generate(request: JudgeModelRequest): Promise<unknown> {
      const result = (await agent.generate(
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
