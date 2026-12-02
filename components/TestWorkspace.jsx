'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, CheckCircle2, ListChecks, Loader2, MessageCircle, MousePointerClick } from 'lucide-react';
import TaskOverlay from '@/components/TaskOverlay';
import UnavailableScreen from '@/components/UnavailableScreen';
import { SANDBOX_DIRECTIVES } from '@/lib/sandbox';

/**
 * Participant testing workspace: intro → sandboxed prototype + task overlay → thank-you.
 *
 * @param {string} shareId
 * @param {string} title
 * @param {object[]} tasks
 * @param {boolean} preview       researcher preview (no session, nothing recorded)
 * @param {string} [previewToken] render token issued server-side for preview
 */
export default function TestWorkspace({ shareId, title, tasks, preview = false, previewToken = null }) {
  const router = useRouter();
  const [phase, setPhase] = useState('intro'); // intro | starting | testing | done | unavailable
  const [reason, setReason] = useState(null);
  const [startError, setStartError] = useState('');
  const [token, setToken] = useState(previewToken);
  const [results, setResults] = useState({});
  const [notes, setNotes] = useState('');
  const [frameLoaded, setFrameLoaded] = useState(false);
  const [saveState, setSaveState] = useState('idle');
  const [submitting, setSubmitting] = useState(false);

  const dirty = useRef(false);
  const saveTimer = useRef(null);
  const latest = useRef({ results, notes });
  latest.current = { results, notes };

  const toPayload = useCallback(
    (r) =>
      tasks.map((t) => ({
        task_id: t.id,
        completed: Boolean(r[t.id]?.completed),
        completed_at: r[t.id]?.completed_at || null,
        feedback: r[t.id]?.feedback || null,
        note: r[t.id]?.note || null,
      })),
    [tasks]
  );

  const persist = useCallback(
    async (extra = {}) => {
      if (preview) return true;
      setSaveState('saving');
      try {
        const res = await fetch(`/api/test/${shareId}/session`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ task_results: toPayload(latest.current.results), notes: latest.current.notes, ...extra }),
          keepalive: true,
        });
        if (!res.ok) throw new Error('save failed');
        dirty.current = false;
        setSaveState('saved');
        return true;
      } catch {
        setSaveState('error');
        clearTimeout(saveTimer.current);
        saveTimer.current = setTimeout(() => persist(), 4000);
        return false;
      }
    },
    [preview, shareId, toPayload]
  );

  // Debounced autosave whenever answers change.
  useEffect(() => {
    if (phase !== 'testing' || !dirty.current) return undefined;
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => persist(), 800);
    return () => clearTimeout(saveTimer.current);
  }, [results, notes, phase, persist]);

  // Flush pending changes if the participant closes the tab.
  useEffect(() => {
    const onHide = () => {
      if (dirty.current && !preview) persist();
    };
    window.addEventListener('pagehide', onHide);
    return () => window.removeEventListener('pagehide', onHide);
  }, [persist, preview]);

  async function start() {
    if (preview) {
      setPhase('testing');
      return;
    }
    setPhase('starting');
    setStartError('');
    try {
      const res = await fetch(`/api/test/${shareId}/session`, { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (data.reason === 'passcode') {
        router.refresh();
        return;
      }
      if (!res.ok || !data.ok) {
        if (data.reason && data.reason !== 'error') {
          setReason(data.reason);
          setPhase('unavailable');
          return;
        }
        throw new Error('start failed');
      }
      setToken(data.token);
      const restored = {};
      (data.session?.task_results || []).forEach((r) => {
        restored[r.task_id] = r;
      });
      setResults(restored);
      setNotes(data.session?.notes || '');
      setPhase(data.session?.completed_at ? 'done' : 'testing');
    } catch {
      setStartError('We couldn’t start the study. Check your connection and try again.');
      setPhase('intro');
    }
  }

  const handleResultChange = (taskId, patch) => {
    dirty.current = true;
    setResults((r) => ({ ...r, [taskId]: { ...r[taskId], ...patch } }));
  };

  const handleNotesChange = (value) => {
    dirty.current = true;
    setNotes(value);
  };

  async function handleSubmit() {
    setSubmitting(true);
    clearTimeout(saveTimer.current);
    const ok = await persist({ completed: true });
    setSubmitting(false);
    if (ok) setPhase('done');
  }

  if (phase === 'unavailable') return <UnavailableScreen reason={reason} />;

  // ── Intro ─────────────────────────────────────────────────
  if (phase === 'intro' || phase === 'starting') {
    return (
      <main className="flex min-h-screen items-center justify-center bg-canvas px-4 py-10">
        <div className="card w-full max-w-lg p-8 sm:p-10">
          <img src="/brand/eeze-logo.svg" alt="EezeLab" className="h-7 w-auto" />
          {preview && <span className="badge mt-6 bg-warning/10 text-warning">Researcher preview — nothing is recorded</span>}
          <h1 className="mt-6 text-2xl font-extrabold tracking-tight">{title}</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Thanks for taking part! You’re about to try an early prototype. We’re testing the design, not you — there are no wrong answers.
          </p>
          <ul className="mt-6 space-y-3 text-sm text-ink-soft">
            <li className="flex gap-3">
              <ListChecks className="mt-0.5 h-5 w-5 shrink-0 text-brand" aria-hidden />
              <span>{tasks.length > 0 ? `${tasks.length} short ${tasks.length === 1 ? 'task' : 'tasks'} will appear in a task bar, one at a time.` : 'Explore the prototype freely, then share your thoughts.'}</span>
            </li>
            <li className="flex gap-3">
              <MousePointerClick className="mt-0.5 h-5 w-5 shrink-0 text-brand" aria-hidden />
              <span>Some parts may not work yet. If you get stuck, mark the task complete and move on.</span>
            </li>
            <li className="flex gap-3">
              <MessageCircle className="mt-0.5 h-5 w-5 shrink-0 text-brand" aria-hidden />
              <span>You can collapse or move the task bar at any time, and add notes as you go.</span>
            </li>
          </ul>
          {startError && <p className="mt-6 text-sm text-danger" role="alert">{startError}</p>}
          <button type="button" onClick={start} disabled={phase === 'starting'} className="btn-primary mt-8 w-full py-3 text-base">
            {phase === 'starting' ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <ArrowRight className="h-4 w-4" aria-hidden />}
            {preview ? 'Start preview' : 'Start the study'}
          </button>
        </div>
      </main>
    );
  }

  // ── Done ──────────────────────────────────────────────────
  if (phase === 'done') {
    return (
      <main className="flex min-h-screen items-center justify-center bg-canvas px-4">
        <div className="card animate-rise w-full max-w-md p-10 text-center">
          <img src="/brand/eeze-logo.svg" alt="EezeLab" className="mx-auto h-7 w-auto" />
          <div className="mx-auto mt-8 flex h-14 w-14 items-center justify-center rounded-pill bg-success/10">
            <CheckCircle2 className="h-7 w-7 text-success" aria-hidden />
          </div>
          <h1 className="mt-5 text-xl font-bold">{preview ? 'Preview finished' : 'Thank you!'}</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            {preview
              ? 'This is the screen participants see when they submit. Nothing was recorded.'
              : 'Your responses have been submitted. Your feedback helps the team build a better product. You can close this tab now.'}
          </p>
          {preview && (
            <button type="button" className="btn-secondary mt-6" onClick={() => setPhase('testing')}>
              Back to prototype
            </button>
          )}
        </div>
      </main>
    );
  }

  // ── Testing ───────────────────────────────────────────────
  const src = `/api/render/${shareId}?t=${encodeURIComponent(token)}`;
  return (
    <div className="fixed inset-0 bg-white">
      {!frameLoaded && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-canvas">
          <Loader2 className="h-6 w-6 animate-spin text-brand" aria-label="Loading prototype" />
        </div>
      )}
      <iframe
        src={src}
        title={`Prototype: ${title}`}
        className="h-full w-full border-0"
        sandbox={SANDBOX_DIRECTIVES}
        allow="fullscreen; clipboard-write; autoplay"
        referrerPolicy="no-referrer"
        onLoad={() => setFrameLoaded(true)}
      />
      <TaskOverlay
        tasks={tasks}
        results={results}
        onResultChange={handleResultChange}
        notes={notes}
        onNotesChange={handleNotesChange}
        onSubmit={handleSubmit}
        submitting={submitting}
        saveState={saveState}
        preview={preview}
        studyTitle={title}
      />
    </div>
  );
}
