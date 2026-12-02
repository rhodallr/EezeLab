import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createAdminClient } from '@/lib/supabase/server';
import { getStudyAvailability } from '@/lib/availability';
import {
  SESSION_TTL,
  cookieOptions,
  createRenderToken,
  hasValidPasscodeCookie,
  readSessionCookie,
  sessionCookieName,
  signPayload,
} from '@/lib/signing';

export const dynamic = 'force-dynamic';

const STUDY_COLUMNS = 'id, share_id, status, expiry_type, expires_at, max_views, view_count, has_passcode, storage_prefix, entry_file';

function fail(reason, status = 410) {
  return NextResponse.json({ ok: false, reason }, { status });
}

/**
 * POST /api/test/:shareId/session
 * Starts (or resumes) a participant session and returns a render token for the iframe.
 * A view is only counted when a NEW session starts.
 */
export async function POST(request, { params }) {
  const { shareId } = params;
  const cookieStore = cookies();
  const admin = createAdminClient();

  const { data: study } = await admin.from('studies').select(STUDY_COLUMNS).eq('share_id', shareId).maybeSingle();

  // Resume an existing session (no new view counted, view limit ignored).
  const existingId = readSessionCookie(cookieStore, shareId);
  if (study && existingId) {
    const { available, reason } = getStudyAvailability(study, { ignoreViewLimit: true });
    if (!available) return fail(reason);
    if (study.has_passcode && !hasValidPasscodeCookie(cookieStore, shareId)) return fail('passcode', 401);

    const { data: session } = await admin
      .from('participant_sessions')
      .select('id, task_results, notes, completed_at')
      .eq('id', existingId)
      .eq('study_id', study.id)
      .maybeSingle();

    if (session) {
      return NextResponse.json({
        ok: true,
        resumed: true,
        token: createRenderToken(shareId, 's'),
        session,
      });
    }
  }

  if (!study) return fail('not_found', 404);
  if (study.has_passcode && !hasValidPasscodeCookie(cookieStore, shareId)) return fail('passcode', 401);

  const userAgent = request.headers.get('user-agent') || '';
  const { data: result, error } = await admin.rpc('start_participant_session', {
    p_share_id: shareId,
    p_user_agent: userAgent,
  });
  if (error) return NextResponse.json({ ok: false, reason: 'error', error: error.message }, { status: 500 });
  if (!result?.ok) return fail(result?.reason || 'inactive');

  const res = NextResponse.json({
    ok: true,
    resumed: false,
    token: createRenderToken(shareId, 's'),
    session: { id: result.session_id, task_results: [], notes: null, completed_at: null },
  });
  res.cookies.set(
    sessionCookieName(shareId),
    signPayload({ t: 'sess', s: shareId, sid: result.session_id }, SESSION_TTL),
    cookieOptions(SESSION_TTL)
  );
  return res;
}

/**
 * PATCH /api/test/:shareId/session  { task_results, notes, completed }
 * Saves participant progress for the session in the cookie.
 */
export async function PATCH(request, { params }) {
  const { shareId } = params;
  const cookieStore = cookies();
  const sessionId = readSessionCookie(cookieStore, shareId);
  if (!sessionId) return fail('no_session', 401);

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, reason: 'bad_request' }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: study } = await admin.from('studies').select('id').eq('share_id', shareId).maybeSingle();
  if (!study) return fail('not_found', 404);

  const { data: tasks } = await admin.from('study_tasks').select('id').eq('study_id', study.id);
  const validIds = new Set((tasks || []).map((t) => t.id));

  const clip = (v, n) => (typeof v === 'string' ? v.slice(0, n) : null);
  const update = { last_active_at: new Date().toISOString() };

  if (Array.isArray(body.task_results)) {
    update.task_results = body.task_results
      .filter((r) => r && validIds.has(r.task_id))
      .slice(0, 200)
      .map((r) => ({
        task_id: r.task_id,
        completed: Boolean(r.completed),
        completed_at: r.completed ? clip(r.completed_at, 40) || new Date().toISOString() : null,
        feedback: clip(r.feedback, 5000),
        note: clip(r.note, 5000),
      }));
  }
  if (body.notes !== undefined) update.notes = clip(body.notes, 10000);
  if (body.completed === true) update.completed_at = new Date().toISOString();

  const { error } = await admin
    .from('participant_sessions')
    .update(update)
    .eq('id', sessionId)
    .eq('study_id', study.id);

  if (error) return NextResponse.json({ ok: false, reason: 'error' }, { status: 500 });
  return NextResponse.json({ ok: true });
}
