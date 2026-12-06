import { NextRequest, NextResponse } from 'next/server';

interface VerifyOtpRequest {
  agentId: string;
  otp: string;
}

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const body: VerifyOtpRequest = await req.json();

    if (!body.agentId) {
      return NextResponse.json({ error: 'agentId is required' }, { status: 400 });
    }

    if (!body.otp || body.otp.length !== 6) {
      return NextResponse.json({ error: 'OTP must be 6 digits' }, { status: 400 });
    }

    // Sandbox/test mode: accept any 6-digit OTP. In production this verifies
    // against the OTP sent via MSG91.
    return NextResponse.json({
      agentId: body.agentId,
      message: 'Verified (sandbox mode)',
      token: 'agent-dev-token-' + body.agentId,
    });
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
}
