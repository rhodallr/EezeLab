/**
 * Shared (client + server) logic for whether a study link is live.
 */

export const UNAVAILABLE_COPY = {
  not_found: {
    title: 'Study not found',
    body: 'This link doesn’t match any study. Check the URL with the researcher who sent it.',
  },
  inactive: {
    title: 'Study unavailable',
    body: 'This study isn’t open to participants right now. It may be paused or has been closed by the research team.',
  },
  no_file: {
    title: 'Study unavailable',
    body: 'This study doesn’t have a prototype attached yet. Please check back later.',
  },
  expired: {
    title: 'Study expired',
    body: 'This testing link has passed its end date. Thank you for your interest — the session is now closed.',
  },
  view_limit: {
    title: 'Study full',
    body: 'This study has reached its participant limit. Thank you for your interest!',
  },
};

/**
 * @param {object} study  row from `studies`
 * @param {object} [opts] { ignoreViewLimit: boolean }
 * @returns {{ available: boolean, reason: string|null }}
 */
export function getStudyAvailability(study, opts = {}) {
  if (!study) return { available: false, reason: 'not_found' };
  if (study.status !== 'active') return { available: false, reason: 'inactive' };
  if (!study.storage_prefix || !study.entry_file) return { available: false, reason: 'no_file' };
  if (study.expiry_type === 'date' && study.expires_at && new Date(study.expires_at).getTime() <= Date.now()) {
    return { available: false, reason: 'expired' };
  }
  if (
    !opts.ignoreViewLimit &&
    study.expiry_type === 'views' &&
    study.max_views != null &&
    study.view_count >= study.max_views
  ) {
    return { available: false, reason: 'view_limit' };
  }
  return { available: true, reason: null };
}

/**
 * Dashboard badge: "active" | "expired" | "hidden"
 */
export function getDisplayStatus(study) {
  if (study.status === 'draft' || study.status === 'archived') return 'hidden';
  const { available, reason } = getStudyAvailability(study);
  if (available) return 'active';
  if (reason === 'expired' || reason === 'view_limit') return 'expired';
  return 'hidden';
}
