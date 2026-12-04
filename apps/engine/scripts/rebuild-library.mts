/**
 * Regenerate the whole library from one charter, into one directory.
 *
 * Needed because a package generated before `runComponentPass` started
 * writing `charter.json` cannot say which rules it was built from — and the
 * workbench, correctly, refuses to regenerate a component against a charter
 * that did not build the others.
 *
 *     pnpm --filter @atelier/engine rebuild-library -- --out out/system
 *
 * Named `rebuild-library` and not `rebuild`: `pnpm rebuild` is a built-in
 * that rebuilds native dependencies, so `pnpm --filter @atelier/engine
 * rebuild` quietly does that instead of this and reports success at it.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { runComponentPass } from '@atelier/pipeline'

const root = resolve(process.cwd(), '../..')
const arg = (name: string, fallback: string) => {
  const index = process.argv.indexOf(`--${name}`)
  return index >= 0 ? process.argv[index + 1]! : fallback
}

const charterPath = resolve(root, arg('charter', 'out/charter.json'))
const outDir = resolve(root, arg('out', 'out/system'))
const from = resolve(root, arg('from', 'out/system'))
const packageName = arg('package', '@northwind/ui')

// The briefs come from the package being replaced, so the rebuild produces
// the same library rather than a new one.
const briefs = readdirSync(join(from, 'src'), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => {
    const meta = JSON.parse(
      readFileSync(join(from, 'src', entry.name, 'meta.json'), 'utf8'),
    ) as { brief?: string; name: string }
    return meta.brief ?? meta.name
  })

console.log(`charter ${charterPath}`)
console.log(`out     ${outDir}`)
console.log(`${briefs.length} components\n`)

let failed = 0
for (const brief of briefs) {
  const started = Date.now()
  const result = await runComponentPass({ charterPath, brief, outDir, packageName })
  const seconds = ((Date.now() - started) / 1000).toFixed(1)
  if (result.ok) {
    console.log(`  ok    ${result.plan?.name} (${seconds}s)`)
  } else {
    failed++
    console.log(`  FAIL  ${brief} (${seconds}s)`)
    for (const finding of result.findings.filter((f) => f.severity <= 1)) {
      console.log(`        ${finding.rule}: ${finding.message}`)
    }
  }
}

console.log(`\n${briefs.length - failed}/${briefs.length} written`)
process.exit(failed ? 1 : 0)
