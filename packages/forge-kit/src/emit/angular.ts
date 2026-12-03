/**
 * The Angular adapter.
 *
 * ## Why this one is shaped differently
 *
 * The other four adapters wrap a primitive in a component. UI SDK's Angular
 * adapter is **directives** — `[uiButton]` goes on a `<button>` the consumer
 * writes — so there is nothing to wrap. A styling layer has to attach to that
 * same element.
 *
 * So each styled part becomes a component with an **attribute selector**
 * (`[atButton]`). The host element stays the consumer's, which means no extra
 * node in the DOM and no change to the accessibility tree; the template only
 * supplies the fixed inner structure.
 *
 * `ViewEncapsulation.None` because this component owns no styles: with the
 * default, Angular stamps `_ngcontent-*` attributes onto the markup it
 * renders, and nothing in a design system wants those.
 *
 *     <button uiButton atButton variant="primary">Save</button>
 *
 * Two attributes rather than one, and that is deliberate. Attaching the UI
 * SDK directive through `hostDirectives` would hide it — and would also
 * swallow every input the primitive declares, because forwarding them needs a
 * list of their names that the plan does not carry. Written side by side, the
 * primitive's inputs are set on the host and work exactly as its own
 * documentation says they do.
 *
 * ## Fixed markup goes straight into the template
 *
 * An Angular template *is* HTML, so a checkbox's checkmark is inlined rather
 * than inserted through `[innerHTML]` — which would also have run it through
 * Angular's sanitiser, where an `<svg>` is not on the allowed list.
 */
import type { ComponentPart, ComponentPlan } from '../plan.js'
import type { EmittedFile } from './files.js'
import { GENERATED } from './files.js'

/** `SwitchThumb` → `uiSwitchThumb`, the selector UI SDK gives its directives. */
const uiSelector = (source: string): string =>
  `ui${source.charAt(0).toUpperCase()}${source.slice(1)}`

/** `Switch` → `atSwitch`, ours. */
const atSelector = (name: string): string =>
  `at${name.charAt(0).toUpperCase()}${name.slice(1)}`

export function emitAngularAdapter(plan: ComponentPlan): EmittedFile {
  if (!plan.shipped) throw new Error('bespoke Angular emitter not implemented yet')

  const angularPackage = plan.shipped.reactPackage.replace('@ui-sdk/react', '@ui-sdk/angular')
  const variantUnion = plan.variants.map((v) => `'${v.name}'`).join(' | ')
  const defaultVariant = plan.variants[0]!.name
  const root = plan.parts[0]!

  const childrenOf = (parent: ComponentPart) =>
    plan.parts.filter((p) => p.nested && (p.nestedIn ?? root.as) === parent.as)

  const standalone = plan.parts.filter((p) => p !== root && !p.nested)

  /** Nested parts this file's template renders, so they can be imported. */
  const nestedSources = (part: ComponentPart): string[] => {
    const found: string[] = []
    const walk = (p: ComponentPart) => {
      for (const child of childrenOf(p)) {
        found.push(child.source)
        walk(child)
      }
    }
    walk(part)
    return [...new Set(found)]
  }

  /** Template markup for a part's automatic children, recursively. */
  const nested = (parent: ComponentPart, position: 'before' | 'after', depth: number): string =>
    childrenOf(parent)
      .filter((p) => (p.before ? 'before' : 'after') === position)
      .map((p) => {
        const pad = '  '.repeat(depth)
        const forwarded = (p.forwardProps ?? [])
          .map((prop) => ` [attr.${prop}]="${propertyName(prop)}()"`)
          .join('')
        const inner =
          nested(p, 'before', depth + 1) +
          // An Angular template is HTML, so this drops straight in.
          (p.children ? `\n${pad}  ${p.children}` : '') +
          nested(p, 'after', depth + 1)

        // A span: a nested part is a styling and behaviour hook, and the
        // directive supplies whatever roles and attributes it needs.
        return inner
          ? `\n${pad}<span ${uiSelector(p.source)} class="${p.className}"${forwarded}>${inner}\n${pad}</span>`
          : `\n${pad}<span ${uiSelector(p.source)} class="${p.className}"${forwarded}></span>`
      })
      .join('')

  const component = (part: ComponentPart, isRootName: boolean): string => {
    const name = isRootName ? plan.displayName : part.as
    const carriesVariant = part.carriesVariant === true

    const forwardedProps = [
      ...new Set(
        nestedSources(part).flatMap((source) => {
          const found = plan.parts.find((p) => p.source === source)
          return found?.forwardProps ?? []
        }),
      ),
    ]

    const inputs = [
      ...(carriesVariant
        ? [
            `  /** Visual emphasis. Does not change behaviour. */\n` +
              `  variant = input<${plan.displayName}Variant>('${defaultVariant}')`,
          ]
        : []),
      ...forwardedProps.map(
        (prop) =>
          `  /** Forwarded to the part that actually needs it. */\n` +
          `  ${propertyName(prop)} = input<string | undefined>(undefined, { alias: ${JSON.stringify(prop)} })`,
      ),
    ]

    const hostBindings = [`    class: '${part.className}',`]
    if (carriesVariant) hostBindings.push(`    '[attr.data-variant]': 'variant()',`)

    const imported = nestedSources(part)
    const importsLine = imported.length
      ? `\n  imports: [${imported.map((source) => `Base${source}`).join(', ')}],`
      : ''

    // No `styleUrl`, deliberately.
    //
    // The design system's CSS is global by nature — class-based and
    // token-driven — so routing it through a component with
    // `ViewEncapsulation.None` would be a roundabout way of making it global
    // again, and it would make the component depend on a build tool that can
    // resolve the URL. Angular's JIT cannot fetch one at all.
    //
    // Consumers add `@scope/ui/<component>.css` to their global styles, the
    // same way they already add `tokens.css`. The export map exposes it.

    const body =
      nested(part, 'before', 2) + '\n    <ng-content />' + nested(part, 'after', 2)

    const doc = isRootName
      ? `/**
 * ${plan.displayName} — ARIA pattern: ${plan.ariaPattern}.
 *
 * Put it beside the primitive's own directive:
 *
 *     <button ${uiSelector(part.source)} ${atSelector(name)}>…</button>
 *
 * Behaviour, state and accessibility come from ${plan.shipped!.corePackage};
 * this adds the design system's styling and nothing else.
 */
`
      : ''

    return `${doc}@Component({
  selector: '[${atSelector(name)}]',
  standalone: true,${importsLine}
  encapsulation: ViewEncapsulation.None,
  host: {
${hostBindings.join('\n')}
  },
  template: \`${body}
  \`,
})
export class ${name} {
${inputs.join('\n') || '  // No inputs of its own; the primitive takes them on the host.'}
}`
  }

  const reexports = plan.parts
    .filter((p) => p.logical)
    .map((p) => `export { ${p.source} as ${p.as} } from '${angularPackage}'`)

  const styled = [root, ...standalone].filter((p) => !p.logical)
  const blocks = styled.map((p) => component(p, p === root))

  const allNested = [...new Set(styled.flatMap((p) => nestedSources(p)))]
  const importLine = allNested.length
    ? `import { ${allNested.map((s) => `${s} as Base${s}`).join(', ')} } from '${angularPackage}'\n`
    : ''

  return {
    path: `${plan.name}/angular.ts`,
    contents: `${GENERATED(`${plan.displayName} — Angular`)}

import { Component, ViewEncapsulation, input } from '@angular/core'
${importLine}
export type ${plan.displayName}Variant = ${variantUnion}

${[...reexports, ...blocks].join('\n\n')}
`,
  }
}

/** `aria-label` → `ariaLabel`, a usable class property name. */
function propertyName(attribute: string): string {
  return attribute.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase())
}
