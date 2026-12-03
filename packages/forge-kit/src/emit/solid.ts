/**
 * The Solid adapter.
 *
 * ## Why there is no JSX here
 *
 * Solid's JSX is a *compile-time transform* — babel-preset-solid rewrites it
 * into `createComponent` and fine-grained DOM updates — not a runtime factory
 * like React's. Emitting JSX would mean the generated package could no longer
 * be typechecked by `tsc` alone, and would need a babel pipeline before
 * anything could be built. So the emitter writes the output of that transform
 * directly, the same choice as Vue's `h`.
 *
 * ## Why every forwarded prop is a getter
 *
 * This is the part that is specific to Solid and easy to get wrong. Solid
 * props are not a plain object: reading `props.variant` *is* the subscription.
 * Spreading them — `{ ...props, class: 'at-switch' }` — reads every value once
 * at component-creation time and produces a component that never updates
 * again. It renders correctly, which is exactly why it survives a demo.
 *
 * So: `merge` and `omit` (Solid 2's replacements for `mergeProps` and
 * `splitProps`) to keep the forwarded bag reactive, and a getter around
 * anything this wrapper computes.
 */
import type { ComponentPart, ComponentPlan } from '../plan.js'
import type { EmittedFile } from './files.js'
import { GENERATED } from './files.js'

export function emitSolidAdapter(plan: ComponentPlan): EmittedFile {
  if (!plan.shipped) throw new Error('bespoke Solid emitter not implemented yet')

  const solidPackage = plan.shipped.reactPackage.replace('@ui-sdk/react', '@ui-sdk/solid')
  const variantUnion = plan.variants.map((v) => `'${v.name}'`).join(' | ')
  const defaultVariant = plan.variants[0]!.name
  const root = plan.parts[0]!
  const imports = plan.parts.map((p) => `${p.source} as Base${p.source}`).join(', ')

  const childrenOf = (parent: ComponentPart) =>
    plan.parts.filter((p) => p.nested && (p.nestedIn ?? root.as) === parent.as)

  const standalone = plan.parts.filter((p) => p !== root && !p.nested)

  /** A part's automatic children, recursively — same shape as every adapter. */
  const nested = (parent: ComponentPart, position: 'before' | 'after'): string[] =>
    childrenOf(parent)
      .filter((p) => (p.before ? 'before' : 'after') === position)
      .map((p) => {
        const inner = [...nested(p, 'before'), ...nested(p, 'after')]
        const entries = [`class: '${p.className}'`]

        for (const prop of p.forwardProps ?? []) {
          // A getter, so the forwarded value stays live.
          entries.push(`get ${JSON.stringify(prop)}() { return props[${JSON.stringify(prop)}] }`)
        }
        if (p.children) {
          entries.push(`innerHTML: ${JSON.stringify(p.children)}`)
        } else if (inner.length) {
          entries.push(`get children() { return [${inner.join(', ')}] }`)
        }

        return `createComponent(Base${p.source}, { ${entries.join(', ')} } as never)`
      })

  const component = (part: ComponentPart, isRootName: boolean): string => {
    const name = isRootName ? plan.displayName : part.as
    const carriesVariant = part.carriesVariant === true

    const before = nested(part, 'before')
    const after = nested(part, 'after')
    const childExpr = [...before, 'props.children', ...after].join(', ')

    const own = carriesVariant
      ? `'variant', 'class', 'children'`
      : `'class', 'children'`

    const variantEntry = carriesVariant
      ? `\n        get 'data-variant'() {\n          return props.variant ?? '${defaultVariant}'\n        },`
      : ''

    const variantProp = carriesVariant
      ? `\n  /** Visual emphasis. Does not change behaviour. */\n  variant?: ${plan.displayName}Variant`
      : ''

    const doc = isRootName
      ? `/**
 * ${plan.displayName} — ARIA pattern: ${plan.ariaPattern}.
 *
 * Behaviour, state and accessibility come from ${plan.shipped!.corePackage};
 * this wrapper adds the design system's styling and nothing else.
 */
`
      : ''

    return `export type ${name}Props = {
  class?: string
  children?: SolidElement${variantProp}
  [key: string]: unknown
}

${doc}export function ${name}(props: ${name}Props) {
  return createComponent(
    Base${part.source},
    merge(omit(props, ${own}), {${variantEntry}
      get class() {
        return ['${part.className}', props.class].filter(Boolean).join(' ')
      },
      get children() {
        return [${childExpr}]
      },
    }) as never,
  )
}`
  }

  const reexports = plan.parts
    .filter((p) => p.logical)
    .map((p) => `export { ${p.source} as ${p.as} } from '${solidPackage}'`)

  const styled = [root, ...standalone].filter((p) => !p.logical)
  const blocks = styled.map((p) => component(p, p === root))

  return {
    path: `${plan.name}/solid.ts`,
    contents: `${GENERATED(`${plan.displayName} — Solid`)}

import { createComponent, merge, omit, type Element as SolidElement } from 'solid-js'
import { ${imports} } from '${solidPackage}'
import './${plan.name}.css'

export type ${plan.displayName}Variant = ${variantUnion}

${[...reexports, ...blocks].join('\n\n')}
`,
  }
}
