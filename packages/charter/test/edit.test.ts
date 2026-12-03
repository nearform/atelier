/**
 * Editing a charter through the field table.
 *
 * The thing worth testing is not that a number lands in the right place. It
 * is that an edit which would produce an *invalid* charter is refused before
 * anything is written, and that a refusal says which field and why — because
 * the alternative is a design system that regenerates into nonsense and a
 * dialog that says "something went wrong".
 */
import { describe, expect, test } from 'vitest'
import { CHARTER_FIELDS } from '@atelier/contracts'
import { applyCharterEdits, readCharterFields } from '../src/edit.js'
import { charterFromBrief } from '../src/preset.js'
import { compile } from '../src/compile.js'

const base = charterFromBrief({ name: 'Northwind', brand: '#5b5bd6' })

describe('reading the fields', () => {
  test('every declared field resolves against a real charter', () => {
    const read = readCharterFields(base)
    expect(read.map((f) => f.key).sort()).toEqual(CHARTER_FIELDS.map((f) => f.key).sort())
  })

  test('a colour reads back as hex', () => {
    const brand = readCharterFields(base).find((f) => f.key === 'brand')!
    expect(brand.value).toMatch(/^#[0-9a-f]{6}$/)
  })

  test('the declared bounds contain the preset’s own values', () => {
    // A default the form would immediately flag is a bug in the table, not
    // in the default.
    for (const field of readCharterFields(base)) {
      if (field.kind !== 'number') continue
      expect(field.value, field.key).toBeGreaterThanOrEqual(field.min ?? -Infinity)
      expect(field.value, field.key).toBeLessThanOrEqual(field.max ?? Infinity)
    }
  })
})

describe('applying an edit', () => {
  test('sets a nested number and leaves the rest alone', () => {
    const result = applyCharterEdits(base, { shapeControl: 2 })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.charter.shape.control).toBe(2)
    expect(result.charter.shape.card).toBe(base.shape.card)
    expect(result.applied).toEqual(['shapeControl'])
  })

  test('does not mutate the charter it was given', () => {
    const before = structuredClone(base)
    applyCharterEdits(base, { shapeControl: 2, spaceBase: 8 })
    expect(base).toEqual(before)
  })

  test('a colour becomes hue and chroma, not hex', () => {
    const result = applyCharterEdits(base, { brand: '#c2410c' })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const brand = result.charter.color.accents.brand
    expect(brand).toBeDefined()
    expect(brand!.hue).toBeGreaterThan(30)
    expect(brand!.hue).toBeLessThan(60)
    expect(brand!.chroma).toBeGreaterThan(0.1)
  })

  test('the edited charter still compiles', () => {
    const result = applyCharterEdits(base, { brand: '#0f766e', spaceBase: 8, baseSize: 18 })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(compile(result.charter).problems).toEqual([])
  })
})

describe('refusing an edit', () => {
  test('an unknown key is named', () => {
    const result = applyCharterEdits(base, { nope: 1 })
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.problems[0]).toContain('"nope"')
  })

  test('a value outside the declared bounds is refused by field name', () => {
    const result = applyCharterEdits(base, { spaceBase: 100 })
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.problems[0]).toContain('Spacing base')
    expect(result.problems[0]).toContain('8')
  })

  test('a colour that is not a hex colour is refused', () => {
    expect(applyCharterEdits(base, { brand: 'cornflower' }).ok).toBe(false)
    expect(applyCharterEdits(base, { brand: '#abc' }).ok).toBe(false)
  })

  test('a choice outside its choices is refused', () => {
    expect(applyCharterEdits(base, { reducedMotion: 'whatever' }).ok).toBe(false)
    expect(applyCharterEdits(base, { reducedMotion: 'ignore' }).ok).toBe(true)
  })

  test('an empty name is refused rather than written', () => {
    expect(applyCharterEdits(base, { name: '   ' }).ok).toBe(false)
  })

  test('nothing is applied when one edit of several is bad', () => {
    const result = applyCharterEdits(base, { shapeControl: 2, spaceBase: 999 })
    expect(result.ok).toBe(false)
  })
})
