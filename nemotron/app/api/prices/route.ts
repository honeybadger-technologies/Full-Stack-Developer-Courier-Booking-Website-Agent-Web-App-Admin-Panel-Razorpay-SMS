import { NextResponse } from 'next/server'
import { calculatePrice } from '@/lib/pricing'
import { z } from 'zod'

const schema = z.object({
  destinationCountry: z.string().min(1),
  weightKg: z.coerce.number().positive(),
})

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const input = schema.parse(body)
    return NextResponse.json(calculatePrice(input.destinationCountry, input.weightKg))
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Invalid request' }, { status: 400 })
  }
}
