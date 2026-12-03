/**
 * The charter and the preview sandbox must key dark mode on the same attribute.
 *
 * They are different packages with no import between them, each one internally
 * consistent, and for five milestones they disagreed: the charter emitted
 * `:root[data-scheme="dark"]` while the sandbox wrote `data-theme` onto
 * `<html>`. Nothing failed. The studio's light/dark control changed
 * `color-scheme` — so native widgets flipped and every design token stayed
 * put — and the rendered check never caught it because Playwright's
 * `colorScheme` emulation drives the *media query*, not the attribute.
 *
 * This test reads the two artefacts and compares them. It deliberately does
 * not import `SCHEME_ATTRIBUTE`: asserting that both sides equal the constant
 * would pass again the moment someone hardcodes a literal.
 */
import { describe, expect, test } from 'vitest'
import { charterFromBrief, compile, emitCss } from '@atelier/charter'
import { BOOTSTRAP, SANDBOX_CSS, previewDocument } from '@atelier/preview'

const css = emitCss(compile(charterFromBrief({ name: 'Northwind', brand: '#5b5bd6' })))
const html = previewDocument({ title: 't', frameAncestors: ['http://localhost:3000'] })

/** Every `data-*` attribute the given text selects or sets, as a sorted set. */
const schemeAttributes = (text: string): string[] =>
  [...new Set([...text.matchAll(/\bdata-[a-z-]*(?:scheme|theme|mode)\b/g)].map((m) => m[0]))].sort()

describe('colour scheme attribute', () => {
  test('the charter emits dark rules keyed on one attribute', () => {
    expect(schemeAttributes(css)).toHaveLength(1)
  })

  test('the sandbox sets the attribute the charter selects on', () => {
    expect(schemeAttributes(html + BOOTSTRAP + SANDBOX_CSS)).toEqual(schemeAttributes(css))
  })

  test('the document pins light so the media query cannot override a choice', () => {
    const [attribute] = schemeAttributes(css)
    expect(html).toContain(`${attribute}="light"`)
    // Without the `:not()` guard, `prefers-color-scheme` wins over the pin.
    expect(css).toContain(`:root:not([${attribute}="light"])`)
  })
})
