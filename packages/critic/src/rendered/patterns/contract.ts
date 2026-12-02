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
  /** The component's class prefix, e.g. `at-dialog`. Used in messages. */
  prefix: string
  /**
   * Selector for the component root.
   *
   * A contract is a claim about a *pattern*, not about our emitter: the same
   * tablist rules hold whether the element is found by class, by `data-slot`
   * or by anything else. Building selectors here rather than from a class
   * prefix is what lets the identical contract run against a generated React
   * component and against the Vue, Svelte, Solid and Web Component adapters,
   * which is the whole of `adapter-parity`.
   */
  root: string
  /** Selector for a named part — `tab`, `list`, `content`, `backdrop`. */
  part(name: string): string
  scheme: 'light' | 'dark'
}

/** Selectors for a component emitted by this product: `.at-tabs-tab`. */
export const byClass = (prefix: string) => ({
  prefix,
  root: `.${prefix}`,
  part: (name: string) => `.${prefix}-${name}`,
})

/** Selectors for any UI SDK rendering, whatever framework produced it. */
export const bySlot = (name: string) => ({
  prefix: name,
  root: `[data-slot="${name}"]`,
  part: (part: string) => `[data-slot="${name}-${part}"]`,
})

export const finding = (
  rule: string,
  message: string,
  fix: string,
  severity: 0 | 1 | 2 | 3 = 0,
): Finding => ({ rule, severity, message, fix })
