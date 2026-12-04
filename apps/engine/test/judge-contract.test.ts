import { describe, expect, test } from 'vitest'
import { CRITIC_INSTRUCTIONS } from '@atelier/critic'
import {
  DEFAULT_JUDGE_MODEL, VerdictOutputSchema, createCriticAgent, judgeModelFromAgent,
} from '../src/mastra/agents/critic.js'
import { createDesignQualityScorer } from '../src/mastra/scorers/design-quality.js'
import { judgeFromEnv } from '../src/judge.js'

/**
 * The Mastra surface the judge stands on, asserted without calling a model.
 *
 * ADR-0003 took a dependency on a framework that moves quickly, and the
 * mitigation was always going to be this: name the pieces we rely on, so an
 * upgrade that moves them fails here rather than the first time somebody runs
 * a pass with a key.
 *
 * Constructing an agent makes no request, so all of this runs in CI with no
 * key — which is docs/07's rule that a model call never gates a pull request.
 */
describe('the critic agent', () => {
  test('builds against a model named by string, with no provider package', () => {
    // Mastra resolves `anthropic/claude-opus-5-5` itself. If that stops being
    // true, this throws, and the fix is a provider dependency rather than a
    // mystery 400 in the middle of a component pass.
    const agent = createCriticAgent()
    expect(agent).toBeDefined()
    expect(typeof agent.generate).toBe('function')
  })

  test('is instructed with the rubric itself, not a copy of it', async () => {
    // Three copies of a rubric is three rubrics. docs/06, the studio's
    // explanation and this agent all read the same string.
    //
    // Read through `getInstructions()`: Mastra does not keep them as a public
    // property, and an agent's instructions may be resolved per request.
    const agent = createCriticAgent()
    const instructions = (await agent.getInstructions({})) as { content?: unknown }
    expect(instructions.content).toBe(CRITIC_INSTRUCTIONS)
  })

  test('marks the rubric cacheable, because it is identical every call', async () => {
    // Worth a test rather than a comment: the marker is four lines that
    // nothing else depends on, so deleting it breaks no behaviour and no
    // type — it just quietly makes every call pay full price for the same
    // instructions again. Measured at ~66% of the input half (ADR-0029).
    const instructions = (await createCriticAgent().getInstructions({})) as unknown as {
      providerOptions?: { anthropic?: { cacheControl?: { type?: string } } }
    }
    expect(instructions.providerOptions?.anthropic?.cacheControl?.type).toBe('ephemeral')
  })

  test('spends the capable model, because judgement is the whole job', () => {
    expect(DEFAULT_JUDGE_MODEL).toBe('anthropic/claude-opus-5-5')
  })

  test('adapts to the narrow interface the critic asks for', () => {
    const model = judgeModelFromAgent(createCriticAgent(), 'probe')
    expect(model.id).toBe('probe')
    expect(typeof model.generate).toBe('function')
  })
})

describe('the scorer', () => {
  test('registers, so verdicts become queryable history rather than a log line', () => {
    const scorer = createDesignQualityScorer()
    expect(scorer.id).toBe('design-quality')
    expect(typeof scorer.run).toBe('function')
  })

  test('scores the three axes out of 100, and refuses anything off the scale', () => {
    expect(VerdictOutputSchema.safeParse({
      hierarchy: 8, clarity: 7, craft: 9, score: 80, reason: 'x',
    }).success).toBe(true)

    expect(VerdictOutputSchema.safeParse({
      hierarchy: 97, clarity: 7, craft: 9, score: 80, reason: 'x',
    }).success).toBe(false)
  })
})

describe('which judge a process has', () => {
  test('without a key, the one that abstains', () => {
    const { judge, note } = judgeFromEnv({} as NodeJS.ProcessEnv)
    expect(judge.id).toBe('abstaining')
    // And it says what still held, rather than only what did not happen.
    expect(note).toMatch(/deterministic gate is unchanged/)
    expect(note).toMatch(/keyboard contract/)
  })

  test('with a key, the one backed by a model — and building it calls nothing', () => {
    const { judge, note } = judgeFromEnv({
      ANTHROPIC_API_KEY: 'sk-ant-not-a-real-key',
    } as NodeJS.ProcessEnv)

    expect(judge.id).toMatch(/^model:anthropic\//)
    expect(note).toMatch(/judged by anthropic\/claude-opus-5-5/)
  })

  test('the model is overridable without touching code', () => {
    const { judge } = judgeFromEnv({
      ANTHROPIC_API_KEY: 'sk-ant-not-a-real-key',
      ATELIER_JUDGE_MODEL: 'anthropic/claude-haiku-5-5',
    } as NodeJS.ProcessEnv)
    expect(judge.id).toBe('model:anthropic/claude-haiku-5-5')
  })
})
