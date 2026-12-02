import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

/**
 * Handles redirects back from Supabase Auth:
 *  • OAuth (Google) and email confirmation links using PKCE  → ?code=
 *  • Email links using token hashes (custom templates)       → ?token_hash=&type=
 */
export async function GET(request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const tokenHash = searchParams.get('token_hash');
  const type = searchParams.get('type');
  const rawNext = searchParams.get('next') || '/dashboard';
  const next = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/dashboard';

  const supabase = createClient();
  let error = null;

  if (code) {
    ({ error } = await supabase.auth.exchangeCodeForSession(code));
  } else if (tokenHash && type) {
    ({ error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type }));
    if (!error && (type === 'invite' || type === 'recovery')) {
      return NextResponse.redirect(`${origin}/auth/set-password`);
    }
  } else {
    const description = searchParams.get('error_description');
    error = { message: description || 'The sign-in link is invalid or has expired.' };
  }

  if (error) {
    return NextResponse.redirect(`${origin}/login?error=${encodeURIComponent(error.message)}`);
  }

  return NextResponse.redirect(`${origin}${next}`);
}
