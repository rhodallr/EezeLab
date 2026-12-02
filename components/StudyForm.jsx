'use client';

import { useCallback, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CalendarClock,
  CheckCircle2,
  FileArchive,
  FileCode2,
  Infinity as InfinityIcon,
  KeyRound,
  ListChecks,
  Loader2,
  MessageSquareText,
  Plus,
  Settings2,
  Trash2,
  UploadCloud,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import { useAccess } from '@/components/AccessProvider';
import { createClient } from '@/lib/supabase/client';
import { preparePrototype, removeFolder, uploadPrototype } from '@/lib/prototype-upload';
import { formatBytes, toDateTimeLocal } from '@/lib/format';

let keySeed = 0;
const newKey = () => `t${Date.now().toString(36)}${(keySeed += 1)}`;
const blankTask = () => ({ key: newKey(), id: null, title: '', instructions: '', feedback_question: '' });

function Section({ icon: Icon, title, description, children, aside }) {
  return (
    <section className="card p-6">
      <div className="mb-5 flex items-start justify-between gap-4">
        <div className="flex gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-brand/10">
            <Icon className="h-[18px] w-[18px] text-brand" aria-hidden />
          </div>
          <div>
            <h2 className="text-base font-bold">{title}</h2>
            {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
          </div>
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

function Dropzone({ plan, preparing, error, existing, onFile, onClear, disabled }) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);

  const handleFiles = (files) => {
    const file = files?.[0];
    if (file) onFile(file);
  };

  if (plan) {
    const isZip = plan.fileName.toLowerCase().endsWith('.zip');
    const Icon = isZip ? FileArchive : FileCode2;
    return (
      <div className="flex items-center gap-4 rounded-md border border-success/30 bg-success/5 p-4">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-success/10">
          <Icon className="h-5 w-5 text-success" aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-ink">{plan.fileName}</p>
          <p className="mt-0.5 text-xs text-muted">
            {isZip ? `${plan.fileCount} files · entry: ${plan.entry}` : 'Standalone HTML'} · {formatBytes(plan.totalSize)}
            {existing ? ' · will replace the current file on save' : ''}
          </p>
        </div>
        {!disabled && (
          <button type="button" onClick={onClear} className="icon-btn" aria-label="Remove selected file">
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
    );
  }

  return (
    <div>
      {existing && (
        <div className="mb-3 flex items-center gap-4 rounded-md border border-line bg-canvas p-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-brand/10">
            <FileCode2 className="h-5 w-5 text-brand" aria-hidden />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-ink">{existing.file_name || existing.entry_file}</p>
            <p className="mt-0.5 text-xs text-muted">Current prototype · entry: {existing.entry_file} · {formatBytes(existing.file_size)}</p>
          </div>
        </div>
      )}
      {!disabled && (
        <div
          role="button"
          tabIndex={0}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            handleFiles(e.dataTransfer.files);
          }}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-10 text-center transition-colors ${
            dragging ? 'border-brand bg-brand/5' : 'border-line hover:border-brand/50 hover:bg-canvas'
          }`}
        >
          {preparing ? (
            <Loader2 className="h-8 w-8 animate-spin text-brand" aria-hidden />
          ) : (
            <UploadCloud className={`h-8 w-8 ${dragging ? 'text-brand' : 'text-muted'}`} aria-hidden />
          )}
          <p className="mt-3 text-sm font-semibold text-ink">
            {preparing ? 'Reading file…' : existing ? 'Drop a new file to replace the prototype' : 'Drag & drop your prototype here'}
          </p>
          <p className="mt-1 text-xs text-muted">Standalone .html file, or a .zip bundle with an index.html entry point</p>
          <span className="btn-secondary btn-sm mt-4">Browse files</span>
          <input
            ref={inputRef}
            type="file"
            accept=".html,.htm,.zip,text/html,application/zip"
            className="sr-only"
            onChange={(e) => {
              handleFiles(e.target.files);
              e.target.value = '';
            }}
          />
        </div>
      )}
      {error && (
        <p className="mt-3 flex items-start gap-2 text-sm text-danger" role="alert">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> {error}
        </p>
      )}
    </div>
  );
}

const STATUS_OPTIONS = [
  { value: 'draft', label: 'Draft', hint: 'Not visible to participants yet' },
  { value: 'active', label: 'Active', hint: 'Participants can open the link' },
  { value: 'archived', label: 'Archived / Disabled', hint: 'Link shows “unavailable”' },
];

const EXPIRY_OPTIONS = [
  { value: 'never', label: 'Never expire', icon: InfinityIcon },
  { value: 'date', label: 'On a date', icon: CalendarClock },
  { value: 'views', label: 'After N views', icon: Users },
];

/**
 * Shared create/edit form.
 * @param {"new"|"edit"} mode
 * @param {object} [study]       existing study row (edit)
 * @param {object[]} [tasks]     existing tasks (edit)
 * @param {object[]} [team]      team members for owner reassignment
 * @param {boolean} [readOnly]
 * @param {(msg:string)=>void} [onSaved]
 */
export default function StudyForm({ mode, study, tasks: initialTasks = [], team = [], readOnly = false, onSaved }) {
  const router = useRouter();
  const { user, access } = useAccess();
  const [supabase] = useState(() => createClient());
  const isEdit = mode === 'edit';
  const isAdmin = ['owner', 'admin'].includes(access.role);

  const [plan, setPlan] = useState(null);
  const [preparing, setPreparing] = useState(false);
  const [fileError, setFileError] = useState('');

  const [title, setTitle] = useState(study?.title || '');
  const [notes, setNotes] = useState(study?.notes || '');
  const [tasks, setTasks] = useState(() =>
    initialTasks.length
      ? initialTasks.map((t) => ({
          key: t.id,
          id: t.id,
          title: t.title || '',
          instructions: t.instructions || '',
          feedback_question: t.feedback_question || '',
        }))
      : [blankTask()]
  );
  const [status, setStatus] = useState(study?.status || 'draft');
  const [expiryType, setExpiryType] = useState(study?.expiry_type || 'never');
  const [expiresAt, setExpiresAt] = useState(toDateTimeLocal(study?.expires_at));
  const [maxViews, setMaxViews] = useState(study?.max_views ? String(study.max_views) : '20');
  const [passcodeEnabled, setPasscodeEnabled] = useState(Boolean(study?.has_passcode));
  const [passcode, setPasscode] = useState('');
  const [ownerId, setOwnerId] = useState(study?.owner_id || user.id);

  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');

  const handleFile = useCallback(async (file) => {
    setFileError('');
    setPreparing(true);
    try {
      const prepared = await preparePrototype(file);
      setPlan(prepared);
      if (!title.trim()) {
        setTitle(prepared.fileName.replace(/\.(html?|zip)$/i, '').replace(/[-_]+/g, ' ').trim());
      }
    } catch (err) {
      setPlan(null);
      setFileError(err.message);
    } finally {
      setPreparing(false);
    }
  }, [title]);

  // ── Task helpers ─────────────────────────────────────────────
  const updateTask = (key, field, value) => setTasks((list) => list.map((t) => (t.key === key ? { ...t, [field]: value } : t)));
  const removeTask = (key) => setTasks((list) => (list.length === 1 ? [blankTask()] : list.filter((t) => t.key !== key)));
  const moveTask = (index, dir) =>
    setTasks((list) => {
      const next = [...list];
      const target = index + dir;
      if (target < 0 || target >= next.length) return list;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });

  // ── Validation ───────────────────────────────────────────────
  function validate() {
    if (!title.trim()) return 'Give your study a title.';
    const filled = tasks.filter((t) => t.title.trim() || t.instructions.trim() || t.feedback_question.trim());
    if (filled.some((t) => !t.title.trim())) return 'Every task needs a title.';
    const hasFile = Boolean(plan) || Boolean(study?.storage_prefix);
    if (status === 'active' && !hasFile) return 'Upload a prototype before setting the study to Active.';
    if (status === 'active' && filled.length === 0) return 'Add at least one participant task before setting the study to Active.';
    if (expiryType === 'date') {
      if (!expiresAt || Number.isNaN(new Date(expiresAt).getTime())) return 'Choose an expiry date and time.';
    }
    if (expiryType === 'views') {
      const n = Number(maxViews);
      if (!Number.isInteger(n) || n < 1) return 'The view limit must be a whole number of 1 or more.';
    }
    if (passcodeEnabled && (!isEdit || !study?.has_passcode || passcode) && passcode.trim().length < 4) {
      return 'Passcodes need at least 4 characters.';
    }
    return null;
  }

  // ── Save ─────────────────────────────────────────────────────
  async function handleSubmit(e) {
    e.preventDefault();
    if (readOnly) return;
    const problem = validate();
    if (problem) {
      setError(problem);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setError('');
    setSaving(true);

    const filledTasks = tasks
      .filter((t) => t.title.trim())
      .map((t, i) => ({
        ...t,
        position: i,
        title: t.title.trim(),
        instructions: t.instructions.trim() || null,
        feedback_question: t.feedback_question.trim() || null,
      }));

    const fields = {
      title: title.trim(),
      notes: notes.trim() || null,
      status,
      expiry_type: expiryType,
      expires_at: expiryType === 'date' ? new Date(expiresAt).toISOString() : null,
      max_views: expiryType === 'views' ? Number(maxViews) : null,
    };

    try {
      if (!isEdit) await createStudy(fields, filledTasks);
      else await updateStudy(fields, filledTasks);
    } catch (err) {
      setError(err.message || 'Something went wrong while saving.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSaving(false);
      setProgress('');
    }
  }

  async function createStudy(fields, filledTasks) {
    setProgress('Creating study…');
    const { data: created, error: insertError } = await supabase
      .from('studies')
      .insert({ ...fields, owner_id: user.id })
      .select('id')
      .single();
    if (insertError) throw insertError;

    try {
      if (plan) {
        const uploaded = await uploadPrototype(supabase, created.id, plan, (done, total) =>
          setProgress(total > 1 ? `Uploading files ${done}/${total}…` : 'Uploading prototype…')
        );
        const { error: fileErr } = await supabase
          .from('studies')
          .update({ storage_prefix: uploaded.prefix, entry_file: uploaded.entry, file_name: plan.fileName, file_size: plan.totalSize })
          .eq('id', created.id);
        if (fileErr) throw fileErr;
      }

      if (filledTasks.length) {
        setProgress('Saving tasks…');
        const { error: taskErr } = await supabase.from('study_tasks').insert(
          filledTasks.map((t) => ({
            study_id: created.id,
            position: t.position,
            title: t.title,
            instructions: t.instructions,
            feedback_question: t.feedback_question,
          }))
        );
        if (taskErr) throw taskErr;
      }

      if (passcodeEnabled && passcode.trim()) {
        setProgress('Securing link…');
        const { error: pcErr } = await supabase.rpc('set_study_passcode', { p_study_id: created.id, p_passcode: passcode.trim() });
        if (pcErr) throw pcErr;
      }
    } catch (err) {
      // Roll back the partially created study so a retry doesn't leave duplicates.
      await removeFolder(supabase, created.id).catch(() => {});
      await supabase.from('studies').delete().eq('id', created.id);
      throw err;
    }

    router.push(`/dashboard/edit/${created.id}?created=1`);
    router.refresh();
  }

  async function updateStudy(fields, filledTasks) {
    setProgress('Saving changes…');
    const update = { ...fields };
    if (isAdmin && ownerId) update.owner_id = ownerId;
    const { error: updErr } = await supabase.from('studies').update(update).eq('id', study.id);
    if (updErr) throw updErr;

    if (plan) {
      const oldPrefix = study.storage_prefix;
      const uploaded = await uploadPrototype(supabase, study.id, plan, (done, total) =>
        setProgress(total > 1 ? `Uploading files ${done}/${total}…` : 'Uploading prototype…')
      );
      const { error: fileErr } = await supabase
        .from('studies')
        .update({ storage_prefix: uploaded.prefix, entry_file: uploaded.entry, file_name: plan.fileName, file_size: plan.totalSize })
        .eq('id', study.id);
      if (fileErr) throw fileErr;
      if (oldPrefix && oldPrefix !== uploaded.prefix) await removeFolder(supabase, oldPrefix).catch(() => {});
    }

    setProgress('Saving tasks…');
    const keptIds = filledTasks.filter((t) => t.id).map((t) => t.id);
    const deletedIds = initialTasks.map((t) => t.id).filter((id) => !keptIds.includes(id));
    if (deletedIds.length) {
      const { error: delErr } = await supabase.from('study_tasks').delete().in('id', deletedIds);
      if (delErr) throw delErr;
    }
    for (const t of filledTasks.filter((x) => x.id)) {
      const { error: tErr } = await supabase
        .from('study_tasks')
        .update({ position: t.position, title: t.title, instructions: t.instructions, feedback_question: t.feedback_question })
        .eq('id', t.id);
      if (tErr) throw tErr;
    }
    const newTasks = filledTasks.filter((t) => !t.id);
    if (newTasks.length) {
      const { error: insErr } = await supabase.from('study_tasks').insert(
        newTasks.map((t) => ({
          study_id: study.id,
          position: t.position,
          title: t.title,
          instructions: t.instructions,
          feedback_question: t.feedback_question,
        }))
      );
      if (insErr) throw insErr;
    }

    if (!passcodeEnabled && study.has_passcode) {
      const { error: pcErr } = await supabase.rpc('set_study_passcode', { p_study_id: study.id, p_passcode: null });
      if (pcErr) throw pcErr;
    } else if (passcodeEnabled && passcode.trim()) {
      const { error: pcErr } = await supabase.rpc('set_study_passcode', { p_study_id: study.id, p_passcode: passcode.trim() });
      if (pcErr) throw pcErr;
    }

    setPlan(null);
    setPasscode('');
    onSaved?.('Changes saved');
  }

  const minDate = toDateTimeLocal(new Date(Date.now() + 5 * 60000).toISOString());
  const viewLimitBelowCount = isEdit && expiryType === 'views' && Number(maxViews) <= (study?.view_count || 0);

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {error && (
        <div className="flex gap-2 rounded-md border border-danger/20 bg-danger/10 px-4 py-3 text-sm text-danger" role="alert">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>{error}</span>
        </div>
      )}

      <fieldset disabled={readOnly || saving} className="space-y-6">
        <Section icon={UploadCloud} title="Prototype file" description="The HTML participants will interact with. It runs in a secure sandbox.">
          <Dropzone
            plan={plan}
            preparing={preparing}
            error={fileError}
            existing={isEdit && study?.storage_prefix ? study : null}
            onFile={handleFile}
            onClear={() => setPlan(null)}
            disabled={readOnly}
          />
        </Section>

        <Section icon={Settings2} title="Study details">
          <div className="space-y-4">
            <div>
              <label htmlFor="title" className="label">Study title</label>
              <input id="title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder="e.g. Baccarat roadmap usability — round 2" required />
              <p className="hint">Participants see this title in the task bar.</p>
            </div>
            <div>
              <label htmlFor="notes" className="label">
                Internal notes <span className="font-normal text-muted">(team only)</span>
              </label>
              <textarea id="notes" className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Research goals, hypotheses, recruitment criteria…" />
            </div>
            {isEdit && isAdmin && team.length > 0 && (
              <div>
                <label htmlFor="owner" className="label">Assigned owner</label>
                <div className="relative">
                  <UserRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
                  <select id="owner" className="input pl-9" value={ownerId || ''} onChange={(e) => setOwnerId(e.target.value)}>
                    {team.map((m) => (
                      <option key={m.user_id} value={m.user_id}>
                        {m.full_name ? `${m.full_name} (${m.email})` : m.email}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>
        </Section>

        <Section
          icon={ListChecks}
          title="Participant tasks"
          description="Shown one at a time in the task bar. Keep each task to a single goal."
          aside={<span className="badge bg-ink/[0.06] text-muted">{tasks.filter((t) => t.title.trim()).length} tasks</span>}
        >
          <ol className="space-y-3">
            {tasks.map((task, i) => (
              <li key={task.key} className="rounded-md border border-line bg-canvas/50 p-4">
                <div className="flex items-start gap-3">
                  <span className="mt-1.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-pill bg-brand text-xs font-bold text-brand-contrast">
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1 space-y-3">
                    <input
                      className="input font-semibold"
                      value={task.title}
                      onChange={(e) => updateTask(task.key, 'title', e.target.value)}
                      placeholder="Find the baccarat roadmap and place a simulated bet"
                      aria-label={`Task ${i + 1} title`}
                      maxLength={300}
                    />
                    <textarea
                      className="input min-h-[64px]"
                      value={task.instructions}
                      onChange={(e) => updateTask(task.key, 'instructions', e.target.value)}
                      placeholder="Optional extra context or scenario for the participant"
                      aria-label={`Task ${i + 1} instructions`}
                    />
                    <div className="relative">
                      <MessageSquareText className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
                      <input
                        className="input pl-9"
                        value={task.feedback_question}
                        onChange={(e) => updateTask(task.key, 'feedback_question', e.target.value)}
                        placeholder="Optional post-task question, e.g. “How easy was that, and why?”"
                        aria-label={`Task ${i + 1} feedback question`}
                      />
                    </div>
                  </div>
                  {!readOnly && (
                    <div className="flex shrink-0 flex-col gap-0.5">
                      <button type="button" className="icon-btn" onClick={() => moveTask(i, -1)} disabled={i === 0} aria-label="Move task up">
                        <ArrowUp className="h-4 w-4" />
                      </button>
                      <button type="button" className="icon-btn" onClick={() => moveTask(i, 1)} disabled={i === tasks.length - 1} aria-label="Move task down">
                        <ArrowDown className="h-4 w-4" />
                      </button>
                      <button type="button" className="icon-btn hover:!bg-danger/10 hover:!text-danger" onClick={() => removeTask(task.key)} aria-label="Remove task">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ol>
          {!readOnly && (
            <button type="button" onClick={() => setTasks((list) => [...list, blankTask()])} className="btn-secondary mt-3 w-full border-dashed">
              <Plus className="h-4 w-4" aria-hidden /> Add task
            </button>
          )}
        </Section>

        <Section icon={KeyRound} title="Visibility & link expiration" description="Control when and how participants can open the testing link.">
          <div className="space-y-6">
            <div>
              <span className="label">Status</span>
              <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Study status">
                {STATUS_OPTIONS.map((opt) => (
                  <label
                    key={opt.value}
                    className={`cursor-pointer rounded-md border p-3 transition-colors ${
                      status === opt.value ? 'border-brand bg-brand/5 ring-4 ring-brand/10' : 'border-line hover:border-ink/20'
                    }`}
                  >
                    <input type="radio" name="status" value={opt.value} checked={status === opt.value} onChange={() => setStatus(opt.value)} className="sr-only" />
                    <span className="flex items-center gap-2 text-sm font-semibold text-ink">
                      <span
                        className={`h-2 w-2 rounded-pill ${opt.value === 'active' ? 'bg-success' : opt.value === 'draft' ? 'bg-warning' : 'bg-muted'}`}
                        aria-hidden
                      />
                      {opt.label}
                    </span>
                    <span className="mt-1 block text-xs text-muted">{opt.hint}</span>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <span className="label">Link expiration</span>
              <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Link expiration">
                {EXPIRY_OPTIONS.map(({ value, label, icon: Icon }) => (
                  <label
                    key={value}
                    className={`flex cursor-pointer items-center gap-2 rounded-md border p-3 text-sm font-semibold transition-colors ${
                      expiryType === value ? 'border-brand bg-brand/5 text-ink ring-4 ring-brand/10' : 'border-line text-ink-soft hover:border-ink/20'
                    }`}
                  >
                    <input type="radio" name="expiry" value={value} checked={expiryType === value} onChange={() => setExpiryType(value)} className="sr-only" />
                    <Icon className={`h-4 w-4 ${expiryType === value ? 'text-brand' : 'text-muted'}`} aria-hidden />
                    {label}
                  </label>
                ))}
              </div>
              {expiryType === 'date' && (
                <div className="mt-3 max-w-xs">
                  <label htmlFor="expiresAt" className="label">Expires at</label>
                  <input id="expiresAt" type="datetime-local" className="input" value={expiresAt} min={isEdit ? undefined : minDate} onChange={(e) => setExpiresAt(e.target.value)} />
                  <p className="hint">Your local time ({Intl.DateTimeFormat().resolvedOptions().timeZone}).</p>
                </div>
              )}
              {expiryType === 'views' && (
                <div className="mt-3 max-w-xs">
                  <label htmlFor="maxViews" className="label">Maximum participant views</label>
                  <input id="maxViews" type="number" min={1} step={1} className="input" value={maxViews} onChange={(e) => setMaxViews(e.target.value)} />
                  <p className={`hint ${viewLimitBelowCount ? 'text-warning' : ''}`}>
                    {isEdit
                      ? `${study?.view_count || 0} views so far.${viewLimitBelowCount ? ' This limit is already reached — the link will show as expired.' : ''}`
                      : 'A view is counted each time a new participant starts the study.'}
                  </p>
                </div>
              )}
            </div>

            <div className="rounded-md border border-line p-4">
              <label className="flex cursor-pointer items-center justify-between gap-4">
                <span>
                  <span className="block text-sm font-semibold text-ink">Passcode protection</span>
                  <span className="block text-xs text-muted">Participants must enter a passcode before the prototype loads.</span>
                </span>
                <span className="relative inline-flex shrink-0">
                  <input type="checkbox" className="peer sr-only" checked={passcodeEnabled} onChange={(e) => setPasscodeEnabled(e.target.checked)} />
                  <span className="h-6 w-11 rounded-pill bg-line transition-colors peer-checked:bg-brand peer-focus-visible:ring-4 peer-focus-visible:ring-brand/20" />
                  <span className="absolute left-0.5 top-0.5 h-5 w-5 rounded-pill bg-white shadow transition-transform peer-checked:translate-x-5" />
                </span>
              </label>
              {passcodeEnabled && (
                <div className="mt-4 max-w-xs">
                  <label htmlFor="passcode" className="label">
                    {isEdit && study?.has_passcode ? 'Change passcode' : 'Passcode'}
                  </label>
                  <input
                    id="passcode"
                    type="text"
                    className="input font-mono"
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    placeholder={isEdit && study?.has_passcode ? 'Leave blank to keep current passcode' : 'At least 4 characters'}
                    autoComplete="off"
                  />
                  {isEdit && study?.has_passcode && (
                    <p className="hint flex items-center gap-1">
                      <CheckCircle2 className="h-3.5 w-3.5 text-success" aria-hidden /> A passcode is set. It’s stored encrypted and can’t be viewed.
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        </Section>
      </fieldset>

      {!readOnly && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur">
          <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
            <p className="truncate text-sm text-muted" aria-live="polite">
              {progress || (isEdit ? 'Changes apply immediately to the participant link.' : 'You can edit everything later.')}
            </p>
            <div className="flex shrink-0 gap-2">
              <button type="button" className="btn-secondary" onClick={() => router.push('/dashboard')} disabled={saving}>
                Cancel
              </button>
              <button type="submit" className="btn-primary" disabled={saving || preparing}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
                {isEdit ? 'Save changes' : 'Create study'}
              </button>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
