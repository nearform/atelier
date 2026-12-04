/**
 * Where things are, decided once and never from the working directory.
 *
 * ## What went wrong
 *
 * The engine resolved `out/system` against `process.cwd()`. `pnpm --filter
 * @atelier/engine dev` sets the working directory to `apps/engine`, so the
 * default pointed at `apps/engine/out/system` — a directory nothing has ever
 * written. The scripts beside it did something different and equally
 * positional: `resolve(process.cwd(), '../..')`, which is correct only when
 * run through `pnpm --filter` and wrong from the repository root.
 *
 * So the server and the scripts disagreed about where the library lives. A
 * whole library was rebuilt and judged into one of them while the studio
 * showed the other, and nothing anywhere said so: both paths existed, both
 * held eight components, and the stale one answered every request happily.
 *
 * The same positional default made a second copy of the database. Running a
 * script from the repository root created `.atelier/atelier.db` there and
 * filled it with a few snapshots; everything run through `pnpm --filter`
 * wrote to `apps/engine/.atelier/atelier.db`. The cost ledger landed in one
 * of them, and `sqlite3 .atelier/atelier.db 'select … from model_call'`
 * answered "no such table" on a project that had been recording calls all
 * day.
 *
 * ## The rule
 *
 * **Two roots, both derived from this file's own location, neither from the
 * working directory.**
 *
 * The *workspace* root holds `out/` — the charter, the library, the run
 * artefacts, the decision log. It is the user's, and it is found by walking
 * up to the `pnpm-workspace.yaml` that marks the repository.
 *
 * The *engine* root holds `.atelier/` — the workflow snapshots and the cost
 * ledger. That is the engine's own state rather than the user's content, so
 * it travels with the package and is unaffected by where the workspace is.
 * Keeping the two apart is also what let this change land without migrating
 * a database: the ledger is already where this file says it is.
 */
import { existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/** `apps/engine`. Derived from this file, so it cannot drift. */
export const engineRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')

/** The marker that says "this directory is the repository". */
const WORKSPACE_MARKER = 'pnpm-workspace.yaml'

/**
 * The directory that holds `out/`.
 *
 * `ATELIER_WORKSPACE_ROOT` still wins, because a hosted engine will not be
 * inside the workspace it serves at all. Without it, walk up from the engine
 * package until the workspace marker appears.
 */
export function workspaceRoot(env: NodeJS.ProcessEnv = process.env): string {
  if (env.ATELIER_WORKSPACE_ROOT) return resolve(env.ATELIER_WORKSPACE_ROOT)

  let dir = engineRoot
  // Bounded: a filesystem root returns itself from `dirname`, and an
  // unbounded loop on a missing marker would spin rather than fail.
  for (let depth = 0; depth < 32; depth += 1) {
    if (existsSync(join(dir, WORKSPACE_MARKER))) return dir
    const parent = dirname(dir)
    if (parent === dir) break
    dir = parent
  }

  // Published outside a checkout. The package's own directory is the only
  // honest answer, and it is wrong in a way that is obvious rather than
  // silent: `out/` will be empty rather than stale.
  return engineRoot
}

/**
 * The engine's database, as a URL both clients accept.
 *
 * One constant because there were two string literals — `createEngine` and
 * `openLedger` each carried `'file:./.atelier/atelier.db'` — and two places
 * that must agree with no name between them is the shape of a drift waiting
 * to happen. Absolute, and a path containing spaces is fine: both
 * `@libsql/client` and `LibSQLStore` were checked against one.
 */
export const DEFAULT_DB_URL = `file:${join(engineRoot, '.atelier', 'atelier.db')}`

/** The database this process should use. */
export const databaseUrl = (env: NodeJS.ProcessEnv = process.env): string =>
  env.ATELIER_DB_URL ?? DEFAULT_DB_URL
