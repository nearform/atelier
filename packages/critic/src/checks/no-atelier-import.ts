/**
 * The output is a standalone package (ADR-0010). An import of an Atelier
 * package in generated source is a P0, not a style note: it would make the
 * user's design system permanently depend on us.
 */
import type { Finding } from '../finding.js'

const IMPORT = /(?:^|\n)\s*(?:import|export)[^\n]*?from\s*['"](@atelier\/[^'"]+)['"]/g
const REQUIRE = /require\(\s*['"](@atelier\/[^'"]+)['"]\s*\)/g

export function checkNoAtelierImport(source: string, file?: string): Finding[] {
  const findings: Finding[] = []
  for (const pattern of [IMPORT, REQUIRE]) {
    for (const match of source.matchAll(pattern)) {
      const line = source.slice(0, match.index).split('\n').length
      findings.push({
        rule: 'no-atelier-import',
        severity: 0,
        message: `Generated output imports \`${match[1]}\`.`,
        fix: 'Inline what is needed. The emitted package must build with no Atelier dependency.',
        file,
        line,
      })
    }
  }
  return findings
}
