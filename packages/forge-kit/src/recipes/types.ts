import type { StyleRule, Tier3Token, Variant } from '../plan.js'

/**
 * A styling recipe: the tier-3 tokens a component needs and the rules that
 * use them.
 *
 * Deliberately separate from the catalogue. The catalogue states facts about
 * the library and is verified against it; a recipe is a design decision and is
 * verified by the checks. Mixing them would make it impossible to tell which
 * kind of thing you are changing.
 */
export type Recipe = {
  tokens: Tier3Token[]
  variants: Record<string, Omit<Variant, 'name'>>
  /** Default variants when the brief names none. */
  defaultVariants: string[]
  styles: StyleRule[]
}
