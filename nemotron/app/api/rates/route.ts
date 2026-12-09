import { NextResponse } from 'next/server'
import { listRates, setRate, findRate } from '@/lib/store'
import { rateSchema } from '@/lib/validators'
import { currentUser } from '@/lib/auth'

export async function GET() {
  const user = await currentUser()
  if (!user || user.role !== 'admin') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  return NextResponse.json(listRates())
}

export async function POST(req: Request) {
  const user = await currentUser()
  if (!user || user.role !== 'admin') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  try {
    const input = rateSchema.parse(await req.json())
    const rate = setRate(input)
    return NextResponse.json(rate, { status: 201 })
  } catch {
    return NextResponse.json({ error: 'Invalid rate' }, { status: 400 })
  }
}
