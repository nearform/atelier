import { NextResponse } from 'next/server'
import { resumeRun, type Pass } from '@/lib/engine'

export async function POST(
  request: Request,
  { params }: { params: Promise<{ pass: string; runId: string }> },
) {
  const { pass, runId } = await params
  if (pass !== 'component' && pass !== 'system') {
    return NextResponse.json({ error: 'No such pass.' }, { status: 404 })
  }
  try {
    const body = (await request.json()) as { step: string; resumeData: Record<string, unknown> }
    return NextResponse.json(await resumeRun(pass as Pass, runId, body.step, body.resumeData))
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 502 })
  }
}
