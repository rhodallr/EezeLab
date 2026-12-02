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
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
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
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) {
    throw new Error('SUPABASE_SERVICE_ROLE_KEY is not set. Add it to your environment variables.');
  }
  return createSupabaseClient(process.env.NEXT_PUBLIC_SUPABASE_URL, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

/**
 * Returns { user, access } for the signed-in researcher, or nulls.
 */
export async function getCurrentAccess() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { supabase, user: null, access: null };

  const { data: access } = await supabase
    .from('users_access')
    .select('id, user_id, email, full_name, role')
    .eq('user_id', user.id)
    .maybeSingle();

  return { supabase, user, access: access || null };
}
