/**
 * Applying a person's edits to a charter.
 *
 * The *table* of editable fields lives in `@atelier/contracts`, because the
 * studio renders it and the engine applies it. The *conversion* lives here,
 * because it needs the colour model and the schema, and neither belongs in a
 * package whose job is shared vocabulary.
 *
 * Every edit goes through `parseCharter` on the way out. A charter that does
 * not satisfy its own schema never reaches disk, and the caller gets the Zod
 * issues rather than a half-written file.
 */
import {
  CHARTER_FIELDS, charterFieldByKey, type CharterEdits, type CharterField,
} from '@atelier/contracts'
import { hexToOklch, oklchToHex } from './color/oklch.js'
import { parseCharter, type Charter } from './schema.js'

/** The value at a field's path, or undefined. */
function at(charter: unknown, path: string[]): unknown {
  return path.reduce<unknown>(
    (node, key) =>
      node && typeof node === 'object' ? (node as Record<string, unknown>)[key] : undefined,
    charter,
  )
}

/** A copy of `charter` with `path` set to `value`. Never mutates the input. */
function set(charter: Charter, path: string[], value: unknown): Charter {
  const copy = structuredClone(charter) as unknown as Record<string, unknown>
  let node = copy
  for (const key of path.slice(0, -1)) {
    const next = node[key]
    if (!next || typeof next !== 'object') {
      throw new Error(`Charter has no object at ${path.join('.')}`)
    }
    node = next as Record<string, unknown>
  }
  node[path.at(-1)!] = value
  return copy as unknown as Charter
}

export type CharterFieldValue = CharterField & { value: string | number }

/**
 * The editable fields with their current values.
 *
 * A colour is reported as hex, because that is how the person knows it. The
 * charter stores hue and chroma; lightness is the ramp's, not the field's, so
 * the hex is reconstructed at a fixed mid lightness and is a *swatch*, not a
 * round trip. Writing it back re-derives hue and chroma from what you chose.
 */
export function readCharterFields(charter: Charter): CharterFieldValue[] {
  return CHARTER_FIELDS.flatMap((field) => {
    const raw = at(charter, field.path)
    if (raw === undefined) return []

    if (field.kind === 'colour') {
      const { hue, chroma } = raw as { hue: number; chroma: number }
      return [{ ...field, value: oklchToHex({ l: 0.55, c: chroma, h: hue }) }]
    }
    if (typeof raw === 'string' || typeof raw === 'number') return [{ ...field, value: raw }]
    return []
  })
}

export type CharterEditResult =
  | { ok: true; charter: Charter; applied: string[] }
  | { ok: false; problems: string[] }

/** Apply edits to a charter and re-validate. Unknown keys are a problem. */
export function applyCharterEdits(charter: Charter, edits: CharterEdits): CharterEditResult {
  const problems: string[] = []
  const applied: string[] = []
  let next = charter

  for (const [key, value] of Object.entries(edits)) {
    const field = charterFieldByKey(key)
    if (!field) {
      problems.push(`"${key}" is not an editable charter field.`)
      continue
    }

    try {
      if (field.kind === 'colour') {
        if (typeof value !== 'string' || !/^#[0-9a-f]{6}$/i.test(value)) {
          problems.push(`${field.label} must be a hex colour like #5b5bd6.`)
          continue
        }
        const { c, h } = hexToOklch(value)
        // Hue and chroma only. Lightness belongs to the ramp, which is what
        // keeps a palette coherent regardless of how dark the chosen swatch is.
        next = set(next, field.path, { hue: h, chroma: c })
      } else if (field.kind === 'number') {
        const number = typeof value === 'number' ? value : Number(value)
        if (!Number.isFinite(number)) {
          problems.push(`${field.label} must be a number.`)
          continue
        }
        if (field.min !== undefined && number < field.min) {
          problems.push(`${field.label} must be at least ${field.min}.`)
          continue
        }
        if (field.max !== undefined && number > field.max) {
          problems.push(`${field.label} must be at most ${field.max}.`)
          continue
        }
        next = set(next, field.path, number)
      } else if (field.kind === 'choice') {
        if (typeof value !== 'string' || !field.choices?.includes(value)) {
          problems.push(`${field.label} must be one of ${field.choices?.join(', ')}.`)
          continue
        }
        next = set(next, field.path, value)
      } else {
        if (typeof value !== 'string' || value.trim() === '') {
          problems.push(`${field.label} cannot be empty.`)
          continue
        }
        next = set(next, field.path, value.trim())
      }
      applied.push(key)
    } catch (error) {
      problems.push(`${field.label}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  if (problems.length) return { ok: false, problems }

  try {
    return { ok: true, charter: parseCharter(next), applied }
  } catch (error) {
    // The schema's own objection, which is more specific than anything the
    // field table could say — ratios that cannot produce a legible scale,
    // contrast floors that cannot be met.
    const issues =
      error instanceof Error ? error.message.split('\n').filter(Boolean) : [String(error)]
    return { ok: false, problems: issues }
  }
}
