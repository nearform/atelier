/**
 * Every place the workflow stops and asks a person something.
 *
 * One schema per decision, discriminated by `kind`. The studio never invents
 * this UI: it reads the run's `suspendPayload`, parses it here, switches on
 * `kind` and renders the matching card (ADR-0005). Adding a decision is a new
 * arm in this union plus a card — no change to the transport and no change to
 * the workflow graph on the studio's side.
 *
 * ### A note on the name
 *
 * docs/04 called this step `chooseVariant`. It is `choose-direction` in code,
 * because by M2 "variant" already meant something else and concrete: a
 * component's *visual* variants — a button's primary, secondary, ghost and
 * danger — which live inside a single `ComponentPlan`. A *direction* is a whole
 * plan: one take on the component, with its own shape language, density and
 * weight, and its own full set of variants inside it. Two meanings of the same
 * word in one payload is how a studio ends up rendering the wrong list.
 */
import { z } from 'zod'
import { FindingSchema } from './finding.js'
import { VerdictSchema } from './verdict.js'

/** ADR-0011: every retry has a cap, and the cap is visible to the user. */
export const MAX_AUTOMATIC_ROUNDS = 3

export const DirectionCardSchema = z.object({
  /** 'quiet' | 'grounded' | 'expressive' — stable, used to resume. */
  id: z.string(),
  label: z.string(),
  /** Why this direction exists at all. An option without one is noise. */
  rationale: z.string(),
  /** Sandboxed iframe src. Absent when previews were not built. */
  previewUrl: z.string().optional(),
  verdict: VerdictSchema,
  /** Tier-1 findings that did not block: P2 and P3. Shown, not hidden. */
  advisories: z.array(FindingSchema).default([]),
})

export const DroppedDirectionSchema = z.object({
  id: z.string(),
  label: z.string(),
  /** Why it is not on the table. The user is told, not quietly shown two. */
  reason: z.string(),
  blocking: z.array(FindingSchema).default([]),
})

export const RecommendationSchema = z.object({
  directionId: z.string(),
  /** Always shown. An opinion without a reason is noise. */
  reason: z.string(),
  /**
   * What the recommendation rests on.
   *
   * `judge` — tier-2 scores ranked it.
   * `deterministic` — no judge was configured, so this is ordering by
   * countable facts only, and the studio says so rather than implying taste.
   */
  basis: z.enum(['judge', 'deterministic']),
})

export const ChooseDirectionSuspendSchema = z.object({
  kind: z.literal('choose-direction'),
  component: z.string(),
  brief: z.string(),
  round: z.number().int().min(1),
  maxRounds: z.number().int().min(1),
  directions: z.array(DirectionCardSchema),
  dropped: z.array(DroppedDirectionSchema).default([]),
  recommendation: RecommendationSchema,
  /**
   * Said above the cards when the options are closer than three cards imply.
   *
   * Some components have almost no surface for a design direction to act on,
   * and presenting a non-choice as a choice spends attention for nothing.
   */
  note: z.string().optional(),
  /**
   * The note words this run can actually act on.
   *
   * With a model planner, free text works. Without one, only a small
   * vocabulary does — and a notes box that silently ignores what you typed is
   * worse than one that tells you what it understands.
   */
  understoodNotes: z.array(z.string()).default([]),
})

export const ChooseDirectionResumeSchema = z.object({
  action: z.enum(['accept', 'accept-with-notes', 'revise-all']),
  directionId: z.string().optional(),
  notes: z.string().optional(),
})

export const RefineAttemptSchema = z.object({
  round: z.number().int().min(1),
  directionId: z.string(),
  notes: z.string(),
  /** False when the notes meant nothing to this planner. The honest case. */
  understood: z.boolean(),
  outcome: z.string(),
})

export const RefineStalledSuspendSchema = z.object({
  kind: z.literal('refine-stalled'),
  component: z.string(),
  round: z.number().int().min(1),
  maxRounds: z.number().int().min(1),
  /** What was tried, and what each attempt did. */
  attempts: z.array(RefineAttemptSchema),
  /** The findings that would not clear. Often more useful than a 4th round. */
  diagnosis: z.array(FindingSchema).default([]),
})

export const RefineStalledResumeSchema = z.object({
  action: z.enum(['accept-anyway', 'abandon']),
  directionId: z.string().optional(),
})

/**
 * The system pass's decision: which of three looks the whole system takes.
 *
 * One level up from `choose-direction`, and a much bigger commitment — every
 * component generated afterwards is an expression of it. So the payload says
 * which *families* of decision the looks actually differ in, and the studio
 * shows that: three looks that differ only in corner radius are a choice about
 * corner radius presented as a choice about a design system.
 */
export const LookCardSchema = z.object({
  id: z.string(),
  label: z.string(),
  /** What this look is *for*. Not what it looks like — the specimen shows that. */
  rationale: z.string(),
  /** A rendered specimen on the sandbox origin. Absent when none was built. */
  specimenUrl: z.string().optional(),
})

export const ChooseLookSuspendSchema = z.object({
  kind: z.literal('choose-look'),
  system: z.string(),
  looks: z.array(LookCardSchema),
  dropped: z.array(DroppedDirectionSchema).default([]),
  /** 'type', 'shape', 'space', 'colour', 'motion' — whichever actually move. */
  families: z.array(z.string()).default([]),
  note: z.string().optional(),
  recommendation: RecommendationSchema,
})

export const ChooseLookResumeSchema = z.object({
  action: z.enum(['accept', 'regenerate']),
  lookId: z.string().optional(),
  notes: z.string().optional(),
})

export const DecisionSchema = z.discriminatedUnion('kind', [
  ChooseLookSuspendSchema,
  ChooseDirectionSuspendSchema,
  RefineStalledSuspendSchema,
])

export type Decision = z.infer<typeof DecisionSchema>
export type ChooseLookSuspend = z.infer<typeof ChooseLookSuspendSchema>
export type ChooseLookResume = z.infer<typeof ChooseLookResumeSchema>
export type LookCard = z.infer<typeof LookCardSchema>
export type ChooseDirectionSuspend = z.infer<typeof ChooseDirectionSuspendSchema>
export type ChooseDirectionResume = z.infer<typeof ChooseDirectionResumeSchema>
export type RefineStalledSuspend = z.infer<typeof RefineStalledSuspendSchema>
export type RefineStalledResume = z.infer<typeof RefineStalledResumeSchema>
export type DirectionCard = z.infer<typeof DirectionCardSchema>
export type Recommendation = z.infer<typeof RecommendationSchema>

/**
 * Mastra keys `suspendPayload` by step id — the one correction M0 forced on
 * the documented API. The studio should not have to know that, so it reads a
 * suspended run through here.
 */
export function decisionFromSuspendPayload(payload: unknown): Decision | null {
  if (!payload || typeof payload !== 'object') return null
  const direct = DecisionSchema.safeParse(payload)
  if (direct.success) return direct.data
  for (const value of Object.values(payload as Record<string, unknown>)) {
    const nested = DecisionSchema.safeParse(value)
    if (nested.success) return nested.data
  }
  return null
}
