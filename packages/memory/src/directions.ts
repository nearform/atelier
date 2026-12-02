/**
 * Turning what a project has decided into what it is offered next.
 *
 * The point of memory is not to guess a score. It is to **move the offer**.
 * The catalogue's three directions are fixed points on fixed ladders, and a
 * person whose taste sits between them — rounder than Grounded, but snug and
 * light — can never be shown it, however many times they ask. They revise
 * every component, forever, and the system learns nothing.
 *
 * So after the first decision the three offers re-centre on the remembered
 * rungs: that position, one step quieter, one step bolder. The catalogue
 * stops being the centre of the world and the project becomes it.
 *
 * Two safeguards, both inherited rather than invented:
 *
 * - Rungs clamp, so an offer can never leave the ladder, and `token-escape`
 *   still holds by construction.
 * - When the remembered position sits at an end, "quieter" or "bolder" clamps
 *   into a duplicate — and the fan-out's own distinctness check collapses
 *   identical options and says so, rather than showing the same card twice.
 */
import { AXES, type Direction } from '@atelier/forge-kit'
import type { Preference, Rungs } from './memory.js'

const shift = (rungs: Rungs, delta: number): Rungs => {
  const next = { ...rungs }
  for (const axis of AXES) next[axis] = Math.max(0, rungs[axis] + delta)
  return next
}

const describe = (rungs: Rungs): string => {
  const radius = ['square', 'softened', 'rounded', 'full-round'][rungs.radius] ?? 'rounded'
  const padding = ['snug', 'standard', 'roomy'][rungs.padding] ?? 'roomy'
  const weight = ['body', 'emphasis', 'heading'][rungs.weight] ?? 'heading'
  const motion = ['instant', 'fast', 'normal', 'slow'][rungs.duration] ?? 'slow'
  return `${radius} corners, ${padding} density, ${weight} weight, ${motion} motion.`
}

/**
 * Three directions centred on what this project keeps choosing.
 *
 * Returns null with no preference, so the caller falls back to the catalogue
 * rather than this module inventing a default — a system with no history
 * should behave exactly as it did before memory existed.
 */
export function directionsFromPreference(
  preference: Preference | null,
): Direction[] | null {
  if (!preference) return null

  const samples = preference.samples
  const basis =
    samples === 1
      ? 'the one decision made on this system so far'
      : `${samples} decisions on this system`
  const settled = preference.settled.length
    ? ` You have been consistent about ${preference.settled.join(', ')}.`
    : ''

  return [
    {
      id: 'quieter',
      label: 'Quieter',
      rationale: `One step back from your usual. ${describe(shift(preference.rungs, -1))}`,
      rungs: shift(preference.rungs, -1),
    },
    {
      id: 'remembered',
      label: 'Like your last ones',
      rationale:
        `Where this system has settled, from ${basis}.${settled} ` +
        `${describe(preference.rungs)}`,
      rungs: preference.rungs,
    },
    {
      id: 'bolder',
      label: 'Bolder',
      rationale: `One step on from your usual. ${describe(shift(preference.rungs, 1))}`,
      rungs: shift(preference.rungs, 1),
    },
  ]
}

/** Which offer a project with history should be shown first, and why. */
export function rememberedRecommendation(preference: Preference): {
  directionId: string
  reason: string
} {
  return {
    directionId: 'remembered',
    reason:
      `This is where ${preference.samples === 1 ? 'your one decision' : `your ${preference.samples} decisions`} ` +
      `on this system have put it. That is a record of what you chose, not a ` +
      `judgement that it is right — the other two are one step either side.`,
  }
}
