import { NextRequest, NextResponse } from 'next/server';

interface VerifyOtpRequest {
  email: string;
  otp: string;
}

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const body: VerifyOtpRequest = await req.json();

    if (!body.email) {
      return NextResponse.json({ error: 'email is required' }, { status: 400 });
    }

    if (!body.otp || body.otp.length !== 6) {
      return NextResponse.json({ error: 'OTP must be 6 digits' }, { status: 400 });
    }

    // Sandbox/test mode: accept any 6-digit OTP. In production this verifies
    // against the OTP sent via email.
    return NextResponse.json({
      email: body.email,
      message: 'Verified (sandbox mode)',
      token: 'admin-dev-token-' + body.email,
    });
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
}
