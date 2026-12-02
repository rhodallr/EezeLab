'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Loader2,
  Move,
  NotebookPen,
  Send,
  Flag,
} from 'lucide-react';

const DOCKS = {
  'top-left': 'top-3 left-3',
  'top-right': 'top-3 right-3',
  'bottom-left': 'bottom-3 left-3',
  'bottom-right': 'bottom-3 right-3',
};

const DOCK_KEY = 'ezl_task_dock';

function DockPicker({ dock, onChange, onClose }) {
  const ref = useRef(null);
  useEffect(() => {
    const onDown = (e) => ref.current && !ref.current.contains(e.target) && onClose();
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [onClose]);

  return (
    <div ref={ref} className="animate-rise absolute right-0 top-10 z-10 w-40 rounded-md border border-white/10 bg-night p-2 shadow-float">
      <p className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-white/50">Dock task bar</p>
      <div className="grid grid-cols-2 gap-1.5">
        {Object.keys(DOCKS).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              onChange(key);
              onClose();
            }}
            className={`relative h-12 rounded-sm border transition-colors ${
              dock === key ? 'border-brand bg-brand/20' : 'border-white/10 hover:border-white/30'
            }`}
            aria-label={`Dock ${key.replace('-', ' ')}`}
            aria-pressed={dock === key}
          >
            <span
              className={`absolute h-2.5 w-4 rounded-[2px] ${dock === key ? 'bg-brand' : 'bg-white/40'} ${
                key.startsWith('top') ? 'top-1.5' : 'bottom-1.5'
              } ${key.endsWith('left') ? 'left-1.5' : 'right-1.5'}`}
            />
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Collapsible, dockable participant task bar rendered over the prototype iframe.
 *
 * @param {object[]} tasks                 [{ id, title, instructions, feedback_question }]
 * @param {Record<string, object>} results { [taskId]: { completed, feedback, note } }
 * @param {(taskId, patch) => void} onResultChange
 * @param {string} notes                    final comments
 * @param {(value) => void} onNotesChange
 * @param {() => void} onSubmit             finish the study
 * @param {boolean} submitting
 * @param {"idle"|"saving"|"saved"|"error"} saveState
 * @param {boolean} preview
 * @param {string} studyTitle
 */
export default function TaskOverlay({
  tasks,
  results,
  onResultChange,
  notes,
  onNotesChange,
  onSubmit,
  submitting = false,
  saveState = 'idle',
  preview = false,
  studyTitle,
}) {
  const [index, setIndex] = useState(() => {
    const firstOpen = tasks.findIndex((t) => !results[t.id]?.completed);
    return firstOpen === -1 ? tasks.length : firstOpen;
  });
  const [collapsed, setCollapsed] = useState(false);
  const [dock, setDock] = useState('bottom-right');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const advanceTimer = useRef(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(DOCK_KEY);
      if (saved && DOCKS[saved]) setDock(saved);
    } catch {
      /* storage unavailable */
    }
    return () => clearTimeout(advanceTimer.current);
  }, []);

  const changeDock = (value) => {
    setDock(value);
    try {
      window.localStorage.setItem(DOCK_KEY, value);
    } catch {
      /* storage unavailable */
    }
  };

  const total = tasks.length;
  const isWrapUp = index >= total;
  const task = isWrapUp ? null : tasks[index];
  const result = task ? results[task.id] || {} : {};
  const doneCount = tasks.filter((t) => results[t.id]?.completed).length;

  useEffect(() => {
    setNoteOpen(Boolean(task && results[task.id]?.note));
    // Only when switching tasks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  const go = (i) => {
    clearTimeout(advanceTimer.current);
    setIndex(Math.max(0, Math.min(total, i)));
  };

  const toggleComplete = () => {
    if (!task) return;
    const completed = !result.completed;
    onResultChange(task.id, { completed, completed_at: completed ? new Date().toISOString() : null });
    if (completed) {
      clearTimeout(advanceTimer.current);
      advanceTimer.current = setTimeout(() => setIndex((i) => Math.min(total, i + 1)), 450);
    }
  };

  const label = isWrapUp ? 'Wrap up' : `Task ${index + 1} of ${total}`;
  const position = DOCKS[dock];

  // ── Collapsed pill ─────────────────────────────────────────
  if (collapsed) {
    return (
      <button
        type="button"
        onClick={() => setCollapsed(false)}
        className={`animate-rise fixed z-50 flex items-center gap-2.5 rounded-pill bg-night py-2 pl-2 pr-4 text-sm font-semibold text-white shadow-float ring-1 ring-white/10 transition-transform hover:scale-[1.02] ${position}`}
        aria-label="Expand task bar"
      >
        <img src="/brand/eeze-mark.svg" alt="" className="h-6 w-6 rounded-sm" />
        {label}
        <span className="text-white/50">· {doneCount}/{total} done</span>
        {dock.startsWith('top') ? <ChevronDown className="h-4 w-4 text-white/60" aria-hidden /> : <ChevronUp className="h-4 w-4 text-white/60" aria-hidden />}
      </button>
    );
  }

  // ── Expanded panel ─────────────────────────────────────────
  return (
    <section
      className={`animate-rise fixed z-50 flex max-h-[calc(100vh-24px)] w-[min(380px,calc(100vw-24px))] flex-col overflow-visible rounded-lg bg-night text-white shadow-float ring-1 ring-white/10 ${position}`}
      aria-label="Study tasks"
    >
      {/* Header */}
      <header className="relative flex items-center gap-2.5 border-b border-white/10 px-4 py-3">
        <img src="/brand/eeze-mark.svg" alt="" className="h-7 w-7 rounded-sm" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[11px] font-medium uppercase tracking-wider text-white/50">{studyTitle}</p>
          <p className="text-sm font-bold">{label}</p>
        </div>
        <button type="button" onClick={() => setPickerOpen((o) => !o)} className="flex h-8 w-8 items-center justify-center rounded-md text-white/60 hover:bg-white/10 hover:text-white" aria-label="Move task bar" title="Move task bar">
          <Move className="h-4 w-4" />
        </button>
        <button type="button" onClick={() => setCollapsed(true)} className="flex h-8 w-8 items-center justify-center rounded-md text-white/60 hover:bg-white/10 hover:text-white" aria-label="Collapse task bar" title="Collapse">
          {dock.startsWith('top') ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>
        {pickerOpen && <DockPicker dock={dock} onChange={changeDock} onClose={() => setPickerOpen(false)} />}
      </header>

      {/* Progress */}
      <div className="flex gap-1 px-4 pt-3" role="tablist" aria-label="Tasks">
        {tasks.map((t, i) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={i === index}
            aria-label={`Task ${i + 1}${results[t.id]?.completed ? ' (completed)' : ''}`}
            onClick={() => go(i)}
            className={`h-1.5 flex-1 rounded-pill transition-colors ${
              results[t.id]?.completed ? 'bg-accent' : i === index ? 'bg-white' : 'bg-white/20 hover:bg-white/35'
            }`}
          />
        ))}
        <button
          type="button"
          role="tab"
          aria-selected={isWrapUp}
          aria-label="Wrap up"
          onClick={() => go(total)}
          className={`h-1.5 w-5 rounded-pill transition-colors ${isWrapUp ? 'bg-white' : 'bg-white/20 hover:bg-white/35'}`}
        />
      </div>

      {/* Body */}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {preview && (
          <p className="mb-3 rounded-sm bg-warning/20 px-2.5 py-1.5 text-xs font-medium text-warning">
            Preview mode — views and responses aren’t recorded.
          </p>
        )}

        {task ? (
          <div key={task.id}>
            <h2 className="text-base font-bold leading-snug text-white">{task.title}</h2>
            {task.instructions && <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-white/75">{task.instructions}</p>}

            {task.feedback_question && (
              <div className="mt-4">
                <label htmlFor={`fb-${task.id}`} className="mb-1.5 block text-xs font-semibold text-white/80">
                  {task.feedback_question}
                </label>
                <textarea
                  id={`fb-${task.id}`}
                  rows={3}
                  value={result.feedback || ''}
                  onChange={(e) => onResultChange(task.id, { feedback: e.target.value })}
                  placeholder="Type your answer…"
                  className="block w-full resize-none rounded-md border border-white/10 bg-white/5 px-3 py-2 text-sm text-white placeholder:text-white/35 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/40"
                />
              </div>
            )}

            <div className="mt-3">
              {noteOpen ? (
                <>
                  <label htmlFor={`note-${task.id}`} className="mb-1.5 block text-xs font-semibold text-white/80">
                    Quick note
                  </label>
                  <textarea
                    id={`note-${task.id}`}
                    rows={2}
                    value={result.note || ''}
                    onChange={(e) => onResultChange(task.id, { note: e.target.value })}
                    placeholder="Anything confusing, surprising or broken?"
                    className="block w-full resize-none rounded-md border border-white/10 bg-white/5 px-3 py-2 text-sm text-white placeholder:text-white/35 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/40"
                  />
                </>
              ) : (
                <button type="button" onClick={() => setNoteOpen(true)} className="inline-flex items-center gap-1.5 text-xs font-semibold text-white/60 hover:text-white">
                  <NotebookPen className="h-3.5 w-3.5" aria-hidden /> Add a note
                </button>
              )}
            </div>
          </div>
        ) : (
          <div>
            <div className="flex items-center gap-2">
              <Flag className="h-4 w-4 text-accent" aria-hidden />
              <h2 className="text-base font-bold text-white">{total > 0 ? 'All done?' : 'Your feedback'}</h2>
            </div>
            <p className="mt-1.5 text-sm text-white/70">
              {total > 0
                ? `You completed ${doneCount} of ${total} tasks. Add any final thoughts, then submit.`
                : 'Explore the prototype, then share your thoughts and submit.'}
            </p>
            <label htmlFor="final-notes" className="mb-1.5 mt-4 block text-xs font-semibold text-white/80">
              Final comments <span className="font-normal text-white/50">(optional)</span>
            </label>
            <textarea
              id="final-notes"
              rows={4}
              value={notes}
              onChange={(e) => onNotesChange(e.target.value)}
              placeholder="What worked well? What would you change?"
              className="block w-full resize-none rounded-md border border-white/10 bg-white/5 px-3 py-2 text-sm text-white placeholder:text-white/35 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/40"
            />
          </div>
        )}
      </div>

      {/* Footer */}
      <footer className="flex items-center gap-2 border-t border-white/10 px-4 py-3">
        <button
          type="button"
          onClick={() => go(index - 1)}
          disabled={index === 0}
          className="flex h-9 w-9 items-center justify-center rounded-md text-white/70 hover:bg-white/10 hover:text-white disabled:opacity-30 disabled:hover:bg-transparent"
          aria-label="Previous task"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>

        {task ? (
          <button
            type="button"
            onClick={toggleComplete}
            className={`flex h-9 flex-1 items-center justify-center gap-2 rounded-md text-sm font-semibold transition-colors ${
              result.completed ? 'bg-accent/20 text-accent hover:bg-accent/25' : 'bg-brand text-brand-contrast hover:bg-brand-hover'
            }`}
            aria-pressed={Boolean(result.completed)}
          >
            <Check className="h-4 w-4" aria-hidden />
            {result.completed ? 'Completed' : 'Mark complete'}
          </button>
        ) : (
          <button
            type="button"
            onClick={onSubmit}
            disabled={submitting}
            className="flex h-9 flex-1 items-center justify-center gap-2 rounded-md bg-brand text-sm font-semibold text-brand-contrast hover:bg-brand-hover disabled:opacity-60"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Send className="h-4 w-4" aria-hidden />}
            {preview ? 'Finish preview' : 'Submit & finish'}
          </button>
        )}

        <button
          type="button"
          onClick={() => go(index + 1)}
          disabled={isWrapUp}
          className="flex h-9 w-9 items-center justify-center rounded-md text-white/70 hover:bg-white/10 hover:text-white disabled:opacity-30 disabled:hover:bg-transparent"
          aria-label="Next task"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </footer>
      {!preview && (
        <p className="-mt-1 px-4 pb-2.5 text-right text-[11px] text-white/40" aria-live="polite">
          {saveState === 'saving' ? 'Saving…' : saveState === 'saved' ? 'All changes saved' : saveState === 'error' ? 'Couldn’t save — retrying' : ' '}
        </p>
      )}
    </section>
  );
}
