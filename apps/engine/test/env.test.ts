import { afterAll, afterEach, describe, expect, test } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadEnv } from '../src/env.js'

/**
 * The engine reads its own `.env`.
 *
 * This is a test for something that was missing rather than broken. The
 * repository had a `.env.example`, a gitignore rule and a README line telling
 * you to write a key into `apps/engine/.env` — and nothing that read the
 * file. A key put there did nothing, silently: the pass still ran, tier 2
 * still abstained, and the reason it gave was "no ANTHROPIC_API_KEY", which
 * was true of the process and false of the file you had just edited.
 */
const dir = mkdtempSync(join(tmpdir(), 'atelier-env-'))
const written: string[] = []

afterEach(() => {
  for (const key of written.splice(0)) delete process.env[key]
})

const envFile = (contents: string): string => {
  const path = join(dir, `${Math.random().toString(36).slice(2)}.env`)
  writeFileSync(path, contents)
  return path
}

describe('loading the engine env file', () => {
  test('reads keys, ignoring comments and blank lines', () => {
    const loaded = loadEnv(
      envFile('# a comment\n\nATELIER_TEST_KEY=abc123\nATELIER_TEST_MODEL=anthropic/x\n'),
    )
    written.push(...loaded)

    expect(loaded.sort()).toEqual(['ATELIER_TEST_KEY', 'ATELIER_TEST_MODEL'])
    expect(process.env.ATELIER_TEST_KEY).toBe('abc123')
  })

  test('strips surrounding quotes', () => {
    written.push(...loadEnv(envFile('ATELIER_TEST_QUOTED="with spaces"\n')))
    expect(process.env.ATELIER_TEST_QUOTED).toBe('with spaces')
  })

  test('keeps a value containing an equals sign intact', () => {
    // Base64 and tokens end in `=` more often than not.
    written.push(...loadEnv(envFile('ATELIER_TEST_B64=abc==\n')))
    expect(process.env.ATELIER_TEST_B64).toBe('abc==')
  })

  test('never overrides a variable the caller exported', () => {
    // Someone who typed it meant it; a file on disk should not win.
    process.env.ATELIER_TEST_EXPORTED = 'from the shell'
    written.push('ATELIER_TEST_EXPORTED')

    const loaded = loadEnv(envFile('ATELIER_TEST_EXPORTED=from the file\n'))
    expect(loaded).toEqual([])
    expect(process.env.ATELIER_TEST_EXPORTED).toBe('from the shell')
  })

  test('a missing file is simply no configuration', () => {
    expect(loadEnv(join(dir, 'nothing-here.env'))).toEqual([])
  })
})

afterAll(() => rmSync(dir, { recursive: true, force: true }))
