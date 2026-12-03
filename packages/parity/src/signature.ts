/**
 * The accessibility signature of a rendered subtree.
 *
 * This is what "the same component" means across five frameworks. Not the
 * same HTML — whitespace, wrapper divs and attribute order are a framework's
 * business — but the same **thing to use**: the same roles in the same
 * structure, the same ARIA state, the same tab stops.
 *
 * ## Why ids are not compared
 *
 * Every adapter generates its own ids (`ui-sdk-v-0-tab-a` in Vue, something
 * else in React). Comparing them would report a difference on every component
 * and tell you nothing. But `aria-controls` and `aria-labelledby` *are* the
 * relationships that make a tablist work, so they are compared on the only
 * thing that matters: whether the attribute is there, and whether it points
 * at an element that exists.
 *
 * A dangling `aria-controls` is a real defect and this catches it; a different
 * string on both sides is not.
 */

/** Attributes whose value is a generated id, or a list of them. */
const ID_REFERENCES = [
  'aria-controls',
  'aria-labelledby',
  'aria-describedby',
  'aria-owns',
  'aria-activedescendant',
  'for',
]

export type NodeSignature = {
  /** Depth-first position, so structure is part of the comparison. */
  path: string
  tag: string
  slot: string | null
  role: string | null
  /** `aria-*` that carry state or names, sorted, with ids normalised. */
  aria: string[]
  /** -1, 0, a positive number, or null for "not focusable by attribute". */
  tabIndex: number | null
  disabled: boolean
  type: string | null
  /**
   * Every attribute name on the element, sorted.
   *
   * The accessibility tree is the right instrument for "is this the same
   * component", and the wrong one for decorative markup: a checkmark is
   * `aria-hidden`, so it is correctly absent from that comparison, and an
   * adapter can render it with mangled attribute names without anything
   * noticing. This is the second instrument.
   */
  attrs: string[]
  /**
   * Whether assistive technology can see this element at all.
   *
   * Two different things are at work and only one of them is inherited.
   *
   * `aria-hidden`, `hidden`, `display: none` and `visibility: hidden` hide a
   * whole **subtree**: a checkmark's `<path>` carries no `aria-hidden` of its
   * own and is every bit as invisible as the `<svg>` around it.
   *
   * `role="none"` is not that. It removes the semantics of **that element
   * only** — its children stay in the accessibility tree, which is exactly
   * why a web component can wrap a `role="tab"` button in a `role="none"`
   * host and lose nothing. Inheriting it hid every tab and made the roles
   * line up one position out.
   *
   * *Visually* hidden — clipped to a pixel — is still exposed, because a
   * screen reader still reads it.
   */
  exposed: boolean
}

export type Signature = NodeSignature[]

/**
 * Runs in the page. Written as a string because it is injected into a browser
 * that has no module system of ours.
 */
export const SIGNATURE_SOURCE = `
window.__atelierSignature = (selector) => {
  const root = document.querySelector(selector)
  if (!root) return null

  const ID_REFS = ${JSON.stringify(ID_REFERENCES)}
  const out = []

  const walk = (el, path, hiddenSubtree) => {
    const aria = []
    for (const attr of Array.from(el.attributes)) {
      if (!attr.name.startsWith('aria-')) continue
      if (ID_REFS.includes(attr.name)) {
        // The relationship, not the string: is it there, and does it land?
        const targets = attr.value.split(/\\s+/).filter(Boolean)
        const resolves = targets.length > 0 && targets.every((id) => document.getElementById(id))
        aria.push(attr.name + '=' + (resolves ? '<resolves>' : '<dangling>'))
      } else {
        aria.push(attr.name + '=' + attr.value)
      }
    }
    aria.sort()

    const role = el.getAttribute('role')
    const style = getComputedStyle(el)

    // Inherited: hides the whole subtree.
    const hidden =
      hiddenSubtree ||
      el.getAttribute('aria-hidden') === 'true' ||
      el.hasAttribute('hidden') ||
      style.display === 'none' ||
      style.visibility === 'hidden'

    // Not inherited: removes this element's semantics and nothing else.
    const presentational = role === 'none' || role === 'presentation'

    const exposed = !hidden && !presentational

    out.push({
      path,
      tag: el.tagName.toLowerCase(),
      // Every attribute name, faithfully. What to ignore is the comparison's
      // policy, and keeping it there means one place decides rather than two
      // that can drift.
      attrs: Array.from(el.attributes).map((attr) => attr.name).sort(),
      slot: el.getAttribute('data-slot'),
      role,
      aria,
      tabIndex: el.hasAttribute('tabindex') ? Number(el.getAttribute('tabindex')) : null,
      disabled: el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true',
      type: el.getAttribute('type'),
      exposed,
    })

    let index = 0
    for (const child of Array.from(el.children)) {
      walk(child, path + '/' + index, hidden)
      index += 1
    }
  }

  walk(root, '', false)
  return out
}
`.trim()

export type SignatureDifference = {
  where: string
  field: string
  reference: string
  actual: string
}

/**
 * The part of a signature that is a parity claim: the accessibility tree.
 *
 * Framework wrappers are not a difference worth reporting. A web component
 * *must* have a host element — `<ui-tabs-tab>` around the real `<button>` —
 * and Vue and Svelte leave their own markers. Comparing raw DOM would report
 * thirteen differences for a component that is identical to use.
 *
 * So the comparison runs over the nodes assistive technology can actually
 * see: something with a role or a `data-slot`, that is not presentational and
 * not hidden. That is not a concession to web components — it is what
 * `role="none"` *means*, and the UI SDK web adapter puts it on exactly those
 * hosts for exactly this reason. A parity check that counts a presentational
 * wrapper as a difference has misunderstood ARIA, not found a bug.
 */
export const semanticNodes = (signature: Signature): NodeSignature[] =>
  signature.filter(
    (node) => node.exposed && (node.role !== null || node.slot !== null),
  )

/**
 * Compare an adapter's signature with React's.
 *
 * React is the reference not because it is correct by definition, but because
 * it is the adapter this product emits today and the one every check in the
 * suite has been run against. A difference is a question, and the answer is
 * sometimes "React is wrong".
 */
export function compareSignatures(
  reference: Signature,
  actual: Signature,
): SignatureDifference[] {
  const left = semanticNodes(reference)
  const right = semanticNodes(actual)
  const differences: SignatureDifference[] = []

  const describe = (node: NodeSignature, index: number) =>
    `#${index} ${node.slot ?? node.tag}${node.role ? ` [${node.role}]` : ''}`

  for (let i = 0; i < Math.max(left.length, right.length); i += 1) {
    const a = left[i]
    const b = right[i]

    if (!a) {
      differences.push({
        where: describe(b!, i),
        field: 'element',
        reference: 'nothing here',
        actual: `${b!.slot ?? b!.tag}${b!.role ? ` [${b!.role}]` : ''}`,
      })
      continue
    }
    if (!b) {
      differences.push({
        where: describe(a, i),
        field: 'element',
        reference: `${a.slot ?? a.tag}${a.role ? ` [${a.role}]` : ''}`,
        actual: 'nothing here',
      })
      continue
    }

    const fields: Array<[string, string, string]> = [
      ['role', String(a.role), String(b.role)],
      ['data-slot', String(a.slot), String(b.slot)],
      ['tabindex', String(a.tabIndex), String(b.tabIndex)],
      ['disabled', String(a.disabled), String(b.disabled)],
      ['aria', a.aria.join(' '), b.aria.join(' ')],
    ]
    for (const [field, x, y] of fields) {
      if (x !== y) {
        differences.push({ where: describe(a, i), field, reference: x, actual: y })
      }
    }
  }

  return differences
}

/** The roles in a signature, in order. The coarsest useful comparison. */
export const rolesOf = (signature: Signature): string[] =>
  signature.filter((node) => node.role).map((node) => node.role!)

export type DecorationDifference = {
  tag: string
  /** Attribute names on one side and not the other. */
  onlyInReference: string[]
  onlyInActual: string[]
}

/**
 * Compare the attribute *names* each adapter puts on decorative elements.
 *
 * **Only the elements the accessibility comparison cannot see** — those
 * outside the accessibility tree. That scope is the whole point and it was
 * wrong once: comparing every element made Angular look broken, because its
 * directives are *attributes* (`<button uiButton atButton>`) and React's
 * composition leaves none of that in the DOM. Those hosts are already
 * compared, properly, on their roles and ARIA. This is for what is left over.
 *
 * What is left over is where the real bug was. React writes
 * `stroke-width="2"` on an `<svg>`; an adapter inserting the same glyph
 * through `innerHTML` from a JSX string writes `strokewidth="{2}"`, and the
 * checkmark renders at the wrong weight. Nothing else here would notice: the
 * glyph is `aria-hidden`, and the source checks read text rather than
 * rendering it.
 *
 * Only tags present on both sides are compared, so a web component's host
 * elements — which exist on one side by necessity — are not a difference.
 */
export function compareDecoration(
  reference: Signature,
  actual: Signature,
): DecorationDifference[] {
  // Generated per framework; the aria comparison already checks that the
  // relationships they carry resolve.
  const IGNORED = new Set(['id'])

  const profile = (signature: Signature): Map<string, Set<string>> => {
    const byTag = new Map<string, Set<string>>()
    for (const node of signature.filter((n) => !n.exposed)) {
      const set = byTag.get(node.tag) ?? new Set<string>()
      for (const attr of node.attrs) if (!IGNORED.has(attr)) set.add(attr)
      byTag.set(node.tag, set)
    }
    return byTag
  }

  const left = profile(reference)
  const right = profile(actual)
  const differences: DecorationDifference[] = []

  for (const [tag, expected] of left) {
    const found = right.get(tag)
    if (!found) continue

    const onlyInReference = [...expected].filter((attr) => !found.has(attr)).sort()
    const onlyInActual = [...found].filter((attr) => !expected.has(attr)).sort()
    if (onlyInReference.length || onlyInActual.length) {
      differences.push({ tag, onlyInReference, onlyInActual })
    }
  }

  return differences
}
