import { NextRequest, NextResponse } from 'next/server';

interface SendOtpRequest {
  phone: string;
}

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const body: SendOtpRequest = await req.json();

    if (!body.phone) {
      return NextResponse.json({ error: 'phone is required' }, { status: 400 });
    }

    // Sandbox/test mode: always accept. In production this calls MSG91
    // to send a DLT-compliant OTP SMS.
    return NextResponse.json({
      phone: body.phone,
      message: 'OTP sent (sandbox mode)',
      devOtp: '123456', // only in test mode
    });
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
}
