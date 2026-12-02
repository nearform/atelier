/**
 * What this project has already decided.
 *
 * Scoped per project and kept in a plain JSON file beside the charter, for
 * three reasons that all point the same way: the user can read it, the user
 * can delete it, and the user can commit it. A preference model nobody can
 * inspect is a system that gradually starts behaving differently for reasons
 * its owner cannot see.
 *
 * ## What is remembered, and what is not
 *
 * Remembered: which direction was taken for each component, the ladder
 * position behind it, which directions were on the table and passed over, how
 * many rounds it took, and any note the person typed.
 *
 * Not remembered: anything about the person, anything from a brief that was
 * not acted on, and no free text beyond their own note. This is a record of
 * decisions, not a profile.
 */
import { z } from 'zod'
import { AXES, type Axis } from '@atelier/forge-kit'

export const RungsSchema = z.object({
  radius: z.number().int().min(0),
  padding: z.number().int().min(0),
  weight: z.number().int().min(0),
  duration: z.number().int().min(0),
})

export type Rungs = z.infer<typeof RungsSchema>

export const DecisionRecordSchema = z.object({
  at: z.string(),
  component: z.string(),
  /** The direction id as it was offered — `quiet`, or `remembered`. */
  chosen: z.string(),
  rungs: RungsSchema,
  /** On the table, passed over. Not "disliked": not chosen, once. */
  rejected: z.array(z.object({ id: z.string(), rungs: RungsSchema })).default([]),
  rounds: z.number().int().min(1).default(1),
  notes: z.string().optional(),
})

export type DecisionRecord = z.infer<typeof DecisionRecordSchema>

export const ProjectMemorySchema = z.object({
  version: z.literal(1),
  system: z.string(),
  decisions: z.array(DecisionRecordSchema).default([]),
})

export type ProjectMemory = z.infer<typeof ProjectMemorySchema>

export const emptyMemory = (system: string): ProjectMemory => ({
  version: 1,
  system,
  decisions: [],
})

/**
 * What this project's decisions suggest, per axis.
 *
 * The **median** rung, not the mean. A mean lands between rungs and has to be
 * rounded back anyway, and one outlying choice drags it; a median is a rung
 * somebody actually picked. With an even number of decisions it takes the
 * lower of the two middle values, which errs toward the quieter choice — the
 * one that forecloses less.
 */
export type Preference = {
  rungs: Rungs
  /** How many decisions it rests on. Shown; never implied. */
  samples: number
  /** Axes where the project has been consistent (every decision agreed). */
  settled: Axis[]
}

export function recallPreference(memory: ProjectMemory): Preference | null {
  if (memory.decisions.length === 0) return null

  const median = (values: number[]): number => {
    const sorted = [...values].sort((a, b) => a - b)
    return sorted[Math.floor((sorted.length - 1) / 2)]!
  }

  const rungs = {} as Rungs
  const settled: Axis[] = []
  for (const axis of AXES) {
    const values = memory.decisions.map((decision) => decision.rungs[axis])
    rungs[axis] = median(values)
    if (new Set(values).size === 1) settled.push(axis)
  }

  return { rungs, samples: memory.decisions.length, settled }
}

/** Append a decision. Pure; the caller writes. */
export function remember(
  memory: ProjectMemory,
  decision: Omit<DecisionRecord, 'at'> & { at?: string },
): ProjectMemory {
  return {
    ...memory,
    decisions: [
      ...memory.decisions,
      DecisionRecordSchema.parse({ ...decision, at: decision.at ?? new Date().toISOString() }),
    ],
  }
}
