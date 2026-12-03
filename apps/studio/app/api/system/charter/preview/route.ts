import { NextResponse } from 'next/server'
import { enginePost } from '@/lib/system'

/** What an edit would do to what is already built. Writes nothing. */
export async function POST(request: Request) {
  try {
    const result = await enginePost('/system/charter/preview', await request.json())
    return NextResponse.json(result.body, { status: result.status })
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 502 })
  }
}
