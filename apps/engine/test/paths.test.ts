/**
 * Where things are must not depend on where you were standing.
 *
 * The bug this guards against cost a whole rebuild-and-judge of the library:
 * the server resolved `out/system` against the working directory, `pnpm
 * --filter` makes that `apps/engine`, and so the engine served a path nothing
 * had ever written while the real library sat one level up. Nothing failed.
 * Both directories existed and both answered.
 */
import { afterEach, describe, expect, test } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { basename, dirname, isAbsolute, join } from 'node:path'
import { DEFAULT_DB_URL, databaseUrl, engineRoot, workspaceRoot } from '../src/paths.js'

const started = process.cwd()
afterEach(() => process.chdir(started))

describe('the engine root', () => {
  test('is the package directory, found from the source rather than the shell', () => {
    expect(basename(engineRoot)).toBe('engine')
    const manifest = JSON.parse(readFileSync(join(engineRoot, 'package.json'), 'utf8')) as {
      name: string
    }
    expect(manifest.name).toBe('@atelier/engine')
  })
})

describe('the workspace root', () => {
  test('is the directory holding the workspace marker', () => {
    expect(existsSync(join(workspaceRoot(), 'pnpm-workspace.yaml'))).toBe(true)
  })

  test('is above the engine, not the engine', () => {
    // If these were ever equal, `out/system` would mean `apps/engine/out/system`
    // again — which is exactly the path that served a library nobody wrote.
    expect(workspaceRoot()).not.toBe(engineRoot)
    expect(engineRoot.startsWith(workspaceRoot())).toBe(true)
  })

  test('does not move when the working directory does', () => {
    // The whole point. Vitest runs with the working directory at the package;
    // the answer must be the same from the repository root and from `/`.
    const fromPackage = workspaceRoot()

    process.chdir(dirname(engineRoot))
    expect(workspaceRoot()).toBe(fromPackage)

    process.chdir('/')
    expect(workspaceRoot()).toBe(fromPackage)
  })

  test('yields to an explicit root, for an engine that is not inside one', () => {
    expect(workspaceRoot({ ATELIER_WORKSPACE_ROOT: '/srv/atelier' } as NodeJS.ProcessEnv)).toBe(
      '/srv/atelier',
    )
  })
})

describe('the database url', () => {
  test('is one absolute path under the engine, not a relative literal', () => {
    // Two copies of `file:./.atelier/atelier.db` — one in `createEngine`, one
    // in `openLedger` — put the cost ledger in a different file from the
    // workflow snapshots depending on where the command ran. Reading the
    // ledger back from the repository root reported "no such table" on a
    // project that had been recording calls all day.
    expect(DEFAULT_DB_URL.startsWith('file:')).toBe(true)
    const path = DEFAULT_DB_URL.slice('file:'.length)
    expect(isAbsolute(path)).toBe(true)
    expect(path).toBe(join(engineRoot, '.atelier', 'atelier.db'))
  })

  test('travels with the engine, not with the workspace', () => {
    // Snapshots and the ledger are the engine's own state. Pointing a new
    // workspace at the engine must not hand it a different ledger — and
    // keeping them apart is what let the anchoring change land without
    // moving a database.
    expect(DEFAULT_DB_URL).toContain(engineRoot)
    expect(DEFAULT_DB_URL.startsWith(`file:${workspaceRoot()}/out`)).toBe(false)
  })

  test('yields to ATELIER_DB_URL', () => {
    expect(databaseUrl({ ATELIER_DB_URL: 'libsql://somewhere' } as NodeJS.ProcessEnv)).toBe(
      'libsql://somewhere',
    )
    expect(databaseUrl({} as NodeJS.ProcessEnv)).toBe(DEFAULT_DB_URL)
  })
})
