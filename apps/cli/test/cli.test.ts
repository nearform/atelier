import { afterAll, describe, expect, test } from 'vitest'
import { execFile } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { charterFromBrief } from '@atelier/charter'

const run = promisify(execFile)
const main = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'main.ts')
const dir = mkdtempSync(join(tmpdir(), 'atelier-cli-'))
const charterPath = join(dir, 'charter.json')
writeFileSync(
  charterPath,
  JSON.stringify(charterFromBrief({ name: 'Test', brand: '#5b5bd6' }), null, 2),
)

afterAll(() => rmSync(dir, { recursive: true, force: true }))

/** Run the CLI as a user would, and report the exit code rather than throwing. */
async function cli(...args: string[]): Promise<{ code: number; out: string; err: string }> {
  try {
    const { stdout, stderr } = await run('npx', ['tsx', main, ...args], { cwd: dir })
    return { code: 0, out: stdout, err: stderr }
  } catch (error) {
    const failure = error as { code?: number; stdout?: string; stderr?: string }
    return { code: failure.code ?? 1, out: failure.stdout ?? '', err: failure.stderr ?? '' }
  }
}

describe('the command line', () => {
  test('prints usage and succeeds when asked for nothing', async () => {
    const result = await cli()
    expect(result.code).toBe(0)
    expect(result.out).toContain('atelier component')
    expect(result.out).toContain('atelier directions')
  }, 120_000)

  test('exits non-zero on a command it does not have', async () => {
    // A gate that exits 0 on a typo is a gate that passes everything in CI.
    expect((await cli('summon')).code).toBe(2)
  }, 120_000)

  test('exits non-zero when a component brief is missing', async () => {
    expect((await cli('component', charterPath)).code).toBe(2)
  }, 120_000)

  test('lists three directions and says what the pick rests on', async () => {
    const result = await cli(
      'directions',
      charterPath,
      'Button: primary, secondary',
      '--skip-rendered',
    )
    expect(result.code).toBe(0)
    for (const id of ['quiet', 'grounded', 'expressive']) {
      expect(result.out).toContain(id)
    }
    // Never silently an opinion: the terminal says the ordering is countable.
    expect(result.out).toContain('not taste')
    expect(result.out).toContain('--direction')
  }, 300_000)

  test('writes the direction it was asked for', async () => {
    const out = join(dir, 'system')
    const result = await cli(
      'component',
      charterPath,
      'Button: primary',
      '--out',
      out,
      '--direction',
      'expressive',
      '--skip-rendered',
    )
    expect(result.code).toBe(0)
    expect(result.out).toContain('expressive')
  }, 300_000)

  test('refuses a direction that does not exist rather than quietly using the default', async () => {
    const result = await cli(
      'component',
      charterPath,
      'Button: primary',
      '--out',
      join(dir, 'system2'),
      '--direction',
      'flamboyant',
      '--skip-rendered',
    )
    expect(result.code).toBe(1)
    expect(`${result.out}${result.err}`).toContain('Unknown design direction')
  }, 300_000)
})
