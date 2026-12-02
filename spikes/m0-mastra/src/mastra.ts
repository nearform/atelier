/**
 * M0 probe D — durable human-in-the-loop.
 *
 * The claim under test: a workflow step can suspend, its snapshot persists to
 * storage, and a DIFFERENT PROCESS can later recover the run by id and resume
 * it. That is the mechanic Atelier's whole interaction model rests on.
 *
 * No model calls — this is workflow mechanics only.
 */
import { Mastra } from '@mastra/core'
import { createWorkflow, createStep } from '@mastra/core/workflows'
import { LibSQLStore } from '@mastra/libsql'
import { z } from 'zod'

const VariantCard = z.object({
  id: z.string(),
  label: z.string(),
  score: z.number(),
})

/** Stands in for the fan-out that generates and judges styling variants. */
const proposeVariants = createStep({
  id: 'propose-variants',
  inputSchema: z.object({ brief: z.string() }),
  outputSchema: z.object({ variants: z.array(VariantCard) }),
  execute: async ({ inputData }) => ({
    variants: [
      { id: 'a', label: `Quiet ${inputData.brief}`, score: 83 },
      { id: 'b', label: `Grounded ${inputData.brief}`, score: 91 },
      { id: 'c', label: `Expressive ${inputData.brief}`, score: 74 },
    ],
  }),
})

/** The decision point. This is the shape every Atelier suspension takes. */
const chooseVariant = createStep({
  id: 'choose-variant',
  inputSchema: z.object({ variants: z.array(VariantCard) }),

  suspendSchema: z.object({
    kind: z.literal('choose-variant'),
    variants: z.array(VariantCard),
    recommendation: z.object({ variantId: z.string(), reason: z.string() }),
  }),

  resumeSchema: z.object({
    action: z.enum(['accept', 'revise-all']),
    variantId: z.string().optional(),
    notes: z.string().optional(),
  }),

  outputSchema: z.object({
    chosenId: z.string(),
    notes: z.string().optional(),
  }),

  execute: async ({ inputData, resumeData, suspend }) => {
    if (!resumeData) {
      const best = [...inputData.variants].sort((x, y) => y.score - x.score)[0]!
      return await suspend({
        kind: 'choose-variant' as const,
        variants: inputData.variants,
        recommendation: {
          variantId: best.id,
          reason: `Highest craft score (${best.score}).`,
        },
      })
    }
    return { chosenId: resumeData.variantId ?? '', notes: resumeData.notes }
  },
})

const finish = createStep({
  id: 'finish',
  inputSchema: z.object({ chosenId: z.string(), notes: z.string().optional() }),
  outputSchema: z.object({ summary: z.string() }),
  execute: async ({ inputData }) => ({
    summary: `wrote component using variant "${inputData.chosenId}"${
      inputData.notes ? ` (notes: ${inputData.notes})` : ''
    }`,
  }),
})

export const componentPass = createWorkflow({
  id: 'component-pass',
  inputSchema: z.object({ brief: z.string() }),
  outputSchema: z.object({ summary: z.string() }),
})
  .then(proposeVariants)
  .then(chooseVariant)
  .then(finish)
  .commit()

export const mastra = new Mastra({
  workflows: { componentPass },
  storage: new LibSQLStore({ id: 'atelier-m0', url: 'file:./.atelier-m0.db' }),
})
