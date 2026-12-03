import { NextResponse } from 'next/server'
import { enginePost } from '@/lib/system'

/** Plan or apply a refinement. The engine decides which; `apply` is its flag. */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ name: string }> },
) {
  const { name } = await params
  try {
    const result = await enginePost(`/system/${name}/refine`, await request.json())
    return NextResponse.json(result.body, { status: result.status })
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 502 })
  }
}
