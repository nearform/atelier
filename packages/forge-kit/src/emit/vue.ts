/**
 * The Vue adapter.
 *
 * The second framework this product emits, and the reason it exists is to
 * prove that the first one was not special. The plan is the contract
 * (docs/05): the same `ComponentPlan` that produced `react.tsx` produces this,
 * with no judgement in between — the parts, their nesting, which one carries
 * the variant, which are logical and which props are forwarded are all read
 * from the plan, not decided here.
 *
 * If that holds, a third adapter is a template and not a project. If it did
 * not hold, [ADR-0002](../../../../docs/adr/0002-ui-sdk-as-component-substrate.md)
 * would be wrong and better to find out now.
 *
 * ## Why `h` and not a single-file component
 *
 * An SFC would need a compiler in the generated package's build, and the
 * output would stop being plain TypeScript that typechecks on its own. The
 * emitted `react.tsx` compiles with `tsc` and nothing else; this does too.
 */
import type { ComponentPart, ComponentPlan } from '../plan.js'
import type { EmittedFile } from './files.js'
import { GENERATED } from './files.js'

export function emitVueAdapter(plan: ComponentPlan): EmittedFile {
  if (!plan.shipped) throw new Error('bespoke Vue emitter not implemented yet')

  const vuePackage = plan.shipped.reactPackage.replace('@ui-sdk/react', '@ui-sdk/vue')
  const variantUnion = plan.variants.map((v) => `'${v.name}'`).join(' | ')
  const defaultVariant = plan.variants[0]!.name
  const root = plan.parts[0]!
  const imports = plan.parts.map((p) => `${p.source} as Base${p.source}`).join(', ')

  const childrenOf = (parent: ComponentPart) =>
    plan.parts.filter((p) => p.nested && (p.nestedIn ?? root.as) === parent.as)

  const standalone = plan.parts.filter((p) => p !== root && !p.nested)

  /**
   * A part's automatic children, recursively.
   *
   * Same recursion as the React emitter and for the same reason: a slider is
   * four levels deep, and rendering one level and stopping produces a
   * component quietly missing most of itself.
   */
  const nested = (parent: ComponentPart, position: 'before' | 'after'): string[] =>
    childrenOf(parent)
      .filter((p) => (p.before ? 'before' : 'after') === position)
      .map((p) => {
        const inner = [...nested(p, 'before'), ...nested(p, 'after')]
        const forwarded = (p.forwardProps ?? [])
          .map((prop) => `, ${JSON.stringify(prop)}: attrs[${JSON.stringify(prop)}]`)
          .join('')
        const props = `{ class: '${p.className}'${forwarded} }`
        const body = p.children
          ? // Fixed markup a part needs, such as a checkbox's glyph. Vue has
            // no JSX here, so it arrives as raw HTML through `innerHTML`.
            `{ innerHTML: ${JSON.stringify(p.children)} }`
          : null

        // Same narrow escape as the wrapper above: a nested part can have
        // required props of its own — a slider's thumb and track do — and
        // the plan supplies them structurally rather than by name.
        if (body) {
          return `h(Base${p.source}, { ...${props}, ...${body} } as never)`
        }
        return inner.length
          ? `h(Base${p.source}, ${props} as never, () => [${inner.join(', ')}])`
          : `h(Base${p.source}, ${props} as never)`
      })

  const component = (part: ComponentPart, isRootName: boolean): string => {
    const name = isRootName ? plan.displayName : part.as
    const carriesVariant = part.carriesVariant === true

    const before = nested(part, 'before')
    const after = nested(part, 'after')
    const slotChildren = [...before, 'slots.default?.()', ...after].join(', ')

    const variantProp = carriesVariant
      ? `\n  props: {\n    /** Visual emphasis. Does not change behaviour. */\n` +
        `    variant: { type: String as PropType<${plan.displayName}Variant>, default: '${defaultVariant}' },\n  },`
      : ''
    const variantAttr = carriesVariant ? `\n          'data-variant': props.variant,` : ''

    const doc = isRootName
      ? `/**
 * ${plan.displayName} — ARIA pattern: ${plan.ariaPattern}.
 *
 * Behaviour, state and accessibility come from ${plan.shipped!.corePackage};
 * this wrapper adds the design system's styling and nothing else.
 */
`
      : ''

    // inheritAttrs: false, because the class has to be merged rather than
    // overwritten. With it on, Vue puts the consumer's class on the root and
    // the component's own class is lost.
    return `${doc}export const ${name} = defineComponent({
  name: '${name}',
  inheritAttrs: false,${variantProp}
  setup(${carriesVariant ? 'props' : '_props'}, { attrs, slots }) {
    return () =>
      h(
        Base${part.source},
        {
          ...attrs,${variantAttr}
          class: ['${part.className}', attrs.class],
          // Everything the consumer wrote arrives in \`attrs\`, which is
          // \`Record<string, unknown>\` — so TypeScript cannot see that a
          // required prop such as a tab's \`value\` is among them, and \`h\`
          // rejects the call. React's adapter has no equivalent problem
          // because it derives its props from the primitive.
          //
          // This is the one unchecked place in a generated file, and it is
          // narrow: the component is still checked, only the forwarded bag is
          // not. Consumers get their props checked by the primitive at
          // runtime, not by this wrapper at compile time.
        } as never,
        () => [${slotChildren}],
      )
  },
})`
  }

  const reexports = plan.parts
    .filter((p) => p.logical)
    .map((p) => `export { ${p.source} as ${p.as} } from '${vuePackage}'`)

  const styled = [root, ...standalone].filter((p) => !p.logical)
  const blocks = styled.map((p) => component(p, p === root))

  return {
    path: `${plan.name}/vue.ts`,
    contents: `${GENERATED(`${plan.displayName} — Vue`)}

import { defineComponent, h, type PropType } from 'vue'
import { ${imports} } from '${vuePackage}'
import './${plan.name}.css'

export type ${plan.displayName}Variant = ${variantUnion}

${[...reexports, ...blocks].join('\n\n')}
`,
  }
}
