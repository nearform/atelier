/**
 * Load `apps/engine/.env` into the process.
 *
 * Imported for its side effect, first, before anything reads `process.env`.
 *
 * This exists because it was missing and nothing said so. The repository had
 * a `.env.example`, a gitignore rule, and a README line telling you to write
 * a key into `apps/engine/.env` — and not one line of code that read the
 * file. A key put there did nothing at all, silently, which is the worst way
 * for configuration to fail: the pass still runs, tier 2 still abstains, and
 * the reason it gives is "no ANTHROPIC_API_KEY", which is true of the process
 * and false of the file you just edited.
 *
 * No dependency: it is a handful of lines, and `dotenv` would be a package in
 * the dependency tree of a design-system generator for the sake of them.
 */
import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))

export function loadEnv(path = resolve(here, '..', '.env')): string[] {
  if (!existsSync(path)) return []

  const loaded: string[] = []
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue

    const eq = trimmed.indexOf('=')
    if (eq < 1) continue

    const key = trimmed.slice(0, eq).trim()
    let value = trimmed.slice(eq + 1).trim()
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }

    // A real environment variable wins. Someone who exported a key meant it,
    // and a file on disk should not quietly override what they typed.
    if (process.env[key] === undefined) {
      process.env[key] = value
      loaded.push(key)
    }
  }
  return loaded
}

loadEnv()
