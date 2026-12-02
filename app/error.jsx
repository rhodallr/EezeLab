'use client';

import { useEffect } from 'react';

/** Friendly fallback for unexpected server/client errors. */
export default function Error({ error, reset }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas px-4">
      <div className="card w-full max-w-md p-10 text-center">
        <img src="/brand/eeze-logo.svg" alt="EezeLab" className="mx-auto h-8 w-auto" />
        <h1 className="mt-8 text-xl font-bold">Something went wrong</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          The page couldn’t load. Try again — if it keeps happening, check the Vercel runtime logs
          {error?.digest ? <> for error <code className="font-mono text-ink">{error.digest}</code></> : null}.
        </p>
        <button type="button" onClick={reset} className="btn-primary mt-8">Try again</button>
      </div>
    </main>
  );
}
