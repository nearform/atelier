/** P0 blocks, P1 blocks auto-accept, P2 is advisory, P3 is a note. */
export type Severity = 0 | 1 | 2 | 3

export type Finding = {
  rule: string
  severity: Severity
  /** What was observed. Never "this feels off". */
  message: string
  /** The concrete change. A finding without one is a complaint. */
  fix: string
  file?: string
  line?: number
  column?: number
}

export const severityLabel = (s: Severity) => `P${s}` as const

export function formatFinding(f: Finding): string {
  const where = f.file
    ? `${f.file}${f.line ? `:${f.line}${f.column ? `:${f.column}` : ''}` : ''}`
    : ''
  return [
    `${severityLabel(f.severity)} · ${f.rule}${where ? ` · ${where}` : ''}`,
    `   ${f.message}`,
    `   fix: ${f.fix}`,
  ].join('\n')
}
