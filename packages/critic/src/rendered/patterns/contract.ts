import type { Page } from 'playwright'
import type { Finding } from '../../finding.js'

/**
 * A behavioural contract for an ARIA pattern.
 *
 * `aria-conformance` checks the ATTRIBUTES a pattern requires. This checks what
 * the pattern requires the component to *do*: that a modal traps focus, that a
 * tablist has one tab stop, that Escape dismisses. Those are the parts a
 * screen-reader or keyboard user actually experiences, and no amount of static
 * markup inspection can see them.
 *
 * The component claims a pattern in its plan; claiming one is what opts it in.
 */
export type PatternContract = {
  /** Matched against the plan's `ariaPattern`, case-insensitively, as a prefix. */
  pattern: string
  description: string
  run(context: ContractContext): Promise<Finding[]>
}

export type ContractContext = {
  page: Page
  /** The component's class prefix, e.g. `at-dialog`. */
  prefix: string
  scheme: 'light' | 'dark'
}

export const finding = (
  rule: string,
  message: string,
  fix: string,
  severity: 0 | 1 | 2 | 3 = 0,
): Finding => ({ rule, severity, message, fix })
