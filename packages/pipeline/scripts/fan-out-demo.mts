/**
 * Run the real fan-out, with the real gate, against several briefs.
 *
 *   pnpm --filter @atelier/pipeline exec tsx scripts/fan-out-demo.mts [brief...]
 *
 * Kept because "do the three directions survive the accessibility gate" is a
 * question worth being able to ask again after any change to the ladders.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { charterFromBrief } from '@atelier/charter'
import { formatFinding } from '@atelier/critic'
import { runFanOut } from '../src/index.js'

const briefs = process.argv.slice(2).length
  ? process.argv.slice(2)
  : ['Button: primary, secondary, ghost', 'Input', 'Switch', 'Tabs']

const dir = mkdtempSync(join(tmpdir(), 'atelier-demo-'))
writeFileSync(
  join(dir, 'charter.json'),
  JSON.stringify(charterFromBrief({ name: 'Demo', brand: '#5b5bd6' }), null, 2),
)

for (const brief of briefs) {
  console.log(`\n${'─'.repeat(72)}\n${brief}\n`)
  const result = await runFanOut({
    charterPath: join(dir, 'charter.json'),
    brief,
    outDir: join(dir, 'system'),
    packageName: '@demo/ui',
    artefactRoot: join(dir, 'artefacts', brief.replace(/\W+/g, '-')),
  })

  for (const c of result.surviving) {
    console.log(
      `  ✓ ${c.directionId.padEnd(12)} ${c.advisories.length} advisory · ` +
        `${c.distanceFromBaseline}/${c.plan.tokens.length} tokens moved`,
    )
  }
  for (const d of result.dropped) {
    console.log(`  ✗ ${d.id.padEnd(12)} ${d.reason}`)
    for (const f of d.blocking.slice(0, 4)) console.log(formatFinding(f).replace(/^/gm, '      '))
  }
  if (result.recommendation) {
    console.log(`\n  → ${result.recommendation.directionId} (${result.recommendation.basis})`)
    console.log(`    ${result.recommendation.reason}`)
  }
  if (result.reason) console.log(`  ! ${result.reason}`)
}

rmSync(dir, { recursive: true, force: true })
