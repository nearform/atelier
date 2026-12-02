#!/usr/bin/env -S node --experimental-strip-types
/**
 * atelier — the M1 command line.
 *
 *   atelier charter init     build a charter from a short brief
 *   atelier charter compile  charter in, verified tokens.css out
 *   atelier specimen         render a charter as a page you can judge
 *   atelier check            run the token-discipline checks over CSS
 */
import { parseArgs } from 'node:util'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import {
  charterFromBrief, compile, emitContrastReport, emitCss, emitSpecimen, parseCharter,
} from '@atelier/charter'
import { checkCssTokens, contextFromCompiled, formatFinding } from '@atelier/critic'
import {
  lockCharter, reportCharterEdit, runComponent, runFanOut, runSystemPass,
} from '@atelier/pipeline'

const USAGE = `atelier — design system tooling

  atelier charter init --name <name> [--brand #hex] [--density compact|comfortable|spacious]
                       [--shape sharp|soft|round] [--tone product|editorial] [--out charter.json]

  atelier charter compile <charter.json> [--out tokens.css]
  atelier charter diff    <before.json> <after.json> [--system dir]
                          what an edit does to the components already generated
  atelier specimen        <charter.json> [--out specimen.html]
  atelier check           <charter.json> <file.css...>

  atelier component       <charter.json> "<brief>" [--out dir] [--package @scope/ui]
                          [--skip-rendered] [--direction quiet|grounded|expressive]

  atelier directions      <charter.json> "<brief>" [--skip-rendered]
                          three takes on one component, each through the full gate

  atelier looks           --name <name> [--brand #hex] [--out dir] [--lock charter.json]
                          three looks for the whole system, with a specimen each
`

function write(path: string, contents: string): void {
  mkdirSync(dirname(resolve(path)), { recursive: true })
  writeFileSync(resolve(path), contents, 'utf8')
}

const readCharter = (path: string) =>
  parseCharter(JSON.parse(readFileSync(resolve(path), 'utf8')))

/** Non-zero exit on a failed constraint: this is a gate, not a report. */
function reportAndExit(problems: string[], what: string): void {
  if (problems.length === 0) return
  console.error(`\n${problems.length} problem(s) in ${what}:`)
  for (const p of problems) console.error(`  ✗ ${p}`)
  process.exit(1)
}

function charterInit(argv: string[]): void {
  const { values } = parseArgs({
    args: argv,
    options: {
      name: { type: 'string' },
      brand: { type: 'string' },
      density: { type: 'string' },
      shape: { type: 'string' },
      tone: { type: 'string' },
      out: { type: 'string', default: 'charter.json' },
    },
  })
  if (!values.name) {
    console.error('--name is required')
    process.exit(2)
  }

  const charter = charterFromBrief({
    name: values.name,
    brand: values.brand,
    density: values.density as 'compact' | 'comfortable' | 'spacious' | undefined,
    shape: values.shape as 'sharp' | 'soft' | 'round' | undefined,
    tone: values.tone as 'product' | 'editorial' | undefined,
  })

  // A charter that cannot produce a passing palette is not worth writing.
  const compiled = compile(charter)
  reportAndExit(compiled.problems, 'the generated charter')

  write(values.out!, `${JSON.stringify(charter, null, 2)}\n`)
  console.log(`wrote ${values.out}`)
  console.log(`${compiled.contrast.length} contrast pairs verified, all passing`)
}

function charterCompile(argv: string[]): void {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: { out: { type: 'string', default: 'tokens.css' }, report: { type: 'boolean' } },
  })
  const input = positionals[0]
  if (!input) {
    console.error('usage: atelier charter compile <charter.json>')
    process.exit(2)
  }

  const compiled = compile(readCharter(input))
  if (values.report) console.log(emitContrastReport(compiled))
  reportAndExit(compiled.problems, input)

  write(values.out!, emitCss(compiled))
  const tokenCount =
    Object.keys(compiled.tier1Static).length +
    Object.keys(compiled.tier1ColorByScheme.light ?? {}).length +
    Object.keys(compiled.tier2Static).length +
    Object.keys(compiled.tier2ByScheme.light ?? {}).length
  console.log(`wrote ${values.out} — ${tokenCount} tokens, ${compiled.contrast.length} pairs verified`)
}

/**
 * What an edit does to what has already been built.
 *
 * Exits non-zero only on **breaking**, so it can sit in a pre-commit hook
 * without crying wolf: an advisory edit is a normal thing to do, and a gate
 * that fails on every colour change is a gate somebody disables.
 */
function charterDiff(argv: string[]): void {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: { system: { type: 'string', default: 'design-system' } },
  })
  const [beforePath, afterPath] = positionals
  if (!beforePath || !afterPath) {
    console.error('usage: atelier charter diff <before.json> <after.json> [--system dir]')
    process.exit(2)
  }

  const report = reportCharterEdit({
    before: readCharter(beforePath),
    after: readCharter(afterPath),
    systemDir: values.system!,
  })

  console.log(report.summary)
  if (report.diff.problems.length) {
    console.log()
    for (const problem of report.diff.problems) console.log(`  ✗ ${problem}`)
  }

  const mark = { unaffected: ' ', advisory: '~', breaking: '✗' } as const
  if (report.components.length) console.log()
  for (const component of report.components) {
    console.log(`${mark[component.verdict]} ${component.component.padEnd(12)} ${component.reason}`)
  }

  if (report.verdict === 'advisory') {
    console.log('\nRe-run the advisory components to re-verify what is measured in a browser.')
  }
  process.exit(report.verdict === 'breaking' ? 1 : 0)
}

function specimen(argv: string[]): void {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: { out: { type: 'string', default: 'specimen.html' } },
  })
  const input = positionals[0]
  if (!input) {
    console.error('usage: atelier specimen <charter.json>')
    process.exit(2)
  }
  const compiled = compile(readCharter(input))
  write(values.out!, emitSpecimen(compiled))
  console.log(`wrote ${values.out}`)
  if (compiled.problems.length) {
    console.log(`note: ${compiled.problems.length} problem(s) — shown on the page`)
  }
}

function check(argv: string[]): void {
  const { positionals } = parseArgs({ args: argv, allowPositionals: true, options: {} })
  const [charterPath, ...files] = positionals
  if (!charterPath || files.length === 0) {
    console.error('usage: atelier check <charter.json> <file.css...>')
    process.exit(2)
  }

  const compiled = compile(readCharter(charterPath))
  let blocking = 0
  let total = 0

  for (const file of files) {
    const findings = checkCssTokens(
      readFileSync(resolve(file), 'utf8'),
      contextFromCompiled(compiled, file),
    )
    for (const finding of findings) {
      console.log(formatFinding(finding))
      console.log()
      total++
      if (finding.severity <= 1) blocking++
    }
  }

  console.log(
    total === 0
      ? `${files.length} file(s) clean`
      : `${total} finding(s), ${blocking} blocking`,
  )
  if (blocking > 0) process.exit(1)
}

async function component(argv: string[]): Promise<void> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      out: { type: 'string', default: 'design-system' },
      package: { type: 'string', default: '@atelier/design-system' },
      'skip-rendered': { type: 'boolean' },
      direction: { type: 'string' },
    },
  })
  const [charterPath, brief] = positionals
  if (!charterPath || !brief) {
    console.error('usage: atelier component <charter.json> "<brief>"')
    process.exit(2)
  }
  const code = await runComponent({
    charterPath,
    brief,
    outDir: values.out!,
    packageName: values.package!,
    skipRendered: values['skip-rendered'] === true,
    directionId: values.direction,
  })
  process.exit(code)
}

/**
 * The fan-out, in a terminal.
 *
 * No previews are built: there is no iframe here, and three sandboxed
 * documents nobody will open is work for no one. What a terminal *can* show
 * is which options cleared the gate, which did not and why, and what the
 * recommendation rests on — which is the part that should never be implicit.
 */
async function directions(argv: string[]): Promise<void> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      package: { type: 'string', default: '@atelier/design-system' },
      out: { type: 'string', default: 'design-system' },
      'skip-rendered': { type: 'boolean' },
    },
  })
  const [charterPath, brief] = positionals
  if (!charterPath || !brief) {
    console.error('usage: atelier directions <charter.json> "<brief>"')
    process.exit(2)
  }

  const result = await runFanOut({
    charterPath,
    brief,
    outDir: values.out!,
    packageName: values.package!,
    artefactRoot: resolve(values.out!, '.directions'),
    skipRendered: values['skip-rendered'] === true,
    log: (line) => console.log(line),
  })

  if (!result.ok) {
    console.error(`\n✗ ${result.reason ?? 'No direction cleared the gate.'}`)
    process.exit(1)
  }

  console.log()
  for (const candidate of result.surviving) {
    const mark = candidate.directionId === result.recommendation?.directionId ? '→' : ' '
    console.log(
      `${mark} ${candidate.directionId.padEnd(12)} ${candidate.rationale}`,
    )
  }
  for (const dropped of result.dropped) {
    console.log(`✗ ${dropped.id.padEnd(12)} ${dropped.reason}`)
  }
  if (result.distinctness?.note) console.log(`\n${result.distinctness.note}`)
  if (result.recommendation) console.log(`\n${result.recommendation.reason}`)
  if (result.recommendation?.basis === 'deterministic') {
    // Agents live in the engine (docs/02), so the CLI never judges. Say where
    // it does happen rather than leaving "no judge ran" sounding like a fault.
    console.log(
      'Tier 2 runs in the engine, not here — set ANTHROPIC_API_KEY in ' +
        'apps/engine/.env and use the studio.',
    )
  }
  console.log(
    `\nWrite one with: atelier component ${charterPath} ${JSON.stringify(brief)} ` +
      `--direction ${result.recommendation?.directionId ?? 'grounded'}`,
  )
  process.exit(0)
}

/**
 * The system pass, in a terminal.
 *
 * Writes a specimen per look and prints where they are, because the point of
 * a specimen is that it is looked at. A charter shown as JSON cannot be
 * judged, and neither can a list of three names.
 */
function looks(argv: string[]): void {
  const { values } = parseArgs({
    args: argv,
    options: {
      name: { type: 'string' },
      brand: { type: 'string' },
      out: { type: 'string', default: 'out/looks' },
      lock: { type: 'string' },
    },
  })
  if (!values.name) {
    console.error('usage: atelier looks --name <name> [--brand #hex] [--lock charter.json]')
    process.exit(2)
  }

  const result = runSystemPass({
    brief: { name: values.name, brand: values.brand },
    artefactRoot: resolve(values.out!),
    specimens: { origin: 'file://', root: resolve(values.out!) },
    log: (line) => console.log(line),
  })

  if (!result.ok) {
    console.error(`\n✗ ${result.reason ?? 'No look could be built.'}`)
    process.exit(1)
  }

  console.log()
  for (const look of result.looks) {
    const mark = look.id === result.recommendation?.directionId ? '→' : ' '
    console.log(`${mark} ${look.id.padEnd(12)} ${look.rationale}`)
    if (look.specimenPath) console.log(`  ${''.padEnd(12)} ${look.specimenPath}`)
  }
  for (const dropped of result.dropped) {
    console.log(`✗ ${dropped.id.padEnd(12)} ${dropped.reason}`)
  }

  console.log(`\nThey differ in ${result.distinctness.families.join(', ') || 'nothing'}.`)
  if (result.distinctness.note) console.log(result.distinctness.note)
  if (result.recommendation) console.log(`\n${result.recommendation.reason}`)

  if (values.lock) {
    const chosen =
      result.looks.find((l) => l.id === values.lock) ??
      result.looks.find((l) => l.id === result.recommendation?.directionId)
    if (!chosen) {
      console.error(`\n✗ "${values.lock}" is not one of the looks.`)
      process.exit(1)
    }
    const path = lockCharter(chosen.charter, 'charter.json')
    console.log(`\n✓ Locked the ${chosen.id} look as ${path}`)
  } else {
    console.log('\nLock one with: atelier looks --name ' + JSON.stringify(values.name) +
      ' --lock <id>')
  }
  process.exit(0)
}

const [command, sub, ...rest] = process.argv.slice(2)

switch (command) {
  case 'charter':
    if (sub === 'init') charterInit(rest)
    else if (sub === 'compile') charterCompile(rest)
    else if (sub === 'diff') charterDiff(rest)
    else { console.error(USAGE); process.exit(2) }
    break
  case 'specimen':
    specimen(sub ? [sub, ...rest] : [])
    break
  case 'check':
    check(sub ? [sub, ...rest] : [])
    break
  case 'component':
    await component(sub ? [sub, ...rest] : [])
    break
  case 'directions':
    await directions(sub ? [sub, ...rest] : [])
    break
  case 'looks':
    looks(sub ? [sub, ...rest] : [])
    break
  default:
    console.log(USAGE)
    process.exit(command ? 2 : 0)
}
