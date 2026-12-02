'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  FlaskConical,
  LayoutGrid,
  List,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import { useAccess } from '@/components/AccessProvider';
import StatusBadge from '@/components/StatusBadge';
import { ConfirmDialog, EmptyState, Spinner, Toast } from '@/components/ui';
import { createClient } from '@/lib/supabase/client';
import { removeFolder } from '@/lib/prototype-upload';
import { getDisplayStatus } from '@/lib/availability';
import { canCreateStudies, canEditStudy, formatCountdown, formatDate, formatDateTime, initials, shareUrl } from '@/lib/format';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'expired', label: 'Expired' },
  { id: 'hidden', label: 'Hidden' },
];

const STATUS_DETAIL = { draft: 'Draft', archived: 'Archived' };

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  }
}

function ExpiryCell({ study, now }) {
  if (study.expiry_type === 'never') {
    return <span className="text-muted">No expiry</span>;
  }
  if (study.expiry_type === 'date') {
    const countdown = formatCountdown(study.expires_at, now);
    return countdown ? (
      <div>
        <p className="font-semibold text-ink">in {countdown}</p>
        <p className="text-xs text-muted">{formatDateTime(study.expires_at)}</p>
      </div>
    ) : (
      <div>
        <p className="font-semibold text-danger">Ended</p>
        <p className="text-xs text-muted">{formatDateTime(study.expires_at)}</p>
      </div>
    );
  }
  const remaining = Math.max(0, (study.max_views || 0) - study.view_count);
  return (
    <div>
      <p className={`font-semibold ${remaining === 0 ? 'text-danger' : 'text-ink'}`}>
        {remaining === 0 ? 'Limit reached' : `${remaining} views left`}
      </p>
      <p className="text-xs text-muted">after {study.max_views} participants</p>
    </div>
  );
}

function OwnerCell({ owner }) {
  if (!owner) return <span className="text-muted">Unassigned</span>;
  const name = owner.full_name || owner.email;
  return (
    <div className="flex min-w-0 items-center gap-2">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-pill bg-ink/[0.07] text-[11px] font-bold text-ink">
        {initials(name)}
      </span>
      <span className="truncate text-sm">{name}</span>
    </div>
  );
}

function Actions({ study, editable, onCopy, onToggle, onDelete, busy }) {
  const isActive = study.status === 'active';
  return (
    <div className="flex items-center justify-end gap-0.5">
      <button type="button" className="icon-btn" onClick={() => onCopy(study)} title="Copy participant link" aria-label="Copy participant link">
        <Copy className="h-4 w-4" />
      </button>
      <button
        type="button"
        className="icon-btn"
        onClick={() => onToggle(study)}
        disabled={!editable || busy}
        title={isActive ? 'Hide from participants' : 'Make visible to participants'}
        aria-label={isActive ? 'Hide from participants' : 'Make visible to participants'}
      >
        {isActive ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
      <Link
        href={`/dashboard/edit/${study.id}`}
        className="icon-btn"
        title={editable ? 'Edit tasks & expiry' : 'View study details'}
        aria-label={editable ? 'Edit tasks and expiry' : 'View study details'}
      >
        <Pencil className="h-4 w-4" />
      </Link>
      <a
        href={`/test/${study.share_id}?preview=1`}
        target="_blank"
        rel="noopener noreferrer"
        className="icon-btn"
        title="Preview as participant"
        aria-label="Preview as participant"
      >
        <ExternalLink className="h-4 w-4" />
      </a>
      <button
        type="button"
        className="icon-btn hover:!bg-danger/10 hover:!text-danger"
        onClick={() => onDelete(study)}
        disabled={!editable || busy}
        title="Delete study"
        aria-label="Delete study"
      >
        <Trash2 className="h-4 w-4" />
      </button>
    </div>
  );
}

export default function DashboardPage() {
  const { user, access } = useAccess();
  const [supabase] = useState(() => createClient());
  const [studies, setStudies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [view, setView] = useState('table');
  const [now, setNow] = useState(() => Date.now());
  const [toast, setToast] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const closeToast = useCallback(() => setToast(null), []);

  const load = useCallback(async () => {
    setLoadError('');
    const { data, error } = await supabase
      .from('studies')
      .select('*, owner:users_access!studies_owner_id_fkey(email, full_name), study_tasks(count)')
      .order('created_at', { ascending: false });
    if (error) setLoadError(error.message);
    else setStudies(data || []);
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    load();
    try {
      const saved = window.localStorage.getItem('ezl_dashboard_view');
      if (saved === 'grid' || saved === 'table') setView(saved);
    } catch {
      /* storage unavailable */
    }
  }, [load]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  const changeView = (v) => {
    setView(v);
    try {
      window.localStorage.setItem('ezl_dashboard_view', v);
    } catch {
      /* storage unavailable */
    }
  };

  const enriched = useMemo(
    () => studies.map((s) => ({ ...s, display: getDisplayStatus(s), editable: canEditStudy(access.role, user.id, s) })),
    // `now` is a dependency so badges flip to Expired as deadlines pass.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [studies, access.role, user.id, now]
  );

  const counts = useMemo(() => {
    const c = { all: enriched.length, active: 0, expired: 0, hidden: 0, views: 0 };
    enriched.forEach((s) => {
      c[s.display] += 1;
      c.views += s.view_count || 0;
    });
    return c;
  }, [enriched]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return enriched.filter((s) => {
      if (filter !== 'all' && s.display !== filter) return false;
      if (!q) return true;
      return [s.title, s.notes, s.file_name, s.owner?.email, s.owner?.full_name]
        .filter(Boolean)
        .some((v) => v.toLowerCase().includes(q));
    });
  }, [enriched, filter, query]);

  async function handleCopy(study) {
    const ok = await copyText(shareUrl(study.share_id));
    setToast(ok ? { type: 'success', message: 'Participant link copied to clipboard' } : { type: 'error', message: 'Couldn’t copy the link' });
  }

  async function handleToggle(study) {
    const nextStatus = study.status === 'active' ? 'archived' : 'active';
    if (nextStatus === 'active' && !study.storage_prefix) {
      setToast({ type: 'error', message: 'Upload a prototype file before making this study visible.' });
      return;
    }
    setBusyId(study.id);
    const prev = studies;
    setStudies((list) => list.map((s) => (s.id === study.id ? { ...s, status: nextStatus } : s)));
    const { error } = await supabase.from('studies').update({ status: nextStatus }).eq('id', study.id);
    setBusyId(null);
    if (error) {
      setStudies(prev);
      setToast({ type: 'error', message: error.message });
    } else {
      setToast({
        type: 'success',
        message: nextStatus === 'active' ? `“${study.title}” is now visible to participants` : `“${study.title}” is hidden from participants`,
      });
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await removeFolder(supabase, pendingDelete.id);
    } catch (err) {
      console.warn('Could not remove all prototype files:', err);
    }
    const { error } = await supabase.from('studies').delete().eq('id', pendingDelete.id);
    setDeleting(false);
    if (error) {
      setToast({ type: 'error', message: error.message });
      return;
    }
    setStudies((list) => list.filter((s) => s.id !== pendingDelete.id));
    setToast({ type: 'success', message: `Deleted “${pendingDelete.title}”` });
    setPendingDelete(null);
  }

  const actionProps = {
    onCopy: handleCopy,
    onToggle: handleToggle,
    onDelete: setPendingDelete,
  };

  return (
    <div>
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Studies</h1>
          <p className="mt-1 text-sm text-muted">Manage prototypes, participant links and visibility.</p>
        </div>
        {canCreateStudies(access.role) && (
          <Link href="/dashboard/new" className="btn-primary self-start sm:self-auto">
            <Plus className="h-4 w-4" aria-hidden />
            New study
          </Link>
        )}
      </div>

      {/* Stats */}
      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'Total studies', value: counts.all, icon: FlaskConical, tone: 'text-brand bg-brand/10' },
          { label: 'Live now', value: counts.active, icon: Eye, tone: 'text-success bg-success/10' },
          { label: 'Expired', value: counts.expired, icon: RefreshCw, tone: 'text-danger bg-danger/10' },
          { label: 'Participant views', value: counts.views, icon: Users, tone: 'text-info bg-info/10' },
        ].map(({ label, value, icon: Icon, tone }) => (
          <div key={label} className="card flex items-center gap-3 p-4">
            <div className={`flex h-10 w-10 items-center justify-center rounded-md ${tone}`}>
              <Icon className="h-5 w-5" aria-hidden />
            </div>
            <div>
              <p className="text-xl font-extrabold text-ink">{loading ? '–' : value}</p>
              <p className="text-xs font-medium text-muted">{label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Toolbar */}
      <div className="mt-6 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex gap-1 overflow-x-auto rounded-md border border-line bg-surface p-1" role="tablist">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={filter === f.id}
              onClick={() => setFilter(f.id)}
              className={`whitespace-nowrap rounded-sm px-3 py-1.5 text-sm font-semibold transition-colors ${
                filter === f.id ? 'bg-ink text-white' : 'text-ink-soft hover:bg-ink/5'
              }`}
            >
              {f.label}
              <span className={`ml-1.5 text-xs ${filter === f.id ? 'text-white/60' : 'text-muted'}`}>{counts[f.id]}</span>
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <div className="relative flex-1 md:w-72 md:flex-none">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
            <input
              type="search"
              className="input py-2 pl-9"
              placeholder="Search studies, files, owners…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search studies"
            />
          </div>
          <div className="hidden rounded-md border border-line bg-surface p-1 md:flex">
            <button type="button" onClick={() => changeView('table')} className={`icon-btn h-7 w-7 ${view === 'table' ? 'bg-ink/5 text-ink' : ''}`} aria-label="Table view" aria-pressed={view === 'table'}>
              <List className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => changeView('grid')} className={`icon-btn h-7 w-7 ${view === 'grid' ? 'bg-ink/5 text-ink' : ''}`} aria-label="Grid view" aria-pressed={view === 'grid'}>
              <LayoutGrid className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="mt-4">
        {loading ? (
          <div className="card flex justify-center py-20">
            <Spinner />
          </div>
        ) : loadError ? (
          <div className="card p-6 text-sm text-danger">Couldn’t load studies: {loadError}</div>
        ) : studies.length === 0 ? (
          <EmptyState
            icon={FlaskConical}
            title="No studies yet"
            body="Upload an HTML prototype, add participant tasks and share a time-limited testing link."
            action={
              canCreateStudies(access.role) && (
                <Link href="/dashboard/new" className="btn-primary">
                  <Plus className="h-4 w-4" aria-hidden /> Create your first study
                </Link>
              )
            }
          />
        ) : visible.length === 0 ? (
          <EmptyState icon={Search} title="No matching studies" body="Try a different search or filter." />
        ) : (
          <>
            {/* Table (desktop) */}
            {view === 'table' && (
              <div className="card hidden overflow-hidden md:block">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-line bg-canvas/60 text-xs font-semibold uppercase tracking-wider text-muted">
                    <tr>
                      <th className="px-5 py-3">Study</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Expiration</th>
                      <th className="px-4 py-3 text-right">Views</th>
                      <th className="px-4 py-3">Owner</th>
                      <th className="px-4 py-3 text-right">
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {visible.map((s) => (
                      <tr key={s.id} className="transition-colors hover:bg-canvas/50">
                        <td className="max-w-xs px-5 py-4">
                          <Link href={`/dashboard/edit/${s.id}`} className="block truncate font-semibold text-ink hover:text-brand">
                            {s.title}
                          </Link>
                          <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-muted">
                            {s.has_passcode && <Lock className="h-3 w-3 shrink-0" aria-label="Passcode protected" />}
                            {s.study_tasks?.[0]?.count ?? 0} tasks · {s.file_name || 'No file'} · {formatDate(s.created_at)}
                          </p>
                        </td>
                        <td className="px-4 py-4">
                          <StatusBadge status={s.display} detail={s.display === 'hidden' ? STATUS_DETAIL[s.status] : undefined} />
                        </td>
                        <td className="px-4 py-4">
                          <ExpiryCell study={s} now={now} />
                        </td>
                        <td className="px-4 py-4 text-right font-semibold tabular-nums text-ink">
                          {s.view_count}
                          {s.expiry_type === 'views' && <span className="font-normal text-muted"> / {s.max_views}</span>}
                        </td>
                        <td className="max-w-[180px] px-4 py-4">
                          <OwnerCell owner={s.owner} />
                        </td>
                        <td className="px-4 py-4">
                          <Actions study={s} editable={s.editable} busy={busyId === s.id} {...actionProps} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Grid (always on mobile, optional on desktop) */}
            <div className={`grid gap-4 sm:grid-cols-2 xl:grid-cols-3 ${view === 'table' ? 'md:hidden' : ''}`}>
              {visible.map((s) => (
                <div key={s.id} className="card flex flex-col p-5">
                  <div className="flex items-start justify-between gap-3">
                    <StatusBadge status={s.display} detail={s.display === 'hidden' ? STATUS_DETAIL[s.status] : undefined} />
                    {s.has_passcode && (
                      <span className="badge bg-ink/[0.06] text-muted">
                        <Lock className="h-3 w-3" aria-hidden /> Passcode
                      </span>
                    )}
                  </div>
                  <Link href={`/dashboard/edit/${s.id}`} className="mt-3 line-clamp-2 text-base font-bold text-ink hover:text-brand">
                    {s.title}
                  </Link>
                  <p className="mt-1 truncate text-xs text-muted">
                    {s.study_tasks?.[0]?.count ?? 0} tasks · {s.file_name || 'No file'}
                  </p>
                  <div className="mt-4 grid grid-cols-2 gap-3 rounded-md bg-canvas p-3 text-sm">
                    <div>
                      <p className="mb-0.5 text-xs text-muted">Expiration</p>
                      <ExpiryCell study={s} now={now} />
                    </div>
                    <div>
                      <p className="mb-0.5 text-xs text-muted">Views</p>
                      <p className="font-semibold text-ink">
                        {s.view_count}
                        {s.expiry_type === 'views' && <span className="font-normal text-muted"> / {s.max_views}</span>}
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-line pt-3">
                    <OwnerCell owner={s.owner} />
                    <Actions study={s} editable={s.editable} busy={busyId === s.id} {...actionProps} />
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        danger
        title="Delete this study?"
        body={
          pendingDelete
            ? `“${pendingDelete.title}”, its prototype files, tasks and all participant responses will be permanently deleted. The share link will stop working immediately. This can’t be undone.`
            : ''
        }
        confirmLabel="Delete study"
        busy={deleting}
        onCancel={() => !deleting && setPendingDelete(null)}
        onConfirm={confirmDelete}
      />
      <Toast toast={toast} onClose={closeToast} />
    </div>
  );
}
