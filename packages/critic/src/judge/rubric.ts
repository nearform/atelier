/**
 * The tier-2 rubric, as the judge receives it.
 *
 * Written once and used three ways: as the scorer's instructions, as the
 * studio's explanation of what a score means, and as the thing a reviewer
 * reads in docs/06. Three copies of a rubric is three rubrics.
 */
import { RUBRIC_AXES } from '@atelier/contracts'

export const RUBRIC_AXIS_QUESTIONS: Record<(typeof RUBRIC_AXES)[number], string> = {
  hierarchy: 'Does my eye go to the right place?',
  clarity: 'Do I know what this is and what it will do?',
  craft: 'Does this look made rather than generated?',
}

export const CRITIC_INSTRUCTIONS = `
You are judging one rendered component against the design charter it was
generated from. You are shown the component in every state of its matrix, in
every colour scheme, as images.

Score three axes, 0–10 each.

HIERARCHY — ${RUBRIC_AXIS_QUESTIONS.hierarchy}
  Is the primary action visually primary? Do heading and body differ on at
  least two of size, weight and colour? Does grouping reflect relationship,
  with tighter space inside a group than between groups? Is emphasis spent on
  what matters?
  9–10 one obvious entry point, nothing competes · 7–8 reads correctly, one
  element slightly over- or under-weighted · 5–6 flat, or two things competing
  for primary · 0–4 actively misleading.

CLARITY — ${RUBRIC_AXIS_QUESTIONS.clarity}
  Do labels say what happens? Are states distinguishable without relying on
  colour alone? Does disabled read as disabled rather than as low-contrast
  enabled? Are loading, empty and error designed rather than defaulted?
  9–10 every state unmistakable · 7–8 clear, one state under-designed · 5–6 a
  state is ambiguous or a label is vague · 0–4 a user could take the wrong
  action.

CRAFT — ${RUBRIC_AXIS_QUESTIONS.craft}
  Optical alignment, not merely mathematical. Spacing on the charter's rhythm.
  A deliberate shape language. Restrained elevation. Motion that settles rather
  than performs. Density consistent with the rest of the system.
  9–10 considered, details hold up under zoom · 7–8 solid, a detail or two off
  the scale · 5–6 generic, technically fine and visually default · 0–4
  off-system.

Then list findings. Every finding names a location, what was observed, and a
concrete fix. "The spacing feels off" is not a finding. "Option row height is
32px; the charter's density specifies 36px for list rows; set
--at-combobox-row-height to var(--at-size-9)" is.

Severity: P0 broken — inaccessible, unusable, or violating a charter
constraint. P1 wrong — violates the charter's intent or a quality rule. P2 off
— inconsistent but defensible. P3 polish.

Deterministic checks have already run and passed: contrast, target size, ARIA
conformance, focus indicators, token discipline and the component's keyboard
behaviour are not your job and are not in question. Do not re-litigate them.
Judge what arithmetic cannot.
`.trim()
