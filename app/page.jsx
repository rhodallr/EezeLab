import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowRight, Clock3, FileCode2, ListChecks, ShieldCheck } from 'lucide-react';
import Logo from '@/components/Logo';
import { createClient } from '@/lib/supabase/server';
import { getMissingConfig } from '@/lib/supabase/env';

export const dynamic = 'force-dynamic';

const FEATURES = [
  { icon: FileCode2, title: 'Upload any HTML prototype', body: 'Drop a standalone .html file or a zipped bundle — it runs in a secure sandbox.' },
  { icon: ListChecks, title: 'Guide participants with tasks', body: 'Step-by-step tasks and feedback questions in an unobtrusive overlay.' },
  { icon: Clock3, title: 'Time-limited share links', body: 'Expire links by date or participant count, pause any time, add a passcode.' },
  { icon: ShieldCheck, title: 'Team roles & permissions', body: 'Invite researchers and viewers, and control who can edit each study.' },
];

export default async function HomePage() {
  if (getMissingConfig().length) return null; // root layout shows the setup screen
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) redirect('/dashboard');

  return (
    <div className="relative min-h-screen overflow-hidden bg-surface">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-40 right-[-10%] h-[520px] w-[520px] rounded-full bg-brand/15 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute bottom-[-20%] left-[-10%] h-[420px] w-[420px] rounded-full bg-accent/15 blur-3xl"
      />

      <header className="relative mx-auto flex h-20 max-w-6xl items-center justify-between px-6">
        <Logo href="/" />
        <Link href="/login" className="btn-secondary btn-sm">
          Sign in
        </Link>
      </header>

      <main className="relative mx-auto max-w-6xl px-6 pb-24 pt-16 sm:pt-24">
        <div className="max-w-3xl">
          <span className="badge bg-brand/10 text-brand">Internal research platform</span>
          <h1 className="mt-6 text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-6xl">
            Turn HTML prototypes into <span className="text-brand">controlled user tests</span>.
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-relaxed text-ink-soft">
            EezeLab hosts your prototypes, guides participants through tasks and hands out shareable links that expire
            exactly when you want them to.
          </p>
          <div className="mt-10 flex flex-wrap gap-3">
            <Link href="/login" className="btn-primary px-6 py-3 text-base">
              Go to dashboard
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
        </div>

        <div className="mt-20 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map(({ icon: Icon, title, body }) => (
            <div key={title} className="card p-5">
              <div className="flex h-10 w-10 items-center justify-center rounded-md bg-brand/10">
                <Icon className="h-5 w-5 text-brand" aria-hidden />
              </div>
              <h2 className="mt-4 text-sm font-bold">{title}</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{body}</p>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
