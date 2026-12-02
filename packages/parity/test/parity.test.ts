import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { chromium, type Browser } from 'playwright'
import {
  ADAPTERS, adapterById, compareSignatures, probeAdapter, semanticNodes,
  type FixtureId, type ProbeResult,
} from '../src/index.js'

/**
 * M5's capability probes.
 *
 * The same UI SDK primitive, rendered the idiomatic way in five frameworks,
 * compared on the only thing that matters: **the accessibility tree and the
 * keyboard behaviour**. Not the HTML — wrapper elements, comment markers and
 * attribute order are each framework's business.
 *
 * This is [ADR-0002](../../../docs/adr/0002-ui-sdk-as-component-substrate.md)
 * being held to its promise. If a primitive really does hold all the
 * behaviour, then five adapters should produce the same thing to use, and
 * multi-framework export is mechanical. If not, the bet is wrong and better
 * found here than in someone's product.
 */
let browser: Browser
beforeAll(async () => {
  browser = await chromium.launch()
}, 120_000)
afterAll(async () => {
  await browser?.close()
})

const FIXTURES: FixtureId[] = ['button', 'switch', 'tabs']
const results = new Map<string, ProbeResult>()

const probe = async (adapterId: string, fixture: FixtureId): Promise<ProbeResult> => {
  const key = `${adapterId}:${fixture}`
  if (!results.has(key)) {
    results.set(key, await probeAdapter({ adapter: adapterById(adapterId)!, fixture, browser }))
  }
  return results.get(key)!
}

describe.each(FIXTURES)('%s', (fixture) => {
  test('React renders it, and that is the reference', async () => {
    const result = await probe('react', fixture)
    expect(result.ok, result.error).toBe(true)
    expect(semanticNodes(result.signature).length).toBeGreaterThan(0)
  }, 180_000)

  test.each(ADAPTERS.slice(1).map((a) => a.id))(
    '%s builds, renders, and exposes the same accessibility tree',
    async (adapterId) => {
      const reference = await probe('react', fixture)
      const actual = await probe(adapterId, fixture)

      expect(actual.ok, actual.error).toBe(true)

      const differences = compareSignatures(reference.signature, actual.signature)
      expect(
        differences,
        differences
          .map((d) => `${d.where} ${d.field}: react "${d.reference}" vs "${d.actual}"`)
          .join('\n'),
      ).toEqual([])
    },
    180_000,
  )

  test.each(ADAPTERS.map((a) => a.id))(
    '%s passes the behavioural contract for the pattern it claims',
    async (adapterId) => {
      // The *same* contract the generated React component is held to —
      // selectors come from `data-slot`, which every adapter emits. A
      // tablist's keyboard rules do not care which framework drew it.
      const result = await probe(adapterId, fixture)
      expect(result.ok, result.error).toBe(true)
      expect(result.contract.name).not.toBeNull()
      expect(
        result.contract.findings,
        result.contract.findings.map((f) => f.message).join('\n'),
      ).toEqual([])
    },
    180_000,
  )
})

describe('the comparison itself', () => {
  test('reports a difference when there is one', async () => {
    // A parity check that cannot fail is worth nothing. This renders a plain
    // <button> where the tabs fixture should be: the right tag, no roles, no
    // relationships — the kind of thing a broken adapter would produce.
    const counterfeit = {
      ...adapterById('react')!,
      id: 'counterfeit' as never,
      source: () => `
        import { createRoot } from 'react-dom/client'
        createRoot(document.getElementById('mount')).render(
          <div data-slot="tabs"><button data-slot="tabs-tab">Overview</button></div>,
        )
      `,
    }

    const reference = await probe('react', 'tabs')
    const actual = await probeAdapter({ adapter: counterfeit, fixture: 'tabs', browser })

    expect(actual.ok).toBe(true)
    const differences = compareSignatures(reference.signature, actual.signature)
    expect(differences.length).toBeGreaterThan(0)
    // Specifically: the roles are gone.
    expect(differences.some((d) => d.field === 'role')).toBe(true)
  }, 180_000)

  test('a presentational wrapper is not a difference', async () => {
    // `role="none"` means "I am not in the accessibility tree", and the web
    // adapter puts it on its host elements for exactly that reason. Counting
    // one as a difference would be misreading ARIA, not finding a bug.
    const web = await probe('web', 'tabs')
    const hosts = web.signature.filter((node) => node.role === 'none')
    expect(hosts.length).toBeGreaterThan(0)
    expect(semanticNodes(web.signature).every((node) => node.role !== 'none')).toBe(true)
  }, 180_000)

  test('a dangling id reference is reported, a differing one is not', async () => {
    // Every adapter generates its own ids, so comparing the strings would
    // report a difference on every component. What matters is whether
    // aria-controls lands on something.
    const react = await probe('react', 'tabs')
    const aria = react.signature.flatMap((node) => node.aria)
    expect(aria.some((entry) => entry.endsWith('=<resolves>'))).toBe(true)
    expect(aria.some((entry) => entry.endsWith('=<dangling>'))).toBe(false)
  }, 180_000)
})
