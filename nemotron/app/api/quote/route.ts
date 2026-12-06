import { NextRequest, NextResponse } from 'next/server';
import { computePrice, formatRupees, type DestinationCountry } from '@/lib/pricing';

export const runtime = 'nodejs';

interface QuoteRequest {
  weightKg: number;
  country: string;
  marginPaise?: number;
}

export async function POST(req: NextRequest) {
  try {
    const body: QuoteRequest = await req.json();

    if (!body.weightKg || body.weightKg <= 0) {
      return NextResponse.json({ error: 'weightKg must be greater than 0' }, { status: 400 });
    }

    if (!body.country) {
      return NextResponse.json({ error: 'country is required' }, { status: 400 });
    }

    const country = body.country as DestinationCountry;
    const marginPaise = body.marginPaise ?? 0;

    const breakdown = computePrice(body.weightKg, country, marginPaise);

    return NextResponse.json({
      weightKg: body.weightKg,
      country,
      basePaise: breakdown.basePaise,
      marginPaise: breakdown.marginPaise,
      subtotalPaise: breakdown.subtotalPaise,
      gstPaise: breakdown.gstPaise,
      totalPaise: breakdown.totalPaise,
      total: formatRupees(breakdown.totalPaise),
    });
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
}
