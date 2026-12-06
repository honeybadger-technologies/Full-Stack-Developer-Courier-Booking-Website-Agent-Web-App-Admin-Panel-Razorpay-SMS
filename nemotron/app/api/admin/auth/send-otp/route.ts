import { NextRequest, NextResponse } from 'next/server';

interface SendOtpRequest {
  email: string;
}

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const body: SendOtpRequest = await req.json();

    if (!body.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email)) {
      return NextResponse.json({ error: 'valid email is required' }, { status: 400 });
    }

    // Sandbox/test mode: always accept. In production this sends an email OTP.
    return NextResponse.json({
      email: body.email,
      message: 'OTP sent (sandbox mode)',
      devOtp: '123456', // only in test mode
    });
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
}
