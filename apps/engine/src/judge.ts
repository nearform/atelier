/**
 * Which judge this process has.
 *
 * One function, so there is exactly one place that decides whether tier 2
 * happens — and so the answer when it does not is always the same: the
 * abstaining judge, which returns no scores at all (ADR-0016).
 *
 * Configuration is an environment variable, not a flag threaded through the
 * workflow, because the alternative is a run that silently judged when the
 * person thought it had not, or the reverse.
 */
import type { Judge } from '@atelier/critic'
import { abstainingJudge, createModelJudge } from '@atelier/critic'
import { recorderFor, type CallContext } from './cost/recorder.js'
import { DEFAULT_JUDGE_MODEL, createCriticAgent, judgeModelFromAgent } from './mastra/agents/critic.js'

export type JudgeChoice = {
  judge: Judge
  /** Said out loud wherever a verdict is shown, so the absence is legible. */
  note: string
}

export function judgeFromEnv(
  env: NodeJS.ProcessEnv = process.env,
  context: CallContext = { step: 'judge' },
): JudgeChoice {
  const model = env.ATELIER_JUDGE_MODEL ?? DEFAULT_JUDGE_MODEL

  if (!env.ANTHROPIC_API_KEY) {
    return {
      judge: abstainingJudge,
      note:
        'No ANTHROPIC_API_KEY, so tier 2 is not running. The deterministic ' +
        'gate is unchanged: everything offered has cleared contrast, target ' +
        'size, ARIA, focus, token discipline and its keyboard contract.',
    }
  }

  // Every call the judge makes is booked. The recorder is built here, next to
  // the decision to have a judge at all, so there is no configuration under
  // which the product calls a model and does not write down what it cost.
  return {
    judge: createModelJudge({
      model: judgeModelFromAgent(createCriticAgent(model), model, recorderFor(context)),
    }),
    note: `Tier 2 is judged by ${model}. Every call is recorded in model_call.`,
  }
}
