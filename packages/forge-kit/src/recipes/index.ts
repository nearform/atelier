import type { Recipe } from './types.js'
import { button } from './button.js'
import { dialog } from './dialog.js'
import { radio } from './radio.js'
import { slider } from './slider.js'
import { checkbox } from './checkbox.js'
import { input } from './input.js'
import { switchRecipe } from './switch.js'
import { tabs } from './tabs.js'

export type { Recipe } from './types.js'

/**
 * Styling recipes by component name.
 *
 * A component in the catalogue with no recipe here is one the deterministic
 * planner will refuse rather than guess at — see `planComponent`.
 */
export const RECIPES: Record<string, Recipe> = {
  button,
  switch: switchRecipe,
  checkbox,
  input,
  tabs,
  radio,
  slider,
  dialog,
}
