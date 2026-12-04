/**
 * Reading the generated design system back out.
 *
 * The studio needs a library view — every component, its states, its source
 * in five frameworks — and the studio cannot read the disk: it is a separate
 * service, and the workspace belongs to the engine (docs/02, ADR-0009). So
 * the engine answers questions about the package it writes.
 *
 * Everything here is read-only and every path is contained. A library browser
 * that can be talked into reading `../../../.ssh/id_rsa` is the preview
 * server's bug in a new place, and that one was found by a test rather than
 * by being careful.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { extname, join, relative, resolve, sep } from 'node:path'
import { RecordedVerdictSchema, type RecordedVerdict } from '@atelier/contracts'

export type ComponentSummary = {
  name: string
  displayName: string
  brief?: string
  ariaPattern?: string
  primitive?: string
  variants: string[]
  states: string[]
  tokenCount: number
  direction?: { id: string; label: string; rationale: string; rungs?: Record<string, number> }
  verified?: { typecheck: boolean; rendered: boolean; behaviour: string | null }
  /**
   * What tier 2 said about *this* rendering, when tier 2 ran on it.
   *
   * Parsed rather than cast. Every other field here is a cast, which is
   * tolerable for a list of variant names and is not tolerable for a number
   * the studio prints beside the word "craft" and a refinement subtracts
   * from. A malformed record reads as absent, which is true.
   */
  judged?: RecordedVerdict
  generatedAt?: string
  /** Files in the component directory, relative to it. */
  files: string[]
}

export type SystemSummary = {
  dir: string
  packageName?: string
  /** Absent when nothing has been generated yet. */
  components: ComponentSummary[]
}

const titleCase = (name: string): string =>
  name
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('')

/** The language a code viewer should use. Extension, not guesswork. */
export const languageOf = (path: string): string =>
  ({
    '.ts': 'typescript',
    '.tsx': 'tsx',
    '.js': 'javascript',
    '.jsx': 'jsx',
    '.css': 'css',
    '.json': 'json',
    '.svelte': 'svelte',
    '.md': 'markdown',
  })[extname(path)] ?? 'text'

/** Resolve a path inside a root, or null. The preview server's lesson. */
export function within(root: string, relativePath: string): string | null {
  if (relativePath.includes('\0')) return null
  const full = resolve(root, relativePath.replace(/^\/+/, ''))
  const bounded = resolve(root)
  return full === bounded || full.startsWith(bounded + sep) ? full : null
}

function filesIn(dir: string): string[] {
  const out: string[] = []
  const walk = (current: string) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = join(current, entry.name)
      if (entry.isDirectory()) walk(full)
      else out.push(relative(dir, full).split(sep).join('/'))
    }
  }
  walk(dir)
  return out.sort()
}

export function readComponent(systemDir: string, name: string): ComponentSummary | null {
  const dir = within(resolve(systemDir), join('src', name))
  if (!dir || !existsSync(join(dir, 'meta.json'))) return null

  let meta: Record<string, unknown> = {}
  try {
    meta = JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8')) as Record<string, unknown>
  } catch {
    /* a component with unreadable metadata is still a component */
  }

  return {
    name,
    displayName: titleCase(name),
    brief: meta.brief as string | undefined,
    ariaPattern: meta.ariaPattern as string | undefined,
    primitive: meta.primitive as string | undefined,
    variants: (meta.variants as string[] | undefined) ?? [],
    states: (meta.states as string[] | undefined) ?? [],
    tokenCount: ((meta.tokens as string[] | undefined) ?? []).length,
    direction: meta.direction as ComponentSummary['direction'],
    verified: meta.verified as ComponentSummary['verified'],
    judged: RecordedVerdictSchema.safeParse(meta.judged).data,
    generatedAt: meta.generatedAt as string | undefined,
    files: filesIn(dir),
  }
}

export function readSystem(systemDir: string): SystemSummary {
  const dir = resolve(systemDir)
  const src = join(dir, 'src')

  let packageName: string | undefined
  try {
    packageName = (JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as {
      name?: string
    }).name
  } catch {
    /* no package yet */
  }

  if (!existsSync(src)) return { dir, packageName, components: [] }

  const components = readdirSync(src, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => readComponent(dir, entry.name))
    .filter((component): component is ComponentSummary => component !== null)
    .sort((a, b) => a.name.localeCompare(b.name))

  return { dir, packageName, components }
}

export type SourceFile = {
  path: string
  language: string
  contents: string
  bytes: number
}

/** One file from a component directory. Contained, and text only. */
export function readComponentFile(
  systemDir: string,
  name: string,
  path: string,
): SourceFile | null {
  const dir = within(resolve(systemDir), join('src', name))
  if (!dir) return null

  const full = within(dir, path)
  if (!full || !existsSync(full) || !statSync(full).isFile()) return null

  // A design system is text. Refusing anything else keeps this from becoming
  // a way to read arbitrary bytes out of the workspace.
  if (languageOf(full) === 'text' && extname(full) !== '') return null

  const contents = readFileSync(full, 'utf8')
  return {
    path,
    language: languageOf(full),
    contents,
    bytes: Buffer.byteLength(contents),
  }
}
