/**
 * Three looks from one brief.
 *
 * The roadmap's second open question asks how distinct three charter
 * proposals can actually be, and names the failure: *three variations of one
 * idea is a failed system pass*. It also names the fallback — seeded
 * archetypes rather than open generation — and this is it.
 *
 * ## What makes a look a look
 *
 * Not one knob turned three ways. An archetype that only changed `shape`
 * would produce three charters that differ in corner radius and in nothing
 * else, and asking someone to choose between them would be asking them to
 * choose a corner radius while implying it was a choice about their design
 * system.
 *
 * So each archetype commits across **five families at once** — type, shape,
 * space, colour and motion — and the distinctness is measured rather than
 * claimed (`lookDistinctness`). A look set that moves fewer than three
 * families is reported as what it is.
 *
 * The same reasoning as the component directions in ADR-0015, one level up:
 * what varies is declared, bounded, and never a literal anyone typed.
 */
import { CharterSchema, type Charter } from './schema.js'
import { charterFromBrief, type Brief } from './preset.js'

export type Archetype = {
  id: string
  label: string
  /** One line, shown beside the specimen. What this look is *for*. */
  rationale: string
  preset: Required<Pick<Brief, 'shape' | 'density' | 'tone'>>
  /** The levers the preset does not expose, which is where looks diverge. */
  tune: {
    scaleRatio: number
    weights: { body: number; emphasis: number; heading: number }
    lineHeightBody: number
    measureMax: number
    /** 4 and 5 produce entirely different spacing scales, not a nudge. */
    spaceBase: number
    /** How much of the brand hue is in the greys. */
    neutralChroma: number
    durations: { instant: number; fast: number; normal: number; slow: number }
  }
  intent: { voice: string; shape: string; density: string; motion: string }
}

export const ARCHETYPES: Archetype[] = [
  {
    id: 'instrument',
    label: 'Instrument',
    rationale:
      'For software people live in all day. Dense, crisp, quick, and almost ' +
      'colourless until it needs your attention.',
    preset: { shape: 'sharp', density: 'compact', tone: 'product' },
    tune: {
      // A tight scale: headings sit close to body because the hierarchy is
      // carried by weight and position, not by size.
      scaleRatio: 1.15,
      weights: { body: 400, emphasis: 600, heading: 700 },
      lineHeightBody: 1.45,
      measureMax: 68,
      spaceBase: 4,
      // Nearly neutral. A tool is not a brand showcase.
      neutralChroma: 0.003,
      durations: { instant: 60, fast: 110, normal: 160, slow: 240 },
    },
    intent: {
      voice: 'Terse. Labels are nouns and verbs, never sentences.',
      shape: 'Crisp and architectural. Corners stay corners.',
      density: 'Dense. Optimised for a lot of true things on one screen.',
      motion: 'Barely there. Nothing animates that does not have to.',
    },
  },

  {
    id: 'canvas',
    label: 'Canvas',
    rationale:
      'The balanced reading of the brief. Softly rounded, comfortable ' +
      'density, nothing that draws attention to itself.',
    preset: { shape: 'soft', density: 'comfortable', tone: 'product' },
    tune: {
      scaleRatio: 1.2,
      weights: { body: 400, emphasis: 500, heading: 600 },
      lineHeightBody: 1.55,
      measureMax: 72,
      spaceBase: 4,
      neutralChroma: 0.006,
      durations: { instant: 80, fast: 150, normal: 220, slow: 320 },
    },
    intent: {
      voice: 'Plain and direct. Say what the thing does.',
      shape: 'Softly rounded. Never pills, never sharp.',
      density: 'Balanced. Room to breathe without wasting vertical space.',
      motion: 'Quick and unremarkable. Things settle, they do not bounce.',
    },
  },

  {
    id: 'editorial',
    label: 'Editorial',
    rationale:
      'For products that are mostly reading. Generous spacing on a different ' +
      'grid, a dramatic type scale, and warmth in the greys.',
    preset: { shape: 'round', density: 'spacious', tone: 'editorial' },
    tune: {
      // A real jump per step. Headings do the work.
      scaleRatio: 1.333,
      weights: { body: 400, emphasis: 500, heading: 700 },
      lineHeightBody: 1.68,
      measureMax: 75,
      // Not 4. Every spacing token in the system lands somewhere else.
      spaceBase: 5,
      neutralChroma: 0.012,
      durations: { instant: 100, fast: 180, normal: 280, slow: 420 },
    },
    intent: {
      voice: 'Warm and unhurried. Full sentences where they help.',
      shape: 'Generously rounded and approachable.',
      density: 'Open. Whitespace carries the hierarchy.',
      motion: 'Slower and smoother. Transitions are noticed, and welcome.',
    },
  },
]

export const archetypeById = (id: string): Archetype | undefined =>
  ARCHETYPES.find((a) => a.id === id)

/** A charter in the shape of one archetype. Pure; the brief is not mutated. */
export function charterFromArchetype(brief: Brief, archetype: Archetype): Charter {
  const base = charterFromBrief({ ...brief, ...archetype.preset })
  const { tune } = archetype

  return CharterSchema.parse({
    ...base,
    intent: { ...base.intent, ...archetype.intent },
    typography: {
      ...base.typography,
      scale: { ...base.typography.scale, ratio: tune.scaleRatio },
      weights: tune.weights,
      lineHeight: { ...base.typography.lineHeight, body: tune.lineHeightBody },
      measure: { ...base.typography.measure, max: tune.measureMax },
    },
    color: {
      ...base.color,
      neutral: { ...base.color.neutral, chroma: tune.neutralChroma },
    },
    space: { ...base.space, base: tune.spaceBase },
    motion: { ...base.motion, durations: tune.durations },
  })
}

export type Look = { archetype: Archetype; charter: Charter }

/** The system pass's fan-out: one brief, three looks. */
export function proposeLooks(
  brief: Brief,
  archetypes: Archetype[] = ARCHETYPES,
): Look[] {
  return archetypes.map((archetype) => ({
    archetype,
    charter: charterFromArchetype(brief, archetype),
  }))
}

/**
 * Which families of decision actually differ across a set of looks.
 *
 * The check behind "three variations of one idea is a failed system pass".
 * Three charters that differ only in `shape` are a choice about corner radius
 * dressed up as a choice about a design system, and the person being asked
 * cannot tell the difference until they have lived with it.
 */
export const LOOK_FAMILIES = ['type', 'shape', 'space', 'colour', 'motion'] as const
export type LookFamily = (typeof LOOK_FAMILIES)[number]

export type LookDistinctness = {
  families: LookFamily[]
  note?: string
}

function familyValues(charter: Charter): Record<LookFamily, string> {
  return {
    type: JSON.stringify([
      charter.typography.scale.ratio,
      charter.typography.weights,
      charter.typography.lineHeight,
      charter.typography.measure,
    ]),
    shape: JSON.stringify(charter.shape),
    space: JSON.stringify(charter.space),
    colour: JSON.stringify([charter.color.neutral, charter.color.accents]),
    motion: JSON.stringify(charter.motion.durations),
  }
}

export function lookDistinctness(looks: Look[]): LookDistinctness {
  if (looks.length < 2) return { families: [] }

  const families = LOOK_FAMILIES.filter((family) => {
    const values = new Set(looks.map((look) => familyValues(look.charter)[family]))
    return values.size > 1
  })

  if (families.length === 0) {
    return {
      families,
      note:
        'These looks are identical. Offering them as a choice would be asking ' +
        'someone to pick between three names for one design.',
    }
  }
  if (families.length < 3) {
    return {
      families,
      note:
        `These looks differ in ${families.join(' and ')} and nothing else. ` +
        `That is a choice about ${families.join('/')} presented as a choice ` +
        `about a design system — three variations of one idea rather than ` +
        `three ideas.`,
    }
  }
  return { families }
}
