/**
 * The state the component pass threads through its loop.
 *
 * It is a schema rather than a type because it crosses a suspension: Mastra
 * persists it, and it may be read back by a different process tomorrow. A
 * shape that is only checked at compile time is not checked at all by the time
 * it matters.
 */
import { z } from 'zod'
import {
  ChooseDirectionSuspendSchema, FindingSchema, MAX_AUTOMATIC_ROUNDS,
  RefineAttemptSchema,
} from '@atelier/contracts'

export const RungsSchema = z.object({
  radius: z.number().int(),
  padding: z.number().int(),
  weight: z.number().int(),
  duration: z.number().int(),
})

export const PassInputSchema = z.object({
  charterPath: z.string(),
  brief: z.string(),
  outDir: z.string(),
  packageName: z.string(),
  /** Durable home for emitted sources and screenshots across the suspension. */
  artefactRoot: z.string(),
  skipRendered: z.boolean().default(false),
  maxRounds: z.number().int().min(1).default(MAX_AUTOMATIC_ROUNDS),

  /**
   * Where the sandbox is served from, and who may frame it.
   *
   * Both are the caller's to supply: the engine should not be guessing the
   * studio's address, and a preview origin equal to the studio's would quietly
   * undo the one boundary that does not depend on us (ADR-0007). Leave
   * `previewOrigin` unset and no previews are built — the CLI has no iframe.
   */
  previewOrigin: z.string().optional(),
  studioOrigin: z.string().default('http://localhost:3000'),

  /**
   * Where this project's past decisions live.
   *
   * Set it and the three offers re-centre on what has been chosen before, and
   * each new decision is appended. Leave it unset and the pass behaves exactly
   * as it did before memory existed — which is what every test that is not
   * about memory wants.
   */
  memoryPath: z.string().optional(),
  /** Which project the memory belongs to. Prevents applying another's taste. */
  system: z.string().default('Atelier'),
})

export const PassStateSchema = PassInputSchema.extend({
  round: z.number().int().min(1),
  /** What the studio is shown this round. */
  payload: ChooseDirectionSuspendSchema,
  /** The ladder position behind each offered direction, so notes can move it. */
  rungsById: z.record(z.string(), RungsSchema),
  labelsById: z.record(
    z.string(),
    z.object({ label: z.string(), rationale: z.string() }),
  ),
  attempts: z.array(RefineAttemptSchema),
  /** The loop's exit condition. */
  done: z.boolean(),
  /** Out of rounds, or out of moves. Handed back rather than churned on. */
  stalled: z.boolean(),
  /** The fan-out produced nothing to choose between. */
  failed: z.boolean(),
  failure: z.string().optional(),
  chosenId: z.string().optional(),
  notes: z.string().optional(),
  diagnosis: z.array(FindingSchema),
})

export const PassOutputSchema = z.object({
  ok: z.boolean(),
  component: z.string().optional(),
  direction: z.string().optional(),
  rounds: z.number().int(),
  files: z.array(z.string()),
  findings: z.array(FindingSchema),
  /** Why it ended this way. Always set, success or not. */
  outcome: z.string(),
})

export type PassState = z.infer<typeof PassStateSchema>
export type Rungs = z.infer<typeof RungsSchema>
