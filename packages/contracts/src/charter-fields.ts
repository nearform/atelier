/**
 * The part of the charter a person edits.
 *
 * A charter has roughly a hundred values and almost all of them are derived,
 * constrained, or there to be read rather than set. These are the ones a
 * designer actually reaches for — the five families the looks vary, one or
 * two handles each — and they are declared **once**, here, because the engine
 * applies them and the studio renders them and those are two packages that do
 * not import each other. [ADR-0025](../../../docs/adr/0025-a-contract-between-strangers-needs-a-name.md)
 *
 * This table is deliberately not generated from the Zod schema. A schema says
 * what is *valid*; this says what is worth *offering*, which is a smaller and
 * more opinionated set, and the labels and help text have to be written by
 * someone either way.
 *
 * Everything not listed here is still editable — by editing the file. The
 * studio says so rather than pretending this is the whole charter.
 */
import { z } from 'zod'

export type CharterFieldKind = 'text' | 'number' | 'colour' | 'choice'

export type CharterField = {
  key: string
  label: string
  /** Which of the five families this belongs to. Groups the form. */
  group: 'identity' | 'colour' | 'type' | 'shape' | 'space' | 'motion'
  /** Where the value lives in the charter. */
  path: string[]
  kind: CharterFieldKind
  /** One line, in the second person. Shown under the control. */
  help: string
  min?: number
  max?: number
  step?: number
  unit?: string
  choices?: string[]
}

export const CHARTER_FIELDS: CharterField[] = [
  {
    key: 'name',
    label: 'System name',
    group: 'identity',
    path: ['name'],
    kind: 'text',
    help: 'Used in the package, the documentation and the token prefix.',
  },
  {
    key: 'brand',
    label: 'Brand colour',
    group: 'colour',
    path: ['color', 'accents', 'brand'],
    kind: 'colour',
    help: 'Stored as OKLCH hue and chroma; lightness comes from the ramp.',
  },
  {
    key: 'positive',
    label: 'Positive',
    group: 'colour',
    path: ['color', 'accents', 'positive'],
    kind: 'colour',
    help: 'Success, confirmation, "it worked".',
  },
  {
    key: 'critical',
    label: 'Critical',
    group: 'colour',
    path: ['color', 'accents', 'critical'],
    kind: 'colour',
    help: 'Destruction, error, "this cannot be undone".',
  },
  {
    key: 'baseSize',
    label: 'Base size',
    group: 'type',
    path: ['typography', 'baseSize'],
    kind: 'number',
    min: 12,
    max: 20,
    step: 1,
    unit: 'px',
    help: 'Body text. Every other size is this one times the ratio.',
  },
  {
    key: 'scaleRatio',
    label: 'Scale ratio',
    group: 'type',
    path: ['typography', 'scale', 'ratio'],
    kind: 'number',
    min: 1.05,
    max: 1.5,
    step: 0.01,
    help: 'The step between sizes. Larger is more editorial.',
  },
  {
    key: 'bodyLineHeight',
    label: 'Body line height',
    group: 'type',
    path: ['typography', 'lineHeight', 'body'],
    kind: 'number',
    min: 1.2,
    max: 1.9,
    step: 0.05,
    help: 'Unitless multiple of the font size.',
  },
  {
    key: 'shapeControl',
    label: 'Control radius',
    group: 'shape',
    path: ['shape', 'control'],
    kind: 'number',
    min: 0,
    max: 32,
    step: 1,
    unit: 'px',
    help: 'Buttons, inputs, switches. 0 is square; past half the height is a pill.',
  },
  {
    key: 'shapeCard',
    label: 'Card radius',
    group: 'shape',
    path: ['shape', 'card'],
    kind: 'number',
    min: 0,
    max: 40,
    step: 1,
    unit: 'px',
    help: 'Cards, popovers, menus.',
  },
  {
    key: 'shapeSurface',
    label: 'Surface radius',
    group: 'shape',
    path: ['shape', 'surface'],
    kind: 'number',
    min: 0,
    max: 48,
    step: 1,
    unit: 'px',
    help: 'Dialogs and sheets — the largest things on screen.',
  },
  {
    key: 'spaceBase',
    label: 'Spacing base',
    group: 'space',
    path: ['space', 'base'],
    kind: 'number',
    min: 2,
    max: 8,
    step: 1,
    unit: 'px',
    help: 'Every spacing step is a multiple of this. 4 is the common choice.',
  },
  {
    key: 'durationNormal',
    label: 'Normal duration',
    group: 'motion',
    path: ['motion', 'durations', 'normal'],
    kind: 'number',
    min: 80,
    max: 600,
    step: 10,
    unit: 'ms',
    help: 'The default transition. Fast and slow are derived around it.',
  },
  {
    key: 'reducedMotion',
    label: 'Reduced motion',
    group: 'motion',
    path: ['motion', 'reducedMotion'],
    kind: 'choice',
    choices: ['respect', 'ignore'],
    help: 'Respect honours the viewer’s system setting. There is no good reason to ignore it.',
  },
]

export const CHARTER_FIELD_GROUPS: Array<{ id: CharterField['group']; label: string }> = [
  { id: 'identity', label: 'Identity' },
  { id: 'colour', label: 'Colour' },
  { id: 'type', label: 'Typography' },
  { id: 'shape', label: 'Shape' },
  { id: 'space', label: 'Space' },
  { id: 'motion', label: 'Motion' },
]

export const charterFieldByKey = (key: string): CharterField | undefined =>
  CHARTER_FIELDS.find((field) => field.key === key)

/**
 * An edit is a key from the table above and a value.
 *
 * Deliberately not a charter: a partial charter would have to be merged, and
 * a merge of nested optional objects is where "I cleared that field" and "I
 * did not mention that field" become the same message.
 */
export const CharterEditsSchema = z.record(z.string(), z.union([z.string(), z.number()]))
export type CharterEdits = z.infer<typeof CharterEditsSchema>
