export function formatBytes(bytes) {
  if (!bytes && bytes !== 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatDateTime(value) {
  if (!value) return '—';
  return new Date(value).toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDate(value) {
  if (!value) return '—';
  return new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

/** "3d 4h", "5h 12m", "8m" — or null if already past. */
export function formatCountdown(value, now = Date.now()) {
  if (!value) return null;
  let diff = new Date(value).getTime() - now;
  if (diff <= 0) return null;
  const d = Math.floor(diff / 86400000);
  diff -= d * 86400000;
  const h = Math.floor(diff / 3600000);
  diff -= h * 3600000;
  const m = Math.max(1, Math.floor(diff / 60000));
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

/** Converts an ISO string to the value format of <input type="datetime-local"> in local time. */
export function toDateTimeLocal(value) {
  if (!value) return '';
  const d = new Date(value);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function initials(nameOrEmail) {
  if (!nameOrEmail) return '?';
  const base = nameOrEmail.includes('@') ? nameOrEmail.split('@')[0] : nameOrEmail;
  const parts = base.split(/[\s._-]+/).filter(Boolean);
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase() || '?';
}

export const ROLE_LABELS = {
  owner: 'Owner',
  admin: 'Admin',
  researcher: 'Researcher',
  viewer: 'Viewer',
};

export function canCreateStudies(role) {
  return ['owner', 'admin', 'researcher'].includes(role);
}

export function canManageTeam(role) {
  return ['owner', 'admin'].includes(role);
}

export function canEditStudy(role, userId, study) {
  if (['owner', 'admin'].includes(role)) return true;
  return role === 'researcher' && study?.owner_id === userId;
}

export function shareUrl(shareId) {
  if (typeof window === 'undefined') return `/test/${shareId}`;
  return `${window.location.origin}/test/${shareId}`;
}
