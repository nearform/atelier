/**
 * One decision, every component, all or nothing.
 *
 * Refining one component at a time is atomic per component — and applied
 * eight times in a row that guarantee is worth much less than it sounds. If
 * the seventh fails, six have moved, two have not, every individual pass
 * reported success, and the library is quietly incoherent.
 *
 * So the test that matters is the failing one: when any component cannot
 * clear the gate, the package must be byte-for-byte what it was.
 */
import { afterAll, describe, expect, test } from 'vitest'
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { charterFromBrief } from '@atelier/charter'
import { DIRECTIONS } from '@atelier/forge-kit'
import { refineSystem, runComponentPass } from '../src/index.js'

const dir = mkdtempSync(join(tmpdir(), 'atelier-sysrefine-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

const charterPath = join(dir, 'charter.json')
writeFileSync(
  charterPath,
  JSON.stringify(charterFromBrief({ name: 'Northwind', brand: '#5b5bd6' }), null, 2),
)

const outDir = join(dir, 'system')
const quiet = DIRECTIONS.find((d) => d.id === 'quiet')!
const expressive = DIRECTIONS.find((d) => d.id === 'expressive')!

/** Every file in the package, with its contents. The whole state. */
const snapshot = (root: string): Record<string, string> => {
  const out: Record<string, string> = {}
  const walk = (current: string, prefix = '') => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = join(current, entry.name)
      if (entry.isDirectory()) walk(full, `${prefix}${entry.name}/`)
      else if (statSync(full).isFile()) out[`${prefix}${entry.name}`] = readFileSync(full, 'utf8')
    }
  }
  walk(root)
  return out
}

describe('refining a whole system', () => {
  test('seeds two components to refine', async () => {
    for (const brief of ['Button: primary, secondary', 'Switch']) {
      const result = await runComponentPass({
        charterPath,
        brief,
        outDir,
        packageName: '@test/ui',
        directionId: 'quiet',
        skipRendered: true,
      })
      expect(result.ok, brief).toBe(true)
    }
  }, 120_000)

  test('moves every component in one commit', async () => {
    const result = await refineSystem({
      charterPath,
      outDir,
      packageName: '@test/ui',
      skipRendered: true,
      items: [
        { name: 'button', brief: 'Button: primary, secondary', direction: expressive },
        { name: 'switch', brief: 'Switch', direction: expressive },
      ],
    })

    expect(result.ok).toBe(true)
    expect(result.components.map((c) => c.ok)).toEqual([true, true])
    expect(result.written).toContain('DESIGN.md')
    expect(result.written).toContain('charter.json')

    for (const name of ['button', 'switch']) {
      const meta = JSON.parse(
        readFileSync(join(outDir, 'src', name, 'meta.json'), 'utf8'),
      ) as { direction?: { rungs?: Record<string, number> } }
      expect(meta.direction?.rungs, name).toEqual(expressive.rungs)
    }
  }, 120_000)

  test('writes nothing at all when one component fails', async () => {
    const before = snapshot(outDir)

    const result = await refineSystem({
      charterPath,
      outDir,
      packageName: '@test/ui',
      skipRendered: true,
      items: [
        // The first would succeed on its own. The second cannot be planned —
        // no recipe, no catalogue entry — so the whole thing is abandoned and
        // the first one's success must not reach disk.
        { name: 'button', brief: 'Button: primary, secondary', direction: quiet },
        { name: 'nonsense', brief: 'Blorptron: a thing that does not exist', direction: quiet },
      ],
    })

    expect(result.ok).toBe(false)
    expect(result.written).toEqual([])
    expect(result.abandoned).toContain('nothing was written')
    expect(result.abandoned).toContain('nonsense')
    expect(result.components[0]!.ok).toBe(true)
    expect(result.components[1]!.ok).toBe(false)

    // The guarantee, stated as bytes: the package is exactly as it was, and
    // `button` is still at the Expressive rungs the previous test wrote.
    expect(snapshot(outDir)).toEqual(before)
  }, 120_000)

  test('a charter that cannot be used stops it before anything is staged', async () => {
    const before = snapshot(outDir)
    const result = await refineSystem({
      charterPath: join(dir, 'does-not-exist.json'),
      outDir,
      packageName: '@test/ui',
      items: [{ name: 'button', brief: 'Button: primary', direction: quiet }],
    }).catch((error: Error) => ({ ok: false, abandoned: error.message, written: [] as string[] }))

    expect(result.ok).toBe(false)
    expect(result.written).toEqual([])
    expect(snapshot(outDir)).toEqual(before)
  })
})
