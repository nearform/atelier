import type { PatternContract } from './contract.js'
import { buttonPattern } from './button.js'
import { checkboxPattern, switchPattern } from './toggles.js'
import { dialogModal } from './dialog-modal.js'
import { textboxPattern } from './textbox.js'
import { radioGroupPattern } from './radiogroup.js'
import { sliderPattern } from './slider.js'
import { tabsPattern } from './tabs.js'

export type { PatternContract, ContractContext } from './contract.js'
export { byClass, bySlot } from './contract.js'

/**
 * Behavioural contracts by ARIA pattern.
 *
 * A component opts in by CLAIMING a pattern in its plan — the same claim
 * `aria-conformance` checks the attributes for. Claiming `dialog` and then not
 * trapping focus is a broken claim, and this is what notices.
 */
export const CONTRACTS: readonly PatternContract[] = [
  dialogModal,
  tabsPattern,
  radioGroupPattern,
  sliderPattern,
  buttonPattern,
  switchPattern,
  checkboxPattern,
  textboxPattern,
]

/** The contract for a claimed pattern, if one is registered. */
export function contractFor(ariaPattern: string): PatternContract | undefined {
  const claimed = ariaPattern.trim().toLowerCase()
  return CONTRACTS.find((c) => claimed.startsWith(c.pattern))
}
