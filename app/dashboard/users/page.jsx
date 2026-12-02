'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Crown, Loader2, Mail, Search, ShieldCheck, Trash2, UserPlus, Users } from 'lucide-react';
import { useAccess } from '@/components/AccessProvider';
import { ConfirmDialog, Spinner, Toast } from '@/components/ui';
import { createClient } from '@/lib/supabase/client';
import { ROLE_LABELS, canManageTeam, formatDate, initials } from '@/lib/format';

const ROLE_INFO = [
  { role: 'admin', label: 'Admin', body: 'Manage the team and edit every study.' },
  { role: 'researcher', label: 'Researcher', body: 'Create studies and edit the ones they own.' },
  { role: 'viewer', label: 'Viewer', body: 'Read-only access to studies and responses.' },
];

const ROLE_TONE = {
  owner: 'bg-warning/10 text-warning',
  admin: 'bg-brand/10 text-brand',
  researcher: 'bg-info/10 text-info',
  viewer: 'bg-ink/[0.06] text-muted',
};

async function api(method, body) {
  const res = await fetch('/api/users', {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

export default function UsersPage() {
  const { user, access } = useAccess();
  const [supabase] = useState(() => createClient());
  const manager = canManageTeam(access.role);

  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [toast, setToast] = useState(null);

  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState('researcher');
  const [sendInvite, setSendInvite] = useState(true);
  const [inviting, setInviting] = useState(false);

  const [savingId, setSavingId] = useState(null);
  const [pendingRemove, setPendingRemove] = useState(null);
  const [deleteAccount, setDeleteAccount] = useState(false);
  const [removing, setRemoving] = useState(false);

  const closeToast = useCallback(() => setToast(null), []);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('users_access').select('*').order('created_at');
    if (error) setToast({ type: 'error', message: error.message });
    else setMembers(data || []);
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    load();
  }, [load]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const order = { owner: 0, admin: 1, researcher: 2, viewer: 3 };
    return members
      .filter((m) => !q || m.email.includes(q) || (m.full_name || '').toLowerCase().includes(q))
      .sort((a, b) => order[a.role] - order[b.role] || a.email.localeCompare(b.email));
  }, [members, query]);

  async function handleInvite(e) {
    e.preventDefault();
    setInviting(true);
    try {
      const { member, warning } = await api('POST', { email, full_name: fullName, role, sendInvite });
      setMembers((list) => [...list, member]);
      setEmail('');
      setFullName('');
      setToast(
        warning
          ? { type: 'error', message: warning }
          : {
              type: 'success',
              message: member.user_id
                ? `${member.email} already had an account and now has access`
                : sendInvite
                  ? `Invite sent to ${member.email}`
                  : `${member.email} can now sign up at /login`,
            }
      );
    } catch (err) {
      setToast({ type: 'error', message: err.message });
    } finally {
      setInviting(false);
    }
  }

  async function changeRole(member, newRole) {
    setSavingId(member.id);
    try {
      const { member: updated } = await api('PATCH', { id: member.id, role: newRole });
      setMembers((list) => list.map((m) => (m.id === updated.id ? updated : m)));
      setToast({ type: 'success', message: `${updated.full_name || updated.email} is now ${ROLE_LABELS[updated.role]}` });
    } catch (err) {
      setToast({ type: 'error', message: err.message });
    } finally {
      setSavingId(null);
    }
  }

  async function confirmRemove() {
    setRemoving(true);
    try {
      const { warning } = await api('DELETE', { id: pendingRemove.id, deleteAccount });
      setMembers((list) => list.filter((m) => m.id !== pendingRemove.id));
      setToast(warning ? { type: 'error', message: warning } : { type: 'success', message: `Removed ${pendingRemove.email}` });
      setPendingRemove(null);
      setDeleteAccount(false);
    } catch (err) {
      setToast({ type: 'error', message: err.message });
    } finally {
      setRemoving(false);
    }
  }

  const canModify = (m) => manager && m.role !== 'owner' && m.user_id !== user.id && !(m.role === 'admin' && access.role !== 'owner');

  return (
    <div>
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Team access</h1>
        <p className="mt-1 text-sm text-muted">Invite researchers, assign roles and revoke access.</p>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
        {/* Members */}
        <section className="card overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-brand" aria-hidden />
              <h2 className="text-sm font-bold">Members</h2>
              <span className="text-xs text-muted">{members.length}</span>
            </div>
            <div className="relative sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
              <input type="search" className="input py-2 pl-9" placeholder="Search people…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search team" />
            </div>
          </div>

          {loading ? (
            <div className="flex justify-center py-16">
              <Spinner />
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {visible.map((m) => {
                const name = m.full_name || m.email;
                const isMe = m.user_id === user.id;
                return (
                  <li key={m.id} className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-pill bg-ink text-xs font-bold text-white">{initials(name)}</span>
                      <div className="min-w-0">
                        <p className="flex items-center gap-2 truncate text-sm font-semibold text-ink">
                          {name}
                          {isMe && <span className="text-xs font-medium text-muted">(you)</span>}
                        </p>
                        <p className="truncate text-xs text-muted">
                          {m.full_name ? `${m.email} · ` : ''}
                          {m.user_id ? `Joined ${formatDate(m.created_at)}` : (
                            <span className="inline-flex items-center gap-1 text-warning">
                              <Mail className="h-3 w-3" aria-hidden /> Invited — hasn’t signed in yet
                            </span>
                          )}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 sm:justify-end">
                      {canModify(m) ? (
                        <div className="relative">
                          <select
                            className="input w-36 py-1.5 pr-8 text-sm"
                            value={m.role}
                            onChange={(e) => changeRole(m, e.target.value)}
                            disabled={savingId === m.id}
                            aria-label={`Role for ${name}`}
                          >
                            {ROLE_INFO.filter((r) => r.role !== 'admin' || access.role === 'owner' || m.role === 'admin').map((r) => (
                              <option key={r.role} value={r.role}>
                                {r.label}
                              </option>
                            ))}
                          </select>
                          {savingId === m.id && <Loader2 className="absolute right-8 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-brand" aria-hidden />}
                        </div>
                      ) : (
                        <span className={`badge ${ROLE_TONE[m.role]}`}>
                          {m.role === 'owner' && <Crown className="h-3 w-3" aria-hidden />}
                          {ROLE_LABELS[m.role]}
                        </span>
                      )}
                      <button
                        type="button"
                        className="icon-btn hover:!bg-danger/10 hover:!text-danger"
                        onClick={() => setPendingRemove(m)}
                        disabled={!canModify(m)}
                        aria-label={`Remove ${name}`}
                        title={canModify(m) ? 'Revoke access' : undefined}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </li>
                );
              })}
              {visible.length === 0 && <li className="px-4 py-10 text-center text-sm text-muted">No one matches that search.</li>}
            </ul>
          )}
        </section>

        {/* Invite + roles */}
        <aside className="space-y-6">
          {manager ? (
            <section className="card p-5">
              <div className="mb-4 flex items-center gap-2">
                <UserPlus className="h-4 w-4 text-brand" aria-hidden />
                <h2 className="text-sm font-bold">Invite a team member</h2>
              </div>
              <form onSubmit={handleInvite} className="space-y-3">
                <div>
                  <label htmlFor="inv-email" className="label">Email</label>
                  <input id="inv-email" type="email" required className="input" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@eeze.com" />
                </div>
                <div>
                  <label htmlFor="inv-name" className="label">
                    Name <span className="font-normal text-muted">(optional)</span>
                  </label>
                  <input id="inv-name" className="input" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Alex Morgan" />
                </div>
                <div>
                  <label htmlFor="inv-role" className="label">Role</label>
                  <select id="inv-role" className="input" value={role} onChange={(e) => setRole(e.target.value)}>
                    {ROLE_INFO.filter((r) => r.role !== 'admin' || access.role === 'owner').map((r) => (
                      <option key={r.role} value={r.role}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>
                <label className="flex items-start gap-2 text-sm text-ink-soft">
                  <input type="checkbox" checked={sendInvite} onChange={(e) => setSendInvite(e.target.checked)} className="mt-0.5 h-4 w-4 rounded border-line accent-[rgb(var(--brand-primary))]" />
                  Send an invite email with a sign-in link
                </label>
                <button type="submit" className="btn-primary w-full" disabled={inviting}>
                  {inviting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <UserPlus className="h-4 w-4" aria-hidden />}
                  Grant access
                </button>
              </form>
            </section>
          ) : (
            <section className="card p-5 text-sm text-muted">Only Owners and Admins can invite people or change roles.</section>
          )}

          <section className="card p-5">
            <div className="mb-3 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-brand" aria-hidden />
              <h2 className="text-sm font-bold">Roles</h2>
            </div>
            <dl className="space-y-3 text-sm">
              <div>
                <dt className="font-semibold text-ink">Owner</dt>
                <dd className="text-muted">Full control. The first person to sign up.</dd>
              </div>
              {ROLE_INFO.map((r) => (
                <div key={r.role}>
                  <dt className="font-semibold text-ink">{r.label}</dt>
                  <dd className="text-muted">{r.body}</dd>
                </div>
              ))}
            </dl>
          </section>
        </aside>
      </div>

      <ConfirmDialog
        open={Boolean(pendingRemove)}
        danger
        title="Revoke access?"
        body={pendingRemove ? `${pendingRemove.full_name || pendingRemove.email} will lose access to EezeLab immediately. Studies they own become unassigned.` : ''}
        confirmLabel="Revoke access"
        busy={removing}
        onCancel={() => {
          if (removing) return;
          setPendingRemove(null);
          setDeleteAccount(false);
        }}
        onConfirm={confirmRemove}
      >
        {pendingRemove?.user_id && (
          <label className="mt-4 flex items-start gap-2 text-sm text-ink-soft">
            <input type="checkbox" checked={deleteAccount} onChange={(e) => setDeleteAccount(e.target.checked)} className="mt-0.5 h-4 w-4" />
            Also delete their login account permanently
          </label>
        )}
      </ConfirmDialog>
      <Toast toast={toast} onClose={closeToast} />
    </div>
  );
}
