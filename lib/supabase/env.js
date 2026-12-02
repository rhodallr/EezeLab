/**
 * Supabase environment variables.
 *
 * Accepts both naming schemes:
 *  • New (set automatically by the Supabase ↔ Vercel integration):
 *      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY
 *  • Legacy (copied by hand from Supabase → Settings → API):
 *      NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY
 *
 * NEXT_PUBLIC_* values must be referenced literally so Next.js can inline them
 * into browser code at build time.
 */
// Only NEXT_PUBLIC_* names are used here: the browser can't see any others, so
// falling back to server-only names would make sign-in fail in the browser.
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;

export const SUPABASE_PUBLIC_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/** Server only. */
export function getServiceKey() {
  return process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
}

export function hasPublicConfig() {
  return Boolean(SUPABASE_URL && SUPABASE_PUBLIC_KEY);
}

/** Server only: names of missing required settings, for the setup screen. */
export function getMissingConfig() {
  const missing = [];
  if (!SUPABASE_URL) missing.push('NEXT_PUBLIC_SUPABASE_URL');
  if (!SUPABASE_PUBLIC_KEY) missing.push('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (or NEXT_PUBLIC_SUPABASE_ANON_KEY)');
  if (!getServiceKey()) missing.push('SUPABASE_SECRET_KEY (or SUPABASE_SERVICE_ROLE_KEY)');
  return missing;
}

/** Public URL of the site: explicit setting, else Vercel's production domain. */
export function getSiteUrl(fallbackOrigin) {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL;
  if (explicit) return explicit.replace(/\/$/, '');
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return fallbackOrigin;
}
