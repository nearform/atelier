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
  z.object({ type: z.literal('ready'), height: z.number().nonnegative() }),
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
