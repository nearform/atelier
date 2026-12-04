/**
 * The studio's view of the generated design system.
 *
 * It asks the engine rather than reading the disk, because the workspace is
 * the engine's (ADR-0009) and the studio is a view. Every call is made from
 * the server, so the engine's address never reaches a browser.
 */
const ENGINE = process.env.ATELIER_ENGINE_ORIGIN ?? 'http://127.0.0.1:4111'

/**
 * A verdict as the package records it — the engine's `RecordedVerdict`.
 *
 * Two shapes, not one with optional scores, for the same reason the engine's
 * is: an abstention has to be impossible to read a number off.
 */
export type RecordedVerdict =
  | {
      source: 'judge'
      hierarchy: number
      clarity: number
      craft: number
      score: number
      reason: string
      at: string
    }
  | { source: 'abstained'; reason: string; at: string }

export type Movement = {
  axes: Array<{ axis: 'hierarchy' | 'clarity' | 'craft'; before: number; after: number; delta: number }>
  before: number
  after: number
  delta: number
  direction: 'better' | 'worse' | 'held'
}

/** What a refinement did to the score, computed by the engine, never here. */
export type RefineJudgement = {
  before: RecordedVerdict | null
  after: RecordedVerdict | null
  movement: Movement | null
  note: string
}

export type ComponentSummary = {
  name: string
  displayName: string
  brief?: string
  ariaPattern?: string
  primitive?: string
  variants: string[]
  states: string[]
  tokenCount: number
  direction?: { id: string; label: string; rationale: string }
  verified?: { typecheck: boolean; rendered: boolean; behaviour: string | null }
  /** Tier 2 on this rendering, when tier 2 ran on it. */
  judged?: RecordedVerdict
  generatedAt?: string
  files: string[]
}

export type SystemSummary = {
  dir: string
  packageName?: string
  components: ComponentSummary[]
}

export type SourceFile = {
  path: string
  language: string
  contents: string
  bytes: number
}

async function get<T>(path: string): Promise<T | null> {
  try {
    const response = await fetch(`${ENGINE}${path}`, { cache: 'no-store' })
    return response.ok ? ((await response.json()) as T) : null
  } catch {
    // The engine not being up is a normal state for a studio someone just
    // opened, not an error worth a stack trace in the page.
    return null
  }
}

export const readSystem = (): Promise<SystemSummary | null> =>
  get<SystemSummary>('/system')

export const readComponent = (name: string): Promise<ComponentSummary | null> =>
  get<ComponentSummary>(`/system/${name}`)

export type StepTotal = {
  workflow: string | null
  step: string
  model: string
  calls: number
  failed: number
  unpriced: number
  unreconciled: number
  inputTokens: number
  cachedInputTokens: number
  cacheWriteTokens: number
  outputTokens: number
  costUsd: number
  ms: number
}

export type RunTotal = {
  runId: string | null
  workflow: string | null
  at: string
  calls: number
  costUsd: number
  unpriced: number
}

export type CallRow = {
  at: string
  workflow: string | null
  step: string
  subject: string | null
  model: string
  ok: boolean
  ms: number
  inputTokens: number
  cachedInputTokens: number
  cacheWriteTokens: number
  outputTokens: number
  costUsd: number | null
  reconciled: boolean
}

export type CostSummary = {
  calls: number
  failed: number
  unpriced: number
  unreconciled: number
  inputTokens: number
  cachedInputTokens: number
  cacheWriteTokens: number
  outputTokens: number
  costUsd: number
  split: {
    inputUsd: number
    outputUsd: number
    outputMultiple: number
    cacheSavedUsd: number
    cacheWriteOverheadUsd: number
    remainingCacheHeadroomShare: number
  } | null
}

export type CostReport = {
  summary: CostSummary
  totals: StepTotal[]
  runs: RunTotal[]
  recent: CallRow[]
  ratesCheckedOn: string
  unmodelled: string[]
}

export const readCost = (): Promise<CostReport | null> => get<CostReport>('/system/cost')

export const readFile = (name: string, path: string): Promise<SourceFile | null> =>
  get<SourceFile>(`/system/${name}/file?path=${encodeURIComponent(path)}`)

/** Build (or rebuild) the sandboxed preview for a written component. */
export async function buildComponentPreview(name: string): Promise<string | null> {
  try {
    const response = await fetch(`${ENGINE}/system/${name}/preview`, {
      method: 'POST',
      cache: 'no-store',
    })
    if (!response.ok) return null
    return ((await response.json()) as { url: string }).url
  } catch {
    return null
  }
}

/**
 * Group a component's files by the adapter they belong to.
 *
 * Five adapters in one directory is a lot of files to meet as a flat list,
 * and the grouping is the first question anyone has: *show me the React one*.
 */
export const FILE_GROUPS: Array<{ label: string; match: (path: string) => boolean }> = [
  { label: 'React', match: (p) => p === 'react.tsx' },
  { label: 'Vue', match: (p) => p === 'vue.ts' },
  { label: 'Solid', match: (p) => p === 'solid.ts' },
  { label: 'Svelte', match: (p) => p.endsWith('.svelte') || p === 'svelte.ts' },
  { label: 'Angular', match: (p) => p === 'angular.ts' },
  { label: 'Styles', match: (p) => p.endsWith('.css') },
  { label: 'Stories & tests', match: (p) => /\.(stories|test)\./.test(p) },
  { label: 'Metadata', match: (p) => p === 'meta.json' },
]

export function groupFiles(files: string[]): Array<{ label: string; files: string[] }> {
  const used = new Set<string>()
  const groups = FILE_GROUPS.map((group) => {
    const matched = files.filter((path) => !used.has(path) && group.match(path))
    for (const path of matched) used.add(path)
    return { label: group.label, files: matched }
  }).filter((group) => group.files.length > 0)

  const rest = files.filter((path) => !used.has(path))
  return rest.length ? [...groups, { label: 'Other', files: rest }] : groups
}

// --- the write half ------------------------------------------------------
// Everything below changes something on disk, or reports what changing it
// would do. Each writing call has a planning twin that writes nothing, and
// the studio always shows the plan first.

export type Axis = 'radius' | 'padding' | 'weight' | 'duration'
export type Rungs = Record<Axis, number>
export type Direction = { id: string; label: string; rationale: string; rungs: Rungs }


export type RefinePlan = {
  component: string
  from: Direction | null
  note: string
  understood: Array<{ word: string; axis: Axis; delta: number }>
  unrecognised: string[]
  clamped: Array<{ axis: Axis; delta: number }>
  to: Direction | null
  moved: boolean
  ladders: Record<Axis, number>
  vocabulary: Record<string, { axis: Axis; delta: number }>
  catalogue: Direction[]
}

export type Finding = { rule: string; severity: number; message: string; fix?: string }

export type RefineResult = {
  plan: RefinePlan
  run?: {
    ok: boolean
    written: string[]
    findings: Finding[]
    judged?: RefineJudgement
  }
  refused?: string
}

export type CharterFieldValue = {
  key: string
  label: string
  group: 'identity' | 'colour' | 'type' | 'shape' | 'space' | 'motion'
  kind: 'text' | 'number' | 'colour' | 'choice'
  help: string
  min?: number
  max?: number
  step?: number
  unit?: string
  choices?: string[]
  value: string | number
}

export type CharterView = {
  location: { path: string; via: 'env' | 'system' | 'beside' }
  fields: CharterFieldValue[]
  /** How the charter stands relative to the package it is meant to describe. */
  check: CharterCheck
}

export type CharterCheck = {
  verdict: 'matches' | 'ahead' | 'foreign'
  matches: boolean
  reason?: string
}

export type TokenChange = { name: string; before: string; after: string }

export type EditReport = {
  verdict: 'unaffected' | 'advisory' | 'breaking'
  summary: string
  components: Array<{
    component: string
    verdict: 'unaffected' | 'advisory' | 'breaking'
    reason: string
    changed: TokenChange[]
    removed: string[]
  }>
}

export type CharterEditResult = {
  location: CharterView['location']
  applied: string[]
  report: EditReport
  fields: CharterFieldValue[]
  written: boolean
  backup?: string
}

export const readCharter = (): Promise<CharterView | null> => get<CharterView>('/system/charter')

/** Post to the engine and return its body either way, so errors can be shown. */
export async function enginePost<T>(
  path: string,
  body: unknown,
): Promise<{ ok: boolean; status: number; body: T }> {
  const response = await fetch(`${ENGINE}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
  })
  return { ok: response.ok, status: response.status, body: (await response.json()) as T }
}

export type SystemRefinePlan = {
  entries: Array<{ name: string; displayName: string; plan: RefinePlan }>
  moving: string[]
  settled: string[]
  blocked: string[]
  vocabulary: Record<string, { axis: Axis; delta: number }>
  catalogue: Direction[]
  ladders: Record<Axis, number>
}

export type SystemRefineResult = {
  plan: SystemRefinePlan
  run?: {
    ok: boolean
    components: Array<{ name: string; ok: boolean; findings: Finding[] }>
    written: string[]
    /** Set when every component was staged and none was written. */
    abandoned?: string
  }
  /** One per component that moved, in the order they were applied. */
  judged?: Array<{ name: string; displayName: string } & RefineJudgement>
  refused?: string
}
