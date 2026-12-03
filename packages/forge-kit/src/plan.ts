/**
 * The ComponentPlan — the contract between whatever decided the design and the
 * emitters that write it out.
 *
 * This split is the point. An agent produces a plan; a template turns it into
 * files. There is no judgement in an emitter, so emitters are testable,
 * diffable and fixable in one place — and the same plan produces the same
 * files for every framework, which is what stops adapters drifting apart.
 */

import type { Rungs } from './directions.js'

/** Where the component's behaviour comes from. See ADR-0013. */
export type GenerationPath = 'shipped' | 'bespoke'

export type Tier3Token = {
  /** `--at-button-bg`. Always scoped to the component. */
  name: string
  /** A tier-2 reference. Never a literal: the critic enforces it. */
  value: string
  note?: string
  /**
   * This value is structural, not stylistic — a design direction must not
   * rewrite it.
   *
   * A switch track and a radio are a pill and a circle *by definition*: their
   * radius carries the affordance, not a shape preference. A direction that
   * squared them off would not be a quieter switch, it would be a broken one.
   * A button's radius is the opposite: it is exactly the kind of decision a
   * direction exists to make.
   */
  structural?: boolean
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

/**
 * How a component is put together.
 *
 *  single    one element. The wrapper adds a class and a variant. (Button)
 *  composed  a fixed inner structure the wrapper renders itself, because
 *            there is only one correct arrangement. (Switch + SwitchThumb)
 *  compound  several parts the consumer arranges. We export a styled wrapper
 *            per part and let them compose. (Tabs: List / Tab / Panel)
 *
 * Getting this wrong is not cosmetic: rendering a compound component's parts
 * for the consumer takes away the arrangement that is the whole point of it,
 * and exposing a composed component's parts invites arrangements that break
 * its ARIA relationships.
 */
export type Composition = 'single' | 'composed' | 'compound'

export type ComponentPart = {
  /** The export to import from the UI SDK adapter: 'SwitchThumb'. */
  source: string
  /** What we export: usually the same name. */
  as: string
  /** The CSS class this part carries: 'at-switch-thumb'. */
  className: string
  /** For `composed`: render it inside its parent automatically. */
  nested?: boolean
  /**
   * Which part it nests inside, by `as` name. Defaults to the root.
   *
   * A radio group's indicator belongs inside each Radio, not inside the group
   * — so "nested" alone cannot say where something goes once a component is
   * more than two levels deep.
   */
  nestedIn?: string
  /**
   * Fixed markup a part always contains — a checkbox's checkmark, say.
   *
   * **Plain HTML, never JSX.** It was JSX once, because React was the only
   * adapter and JSX was what the template needed. The moment a second adapter
   * existed that was a bug with no symptom in React: Vue set it with
   * `innerHTML`, so `strokeWidth={2}` became a literal attribute
   * `strokewidth="{2}"` and the checkmark rendered at the wrong stroke width.
   *
   * Nothing caught it. The glyph is `aria-hidden`, so it is correctly absent
   * from the accessibility tree the parity check compares, and the markup
   * checks read text rather than rendering it. Each adapter now inserts this
   * through its own raw-HTML mechanism, which all four agree on.
   */
  children?: string
  /**
   * Render this nested part BEFORE the parent's own children.
   *
   * A radio's dot belongs to the left of its label, and the label is the
   * consumer's children — so appending is wrong for it and right for a
   * switch's thumb.
   */
  before?: boolean
  /** Where the variant attribute goes. Only the root, normally. */
  carriesVariant?: boolean
  /**
   * A part that renders no element of its own — a context provider.
   *
   * `Dialog` and `Select` roots are like this: they take children and options
   * and render nothing. Giving one a className silently does nothing, so these
   * are re-exported untouched and the styling moves to the part that is
   * actually an element.
   */
  logical?: boolean
  /**
   * Props the wrapper should pass down to this nested part.
   *
   * A slider's real focusable element is a visually-hidden
   * `<input role="slider">` inside the thumb, and an accessible name on the
   * outer group does not name it — axe says "form elements must have labels",
   * and it is right. The wrapper owns the thumb, so the wrapper forwards the
   * name to it.
   */
  forwardProps?: string[]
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

  /**
   * The design direction this plan is an expression of, if it came from a
   * fan-out. Carried through to `meta.json` so a generated component records
   * which option a person actually chose.
   */
  direction?: {
    id: string
    label: string
    rationale: string
    /**
     * Where on each ladder this component sits.
     *
     * Recorded because a position is the only thing a *later* refinement can
     * start from. Without it the package knows which direction was chosen and
     * not what that direction was, so "make this one rounder" has nothing to
     * add one to — and the studio found exactly that by producing `NaN`.
     */
    rungs: Rungs
  }

  composition: Composition
  /** The root is first. */
  parts: ComponentPart[]

  /**
   * The JSX each story renders, as a template.
   *
   * Placeholders: `__VARIANT__` for the variant name, `__PROPS__` for the
   * state's props. A template rather than a function because a plan is DATA —
   * it crosses the boundary between whatever decided the design and the
   * emitters, and an agent has to be able to produce one.
   */
  storyTemplate: string

  /** The selector the rendered checks measure. Usually the root's class. */
  checkSelector?: string

  /**
   * The component arranged as it really ships, for the interaction check.
   *
   * Separate from `storyTemplate` on purpose. A specimen is for LOOKING at:
   * a modal dialog in a specimen renders inline and without its backdrop, or
   * it takes over the page and nothing else can be shown or measured beside
   * it. Behaviour has the opposite requirement — the portal, the backdrop and
   * the focus trap are the things under test, so this template is the real
   * arrangement, rendered alone on its own page and driven.
   *
   * Omitted means the component's ARIA pattern has no behavioural contract
   * registered, or it genuinely has none worth driving.
   */
  interactionTemplate?: string

  tokens: Tier3Token[]
  variants: Variant[]
  styles: StyleRule[]
  states: StateCase[]

  /** Props the wrapper accepts beyond the underlying primitive's. */
  props: Array<{ name: string; type: string; default?: string; description: string }>
}
