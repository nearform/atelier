import { NextResponse } from 'next/server'
import { startRun, type Pass } from '@/lib/engine'

/**
 * Start a pass.
 *
 * The browser never talks to the engine directly. One reason is ordinary —
 * the engine's address is a server concern — and one is not: the engine can
 * write to the filesystem, and the set of things a page is allowed to ask it
 * for should be decided here, on the server, rather than by whatever the
 * browser happened to send.
 */
export async function POST(request: Request, { params }: { params: Promise<{ pass: string }> }) {
  const { pass } = await params
  if (pass !== 'component' && pass !== 'system') {
    return NextResponse.json({ error: 'No such pass.' }, { status: 404 })
  }
  try {
    const body = (await request.json()) as Record<string, unknown>
    return NextResponse.json(await startRun(pass as Pass, body))
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 502 })
  }
}
