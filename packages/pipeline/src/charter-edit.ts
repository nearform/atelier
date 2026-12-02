/**
 * What editing the charter does to the components already generated from it.
 *
 * The question a person actually has when they change a brand colour is not
 * "what changed", it is **"what do I have to look at again"**. Three answers
 * are useful and a JSON diff is not one of them:
 *
 *   unaffected  nothing this component points at moved. Do nothing.
 *   advisory    something moved. It still satisfies every constraint the
 *               charter verifies, but the rendered result is different and
 *               only re-running it checks the things that are measured in a
 *               browser.
 *   breaking    it cannot be regenerated as it stands — a token it depends on
 *               is gone, or the new charter fails its own verification.
 *
 * The distinction that matters is the middle one. A system that called every
 * colour change "breaking" would be ignored within a week; one that called it
 * "fine" would ship a button nobody can read.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import {
  diffCharters, tier2Dependencies, type Charter, type CharterDiff, type TokenChange,
} from '@atelier/charter'

export type Verdict = 'unaffected' | 'advisory' | 'breaking'

export type ComponentImpact = {
  component: string
  verdict: Verdict
  reason: string
  /** The tokens this component points at that moved. */
  changed: TokenChange[]
  /** The tokens it points at that no longer exist. */
  removed: string[]
}

export type EditReport = {
  /** The worst verdict across the system. */
  verdict: Verdict
  diff: CharterDiff
  components: ComponentImpact[]
  summary: string
}

/** The tier-2 tokens a generated component depends on. */
export function dependenciesOf(componentDir: string, componentName: string): Set<string> {
  const tokensCss = join(componentDir, 'tokens.css')
  if (!existsSync(tokensCss)) return new Set()

  const css = readFileSync(tokensCss, 'utf8')
  const referenced = tier2Dependencies(css)

  // A component's own tier-3 tokens appear on both sides of the colon in
  // that file. They are what is being defined, not what it depends on.
  const own = new RegExp(`^--at-${componentName}-`)
  return new Set([...referenced].filter((name) => !own.test(name)))
}

function componentsIn(systemDir: string): Array<{ name: string; dir: string }> {
  const src = join(resolve(systemDir), 'src')
  if (!existsSync(src)) return []
  return readdirSync(src, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => ({ name: entry.name, dir: join(src, entry.name) }))
    .filter((entry) => existsSync(join(entry.dir, 'tokens.css')))
}

export function reportCharterEdit(opts: {
  before: Charter
  after: Charter
  /** The generated package. Absent or empty means nothing to report on. */
  systemDir: string
}): EditReport {
  const diff = diffCharters(opts.before, opts.after)
  const removed = new Set(diff.removed.map((key) => key.split(':').pop()!))
  const changedByName = new Map<string, TokenChange[]>()
  for (const change of diff.changed) {
    changedByName.set(change.name, [...(changedByName.get(change.name) ?? []), change])
  }

  const components: ComponentImpact[] = componentsIn(opts.systemDir).map(
    ({ name, dir }) => {
      const dependencies = dependenciesOf(dir, name)

      // The charter failing its own verification is fatal for everything:
      // the component pass refuses to generate against it at all.
      if (diff.problems.length) {
        return {
          component: name,
          verdict: 'breaking',
          reason:
            `The charter does not satisfy its own constraints ` +
            `(${diff.problems.length} problem(s)), so nothing can be regenerated ` +
            `until that is resolved.`,
          changed: [],
          removed: [],
        }
      }

      const gone = [...dependencies].filter((token) => removed.has(token))
      if (gone.length) {
        return {
          component: name,
          verdict: 'breaking',
          reason:
            `Depends on ${gone.join(', ')}, which the new charter no longer ` +
            `emits. Its CSS would resolve to nothing.`,
          changed: [],
          removed: gone,
        }
      }

      const moved = [...dependencies].flatMap((token) => changedByName.get(token) ?? [])
      if (!moved.length) {
        return {
          component: name,
          verdict: 'unaffected',
          reason: 'Nothing it points at moved.',
          changed: [],
          removed: [],
        }
      }

      const names = [...new Set(moved.map((change) => change.name))]
      return {
        component: name,
        verdict: 'advisory',
        reason:
          `${names.length} token(s) it points at moved ` +
          `(${names.slice(0, 3).join(', ')}${names.length > 3 ? ', …' : ''}). ` +
          `Every charter constraint still holds, but contrast and target size ` +
          `are measured in a browser — re-run it to re-verify.`,
        changed: moved,
        removed: [],
      }
    },
  )

  const verdict: Verdict = diff.problems.length
    ? 'breaking'
    : components.some((c) => c.verdict === 'breaking')
      ? 'breaking'
      : components.some((c) => c.verdict === 'advisory')
        ? 'advisory'
        : 'unaffected'

  const counts = {
    breaking: components.filter((c) => c.verdict === 'breaking').length,
    advisory: components.filter((c) => c.verdict === 'advisory').length,
    unaffected: components.filter((c) => c.verdict === 'unaffected').length,
  }

  const summary = diff.problems.length
    ? `The new charter fails ${diff.problems.length} of its own constraints. ` +
      `Nothing can be regenerated until that is fixed.`
    : components.length === 0
      ? `${diff.changed.length} token(s) moved. No generated components to check.`
      : `${counts.breaking} breaking · ${counts.advisory} advisory · ` +
        `${counts.unaffected} unaffected, from ${diff.changed.length} moved token(s).`

  return { verdict, diff, components, summary }
}
