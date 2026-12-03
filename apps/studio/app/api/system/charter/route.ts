import { NextResponse } from 'next/server'
import { enginePost } from '@/lib/system'

/** Write the charter. The preview route is the one that does not. */
export async function POST(request: Request) {
  try {
    const result = await enginePost('/system/charter', await request.json())
    return NextResponse.json(result.body, { status: result.status })
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 502 })
  }
}
