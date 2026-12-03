/**
 * Staging and the gates, with no opinion about what happens afterwards.
 *
 * The component pass writes the result; the fan-out throws it away and keeps
 * the findings. Both run exactly the same gates on exactly the same files,
 * which is the only way "it passed in the fan-out" can mean anything when the
 * chosen direction is written days later.
 */
import { execFile } from 'node:child_process'
import {
  existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { promisify } from 'node:util'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { emitCss, type Charter, type Compiled } from '@atelier/charter'
import { emitComponent, emitPackage, type ComponentPlan } from '@atelier/forge-kit'
import {
  checkCssTokens, checkInteractions, checkNoAtelierImport, checkRendered,
  contextFromCompiled, type Finding,
} from '@atelier/critic'

const require_ = createRequire(import.meta.url)
const run = promisify(execFile)

/** A node_modules that actually has react and @ui-sdk, for the check steps. */
export function toolingModules(): string {
  return resolve(require_.resolve('@atelier/critic/package.json'), '..', 'node_modules')
}

/**
 * Components already in the output package, plus the one being generated.
 *
 * Only the **bare** entries — `./button`, never `./vue/button`. The export
 * map has one entry per component per framework, and reading them all back as
 * component names is how a package.json eats itself: `./vue/button` becomes a
 * component called `vue/button`, which emits `./vue/vue/button` on the next
 * run, which emits `./vue/vue/vue/button` on the one after. Eight components
 * and a few regenerations later it was 145,629 keys and 19MB.
 *
 * The merge exists so a second component does not drop the first. It has to
 * put back exactly what it read, and nothing else.
 */
export function existingComponents(outDir: string, adding: string): string[] {
  const manifest = join(resolve(outDir), 'package.json')
  const found = new Set<string>([adding])
  if (existsSync(manifest)) {
    try {
      const parsed = JSON.parse(readFileSync(manifest, 'utf8')) as {
        exports?: Record<string, unknown>
      }
      for (const key of Object.keys(parsed.exports ?? {})) {
        // `./button`, and nothing nested or suffixed.
        if (/^\.\/[a-z0-9-]+$/.test(key)) found.add(key.slice(2))
      }
    } catch {
      /* an unreadable manifest is replaced, not merged */
    }
  }
  return [...found].sort()
}

export type EmittedFile = { path: string; contents: string }

export function writeAll(root: string, files: EmittedFile[]): string[] {
  const written: string[] = []
  for (const file of files) {
    const full = join(root, file.path)
    mkdirSync(dirname(full), { recursive: true })
    writeFileSync(full, file.contents, 'utf8')
    written.push(file.path)
  }
  return written
}

/**
 * Typecheck the emitted sources with every framework resolvable.
 *
 * Asynchronous, and that is not cosmetic. `execFileSync` blocks the event
 * loop for the whole of `tsc`, and a pass runs it once per direction. Back to
 * back — a refine loop over three directions, ten components — that starved
 * the test worker's progress channel until vitest gave up on it, so a suite
 * where every assertion passed still exited non-zero. The rest of the
 * pipeline is async; this was the one place that was not.
 */
export async function typecheck(
  stageDir: string,
  componentName: string,
): Promise<Finding[]> {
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
    //
    // The ambient declarations come too: `svelte.ts` imports `.svelte` files,
    // which only typecheck against the package's `*.svelte` shim.
    include: ['src/*.d.ts', `src/${componentName}/**/*`],
    exclude: [`src/${componentName}/**/*.test.*`],
  }
  const configPath = join(stageDir, 'tsconfig.check.json')
  writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf8')

  try {
    await run(require_.resolve('typescript/bin/tsc'), ['-p', configPath], {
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

export type StageOptions = {
  plan: ComponentPlan
  charter: Charter
  compiled: Compiled
  /** Merged into the emitted package.json so earlier components survive. */
  outDir: string
  packageName: string
  skipRendered?: boolean
  /** Capture a PNG per story here — the tier-2 judge's input. */
  screenshotDir?: string
  log?: (line: string) => void
}

export type StageResult = {
  dir: string
  files: EmittedFile[]
  componentFiles: EmittedFile[]
  findings: Finding[]
  /** The stories that were rendered, so a judge knows what it is looking at. */
  stories: Array<{ id: string; variant: string; state: string }>
  /**
   * What was actually checked on this run.
   *
   * Recorded because the generated package says how it was verified, and a
   * package that claims to have been rendered in both schemes when the run
   * skipped rendering is lying to whoever reads it next.
   */
  verified: {
    typecheck: boolean
    rendered: boolean
    /** The contract that ran, or null if none is registered for the pattern. */
    behaviour: string | null
  }
}

/**
 * Emit into a temp directory and run every gate against it.
 *
 * The caller owns the directory it returns, including removing it.
 */
export async function stageAndCheck(opts: StageOptions): Promise<StageResult> {
  const { plan, charter, compiled } = opts
  const log = opts.log ?? (() => {})

  const stage = mkdtempSync(join(tmpdir(), 'atelier-'))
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

  const files: EmittedFile[] = [
    ...componentFiles,
    ...packageFiles,
    { path: 'src/tokens.css', contents: emitCss(compiled) },
  ]
  writeAll(stage, files)
  log(`emit      ${files.length} files`)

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

  const typeFindings = await typecheck(stage, plan.name)
  findings.push(...typeFindings)
  log(`typecheck ${typeFindings.length === 0 ? 'clean' : `${typeFindings.length} error(s)`}`)

  const stories = plan.variants.flatMap((variant) =>
    plan.states.map((state) => ({
      id: `${variant.name}--${state.name}`,
      variant: variant.name,
      state: state.name,
      pseudo: state.pseudo,
    })),
  )

  let didRender = false
  let behaviour: string | null = null

  if (!opts.skipRendered && typeFindings.length === 0) {
    didRender = true
    if (opts.screenshotDir) mkdirSync(opts.screenshotDir, { recursive: true })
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
      screenshotDir: opts.screenshotDir,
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
    behaviour = interaction.contract ?? null
    findings.push(...interaction.findings)
    log(
      interaction.contract
        ? `behaviour ${interaction.contract} contract · ${interaction.findings.length} finding(s)`
        : `behaviour no contract registered for "${plan.ariaPattern}"`,
    )
  } else if (!opts.skipRendered) {
    log('rendered  skipped — the component does not typecheck')
  }

  return {
    dir: stage,
    files,
    componentFiles,
    findings,
    stories: stories.map(({ id, variant, state }) => ({ id, variant, state })),
    verified: { typecheck: typeFindings.length === 0, rendered: didRender, behaviour },
  }
}
