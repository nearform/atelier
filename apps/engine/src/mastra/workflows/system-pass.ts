/**
 * The system pass as a Mastra workflow.
 *
 *   propose three looks  →  choose one  ⟲  →  lock the charter
 *
 * The component pass's shape, one level up, and the same rules: a look that
 * cannot satisfy its own constraints is never shown, the recommendation says
 * what it rests on, and the run suspends durably so the decision can be made
 * tomorrow.
 *
 * What is different is the weight of the decision. A component can be
 * regenerated; the charter chosen here is what every component afterwards is
 * an expression of. That is why the specimen matters more than the payload —
 * nobody can judge a design system from a list of numbers.
 */
import { createStep, createWorkflow } from '@mastra/core/workflows'
import { join } from 'node:path'
import { z } from 'zod'
import { ChooseLookResumeSchema, ChooseLookSuspendSchema } from '@atelier/contracts'
import { CharterSchema } from '@atelier/charter'
import { lockCharter, runSystemPass } from '@atelier/pipeline'

export const SystemInputSchema = z.object({
  name: z.string().min(1),
  /** The brand colour as the user knows it. Hex in, OKLCH in the charter. */
  brand: z.string().optional(),
  sans: z.array(z.string()).optional(),
  mono: z.array(z.string()).optional(),
  /** Durable home for the specimens, which outlive the suspension. */
  artefactRoot: z.string(),
  /** Where the locked charter is written. */
  charterOut: z.string(),
  previewOrigin: z.string().optional(),
  studioOrigin: z.string().default('http://localhost:3000'),
})

const SystemStateSchema = SystemInputSchema.extend({
  payload: ChooseLookSuspendSchema,
  /**
   * The charters behind the cards.
   *
   * Carried in the snapshot rather than recomputed on resume. The
   * deterministic archetypes would reproduce exactly, but a model-produced
   * look would not — and a system pass that silently locked a *different*
   * charter from the one somebody looked at is the worst bug this product
   * could have.
   */
  charters: z.record(z.string(), CharterSchema),
  done: z.boolean(),
  failed: z.boolean(),
  failure: z.string().optional(),
  chosenId: z.string().optional(),
})

export const SystemOutputSchema = z.object({
  ok: z.boolean(),
  look: z.string().optional(),
  charterPath: z.string().optional(),
  outcome: z.string(),
})

const propose = createStep({
  id: 'propose-looks',
  inputSchema: SystemInputSchema,
  outputSchema: SystemStateSchema,
  execute: async ({ inputData, writer }) => {
    const result = runSystemPass({
      brief: {
        name: inputData.name,
        brand: inputData.brand,
        sans: inputData.sans,
        mono: inputData.mono,
      },
      artefactRoot: inputData.artefactRoot,
      specimens: inputData.previewOrigin
        ? { origin: inputData.previewOrigin, root: inputData.artefactRoot }
        : undefined,
      log: (line) => void writer?.write?.({ type: 'progress', payload: { line } }),
    })

    const payload = {
      kind: 'choose-look' as const,
      system: inputData.name,
      looks: result.looks.map((look) => ({
        id: look.id,
        label: look.label,
        rationale: look.rationale,
        specimenUrl: look.specimenUrl,
      })),
      dropped: result.dropped.map((dropped) => ({
        id: dropped.id,
        label: dropped.label,
        reason: dropped.reason,
        blocking: dropped.problems.map((message) => ({
          rule: 'charter',
          severity: 0 as const,
          message,
          fix: 'Relax the constraint, or choose a look that can satisfy it.',
        })),
      })),
      families: result.distinctness.families as string[],
      note: result.distinctness.note,
      recommendation: result.recommendation ?? {
        directionId: '',
        reason: '',
        basis: 'deterministic' as const,
      },
    }

    return {
      ...inputData,
      payload,
      charters: Object.fromEntries(result.looks.map((look) => [look.id, look.charter])),
      done: !result.ok,
      failed: !result.ok,
      failure: result.reason,
      chosenId: undefined,
    }
  },
})

const chooseLook = createStep({
  id: 'choose-look',
  inputSchema: SystemStateSchema,
  outputSchema: SystemStateSchema,
  suspendSchema: ChooseLookSuspendSchema,
  resumeSchema: ChooseLookResumeSchema,
  execute: async ({ inputData, resumeData, suspend }) => {
    if (inputData.done || inputData.failed) return inputData
    if (!resumeData) return await suspend(inputData.payload)

    if (resumeData.action === 'accept') {
      return {
        ...inputData,
        done: true,
        chosenId: resumeData.lookId ?? inputData.payload.recommendation.directionId,
      }
    }

    // regenerate — and with seeded archetypes there is nothing new to produce.
    //
    // Re-running would burn a round to render the same three specimens. So
    // the loop goes round, the same payload comes back, and it carries the
    // reason: a dead end dressed as a button is worse than a plain no.
    return {
      ...inputData,
      done: false,
      payload: {
        ...inputData.payload,
        note:
          'These are the same three looks. They come from seeded archetypes, ' +
          'not from a model, so regenerating produces exactly what you are ' +
          'looking at. A model-backed charterAgent is what makes this button ' +
          'do something.',
      },
    }
  },
})

const lock = createStep({
  id: 'lock-charter',
  inputSchema: SystemStateSchema,
  outputSchema: SystemOutputSchema,
  execute: async ({ inputData }) => {
    if (inputData.failed || !inputData.chosenId) {
      return {
        ok: false,
        outcome: inputData.failure ?? 'No look was chosen, so no charter was written.',
      }
    }

    const charter = inputData.charters[inputData.chosenId]
    if (!charter) {
      return {
        ok: false,
        outcome: `"${inputData.chosenId}" is not one of the looks that was offered.`,
      }
    }

    const charterPath = lockCharter(charter, inputData.charterOut)
    return {
      ok: true,
      look: inputData.chosenId,
      charterPath,
      outcome:
        `Locked the ${inputData.chosenId} look as ${charterPath}. Every ` +
        `component generated from here is an expression of it.`,
    }
  },
})

export const systemPass = createWorkflow({
  id: 'system-pass',
  inputSchema: SystemInputSchema,
  outputSchema: SystemOutputSchema,
})
  .then(propose)
  .dountil(chooseLook, async ({ inputData }) => inputData.done)
  .then(lock)
  .commit()
