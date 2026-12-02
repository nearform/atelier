import { NextResponse } from 'next/server'
import { startRun } from '@/lib/engine'

/**
 * Start a pass.
 *
 * The browser never talks to the engine directly. One reason is ordinary —
 * the engine's address is a server concern — and one is not: the engine can
 * write to the filesystem, and the set of things a page is allowed to ask it
 * for should be decided here, on the server, rather than by whatever the
 * browser happened to send.
 */
export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Record<string, unknown>
    const run = await startRun(body)
    return NextResponse.json(run)
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 502 })
  }
}
