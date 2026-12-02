/** Shown instead of the app when required Supabase settings are missing. */
export default function SetupNotice({ missing }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas px-4 py-12">
      <div className="card w-full max-w-lg p-8">
        <img src="/brand/eeze-logo.svg" alt="EezeLab" className="h-7 w-auto" />
        <h1 className="mt-8 text-xl font-bold">Finish connecting Supabase</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          EezeLab is deployed, but these environment variables are missing in Vercel:
        </p>
        <ul className="mt-4 space-y-2">
          {missing.map((name) => (
            <li key={name} className="rounded-md bg-danger/10 px-3 py-2 font-mono text-xs text-danger">
              {name}
            </li>
          ))}
        </ul>
        <p className="mt-6 text-sm leading-relaxed text-ink-soft">
          Add them in <strong className="text-ink">Vercel → your project → Settings → Environment Variables</strong> (values
          are in <strong className="text-ink">Supabase → Project Settings → API Keys</strong>), then redeploy from the
          Deployments tab.
        </p>
      </div>
    </main>
  );
}
