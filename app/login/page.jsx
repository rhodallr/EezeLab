'use client';

import { Suspense, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertCircle, CheckCircle2, Loader2, Lock, Mail, User } from 'lucide-react';
import Logo from '@/components/Logo';
import { createClient } from '@/lib/supabase/client';

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
      <path fill="#4285F4" d="M23.5 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.57-5.17 3.57-8.65z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.94-2.9l-3.88-3c-1.08.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.28v3.1A12 12 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.29 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.28a12 12 0 0 0 0 10.8l4.01-3.1z" />
      <path fill="#EA4335" d="M12 4.75c1.76 0 3.34.6 4.58 1.8l3.44-3.44A11.5 11.5 0 0 0 12 0 12 12 0 0 0 1.28 6.6l4.01 3.1C6.23 6.86 8.88 4.75 12 4.75z" />
    </svg>
  );
}

const MODES = {
  signin: { title: 'Sign in to EezeLab', cta: 'Sign in' },
  signup: { title: 'Create your researcher account', cta: 'Create account' },
  reset: { title: 'Reset your password', cta: 'Send reset link' },
};

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  // Created on first use (in the browser), never during the build-time prerender.
  const clientRef = useRef(null);
  const getSupabase = () => (clientRef.current ??= createClient());

  const next = (() => {
    const n = params.get('next');
    return n && n.startsWith('/') && !n.startsWith('//') ? n : '/dashboard';
  })();

  const [mode, setMode] = useState('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(params.get('error') || '');
  const [message, setMessage] = useState('');

  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  const switchMode = (m) => {
    setMode(m);
    setError('');
    setMessage('');
  };

  async function handleSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');

    try {
      if (mode === 'signin') {
        const { error: err } = await getSupabase().auth.signInWithPassword({ email, password });
        if (err) throw err;
        router.replace(next);
        router.refresh();
        return;
      }

      if (mode === 'signup') {
        const { data, error: err } = await getSupabase().auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}`,
            data: { full_name: fullName.trim() || undefined },
          },
        });
        if (err) throw err;
        if (data.session) {
          router.replace(next);
          router.refresh();
          return;
        }
        setMessage('Check your inbox to confirm your email address, then sign in.');
        switchModeKeepMessage('signin');
        return;
      }

      if (mode === 'reset') {
        const { error: err } = await getSupabase().auth.resetPasswordForEmail(email, {
          redirectTo: `${origin}/auth/callback?next=/auth/set-password`,
        });
        if (err) throw err;
        setMessage('If an account exists for that email, a reset link is on its way.');
      }
    } catch (err) {
      setError(err.message || 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  function switchModeKeepMessage(m) {
    setMode(m);
    setError('');
  }

  async function handleGoogle() {
    setBusy(true);
    setError('');
    const { error: err } = await getSupabase().auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}` },
    });
    if (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <div className="w-full max-w-md">
      <div className="mb-8 flex justify-center">
        <Logo href="/" />
      </div>

      <div className="card p-8">
        <h1 className="text-xl font-bold">{MODES[mode].title}</h1>
        <p className="mt-1.5 text-sm text-muted">
          {mode === 'signup'
            ? 'You can create an account if a team admin has invited your email address.'
            : mode === 'reset'
              ? 'We’ll email you a secure link to choose a new password.'
              : 'Research workspace for the Eeze product team.'}
        </p>

        {error && (
          <div className="mt-5 flex gap-2 rounded-md bg-danger/10 px-3 py-2.5 text-sm text-danger" role="alert">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <span>{error}</span>
          </div>
        )}
        {message && (
          <div className="mt-5 flex gap-2 rounded-md bg-success/10 px-3 py-2.5 text-sm text-success" role="status">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <span>{message}</span>
          </div>
        )}

        {mode !== 'reset' && (
          <>
            <button type="button" onClick={handleGoogle} disabled={busy} className="btn-secondary mt-6 w-full">
              <GoogleIcon />
              Continue with Google
            </button>
            <div className="my-6 flex items-center gap-3 text-xs font-medium uppercase tracking-wider text-muted">
              <span className="h-px flex-1 bg-line" />
              or
              <span className="h-px flex-1 bg-line" />
            </div>
          </>
        )}

        <form onSubmit={handleSubmit} className={`space-y-4 ${mode === 'reset' ? 'mt-6' : ''}`}>
          {mode === 'signup' && (
            <div>
              <label htmlFor="fullName" className="label">Full name</label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
                <input id="fullName" className="input pl-9" value={fullName} onChange={(e) => setFullName(e.target.value)} autoComplete="name" placeholder="Alex Morgan" />
              </div>
            </div>
          )}
          <div>
            <label htmlFor="email" className="label">Work email</label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
              <input id="email" type="email" required className="input pl-9" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="you@eeze.com" />
            </div>
          </div>
          {mode !== 'reset' && (
            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="password" className="label">Password</label>
                {mode === 'signin' && (
                  <button type="button" onClick={() => switchMode('reset')} className="mb-1.5 text-xs font-semibold text-brand hover:underline">
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
                <input
                  id="password"
                  type="password"
                  required
                  minLength={mode === 'signup' ? 8 : undefined}
                  className="input pl-9"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  placeholder={mode === 'signup' ? 'At least 8 characters' : '••••••••'}
                />
              </div>
            </div>
          )}

          <button type="submit" disabled={busy} className="btn-primary w-full py-3">
            {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
            {MODES[mode].cta}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-muted">
          {mode === 'signin' ? (
            <>
              New to EezeLab?{' '}
              <button type="button" onClick={() => switchMode('signup')} className="font-semibold text-brand hover:underline">
                Create an account
              </button>
            </>
          ) : (
            <>
              Already have an account?{' '}
              <button type="button" onClick={() => switchMode('signin')} className="font-semibold text-brand hover:underline">
                Sign in
              </button>
            </>
          )}
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas px-4 py-12">
      <Suspense fallback={<Loader2 className="h-6 w-6 animate-spin text-brand" aria-label="Loading" />}>
        <LoginForm />
      </Suspense>
    </main>
  );
}
