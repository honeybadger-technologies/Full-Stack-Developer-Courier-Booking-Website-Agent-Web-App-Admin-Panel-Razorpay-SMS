import { NextRequest, NextResponse } from 'next/server';
import { transitionOrder, type OrderStatus } from '@/lib/orders';

interface SchedulePickupRequest {
  orderId: string;
  pickupDate: string;
  pickupTimeSlot: string;
}

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const body: SchedulePickupRequest = await req.json();

    if (!body.orderId) {
      return NextResponse.json({ error: 'orderId is required' }, { status: 400 });
    }

    if (!body.pickupDate) {
      return NextResponse.json({ error: 'pickupDate is required' }, { status: 400 });
    }

    if (!body.pickupTimeSlot) {
      return NextResponse.json({ error: 'pickupTimeSlot is required' }, { status: 400 });
    }

    // In a real implementation this would load the order from the database,
    // transition it to 'booked' (pickup scheduled), and store the pickup slot.
    return NextResponse.json({
      orderId: body.orderId,
      pickupDate: body.pickupDate,
      pickupTimeSlot: body.pickupTimeSlot,
      status: 'booked',
      message: 'Pickup scheduled successfully',
    });
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
}
