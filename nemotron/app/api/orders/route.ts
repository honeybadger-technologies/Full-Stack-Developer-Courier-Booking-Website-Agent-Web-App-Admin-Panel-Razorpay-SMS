import { NextRequest, NextResponse } from 'next/server';
import { createOrder, type Order } from '@/lib/orders';
import { buildNotificationPlan } from '@/lib/notify';

interface CreateOrderRequest {
  customerId: string;
  parcels: { weightKg: number; qrCode: string }[];
  destinationCountry: string;
  marginPaise?: number;
  customerPhone?: string;
  customerEmail?: string;
}

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const body: CreateOrderRequest = await req.json();

    if (!body.customerId) {
      return NextResponse.json({ error: 'customerId is required' }, { status: 400 });
    }

    if (!body.parcels || body.parcels.length === 0) {
      return NextResponse.json({ error: 'at least one parcel is required' }, { status: 400 });
    }

    for (const parcel of body.parcels) {
      if (!parcel.weightKg || parcel.weightKg <= 0) {
        return NextResponse.json({ error: 'each parcel must have weightKg > 0' }, { status: 400 });
      }
      if (!parcel.qrCode) {
        return NextResponse.json({ error: 'each parcel must have a qrCode' }, { status: 400 });
      }
    }

    if (!body.destinationCountry) {
      return NextResponse.json({ error: 'destinationCountry is required' }, { status: 400 });
    }

    const marginPaise = body.marginPaise ?? 0;

    // Generate a deterministic order id for demo purposes
    const orderId = `ORD-${Date.now()}`;

    const order: Order = createOrder({
      id: orderId,
      customerId: body.customerId,
      parcels: body.parcels,
      destinationCountry: body.destinationCountry,
      marginPaise,
    });

    // Build notification plan for the booked event
    const notifications = buildNotificationPlan(
      orderId,
      body.customerPhone ?? '+919000000000',
      body.customerEmail ?? 'customer@example.com',
    );

    return NextResponse.json(
      { order, notifications },
      { status: 201 },
    );
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
}
