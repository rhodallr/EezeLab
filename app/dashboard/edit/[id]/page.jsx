'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  Circle,
  Copy,
  ExternalLink,
  Inbox,
  Link2,
  Lock,
  PartyPopper,
  RefreshCw,
} from 'lucide-react';
import StudyForm from '@/components/StudyForm';
import StatusBadge from '@/components/StatusBadge';
import { useAccess } from '@/components/AccessProvider';
import { ConfirmDialog, Spinner, Toast } from '@/components/ui';
import { createClient } from '@/lib/supabase/client';
import { getDisplayStatus } from '@/lib/availability';
import { canEditStudy, formatDateTime, shareUrl } from '@/lib/format';

function ResponseRow({ session, tasks }) {
  const [open, setOpen] = useState(false);
  const results = Array.isArray(session.task_results) ? session.task_results : [];
  const byTask = Object.fromEntries(results.map((r) => [r.task_id, r]));
  const done = tasks.filter((t) => byTask[t.id]?.completed).length;

  return (
    <li className="border-b border-line last:border-0">
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-4 px-5 py-3.5 text-left hover:bg-canvas/60" aria-expanded={open}>
        <span className={`badge ${session.completed_at ? 'bg-success/10 text-success' : 'bg-warning/10 text-warning'}`}>
          {session.completed_at ? 'Completed' : 'In progress'}
        </span>
        <span className="flex-1 text-sm text-ink">{formatDateTime(session.started_at)}</span>
        <span className="text-sm tabular-nums text-muted">
          {done}/{tasks.length} tasks
        </span>
        <ChevronDown className={`h-4 w-4 text-muted transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {open && (
        <div className="space-y-3 bg-canvas/50 px-5 pb-5 pt-2">
          {tasks.map((t, i) => {
            const r = byTask[t.id] || {};
            return (
              <div key={t.id} className="rounded-md border border-line bg-surface p-3">
                <p className="flex items-start gap-2 text-sm font-semibold text-ink">
                  {r.completed ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-label="Completed" /> : <Circle className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-label="Not completed" />}
                  Task {i + 1}: {t.title}
                </p>
                {t.feedback_question && (
                  <p className="mt-2 text-sm">
                    <span className="text-muted">{t.feedback_question}</span>
                    <br />
                    <span className="text-ink">{r.feedback || <em className="text-muted">No answer</em>}</span>
                  </p>
                )}
                {r.note && <p className="mt-2 text-sm text-ink-soft">📝 {r.note}</p>}
              </div>
            );
          })}
          {session.notes && (
            <div className="rounded-md border border-line bg-surface p-3 text-sm">
              <p className="font-semibold text-ink">Final comments</p>
              <p className="mt-1 whitespace-pre-wrap text-ink-soft">{session.notes}</p>
            </div>
          )}
          {session.user_agent && <p className="truncate text-xs text-muted">Device: {session.user_agent}</p>}
        </div>
      )}
    </li>
  );
}

export default function EditStudyPage() {
  const { id } = useParams();
  const router = useRouter();
  const { user, access } = useAccess();
  const [supabase] = useState(() => createClient());

  const [study, setStudy] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [team, setTeam] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [toast, setToast] = useState(null);
  const [justCreated, setJustCreated] = useState(false);
  const [confirmRegen, setConfirmRegen] = useState(false);
  const [regenerating, setRegenerating] = useState(false);

  const closeToast = useCallback(() => setToast(null), []);

  const load = useCallback(async () => {
    const [studyRes, tasksRes, teamRes, sessionsRes] = await Promise.all([
      supabase.from('studies').select('*').eq('id', id).maybeSingle(),
      supabase.from('study_tasks').select('*').eq('study_id', id).order('position'),
      supabase.from('users_access').select('user_id, email, full_name, role').not('user_id', 'is', null).neq('role', 'viewer').order('email'),
      supabase.from('participant_sessions').select('*').eq('study_id', id).order('started_at', { ascending: false }).limit(200),
    ]);
    if (!studyRes.data) {
      setNotFound(true);
    } else {
      setStudy(studyRes.data);
      setTasks(tasksRes.data || []);
      setTeam(teamRes.data || []);
      setSessions(sessionsRes.data || []);
    }
    setLoading(false);
  }, [supabase, id]);

  useEffect(() => {
    load();
    const params = new URLSearchParams(window.location.search);
    if (params.get('created')) {
      setJustCreated(true);
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, [load]);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(shareUrl(study.share_id));
      setToast({ type: 'success', message: 'Participant link copied to clipboard' });
    } catch {
      setToast({ type: 'error', message: 'Couldn’t copy — select the link and copy it manually.' });
    }
  }

  async function regenerate() {
    setRegenerating(true);
    const { data, error } = await supabase.rpc('regenerate_share_id', { p_study_id: study.id });
    setRegenerating(false);
    setConfirmRegen(false);
    if (error) return setToast({ type: 'error', message: error.message });
    setStudy((s) => ({ ...s, share_id: data }));
    setToast({ type: 'success', message: 'New link generated — the old link no longer works.' });
  }

  async function handleSaved(message) {
    await load();
    setFormKey((k) => k + 1);
    setToast({ type: 'success', message });
    router.refresh();
  }

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <Spinner className="h-6 w-6" />
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <h1 className="text-xl font-bold">Study not found</h1>
        <p className="mt-2 text-sm text-muted">It may have been deleted, or you don’t have access.</p>
        <Link href="/dashboard" className="btn-primary mt-6">Back to studies</Link>
      </div>
    );
  }

  const editable = canEditStudy(access.role, user.id, study);
  const display = getDisplayStatus(study);
  const url = shareUrl(study.share_id);
  const completedCount = sessions.filter((s) => s.completed_at).length;

  return (
    <div className="mx-auto max-w-4xl">
      <Link href="/dashboard" className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" aria-hidden /> All studies
      </Link>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-extrabold tracking-tight">{study.title}</h1>
        <StatusBadge status={display} detail={display === 'hidden' ? (study.status === 'draft' ? 'Draft' : 'Archived') : undefined} />
      </div>
      <p className="mt-1 text-sm text-muted">
        {editable ? 'Edit tasks, replace the prototype or change visibility and expiry.' : 'You have read-only access to this study.'}
      </p>

      {justCreated && (
        <div className="animate-rise mt-6 flex items-start gap-3 rounded-lg border border-success/30 bg-success/10 p-4">
          <PartyPopper className="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden />
          <div className="text-sm">
            <p className="font-semibold text-ink">Study created</p>
            <p className="mt-0.5 text-ink-soft">
              {study.status === 'active'
                ? 'Your participant link is live. Copy it below and share it with participants.'
                : 'It’s saved as a draft. Set the status to Active when you’re ready to share the link.'}
            </p>
          </div>
        </div>
      )}

      {/* Share link */}
      <section className="card mt-6 p-5">
        <div className="flex items-center gap-2">
          <Link2 className="h-4 w-4 text-brand" aria-hidden />
          <h2 className="text-sm font-bold">Participant link</h2>
          {study.has_passcode && (
            <span className="badge bg-ink/[0.06] text-muted">
              <Lock className="h-3 w-3" aria-hidden /> Passcode
            </span>
          )}
        </div>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input readOnly value={url} className="input flex-1 font-mono text-xs" onFocus={(e) => e.target.select()} aria-label="Participant link" />
          <div className="flex gap-2">
            <button type="button" className="btn-primary" onClick={copyLink}>
              <Copy className="h-4 w-4" aria-hidden /> Copy
            </button>
            <a href={`/test/${study.share_id}?preview=1`} target="_blank" rel="noopener noreferrer" className="btn-secondary">
              <ExternalLink className="h-4 w-4" aria-hidden /> Preview
            </a>
            {editable && (
              <button type="button" className="btn-secondary" onClick={() => setConfirmRegen(true)} title="Generate a new link">
                <RefreshCw className="h-4 w-4" aria-hidden />
                <span className="sr-only">Regenerate link</span>
              </button>
            )}
          </div>
        </div>
        <p className="hint">Preview opens the study as a participant would see it, without counting a view or recording responses.</p>
      </section>

      <div className="mt-6">
        <StudyForm key={formKey} mode="edit" study={study} tasks={tasks} team={team} readOnly={!editable} onSaved={handleSaved} />
      </div>

      {/* Responses */}
      <section className="card mb-28 mt-6 overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div className="flex items-center gap-2">
            <Inbox className="h-4 w-4 text-brand" aria-hidden />
            <h2 className="text-sm font-bold">Participant responses</h2>
          </div>
          <span className="text-xs text-muted">
            {sessions.length} sessions · {completedCount} completed
          </span>
        </div>
        {sessions.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-muted">No participants yet. Responses appear here as people complete tasks.</p>
        ) : (
          <ul>
            {sessions.map((s) => (
              <ResponseRow key={s.id} session={s} tasks={tasks} />
            ))}
          </ul>
        )}
      </section>

      <ConfirmDialog
        open={confirmRegen}
        title="Generate a new link?"
        body="The current participant link will stop working immediately. Anyone who has it will see “Study not found”."
        confirmLabel="Generate new link"
        busy={regenerating}
        onCancel={() => setConfirmRegen(false)}
        onConfirm={regenerate}
      />
      <Toast toast={toast} onClose={closeToast} />
    </div>
  );
}
