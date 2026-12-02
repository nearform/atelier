import { describe, expect, test } from 'vitest'
import { readFileSync } from 'node:fs'
import { compile, parseCharter } from '@atelier/charter'
import { checkCssTokens, checkNoAtelierImport, contextFromCompiled } from '../src/index.js'

const charterPath = new URL(
  '../../charter/examples/northwind.charter.json',
  import.meta.url,
)
const compiled = compile(parseCharter(JSON.parse(readFileSync(charterPath, 'utf8'))))
const context = contextFromCompiled(compiled, 'button.css')

const rules = (css: string) => checkCssTokens(css, context).map((f) => f.rule)

/**
 * Every check ships a passing fixture and a failing one. The failing one is
 * the test that matters — a check that has never rejected anything is not a
 * check.
 */
describe('token-escape', () => {
  test('passes CSS built only from tier-3 tokens', () => {
    const css = `
      .button {
        --at-button-bg: var(--at-brand-solid);
        --at-button-fg: var(--at-text-on-accent);
        --at-button-radius: var(--at-radius-control);
        background: var(--at-button-bg);
        color: var(--at-button-fg);
        border-radius: var(--at-button-radius);
        padding: var(--at-pad-control-y) var(--at-pad-control-x);
        transition: background var(--at-duration-fast) var(--at-ease-standard);
      }`
    expect(rules(css)).toEqual([])
  })

  test('rejects a literal colour', () => {
    expect(rules('.button { background: #5b5bd6; }')).toContain('token-escape')
  })

  test('rejects a literal colour inside a function', () => {
    expect(rules('.button { background: rgb(91 91 214); }')).toContain('token-escape')
  })

  test('rejects a literal length', () => {
    expect(rules('.button { padding: 12px 16px; }')).toContain('token-escape')
  })

  test('reports each literal length once, not once per rule', () => {
    const found = checkCssTokens('.button { padding: 9px 14px; }', context)
    expect(found).toHaveLength(2)
    expect(found.every((f) => f.rule === 'token-escape')).toBe(true)
  })

  test('names the charter units when the unit is not allowed either', () => {
    const found = checkCssTokens('.button { padding-left: 2em; }', context)
    expect(found[0]!.fix).toContain('not an allowed unit')
  })

  test('rejects a literal duration', () => {
    expect(rules('.button { transition: background 200ms ease; }')).toContain('token-escape')
  })

  test('allows a hairline border width in px', () => {
    expect(rules('.button { border: 1px solid var(--at-border); }')).toEqual([])
  })

  test('still rejects an absurd border width', () => {
    expect(rules('.button { border-width: 12px; }')).toContain('token-escape')
  })

  test('allows a plain zero', () => {
    expect(rules('.button { margin: 0; border-width: 0px; }')).toEqual([])
  })

  test('does not read a nested var as a fallback', () => {
    const css = `.button { --at-button-fg: var(--at-text); color: var(--at-button-fg, var(--at-text)); }`
    expect(rules(css)).toEqual([])
  })
})

describe('token-tier', () => {
  test('rejects a component reaching into tier 1', () => {
    const found = rules('.button { background: var(--at-brand-9); }')
    expect(found).toContain('token-tier')
  })

  test('rejects it in a tier-3 definition too', () => {
    expect(rules('.button { --at-button-bg: var(--at-neutral-12); }')).toContain('token-tier')
  })

  test('allows a tier-2 reference', () => {
    expect(rules('.button { background: var(--at-brand-solid); }')).toEqual([])
  })
})

describe('token-chain', () => {
  test('rejects a reference that resolves to nothing', () => {
    expect(rules('.button { color: var(--at-text-muuted); }')).toContain('token-chain')
  })

  test('accepts a tier-3 token the component declares itself', () => {
    const css = `.button { --at-button-fg: var(--at-text); color: var(--at-button-fg); }`
    expect(rules(css)).toEqual([])
  })

  test('ignores custom properties outside the atelier namespace', () => {
    expect(rules('.button { color: var(--app-brand); }')).toEqual([])
  })

  test('an undefined token with a fallback is a smell, not a break', () => {
    const found = checkCssTokens(
      '.button { color: var(--at-button-fg, var(--at-text)); }',
      context,
    )
    expect(found).toHaveLength(1)
    expect(found[0]!.rule).toBe('token-chain')
    expect(found[0]!.severity).toBe(2)
  })

  test('an undefined token with no fallback blocks', () => {
    const found = checkCssTokens('.button { color: var(--at-button-fg); }', context)
    expect(found[0]!.severity).toBe(0)
  })
})

describe('css-syntax', () => {
  // The bug this exists for: a logical part with no class emitted
  // `., .at-dialog-trigger { ... }`, which a browser discards WHOLE. Every
  // token inside went undeclared while the file still read correctly, and
  // every token check passed because the text does declare them.
  test('rejects an empty class in a selector list', () => {
    const found = rules('., .at-dialog-trigger { --at-dialog-bg: var(--at-surface); }')
    expect(found).toContain('css-syntax')
  })

  test('rejects a trailing dot', () => {
    expect(rules('.at-button . { color: var(--at-text); }')).toContain('css-syntax')
  })

  test('accepts an ordinary selector list', () => {
    const css = '.at-dialog-content, .at-dialog-trigger { color: var(--at-text); }'
    expect(rules(css)).toEqual([])
  })

  test('accepts descendant and attribute selectors', () => {
    const css =
      '.at-radio[data-checked] .at-radio-indicator::after { color: var(--at-text); }'
    expect(rules(css)).toEqual([])
  })
})

describe('findings are actionable', () => {
  test('every finding names a fix and a location', () => {
    const found = checkCssTokens('.button { background: #fff; padding: 9px; }', context)
    expect(found.length).toBeGreaterThan(0)
    for (const f of found) {
      expect(f.fix.length).toBeGreaterThan(10)
      expect(f.file).toBe('button.css')
      expect(f.line).toBeGreaterThan(0)
    }
  })
})

describe('no-atelier-import', () => {
  test('passes output with no Atelier dependency', () => {
    const src = `import { definePrimitive } from '@ui-sdk/core'\nexport const button = definePrimitive({})`
    expect(checkNoAtelierImport(src)).toEqual([])
  })

  test('rejects an Atelier import', () => {
    const src = `import { compile } from '@atelier/charter'\n`
    const found = checkNoAtelierImport(src, 'button.ts')
    expect(found).toHaveLength(1)
    expect(found[0]!.severity).toBe(0)
  })

  test('rejects a require too', () => {
    expect(checkNoAtelierImport(`const x = require('@atelier/critic')`)).toHaveLength(1)
  })
})
