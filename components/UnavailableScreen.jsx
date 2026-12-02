import { CalendarX2, Link2Off, Users } from 'lucide-react';
import { UNAVAILABLE_COPY } from '@/lib/availability';

const ICONS = { expired: CalendarX2, view_limit: Users };

/** Branded "Study Expired or Unavailable" screen for participants. */
export default function UnavailableScreen({ reason = 'inactive' }) {
  const copy = UNAVAILABLE_COPY[reason] || UNAVAILABLE_COPY.inactive;
  const Icon = ICONS[reason] || Link2Off;

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-canvas px-4">
      <div aria-hidden className="pointer-events-none absolute -top-32 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full bg-brand/10 blur-3xl" />
      <div className="card relative w-full max-w-md p-10 text-center">
        <img src="/brand/eeze-logo.svg" alt="EezeLab" className="mx-auto h-8 w-auto" />
        <div className="mx-auto mt-8 flex h-14 w-14 items-center justify-center rounded-pill bg-brand/10">
          <Icon className="h-7 w-7 text-brand" aria-hidden />
        </div>
        <h1 className="mt-5 text-xl font-bold">{copy.title}</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">{copy.body}</p>
        <p className="mt-8 text-xs text-muted">If you think this is a mistake, contact the researcher who shared the link.</p>
      </div>
    </main>
  );
}
