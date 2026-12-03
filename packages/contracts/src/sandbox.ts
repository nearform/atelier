/**
 * The only language the studio and the preview sandbox share.
 *
 * They are different origins, so nothing crosses but `postMessage` — and
 * everything that crosses is parsed here before anyone acts on it. The
 * sandbox runs generated code, which means a message arriving *from* it is
 * untrusted input, not a command (ADR-0007). A `kind` it does not recognise is
 * dropped, never forwarded.
 */
import { z } from 'zod'

/** sandbox → studio. */
export const FromSandboxSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('ready'),
    height: z.number().nonnegative(),
    /**
     * Every story the bundle can render.
     *
     * The host cannot know them any other way: they come from the generated
     * stories file, inside the bundle, inside the sandbox. Without them a
     * `set-story` message is a guess, which is why nothing ever sent one.
     */
    stories: z.array(z.string()).default([]),
  }),
  z.object({ type: z.literal('resize'), height: z.number().nonnegative() }),
  z.object({ type: z.literal('error'), message: z.string().max(2000) }),
])

/** studio → sandbox. */
export const ToSandboxSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('set-scheme'), scheme: z.enum(['light', 'dark']) }),
  z.object({ type: z.literal('set-story'), story: z.string() }),
])

export type FromSandbox = z.infer<typeof FromSandboxSchema>
export type ToSandbox = z.infer<typeof ToSandboxSchema>

/**
 * Parse a message that arrived from the sandbox.
 *
 * Returns null for anything unrecognised. The caller is expected to ignore
 * null rather than log-and-continue with a half-understood object, and to
 * check the event's origin *before* calling this — a schema says what a
 * message is, never where it came from.
 */
export function parseFromSandbox(data: unknown): FromSandbox | null {
  const parsed = FromSandboxSchema.safeParse(data)
  return parsed.success ? parsed.data : null
}

/**
 * The attribute that pins a rendered document to one colour scheme.
 *
 * It is a contract between two packages that never import one another: the
 * charter *emits* CSS keyed on it, and the preview sandbox *sets* it. They
 * disagreed for the whole of M1–M5 — the charter emitted `data-scheme`, the
 * sandbox set `data-theme` — so the studio's light/dark control moved
 * `color-scheme` (UA widgets) and nothing else, and every preview silently
 * followed the viewer's OS setting instead. No check could see it: each
 * package was self-consistent, and the rendered check drives the *media
 * query* through Playwright's emulation, never the attribute.
 *
 * Naming it here is the fix. `scheme-agreement.test.ts` in `@atelier/pipeline`
 * is the check, and it reads both outputs rather than this constant.
 */
export const SCHEME_ATTRIBUTE = 'data-scheme'
