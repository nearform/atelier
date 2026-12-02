/**
 * What changed between two charters, in terms a component can be judged by.
 *
 * Not a JSON diff. Nobody can act on "shape.control went from 8 to 14" — the
 * question is always *which components does this touch, and how badly*. So the
 * unit here is the **compiled token**: the thing component CSS actually points
 * at, resolved per scheme.
 */
import { compile } from './compile.js'
import type { Charter } from './schema.js'

export type TokenChange = {
  name: string
  /** Per scheme, because a colour can move in dark and hold still in light. */
  from: string
  to: string
  scheme?: 'light' | 'dark'
}

export type CharterDiff = {
  /** Tier-2 tokens whose resolved value moved. */
  changed: TokenChange[]
  /** Tier-2 tokens the new charter no longer emits. Always breaking. */
  removed: string[]
  /** Tier-2 tokens the new charter adds. New capability; breaks nothing. */
  added: string[]
  /**
   * Constraints the new charter cannot satisfy.
   *
   * Charter-wide and fatal: the component pass refuses to generate against a
   * charter that fails its own verification, so nothing can be re-run until
   * these are resolved.
   */
  problems: string[]
}

type Resolved = Map<string, string>

/** Every tier-2 token the charter emits, keyed by name and, for colour, scheme. */
function resolveTier2(charter: Charter): { resolved: Resolved; problems: string[] } {
  const compiled = compile(charter)
  const resolved: Resolved = new Map()

  for (const [name, value] of Object.entries(compiled.tier2Static)) {
    resolved.set(name, value)
  }
  for (const [scheme, map] of Object.entries(compiled.tier2ByScheme)) {
    for (const [name, value] of Object.entries(map)) resolved.set(`${scheme}:${name}`, value)
  }

  // A tier-2 colour is an alias for a tier-1 step, so comparing the aliases
  // would report "nothing changed" for a charter whose entire palette moved.
  // Resolve one more hop, to the value that is actually painted.
  for (const [scheme, map] of Object.entries(compiled.tier1ColorByScheme)) {
    for (const [name, token] of Object.entries(map)) {
      resolved.set(`${scheme}:${name}`, token.css)
    }
  }
  for (const [name, token] of Object.entries(compiled.tier1Static)) {
    resolved.set(name, token.css)
  }

  return { resolved, problems: compiled.problems }
}

const deref = (value: string): string =>
  value.startsWith('var(') ? value.slice(4, -1) : value

/** Follow a tier-2 alias to the value it ends at. */
function finalValue(resolved: Resolved, key: string, depth = 0): string {
  const value = resolved.get(key)
  if (value === undefined || depth > 6) return value ?? ''
  if (!value.startsWith('var(')) return value

  const target = deref(value)
  const scheme = key.includes(':') ? `${key.split(':')[0]}:` : ''
  return (
    finalValue(resolved, `${scheme}${target}`, depth + 1) ||
    finalValue(resolved, target, depth + 1)
  )
}

export function diffCharters(before: Charter, after: Charter): CharterDiff {
  const a = resolveTier2(before)
  const b = resolveTier2(after)

  const changed: TokenChange[] = []
  const removed: string[] = []
  const added: string[] = []

  for (const key of a.resolved.keys()) {
    if (!b.resolved.has(key)) {
      removed.push(key)
      continue
    }
    const from = finalValue(a.resolved, key)
    const to = finalValue(b.resolved, key)
    if (from !== to) {
      const [scheme, name] = key.includes(':') ? key.split(':') : [undefined, key]
      changed.push({ name: name!, from, to, scheme: scheme as 'light' | 'dark' | undefined })
    }
  }
  for (const key of b.resolved.keys()) if (!a.resolved.has(key)) added.push(key)

  return { changed, removed, added, problems: b.problems }
}

/** The tier-2 names a block of component CSS depends on. */
export function tier2Dependencies(css: string): Set<string> {
  const names = new Set<string>()
  for (const match of css.matchAll(/var\(\s*(--at-[a-z0-9-]+)/g)) {
    const name = match[1]!
    // A component's own tier-3 tokens are not dependencies, they are the
    // thing being defined.
    names.add(name)
  }
  return names
}
