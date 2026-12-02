import { SUPABASE_PUBLIC_KEY, SUPABASE_URL, getServiceKey, hasPublicConfig } from '@/lib/supabase/env';
import { createServerClient } from '@supabase/ssr';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';

/**
 * Supabase client for Server Components, Route Handlers and Server Actions.
 * Acts as the signed-in researcher (reads the auth cookies), so RLS applies.
 */
export function createClient() {
  const cookieStore = cookies();

  return createServerClient(
    SUPABASE_URL,
    SUPABASE_PUBLIC_KEY,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
          } catch {
            // Called from a Server Component, where cookies are read-only.
            // Safe to ignore: middleware.js refreshes the session on every request.
          }
        },
      },
    }
  );
}

/**
 * Privileged Supabase client using the service role key. SERVER ONLY.
 * Bypasses RLS — use exclusively in route handlers after doing your own checks
 * (participant access gates, team management, serving prototype files).
 */
export function createAdminClient() {
  const serviceKey = getServiceKey();
  if (!serviceKey) {
    throw new Error('SUPABASE_SECRET_KEY (or SUPABASE_SERVICE_ROLE_KEY) is not set. Add it to your Vercel environment variables.');
  }
  return createSupabaseClient(SUPABASE_URL, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

/**
 * Returns { user, access } for the signed-in researcher, or nulls.
 */
export async function getCurrentAccess() {
  if (!hasPublicConfig()) return { supabase: null, user: null, access: null };
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { supabase, user: null, access: null };

  const fetchAccess = () =>
    supabase.from('users_access').select('id, user_id, email, full_name, role').eq('user_id', user.id).maybeSingle();

  let { data: access, error } = await fetchAccess();

  // Database tables missing → schema.sql hasn't been run in Supabase yet.
  if (error && (error.code === '42P01' || error.code === 'PGRST205' || /does not exist|schema cache/i.test(error.message))) {
    return { supabase, user, access: null, setupRequired: true };
  }

  // No access row yet: confirmed company-domain users are granted access automatically.
  if (!access && !error) {
    const { data: role } = await supabase.rpc('claim_my_access');
    if (role) ({ data: access } = await fetchAccess());
  }

  return { supabase, user, access: access || null, setupRequired: false };
}
