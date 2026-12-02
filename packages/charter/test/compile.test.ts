import { describe, expect, test } from 'vitest'
import { readFileSync } from 'node:fs'
import { parseCharter } from '../src/schema.js'
import { compile } from '../src/compile.js'
import { emitCss } from '../src/css.js'

const charter = parseCharter(
  JSON.parse(
    readFileSync(new URL('../examples/northwind.charter.json', import.meta.url), 'utf8'),
  ),
)
const compiled = compile(charter)
const css = emitCss(compiled)

describe('the compiler verifies rather than assumes', () => {
  test('every contrast pair passes', () => {
    const failures = compiled.contrast.filter((c) => !c.passes)
    expect(failures).toEqual([])
  })

  test('it actually checked a meaningful number of pairs', () => {
    expect(compiled.contrast.length).toBeGreaterThan(30)
    expect(compiled.contrast.some((c) => c.kind === 'non-text')).toBe(true)
  })

  test('no structural problems', () => {
    expect(compiled.problems).toEqual([])
  })

  test('raising the contrast constraint is felt, not ignored', () => {
    const strict = compile(
      parseCharter({
        ...charter,
        constraints: { ...charter.constraints, contrast: { ...charter.constraints.contrast, normalText: 7 } },
      }),
    )
    for (const check of strict.contrast.filter((c) => c.kind === 'text')) {
      expect(check.ratio).toBeGreaterThanOrEqual(7)
    }
  })
})

describe('the token chain', () => {
  const tier1Names = new Set([
    ...Object.keys(compiled.tier1Static),
    ...Object.keys(compiled.tier1ColorByScheme.light ?? {}),
  ])
  const allTier2 = {
    ...compiled.tier2Static,
    ...compiled.tier2ByScheme.light,
  }

  test('every tier-2 token resolves to a tier-1 token or a literal', () => {
    for (const [name, value] of Object.entries(allTier2)) {
      const referenced = [...value.matchAll(/var\((--at-[a-z0-9-]+)\)/g)].map((m) => m[1]!)
      for (const ref of referenced) {
        const resolves = tier1Names.has(ref) || ref in allTier2
        expect(resolves, `${name} → ${ref}`).toBe(true)
      }
    }
  })

  test('no tier-2 token is a raw colour except the deliberate ink/paper pair', () => {
    const literals = Object.entries(allTier2)
      .filter(([, v]) => /#[0-9a-f]{3,8}|oklch\(|rgb\(/i.test(v))
      .map(([k]) => k)
    expect(literals.every((k) => k.includes('text-on-solid') || k === '--at-text-on-accent')).toBe(true)
  })
})

describe('emitted CSS', () => {
  test('declares a dark scheme that redefines tier 1, not tier 2', () => {
    expect(css).toContain(':root[data-scheme="dark"]')
    expect(css).toContain('--at-neutral-1:')
    // The dark block re-declares primitives...
    const darkBlock = css.slice(css.indexOf(':root[data-scheme="dark"]'))
    expect(darkBlock).toContain('--at-neutral-12:')
    // ...and does not need to restate the semantic surface mapping.
    expect(darkBlock.slice(0, darkBlock.indexOf('}'))).not.toContain('--at-surface:')
  })

  test('guards the media query so an explicit light choice wins', () => {
    expect(css).toContain('@media (prefers-color-scheme: dark)')
    expect(css).toContain(':root:not([data-scheme="light"])')
  })

  test('respects reduced motion', () => {
    expect(css).toContain('@media (prefers-reduced-motion: reduce)')
  })

  test('emits a hex fallback comment beside every oklch colour', () => {
    const colorLines = css.split('\n').filter((l) => l.includes('oklch('))
    expect(colorLines.length).toBeGreaterThan(20)
    for (const line of colorLines) expect(line).toMatch(/\/\* #[0-9a-f]{6} \*\//)
  })

  test('sets color-scheme so UA widgets match', () => {
    expect(css).toContain('color-scheme: light dark')
  })
})
