'use client';

import Link from 'next/link';
import { ArrowLeft, ShieldAlert } from 'lucide-react';
import StudyForm from '@/components/StudyForm';
import { useAccess } from '@/components/AccessProvider';
import { canCreateStudies } from '@/lib/format';

export default function NewStudyPage() {
  const { access } = useAccess();

  return (
    <div className="mx-auto max-w-4xl">
      <Link href="/dashboard" className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" aria-hidden /> All studies
      </Link>
      <h1 className="mt-3 text-2xl font-extrabold tracking-tight">New study</h1>
      <p className="mt-1 text-sm text-muted">Upload a prototype, write the participant tasks and set how long the link stays open.</p>

      <div className="mt-8 pb-28">
        {canCreateStudies(access.role) ? (
          <StudyForm mode="new" />
        ) : (
          <div className="card flex items-start gap-3 p-6">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-warning" aria-hidden />
            <div>
              <p className="font-semibold text-ink">Viewers can’t create studies</p>
              <p className="mt-1 text-sm text-muted">Ask an Owner or Admin to upgrade your role to Researcher.</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
