import { describe, expect, test } from 'vitest'
import { compareDecoration, type NodeSignature } from '../src/index.js'

/**
 * The negative control for the decoration check.
 *
 * It exists because of a real bug: the plan stored a checkbox's checkmark as
 * JSX, the Vue emitter passed that string to `innerHTML`, and the tick
 * rendered with `strokewidth="{2}"` instead of `stroke-width="2"` — the wrong
 * weight, silently. Nothing caught it. The glyph is `aria-hidden`, so it is
 * correctly absent from the accessibility comparison, and the source checks
 * read text rather than rendering it.
 *
 * These assert the check can see exactly that, and does not fire on the
 * differences it is supposed to ignore.
 */
const node = (tag: string, attrs: string[]): NodeSignature => ({
  path: '',
  tag,
  slot: null,
  role: null,
  aria: [],
  tabIndex: null,
  disabled: false,
  type: null,
  attrs: [...attrs].sort(),
  exposed: false,
})

describe('comparing decorative markup', () => {
  test('catches a mangled attribute name', () => {
    const react = [node('svg', ['stroke-width', 'stroke-linecap', 'fill'])]
    const vue = [node('svg', ['strokewidth', 'strokelinecap', 'fill'])]

    const differences = compareDecoration(react, vue)
    expect(differences).toHaveLength(1)
    expect(differences[0]!.tag).toBe('svg')
    expect(differences[0]!.onlyInReference).toContain('stroke-width')
    expect(differences[0]!.onlyInActual).toContain('strokewidth')
  })

  test('says nothing when the markup agrees', () => {
    const attrs = ['stroke-width', 'stroke-linecap', 'fill']
    expect(compareDecoration([node('svg', attrs)], [node('svg', attrs)])).toEqual([])
  })

  test('ignores a tag that only one side has', () => {
    // A web component's host elements exist on one side by necessity. They
    // are not a difference in the markup both sides do render.
    const react = [node('button', ['type'])]
    const web = [node('ui-button', ['value']), node('button', ['type'])]
    expect(compareDecoration(react, web)).toEqual([])
  })

  test('ignores generated ids', () => {
    // Every framework makes its own; the aria comparison already checks that
    // the relationships resolve.
    const react = [node('div', ['id', 'class'])]
    const vue = [node('div', ['class'])]
    expect(compareDecoration(react, vue)).toEqual([])
  })

  test('pools attributes across every element with the same tag', () => {
    // One <svg> with the right attributes does not excuse another without.
    const react = [node('svg', ['stroke-width']), node('svg', ['fill'])]
    const other = [node('svg', ['stroke-width']), node('svg', [])]
    expect(compareDecoration(react, other)).toEqual([
      { tag: 'svg', onlyInReference: ['fill'], onlyInActual: [] },
    ])
  })
})
