import { NextResponse } from 'next/server'
import { enginePost } from '@/lib/system'

/** Plan or apply one change across every component. */
export async function POST(request: Request) {
  try {
    const result = await enginePost('/system/refine', await request.json())
    return NextResponse.json(result.body, { status: result.status })
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 502 })
  }
}
