import { NextResponse } from 'next/server';
import { createAdminClient, getCurrentAccess } from '@/lib/supabase/server';
import { getSiteUrl } from '@/lib/supabase/env';

export const dynamic = 'force-dynamic';

const ASSIGNABLE_ROLES = ['admin', 'researcher', 'viewer'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function json(body, status = 200) {
  return NextResponse.json(body, { status });
}

/** Only Owners and Admins may manage the team. */
async function requireManager() {
  const { user, access } = await getCurrentAccess();
  if (!user) return { error: json({ error: 'Not signed in.' }, 401) };
  if (!access || !['owner', 'admin'].includes(access.role)) {
    return { error: json({ error: 'Only Owners and Admins can manage team access.' }, 403) };
  }
  return { user, access };
}

function siteOrigin(request) {
  return getSiteUrl(new URL(request.url).origin);
}

// POST /api/users — invite a team member
export async function POST(request) {
  const auth = await requireManager();
  if (auth.error) return auth.error;

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid request body.' }, 400);
  }

  const email = String(body.email || '').trim().toLowerCase();
  const fullName = String(body.full_name || '').trim() || null;
  const role = String(body.role || 'researcher');
  const sendInvite = body.sendInvite !== false;

  if (!EMAIL_RE.test(email)) return json({ error: 'Enter a valid email address.' }, 400);
  if (!ASSIGNABLE_ROLES.includes(role)) return json({ error: 'Choose a valid role.' }, 400);
  if (role === 'admin' && auth.access.role !== 'owner') {
    return json({ error: 'Only the Owner can grant the Admin role.' }, 403);
  }

  const admin = createAdminClient();

  const { data: existing } = await admin.from('users_access').select('id').eq('email', email).maybeSingle();
  if (existing) return json({ error: 'That email is already on the team.' }, 409);

  const { data: member, error: insertError } = await admin
    .from('users_access')
    .insert({ email, full_name: fullName, role, invited_by: auth.user.id })
    .select('id, user_id, email, full_name, role, created_at')
    .single();
  if (insertError) return json({ error: insertError.message }, 500);

  let warning = null;
  if (sendInvite && !member.user_id) {
    const { error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, {
      redirectTo: `${siteOrigin(request)}/auth/set-password`,
      data: fullName ? { full_name: fullName } : undefined,
    });
    if (inviteError) {
      warning = `Access was granted, but the invite email couldn’t be sent (${inviteError.message}). They can still sign up at /login with this email.`;
    }
  }

  return json({ member, warning }, 201);
}

// PATCH /api/users — change a member's role or name
export async function PATCH(request) {
  const auth = await requireManager();
  if (auth.error) return auth.error;

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid request body.' }, 400);
  }

  const admin = createAdminClient();
  const { data: target } = await admin.from('users_access').select('*').eq('id', body.id).maybeSingle();
  if (!target) return json({ error: 'Team member not found.' }, 404);
  if (target.role === 'owner') return json({ error: 'The Owner’s role can’t be changed.' }, 403);
  if (target.user_id === auth.user.id) return json({ error: 'You can’t change your own role.' }, 403);
  if (target.role === 'admin' && auth.access.role !== 'owner') {
    return json({ error: 'Only the Owner can change an Admin.' }, 403);
  }

  const update = {};
  if (body.role !== undefined) {
    if (!ASSIGNABLE_ROLES.includes(body.role)) return json({ error: 'Choose a valid role.' }, 400);
    if (body.role === 'admin' && auth.access.role !== 'owner') {
      return json({ error: 'Only the Owner can grant the Admin role.' }, 403);
    }
    update.role = body.role;
  }
  if (body.full_name !== undefined) update.full_name = String(body.full_name).trim() || null;
  if (Object.keys(update).length === 0) return json({ error: 'Nothing to update.' }, 400);

  const { data: member, error } = await admin
    .from('users_access')
    .update(update)
    .eq('id', target.id)
    .select('id, user_id, email, full_name, role, created_at')
    .single();
  if (error) return json({ error: error.message }, 500);

  return json({ member });
}

// DELETE /api/users — revoke access (optionally delete the login account too)
export async function DELETE(request) {
  const auth = await requireManager();
  if (auth.error) return auth.error;

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid request body.' }, 400);
  }

  const admin = createAdminClient();
  const { data: target } = await admin.from('users_access').select('*').eq('id', body.id).maybeSingle();
  if (!target) return json({ error: 'Team member not found.' }, 404);
  if (target.role === 'owner') return json({ error: 'The Owner can’t be removed.' }, 403);
  if (target.user_id === auth.user.id) return json({ error: 'You can’t remove yourself.' }, 403);
  if (target.role === 'admin' && auth.access.role !== 'owner') {
    return json({ error: 'Only the Owner can remove an Admin.' }, 403);
  }

  const { error } = await admin.from('users_access').delete().eq('id', target.id);
  if (error) return json({ error: error.message }, 500);

  if (body.deleteAccount && target.user_id) {
    const { error: delErr } = await admin.auth.admin.deleteUser(target.user_id);
    if (delErr) {
      return json({ ok: true, warning: `Access revoked, but the login account couldn’t be deleted: ${delErr.message}` });
    }
  }

  return json({ ok: true });
}
