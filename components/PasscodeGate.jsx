'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, ArrowRight, Loader2, Lock } from 'lucide-react';

export default function PasscodeGate({ shareId, title }) {
  const router = useRouter();
  const [passcode, setPasscode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`/api/test/${shareId}/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Couldn’t verify the passcode.');
      router.refresh();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas px-4">
      <div className="card w-full max-w-sm p-8">
        <img src="/brand/eeze-logo.svg" alt="EezeLab" className="h-7 w-auto" />
        <div className="mt-8 flex h-11 w-11 items-center justify-center rounded-pill bg-brand/10">
          <Lock className="h-5 w-5 text-brand" aria-hidden />
        </div>
        <h1 className="mt-4 text-lg font-bold">{title}</h1>
        <p className="mt-1 text-sm text-muted">This study is protected. Enter the passcode the researcher gave you.</p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-3">
          <label htmlFor="passcode" className="sr-only">Passcode</label>
          <input
            id="passcode"
            type="password"
            className="input font-mono"
            value={passcode}
            onChange={(e) => setPasscode(e.target.value)}
            placeholder="Passcode"
            autoComplete="off"
            autoFocus
            required
          />
          {error && (
            <p className="flex items-center gap-1.5 text-sm text-danger" role="alert">
              <AlertCircle className="h-4 w-4" aria-hidden /> {error}
            </p>
          )}
          <button type="submit" className="btn-primary w-full" disabled={busy || !passcode}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <ArrowRight className="h-4 w-4" aria-hidden />}
            Continue
          </button>
        </form>
      </div>
    </main>
  );
}
