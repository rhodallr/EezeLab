import { redirect } from 'next/navigation';
import { DatabaseZap, ShieldOff } from 'lucide-react';
import Logo from '@/components/Logo';
import Navbar from '@/components/Navbar';
import { AccessProvider } from '@/components/AccessProvider';
import { getCurrentAccess } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export const metadata = { title: 'Dashboard' };

export default async function DashboardLayout({ children }) {
  const { user, access, setupRequired } = await getCurrentAccess();

  if (!user) redirect('/login?next=/dashboard');

  if (setupRequired) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-canvas px-4">
        <div className="card w-full max-w-md p-8 text-center">
          <div className="mb-6 flex justify-center">
            <Logo href={null} />
          </div>
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-pill bg-warning/10">
            <DatabaseZap className="h-6 w-6 text-warning" aria-hidden />
          </div>
          <h1 className="text-lg font-bold">Database setup needed</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            EezeLab’s tables don’t exist in Supabase yet. Open <strong className="text-ink">Supabase → SQL Editor</strong>,
            paste the contents of <code className="font-mono text-ink">supabase/schema.sql</code> from the GitHub repo and
            click <strong className="text-ink">Run</strong>. Then reload this page.
          </p>
        </div>
      </main>
    );
  }

  if (!access) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-canvas px-4">
        <div className="card w-full max-w-md p-8 text-center">
          <div className="mb-6 flex justify-center">
            <Logo href={null} />
          </div>
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-pill bg-warning/10">
            <ShieldOff className="h-6 w-6 text-warning" aria-hidden />
          </div>
          <h1 className="text-lg font-bold">You don’t have access yet</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            You’re signed in as <strong className="text-ink">{user.email}</strong>. EezeLab is open to confirmed{' '}
            <strong className="text-ink">@eeze.com</strong> email addresses. If that’s you, confirm your email using the link
            we sent, then sign in again. Anyone else needs an invite from an Owner or Admin.
          </p>
          <form action="/auth/signout" method="post" className="mt-6">
            <button type="submit" className="btn-secondary w-full">Sign out</button>
          </form>
        </div>
      </main>
    );
  }

  return (
    <AccessProvider value={{ user: { id: user.id, email: user.email }, access }}>
      <div className="min-h-screen bg-canvas">
        <Navbar />
        <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">{children}</main>
      </div>
    </AccessProvider>
  );
}
