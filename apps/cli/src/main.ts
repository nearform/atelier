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
import { runComponent } from '@atelier/pipeline'

const USAGE = `atelier — design system tooling

  atelier charter init --name <name> [--brand #hex] [--density compact|comfortable|spacious]
                       [--shape sharp|soft|round] [--tone product|editorial] [--out charter.json]

  atelier charter compile <charter.json> [--out tokens.css]
  atelier specimen        <charter.json> [--out specimen.html]
  atelier check           <charter.json> <file.css...>

  atelier component       <charter.json> "<brief>" [--out dir] [--package @scope/ui]
                          [--skip-rendered]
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
  })
  process.exit(code)
}

const [command, sub, ...rest] = process.argv.slice(2)

switch (command) {
  case 'charter':
    if (sub === 'init') charterInit(rest)
    else if (sub === 'compile') charterCompile(rest)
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
  default:
    console.log(USAGE)
    process.exit(command ? 2 : 0)
}
