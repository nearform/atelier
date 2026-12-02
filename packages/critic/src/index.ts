import type { Compiled } from '@atelier/charter'
import type { TokenContext } from './checks/css-tokens.js'

export * from './finding.js'
export * from './checks/css-tokens.js'
export * from './checks/no-atelier-import.js'
export * from './rendered/check.js'
export * from './rendered/interaction.js'
export * from './rendered/patterns/index.js'
export * from './judge/index.js'

/**
 * Build a check context from a compiled charter. The tier sets come from the
 * compiler, so the checks can never drift from the tokens that actually exist.
 */
export function contextFromCompiled(
  compiled: Compiled,
  file?: string,
): TokenContext {
  const tier1 = new Set<string>(Object.keys(compiled.tier1Static))
  for (const map of Object.values(compiled.tier1ColorByScheme)) {
    for (const name of Object.keys(map)) tier1.add(name)
  }

  const tier2 = new Set<string>(Object.keys(compiled.tier2Static))
  for (const map of Object.values(compiled.tier2ByScheme)) {
    for (const name of Object.keys(map)) tier2.add(name)
  }

  return {
    tier1,
    tier2,
    allowedUnits: new Set(['rem', 'ch', 'vh', 'vw']),
    file,
  }
}
