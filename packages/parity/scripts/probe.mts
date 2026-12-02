/**
 * The M5 capability probes.
 *
 *   pnpm --filter @atelier/parity exec tsx scripts/probe.mts
 *
 * The same primitive in every adapter: does it build, does it render, is its
 * accessibility skeleton the same as React's, and does it pass the behavioural
 * contract for the pattern it claims.
 */
import { chromium } from 'playwright'
import { ADAPTERS, compareSignatures, probeAdapter, type FixtureId } from '../src/index.js'

const FIXTURES: FixtureId[] = ['button', 'switch', 'tabs']
const browser = await chromium.launch()

for (const fixture of FIXTURES) {
  console.log(`\n${'─'.repeat(74)}\n${fixture}\n`)

  const reference = await probeAdapter({
    adapter: ADAPTERS[0]!,
    fixture,
    browser,
  })
  if (!reference.ok) {
    console.log(`  react is the reference and it failed: ${reference.error}`)
    continue
  }
  console.log(
    `  react        ✓ reference · ${reference.signature.length} nodes · ` +
      `${reference.contract.name ?? 'no'} contract: ${reference.contract.findings.length} finding(s)`,
  )

  for (const adapter of ADAPTERS.slice(1)) {
    const result = await probeAdapter({ adapter, fixture, browser })
    if (!result.ok) {
      console.log(`  ${adapter.id.padEnd(12)} ✗ ${result.error}`)
      continue
    }

    const differences = compareSignatures(reference.signature, result.signature)
    const contract = result.contract.findings.length
    console.log(
      `  ${adapter.id.padEnd(12)} ${differences.length === 0 && contract === 0 ? '✓' : '!'} ` +
        `${differences.length} difference(s) · ` +
        `${result.contract.name ?? 'no'} contract: ${contract} finding(s)`,
    )
    for (const difference of differences.slice(0, 4)) {
      console.log(
        `               ${difference.where} ${difference.field}: ` +
          `react "${difference.reference}" vs "${difference.actual}"`,
      )
    }
    for (const finding of result.contract.findings.slice(0, 3)) {
      console.log(`               ${finding.rule}: ${finding.message}`)
    }
  }
}

await browser.close()
