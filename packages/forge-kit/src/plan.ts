/**
 * The ComponentPlan — the contract between whatever decided the design and the
 * emitters that write it out.
 *
 * This split is the point. An agent produces a plan; a template turns it into
 * files. There is no judgement in an emitter, so emitters are testable,
 * diffable and fixable in one place — and the same plan produces the same
 * files for every framework, which is what stops adapters drifting apart.
 */

/** Where the component's behaviour comes from. See ADR-0013. */
export type GenerationPath = 'shipped' | 'bespoke'

export type Tier3Token = {
  /** `--at-button-bg`. Always scoped to the component. */
  name: string
  /** A tier-2 reference. Never a literal: the critic enforces it. */
  value: string
  note?: string
}

export type StyleRule = {
  selector: string
  declarations: Record<string, string>
  note?: string
}

export type Variant = {
  name: string
  description: string
  /** Tier-3 token overrides that define this variant. */
  tokens: Record<string, string>
}

export type StateCase = {
  /** Story and test name: 'hover', 'focus-visible', 'disabled', 'pending'. */
  name: string
  /** Props to set on the component for this state. */
  props?: Record<string, string | boolean | number>
  /** A pseudo-state Playwright should force, if any. */
  pseudo?: 'hover' | 'focus-visible' | 'active'
  note?: string
}

export type ComponentPlan = {
  /** kebab-case: 'button', 'combobox'. */
  name: string
  /** PascalCase: 'Button'. */
  displayName: string
  brief: string
  path: GenerationPath

  /** For the shipped path: what we build on. */
  shipped?: {
    corePackage: string
    reactPackage: string
    reactExport: string
  }
  /** For the bespoke path: the primitive source. */
  bespoke?: {
    primitiveSource: string
    behaviours: string[]
  }

  /** The WAI-ARIA pattern the component claims. Checked, not decorative. */
  ariaPattern: string

  tokens: Tier3Token[]
  variants: Variant[]
  styles: StyleRule[]
  states: StateCase[]

  /** Props the wrapper accepts beyond the underlying primitive's. */
  props: Array<{ name: string; type: string; default?: string; description: string }>
}
