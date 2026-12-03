/**
 * Finding, reading and writing the charter a system was built from.
 *
 * The generated package does not contain its own charter — it contains the
 * *compiled* result, `tokens.css`, which is one-way. So the charter has to be
 * found, and where it lives depends on how the system pass was invoked.
 *
 * The search order is explicit and the answer is reported to the studio, so
 * the workbench can say *which file it is about to edit* rather than editing
 * whichever one it happened to find. When there is none, the charter page is
 * read-only and says why — a workbench that silently creates a charter from
 * defaults would regenerate a system against values nobody chose.
 */
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { compile, emitCss, parseCharter, type Charter } from '@atelier/charter'

export type CharterLocation = {
  path: string
  /** How it was found, for the studio to show. */
  via: 'env' | 'system' | 'beside'
}

export type CharterCheck = {
  /**
   * How the charter stands relative to the package.
   *
   * - `matches` — it compiles to exactly the `tokens.css` on disk.
   * - `ahead`   — it is this package's own charter and has been edited since
   *               the package was generated. Expected, and the thing a
   *               workbench exists to produce. Regenerating applies it.
   * - `foreign` — a charter was found *beside* the package that never built
   *               it. Regenerating against it would give one component
   *               different rules from the rest, so it is refused.
   *
   * The two differing cases look identical byte for byte; what separates them
   * is where the file was found. A charter inside the package is the
   * package's own by construction, because a pass writes it there.
   */
  verdict: 'matches' | 'ahead' | 'foreign'
  matches: boolean
  /** Why it differs, in one line the studio can show. */
  reason?: string
}

/**
 * Where this system's charter is.
 *
 * `ATELIER_CHARTER` wins. Otherwise `charter.json` inside the package, then
 * beside it — which is where `lockCharter` puts it for a pass whose output
 * directory is a subdirectory of the workspace.
 */
export function findCharter(systemDir: string, env = process.env): CharterLocation | null {
  const fromEnv = env.ATELIER_CHARTER
  if (fromEnv) {
    const path = resolve(fromEnv)
    return existsSync(path) ? { path, via: 'env' } : null
  }

  const root = resolve(systemDir)
  const inside = join(root, 'charter.json')
  if (existsSync(inside)) return { path: inside, via: 'system' }

  const beside = join(root, '..', 'charter.json')
  return existsSync(beside) ? { path: resolve(beside), via: 'beside' } : null
}

export function readCharterFile(path: string): Charter | null {
  try {
    return parseCharter(JSON.parse(readFileSync(path, 'utf8')))
  } catch {
    return null
  }
}

/**
 * Write a charter, keeping the previous one beside it.
 *
 * One backup, overwritten each time. Not a history — a history belongs in
 * version control, which is where a charter should live — but enough that an
 * edit made by clicking is not the only copy of what came before.
 */
export function writeCharterFile(path: string, charter: Charter): { path: string; backup?: string } {
  const full = resolve(path)
  let backup: string | undefined
  if (existsSync(full)) {
    backup = `${full}.previous`
    copyFileSync(full, backup)
  }
  writeFileSync(full, `${JSON.stringify(charter, null, 2)}\n`, 'utf8')
  return { path: full, backup }
}

/**
 * Does this charter actually describe this package?
 *
 * Compiling is deterministic, so the charter that built a package reproduces
 * its `tokens.css` byte for byte. Anything else means the file found is not
 * the file that was used — and regenerating a component against it would
 * quietly give that one component a different type scale, or palette, or
 * spacing base from every other component beside it.
 *
 * This project found exactly that in its own output: a `charter.json` sitting
 * next to the package, same system name, different type scale, and nothing
 * anywhere that would have noticed.
 */
export function checkCharterMatches(
  systemDir: string,
  charter: Charter,
  /** Where the file was found. A charter beside the package is not its own. */
  via: CharterLocation['via'] = 'beside',
): CharterCheck {
  const differs = (reason: string): CharterCheck => ({
    verdict: via === 'beside' ? 'foreign' : 'ahead',
    matches: false,
    reason,
  })

  const tokensPath = join(resolve(systemDir), 'src', 'tokens.css')
  if (!existsSync(tokensPath)) {
    return {
      verdict: 'foreign',
      matches: false,
      reason: 'This package has no src/tokens.css to compare against.',
    }
  }

  const compiled = compile(charter)
  if (compiled.problems.length) {
    // Not "ahead": a charter that cannot compile cannot generate anything.
    return {
      verdict: 'foreign',
      matches: false,
      reason: `The charter does not compile: ${compiled.problems[0]}`,
    }
  }

  const expected = emitCss(compiled).trim()
  const actual = readFileSync(tokensPath, 'utf8').trim()
  if (expected === actual) return { verdict: 'matches', matches: true }

  // Name the first line that differs. "They are not the same" is not
  // actionable; "your type scale is different" is.
  const a = expected.split('\n')
  const b = actual.split('\n')
  const index = a.findIndex((line, i) => line !== b[i])
  const detail =
    index >= 0 && a[index] && b[index]
      ? ` First difference: this charter says "${a[index]!.trim()}", the package has "${b[index]!.trim()}".`
      : ''

  return differs(
    via === 'beside'
      ? 'This charter was found beside the package rather than inside it, and it does ' +
          `not compile to the package\u2019s tokens, so it is not the one that built it.${detail}`
      : `The charter has been edited since this package was generated.${detail}`,
  )
}
