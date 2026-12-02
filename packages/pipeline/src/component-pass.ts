/**
 * The component pass, without the human step.
 *
 * plan → emit → static checks → typecheck → rendered checks → write
 *
 * Nothing reaches the output directory until every gate passes. A half-written
 * component in someone's design system after a failed run is worse than no
 * component (docs/07).
 */
import { execFileSync } from 'node:child_process'
import {
  existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { compile, emitCss, parseCharter, type Compiled } from '@atelier/charter'
import {
  emitComponent, emitPackage, planComponent, type ComponentPlan,
} from '@atelier/forge-kit'
import {
  checkCssTokens, checkInteractions, checkNoAtelierImport, checkRendered,
  contextFromCompiled, formatFinding, type Finding,
} from '@atelier/critic'

const require_ = createRequire(import.meta.url)

/** A node_modules that actually has react and @ui-sdk, for the check steps. */
function toolingModules(): string {
  return resolve(require_.resolve('@atelier/critic/package.json'), '..', 'node_modules')
}

/** Components already in the output package, plus the one being generated. */
function existingComponents(outDir: string, adding: string): string[] {
  const manifest = join(resolve(outDir), 'package.json')
  const found = new Set<string>([adding])
  if (existsSync(manifest)) {
    try {
      const parsed = JSON.parse(readFileSync(manifest, 'utf8')) as {
        exports?: Record<string, unknown>
      }
      for (const key of Object.keys(parsed.exports ?? {})) {
        if (key.startsWith('./') && !key.endsWith('.css')) found.add(key.slice(2))
      }
    } catch {
      /* an unreadable manifest is replaced, not merged */
    }
  }
  return [...found].sort()
}

function writeAll(root: string, files: Array<{ path: string; contents: string }>): string[] {
  const written: string[] = []
  for (const file of files) {
    const full = join(root, file.path)
    mkdirSync(dirname(full), { recursive: true })
    writeFileSync(full, file.contents, 'utf8')
    written.push(file.path)
  }
  return written
}

/** Typecheck the emitted sources with react/@ui-sdk resolvable. */
function typecheck(stageDir: string, componentName: string): Finding[] {
  // A real node_modules, not tsconfig `paths`: paths resolves `react` straight
  // to its JS and stops, so TypeScript never looks up @types/react.
  try {
    symlinkSync(toolingModules(), join(stageDir, 'node_modules'), 'dir')
  } catch {
    /* already linked */
  }

  const config = {
    compilerOptions: {
      target: 'ES2022',
      lib: ['ES2022', 'DOM', 'DOM.Iterable'],
      module: 'ESNext',
      moduleResolution: 'bundler',
      jsx: 'react-jsx',
      strict: true,
      noEmit: true,
      skipLibCheck: true,
      verbatimModuleSyntax: true,
    },
    // The emitted test imports the consumer's own runner, which this gate does
    // not install. The package declares it; checking it is the consumer's job.
    include: [`src/${componentName}/**/*`],
    exclude: [`src/${componentName}/**/*.test.*`],
  }
  const configPath = join(stageDir, 'tsconfig.check.json')
  writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf8')

  try {
    execFileSync(require_.resolve('typescript/bin/tsc'), ['-p', configPath], {
      stdio: 'pipe',
      encoding: 'utf8',
    })
    return []
  } catch (error) {
    const output = String((error as { stdout?: string }).stdout ?? error)
    return output
      .split('\n')
      .filter((line) => line.includes('error TS'))
      .map((line) => ({
        rule: 'typecheck',
        severity: 0 as const,
        message: line.trim(),
        fix: 'The emitted source must compile. Fix the template, not the output.',
      }))
  }
}

export type ComponentRunOptions = {
  charterPath: string
  brief: string
  outDir: string
  packageName: string
  skipRendered?: boolean
}

export type ComponentRunResult = {
  ok: boolean
  plan?: ComponentPlan
  findings: Finding[]
  written: string[]
}

/**
 * Run the pass and return a result rather than an exit code, so the CLI, the
 * Mastra workflow and the tests can all share one implementation.
 */
export async function runComponentPass(
  opts: ComponentRunOptions & { log?: (line: string) => void },
): Promise<ComponentRunResult> {
  const log = opts.log ?? (() => {})
  const code = await runComponentInternal(opts, log)
  return code
}

export async function runComponent(opts: ComponentRunOptions): Promise<number> {
  const result = await runComponentPass({ ...opts, log: (l) => console.log(l) })
  if (!result.ok) {
    const blocking = result.findings.filter((f) => f.severity <= 1)
    if (blocking.length) {
      console.log()
      for (const finding of result.findings) {
        console.log(formatFinding(finding))
        console.log()
      }
      console.error(
        `✗ ${blocking.length} blocking finding(s). Nothing written to ${opts.outDir}.`,
      )
    }
    return 1
  }
  if (result.findings.length) {
    console.log()
    for (const finding of result.findings) {
      console.log(formatFinding(finding))
      console.log()
    }
  }
  console.log(`\n✓ ${result.plan!.displayName} written to ${opts.outDir}`)
  for (const path of result.written) console.log(`    ${path}`)
  return 0
}

async function runComponentInternal(
  opts: ComponentRunOptions,
  log: (line: string) => void,
): Promise<ComponentRunResult> {
  const charter = parseCharter(JSON.parse(readFileSync(resolve(opts.charterPath), 'utf8')))
  const compiled: Compiled = compile(charter)
  if (compiled.problems.length) {
    return {
      ok: false,
      findings: compiled.problems.map((message) => ({
        rule: 'charter',
        severity: 0 as const,
        message,
        fix: 'Fix the charter before generating components against it.',
      })),
      written: [],
    }
  }

  const planned = planComponent({ brief: opts.brief, compiled })
  if (!planned.ok) {
    return {
      ok: false,
      findings: [
        {
          rule: 'plan',
          severity: 0 as const,
          message: planned.reason,
          fix: 'Add the component to the catalogue, or run with a model planner.',
        },
      ],
      written: [],
    }
  }
  const plan: ComponentPlan = planned.plan
  log(
    `plan      ${plan.displayName} · ${plan.path} · ${plan.shipped?.corePackage ?? 'bespoke'}`,
  )
  log(
    `          ${plan.variants.length} variants × ${plan.states.length} states, ` +
      `${plan.tokens.length} tier-3 tokens`,
  )

  const stage = mkdtempSync(join(tmpdir(), 'atelier-'))
  try {
    const componentFiles = emitComponent(plan, {
      charterVersion: charter.version,
      generatedAt: new Date().toISOString(),
    }).map((f) => ({ path: join('src', f.path), contents: f.contents }))

    // A design system is more than one component, so the scaffold is merged
    // with what is already in the output rather than replacing it. Writing a
    // package.json that drops the components generated five minutes ago is a
    // quiet, infuriating kind of data loss.
    const packageFiles = emitPackage({
      packageName: opts.packageName,
      systemName: charter.name,
      uiSdkVersion: '0.1.0-beta.23',
      components: existingComponents(opts.outDir, plan.name),
    })

    const allFiles = [
      ...componentFiles,
      ...packageFiles,
      { path: 'src/tokens.css', contents: emitCss(compiled) },
    ]
    writeAll(stage, allFiles)
    log(`emit      ${allFiles.length} files`)

    const findings: Finding[] = []
    const context = {
      ...contextFromCompiled(compiled),
      // The component declares these across its own files.
      componentTokens: new Set(plan.tokens.map((t) => t.name)),
    }
    for (const file of componentFiles.filter((f) => f.path.endsWith('.css'))) {
      findings.push(...checkCssTokens(file.contents, { ...context, file: file.path }))
    }
    for (const file of componentFiles.filter((f) => /\.tsx?$/.test(f.path))) {
      findings.push(...checkNoAtelierImport(file.contents, file.path))
    }
    log(`static    ${findings.length} finding(s)`)

    const typeFindings = typecheck(stage, plan.name)
    findings.push(...typeFindings)
    log(
      `typecheck ${typeFindings.length === 0 ? 'clean' : `${typeFindings.length} error(s)`}`,
    )

    if (!opts.skipRendered && typeFindings.length === 0) {
      const stories = plan.variants.flatMap((variant) =>
        plan.states.map((state) => ({
          id: `${variant.name}--${state.name}`,
          variant: variant.name,
          state: state.name,
          pseudo: state.pseudo,
        })),
      )
      const rendered = await checkRendered({
        componentDir: join(stage, 'src', plan.name),
        componentName: plan.name,
        selector: plan.checkSelector,
        tokensCss: emitCss(compiled),
        stories,
        constraints: {
          normalText: charter.constraints.contrast.normalText,
          largeText: charter.constraints.contrast.largeText,
          nonText: charter.constraints.contrast.nonText,
          targetMinPx: charter.constraints.targetSize.min,
        },
        schemes: charter.color.schemes,
      })
      findings.push(...rendered)
      log(
        `rendered  ${stories.length} stories × ${charter.color.schemes.length} schemes · ` +
          `${rendered.length} finding(s)`,
      )

      // Behaviour, not appearance: what the claimed ARIA pattern requires the
      // component to DO. Runs the real arrangement, not the specimen.
      const interaction = await checkInteractions({
        componentDir: join(stage, 'src', plan.name),
        componentName: plan.name,
        ariaPattern: plan.ariaPattern,
        tokensCss: emitCss(compiled),
        schemes: charter.color.schemes,
      })
      findings.push(...interaction.findings)
      log(
        interaction.contract
          ? `behaviour ${interaction.contract} contract · ${interaction.findings.length} finding(s)`
          : `behaviour no contract registered for "${plan.ariaPattern}"`,
      )
    } else if (!opts.skipRendered) {
      log('rendered  skipped — the component does not typecheck')
    }

    const blocking = findings.filter((f) => f.severity <= 1)
    if (blocking.length) return { ok: false, plan, findings, written: [] }

    const outRoot = resolve(opts.outDir)
    mkdirSync(outRoot, { recursive: true })
    const written = writeAll(outRoot, allFiles)
    return { ok: true, plan, findings, written }
  } finally {
    rmSync(stage, { recursive: true, force: true })
  }
}
