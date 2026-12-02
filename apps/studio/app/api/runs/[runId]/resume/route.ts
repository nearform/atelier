import { NextResponse } from 'next/server'
import { resumeRun } from '@/lib/engine'

export async function POST(
  request: Request,
  { params }: { params: Promise<{ runId: string }> },
) {
  const { runId } = await params
  try {
    const body = (await request.json()) as { step: string; resumeData: Record<string, unknown> }
    const run = await resumeRun(runId, body.step, body.resumeData)
    return NextResponse.json(run)
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 502 })
  }
}
