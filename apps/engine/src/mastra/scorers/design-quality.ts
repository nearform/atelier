/**
 * The judge, registered as a Mastra scorer.
 *
 * Registering it means its results land in storage and become queryable
 * history rather than a log line — which is what makes "is this judge stable
 * across runs" answerable later rather than only in a one-off script
 * (open question 3 in docs/08).
 *
 * The scorer and `createModelJudge` are the same judgement reached two ways:
 * the judge is what the *pass* calls and must degrade to an abstention, the
 * scorer is what *observability* calls. They share the rubric and the schema.
 */
import { createScorer } from '@mastra/core/evals'
import { CRITIC_INSTRUCTIONS } from '@atelier/critic'
import { RUBRIC_AXES } from '@atelier/contracts'
import { DEFAULT_JUDGE_MODEL, VerdictOutputSchema } from '../agents/critic.js'

export function createDesignQualityScorer(model: string = DEFAULT_JUDGE_MODEL) {
  return createScorer({
    id: 'design-quality',
    description:
      'Judges a rendered component on hierarchy, clarity and craft. Advisory: ' +
      'the deterministic gate has already passed, and a P0 never reaches here.',
    judge: { model, instructions: CRITIC_INSTRUCTIONS },
  })
    .analyze({
      description: 'Score the three axes and list findings.',
      outputSchema: VerdictOutputSchema,
      createPrompt: ({ run }) =>
        [
          'Judge the component in the attached run on hierarchy, clarity and',
          'craft, against the rubric in your instructions.',
          '',
          JSON.stringify(run.input ?? {}, null, 2),
        ].join('\n'),
    })
    .generateScore(({ results }) => {
      // A single number out of 100 for the card, from the three axes that
      // mean something. The axes travel with it — a 70 that is 9/9/4 and a 70
      // that is 7/7/7 are different components, and only one has a problem.
      const analysis = results.analyzeStepResult
      const total = RUBRIC_AXES.reduce((sum, axis) => sum + analysis[axis], 0)
      return Math.round((total / (RUBRIC_AXES.length * 10)) * 100)
    })
}
