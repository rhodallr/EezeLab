'use client';

import { SUPABASE_PUBLIC_KEY, SUPABASE_URL } from '@/lib/supabase/env';

import { createBrowserClient } from '@supabase/ssr';

/**
 * Supabase client for Client Components.
 * Uses the public anon key — every query is protected by Row Level Security.
 */
export function createClient() {
  return createBrowserClient(
    SUPABASE_URL,
    SUPABASE_PUBLIC_KEY
  );
}
