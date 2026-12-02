'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, KeyRound, Loader2 } from 'lucide-react';
import Logo from '@/components/Logo';
import { createClient } from '@/lib/supabase/client';

/**
 * Landing page for invite emails and password-reset links.
 * Invite links from Supabase arrive with tokens in the URL hash (#access_token=…).
 */
export default function SetPasswordPage() {
  const router = useRouter();
  // Created on first use (in the browser), never during the build-time prerender.
  const clientRef = useRef(null);
  const getSupabase = () => (clientRef.current ??= createClient());
  const [ready, setReady] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      const accessToken = hash.get('access_token');
      const refreshToken = hash.get('refresh_token');
      const hashError = hash.get('error_description');

      if (hashError) {
        setError(hashError);
      } else if (accessToken && refreshToken) {
        const { error: err } = await getSupabase().auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
        if (err) setError(err.message);
        window.history.replaceState(null, '', window.location.pathname);
      }

      const { data } = await getSupabase().auth.getUser();
      if (cancelled) return;
      if (!data.user) {
        setError((prev) => prev || 'This link is invalid or has expired. Ask your admin to resend the invite, or reset your password from the sign-in page.');
      } else {
        setEmail(data.user.email || '');
      }
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (password.length < 8) return setError('Use at least 8 characters.');
    if (password !== confirm) return setError('Passwords don’t match.');
    setBusy(true);
    const { error: err } = await getSupabase().auth.updateUser({ password });
    setBusy(false);
    if (err) return setError(err.message);
    router.replace('/dashboard');
    router.refresh();
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-8 flex justify-center">
          <Logo href="/" />
        </div>
        <div className="card p-8">
          <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-pill bg-brand/10">
            <KeyRound className="h-5 w-5 text-brand" aria-hidden />
          </div>
          <h1 className="text-xl font-bold">Choose a password</h1>
          <p className="mt-1.5 text-sm text-muted">
            {email ? <>Setting a password for <strong className="text-ink">{email}</strong>.</> : 'Finish setting up your EezeLab account.'}
          </p>

          {!ready ? (
            <div className="flex justify-center py-10">
              <Loader2 className="h-6 w-6 animate-spin text-brand" aria-label="Loading" />
            </div>
          ) : (
            <>
              {error && (
                <div className="mt-5 flex gap-2 rounded-md bg-danger/10 px-3 py-2.5 text-sm text-danger" role="alert">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                  <span>{error}</span>
                </div>
              )}
              {email && (
                <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                  <div>
                    <label htmlFor="pw" className="label">New password</label>
                    <input id="pw" type="password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" required minLength={8} />
                  </div>
                  <div>
                    <label htmlFor="pw2" className="label">Confirm password</label>
                    <input id="pw2" type="password" className="input" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" required minLength={8} />
                  </div>
                  <button type="submit" className="btn-primary w-full py-3" disabled={busy}>
                    {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
                    Save password & continue
                  </button>
                </form>
              )}
              {!email && (
                <a href="/login" className="btn-secondary mt-6 w-full">Back to sign in</a>
              )}
            </>
          )}
        </div>
      </div>
    </main>
  );
}
