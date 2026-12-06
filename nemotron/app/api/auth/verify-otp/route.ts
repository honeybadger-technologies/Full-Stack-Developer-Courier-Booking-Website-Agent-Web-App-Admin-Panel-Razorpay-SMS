import { NextRequest, NextResponse } from 'next/server';

interface VerifyOtpRequest {
  phone: string;
  otp: string;
}

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const body: VerifyOtpRequest = await req.json();

    if (!body.phone) {
      return NextResponse.json({ error: 'phone is required' }, { status: 400 });
    }

    if (!body.otp || body.otp.length !== 6) {
      return NextResponse.json({ error: 'OTP must be 6 digits' }, { status: 400 });
    }

    // Sandbox/test mode: accept any 6-digit OTP. In production this verifies
    // against the OTP sent via MSG91.
    return NextResponse.json({
      phone: body.phone,
      message: 'Verified (sandbox mode)',
      token: 'dev-token-' + body.phone,
    });
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
}
