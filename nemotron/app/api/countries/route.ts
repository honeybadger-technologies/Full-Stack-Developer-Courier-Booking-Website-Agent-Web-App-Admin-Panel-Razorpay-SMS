import { NextResponse } from 'next/server'
import { listCountries } from '@/lib/pricing'

// Public: the country dropdowns (home calculator + booking form) are built from
// the rate table, so any client can list the countries that have rates.
export async function GET() {
  return NextResponse.json({ countries: listCountries() })
}
