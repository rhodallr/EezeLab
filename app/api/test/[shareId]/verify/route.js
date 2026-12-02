import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/server';
import { PASSCODE_TTL, cookieOptions, passcodeCookieName, signPayload } from '@/lib/signing';

export const dynamic = 'force-dynamic';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// POST /api/test/:shareId/verify  { passcode }
export async function POST(request, { params }) {
  const { shareId } = params;

  let passcode = '';
  try {
    ({ passcode = '' } = await request.json());
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }

  if (!passcode || String(passcode).length > 200) {
    return NextResponse.json({ error: 'Enter the passcode.' }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: ok, error } = await admin.rpc('verify_study_passcode', {
    p_share_id: shareId,
    p_passcode: String(passcode),
  });

  if (error) {
    return NextResponse.json({ error: 'Couldn’t verify the passcode. Please try again.' }, { status: 500 });
  }

  if (!ok) {
    await sleep(600); // slows down guessing
    return NextResponse.json({ error: 'That passcode isn’t right.' }, { status: 401 });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(
    passcodeCookieName(shareId),
    signPayload({ t: 'pass', s: shareId }, PASSCODE_TTL),
    cookieOptions(PASSCODE_TTL)
  );
  return res;
}
