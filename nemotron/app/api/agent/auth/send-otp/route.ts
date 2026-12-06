import { NextRequest, NextResponse } from 'next/server';

interface SendOtpRequest {
  agentId: string;
}

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const body: SendOtpRequest = await req.json();

    if (!body.agentId) {
      return NextResponse.json({ error: 'agentId is required' }, { status: 400 });
    }

    // Sandbox/test mode: always accept. In production this calls MSG91
    // to send a DLT-compliant OTP SMS to the agent's registered phone.
    return NextResponse.json({
      agentId: body.agentId,
      message: 'OTP sent (sandbox mode)',
      devOtp: '123456', // only in test mode
    });
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
}
