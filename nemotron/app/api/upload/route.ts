import { NextResponse } from 'next/server'
import { requireRole } from '@/lib/auth'
import { Role } from '@/lib/store'

// Parse a CSV of parcels for multi-parcel booking. Expected columns:
// description, weightKg, amount
export async function POST(req: Request) {
  const user = await requireRole(['customer'])
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  try {
    const text = await req.text()
    const lines = text.trim().split(/\r?\n/).filter((l) => l.length)
    if (lines.length === 0) return NextResponse.json({ error: 'Empty file' }, { status: 400 })
    const header = lines[0].split(',').map((h) => h.trim())
    const descIdx = header.indexOf('description')
    const weightIdx = header.indexOf('weightKg')
    const amountIdx = header.indexOf('amount')
    if (descIdx === -1 || weightIdx === -1 || amountIdx === -1) {
      return NextResponse.json({ error: 'CSV must have description,weightKg,amount columns' }, { status: 400 })
    }
    const items = lines.slice(1).map((line) => {
      const cols = line.split(',').map((c) => c.trim())
      return {
        description: cols[descIdx] || 'Parcel',
        weightKg: Number(cols[weightIdx]) || 0,
        amount: Number(cols[amountIdx]) || 0,
      }
    })
    return NextResponse.json({ items })
  } catch {
    return NextResponse.json({ error: 'Failed to parse file' }, { status: 400 })
  }
}
