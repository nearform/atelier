/**
 * The wire shape of a finding.
 *
 * `@atelier/critic` owns the *type* a check produces; this owns the *schema*
 * that crosses the HTTP boundary between the engine and the studio. They are
 * deliberately two things: the checks are free to carry extra internal detail,
 * and the studio is never parsing something it has not validated.
 */
import { z } from 'zod'

export const SeveritySchema = z
  .union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)])
  .describe('P0 blocks · P1 blocks auto-accept · P2 advisory · P3 a note')

export const FindingSchema = z.object({
  rule: z.string(),
  severity: SeveritySchema,
  /** What was observed. Never "this feels off". */
  message: z.string(),
  /** The concrete change. A finding without one is a complaint. */
  fix: z.string(),
  file: z.string().optional(),
  line: z.number().int().optional(),
  column: z.number().int().optional(),
})

export type FindingPayload = z.infer<typeof FindingSchema>

/** P0 and P1 block. Defined once so the gate and the studio cannot disagree. */
export const BLOCKING_SEVERITY = 1

export const isBlocking = (f: { severity: number }): boolean =>
  f.severity <= BLOCKING_SEVERITY
