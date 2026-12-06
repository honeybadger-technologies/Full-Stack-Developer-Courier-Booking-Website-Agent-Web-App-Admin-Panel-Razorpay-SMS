import { NextRequest, NextResponse } from 'next/server';

interface RegisterRequest {
  name: string;
  phone: string;
  email: string;
}

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const body: RegisterRequest = await req.json();

    if (!body.name) {
      return NextResponse.json({ error: 'name is required' }, { status: 400 });
    }

    if (!body.phone) {
      return NextResponse.json({ error: 'phone is required' }, { status: 400 });
    }

    if (!body.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email)) {
      return NextResponse.json({ error: 'valid email is required' }, { status: 400 });
    }

    // Sandbox/test mode: always accept. In production this creates a Supabase
    // auth user and a profiles row with role 'customer'.
    return NextResponse.json({
      customerId: 'CUST-' + body.phone.replace(/[^0-9]/g, ''),
      name: body.name,
      phone: body.phone,
      email: body.email,
      message: 'Registered (sandbox mode)',
    });
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
}
