/**
 * The token-discipline checks. These are the most valuable checks in Atelier
 * because they are the ones that cannot be argued with: a literal in component
 * CSS either is there or is not.
 */
import postcss, { type Declaration } from 'postcss'
import type { Finding } from '../finding.js'

export type TokenContext = {
  /** Tier-1 names. A component referencing one of these is a P0. */
  tier1: ReadonlySet<string>
  /** Tier-2 names. Components may reference these. */
  tier2: ReadonlySet<string>
  /** Units the charter permits, beside unitless zero. */
  allowedUnits: ReadonlySet<string>
  /**
   * Tier-3 tokens the component declares in its OTHER files.
   *
   * A component is several files — `tokens.css` declares the tier-3 names and
   * `<name>.css` uses them — so checking a file in isolation reports every
   * legitimate reference as a broken chain.
   */
  componentTokens?: ReadonlySet<string>
  file?: string
}

const COLOR_LITERAL =
  /(#[0-9a-fA-F]{3,8}\b)|\b(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\s*\(/

/** A number with a unit, outside a var() or a calc of vars. */
const LENGTH_LITERAL = /(?<![\w-])(-?\d*\.?\d+)(px|rem|em|ch|vh|vw|pt|cm|mm|in)\b/g
const TIME_LITERAL = /(?<![\w-])(-?\d*\.?\d+)(ms|s)\b/g

/** Properties where a raw px is legitimate: hairlines. */
const BORDER_WIDTH_PROPERTY =
  /^(border(-(top|right|bottom|left))?(-width)?|outline(-width)?|border-inline(-(start|end))?(-width)?|border-block(-(start|end))?(-width)?)$/

/**
 * Every `var()` in a value, with whether it supplies a fallback.
 *
 * The distinction matters: `var(--missing)` renders nothing, while
 * `var(--missing, var(--at-text))` degrades to something sensible. The first
 * is a broken component; the second is a smell.
 */
function varReferences(value: string): Array<{ name: string; hasFallback: boolean }> {
  const out: Array<{ name: string; hasFallback: boolean }> = []
  const pattern = /var\(\s*(--[\w-]+)/g
  for (const match of value.matchAll(pattern)) {
    const name = match[1]!
    // Scan forward from the name to this var()'s own closing paren, tracking
    // depth, so a comma inside a nested var() is not read as our fallback.
    let depth = 1
    let hasFallback = false
    for (let i = match.index! + match[0].length; i < value.length && depth > 0; i++) {
      const ch = value[i]
      if (ch === '(') depth++
      else if (ch === ')') depth--
      else if (ch === ',' && depth === 1) {
        hasFallback = true
        break
      }
    }
    out.push({ name, hasFallback })
  }
  return out
}

const position = (decl: Declaration) => ({
  line: decl.source?.start?.line,
  column: decl.source?.start?.column,
})

/** Strip every var(...) so literal scanning only sees the author's own values. */
function withoutVars(value: string): string {
  let out = value
  let previous: string
  do {
    previous = out
    out = out.replace(/var\(\s*--[\w-]+\s*(,[^()]*)?\)/g, ' ')
  } while (out !== previous)
  return out
}

export function checkCssTokens(css: string, context: TokenContext): Finding[] {
  const findings: Finding[] = []
  const root = postcss.parse(css, { from: context.file })

  /** Tier-3 tokens this stylesheet declares itself. */
  const declared = new Set<string>()
  root.walkDecls((decl) => {
    if (decl.prop.startsWith('--')) declared.add(decl.prop)
  })

  // A malformed selector voids its whole rule in the browser while the file
  // still reads correctly on disk — every declaration inside simply never
  // applies. The token checks cannot see that: they read the text, and the
  // text says the token is declared.
  root.walkRules((rule) => {
    for (const selector of rule.selectors) {
      if (/(^|[\s,>+~])[.#](\s|$|,)/.test(selector) || /[.#]$/.test(selector.trim())) {
        findings.push({
          rule: 'css-syntax',
          severity: 0,
          message: `\`${rule.selector}\` contains an empty class or id selector.`,
          fix: 'Drop the empty part. A browser discards the entire rule, so every declaration in it is silently lost.',
          file: context.file,
          line: rule.source?.start?.line,
          column: rule.source?.start?.column,
        })
        break
      }
    }
  })

  root.walkDecls((decl) => {
    const isTokenDefinition = decl.prop.startsWith('--')
    const bare = withoutVars(decl.value)
    const at = { file: context.file, ...position(decl) }

    // --- token-escape -----------------------------------------------------
    if (COLOR_LITERAL.test(bare)) {
      findings.push({
        rule: 'token-escape',
        severity: 0,
        message: `\`${decl.prop}: ${decl.value}\` contains a literal colour.`,
        fix: 'Reference a tier-2 semantic token, or add a tier-3 token for this component and point it at one.',
        ...at,
      })
    }

    for (const match of bare.matchAll(LENGTH_LITERAL)) {
      const [, amount, unit] = match
      if (Number(amount) === 0) continue
      const hairline =
        unit === 'px' &&
        BORDER_WIDTH_PROPERTY.test(decl.prop) &&
        Math.abs(Number(amount)) <= 3
      if (hairline) continue
      const permitted = context.allowedUnits.has(unit!)
      findings.push({
        rule: 'token-escape',
        severity: 0,
        message: `\`${decl.prop}: ${decl.value}\` contains the literal length ${amount}${unit}.`,
        fix: permitted
          ? `Use a token from the charter's scale. Border widths are the only place a raw px is allowed.`
          : `Use a token from the charter's scale. \`${unit}\` is not an allowed unit either — the charter permits ${[...context.allowedUnits].join(', ')}.`,
        ...at,
      })
    }

    for (const match of bare.matchAll(TIME_LITERAL)) {
      const [, amount, unit] = match
      if (Number(amount) === 0) continue
      findings.push({
        rule: 'token-escape',
        severity: 0,
        message: `\`${decl.prop}: ${decl.value}\` contains the literal duration ${amount}${unit}.`,
        fix: 'Use --at-duration-instant | fast | normal | slow.',
        ...at,
      })
    }

    // --- token-tier and token-chain ---------------------------------------
    for (const { name, hasFallback } of varReferences(decl.value)) {
      if (context.tier1.has(name)) {
        findings.push({
          rule: 'token-tier',
          severity: 0,
          message: `References the tier-1 primitive \`${name}\`.`,
          fix: isTokenDefinition
            ? `Point \`${decl.prop}\` at a tier-2 semantic token instead.`
            : `Add a tier-3 token for this component and point it at a tier-2 token.`,
          ...at,
        })
        continue
      }

      const resolves =
        context.tier2.has(name) ||
        declared.has(name) ||
        context.componentTokens?.has(name) === true ||
        !name.startsWith('--at-')
      if (!resolves) {
        findings.push({
          rule: 'token-chain',
          // With a fallback the component still renders, so it is a smell
          // rather than a break. Without one, the declaration silently does
          // nothing — which is how a transparent background ships.
          severity: hasFallback ? 2 : 0,
          message: hasFallback
            ? `\`${name}\` is not defined; this relies on the fallback.`
            : `\`${name}\` is not defined by the charter or by this component.`,
          fix: hasFallback
            ? `Declare \`${name}\` as a tier-3 token, or drop it and use the fallback directly.`
            : 'Fix the name, or declare it as a tier-3 token in this component.',
          ...at,
        })
      }
    }
  })

  return findings
}
