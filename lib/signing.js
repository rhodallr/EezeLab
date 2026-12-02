import crypto from 'node:crypto';
import { getServiceKey } from '@/lib/supabase/env';

/**
 * HMAC signing helpers (server only) for:
 *  • participant passcode cookies   → proves the passcode was entered
 *  • participant session cookies    → links a browser to its participant_sessions row
 *  • prototype render tokens        → short-lived capability in the iframe URL, so the
 *    sandboxed (opaque-origin) prototype can load its own assets without cookies
 */

function getSecret() {
  const secret = process.env.EEZELAB_SIGNING_SECRET || getServiceKey();
  if (!secret) {
    throw new Error('Set EEZELAB_SIGNING_SECRET (or SUPABASE_SECRET_KEY) to sign participant tokens.');
  }
  return secret;
}

function b64url(input) {
  return Buffer.from(input).toString('base64url');
}

function hmac(value) {
  return crypto.createHmac('sha256', getSecret()).update(value).digest('base64url');
}

function safeEqual(a, b) {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

/** Signs a payload object with an expiry. Returns "<payload>.<signature>". */
export function signPayload(payload, ttlSeconds) {
  const body = b64url(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + ttlSeconds }));
  return `${body}.${hmac(body)}`;
}

/** Verifies a signed payload. Returns the payload object or null if invalid/expired. */
export function verifyPayload(token) {
  if (!token || typeof token !== 'string') return null;
  const dot = token.lastIndexOf('.');
  if (dot <= 0) return null;
  const body = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (!safeEqual(sig, hmac(body))) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

// ─── Cookie names ───────────────────────────────────────────────────────────
export const passcodeCookieName = (shareId) => `ezl_pass_${shareId}`;
export const sessionCookieName = (shareId) => `ezl_sess_${shareId}`;

export const PASSCODE_TTL = 60 * 60 * 24; // 24 hours
export const SESSION_TTL = 60 * 60 * 24; // 24 hours
export const RENDER_TOKEN_TTL = 60 * 60 * 12; // 12 hours

export function cookieOptions(maxAge) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge,
  };
}

/** True when the request carries a valid passcode cookie for this share link. */
export function hasValidPasscodeCookie(cookieStore, shareId) {
  const payload = verifyPayload(cookieStore.get(passcodeCookieName(shareId))?.value);
  return Boolean(payload && payload.s === shareId && payload.t === 'pass');
}

/** Returns the participant session id from the cookie, or null. */
export function readSessionCookie(cookieStore, shareId) {
  const payload = verifyPayload(cookieStore.get(sessionCookieName(shareId))?.value);
  return payload && payload.s === shareId && payload.t === 'sess' ? payload.sid : null;
}

/**
 * Render token. mode "s" = participant session, "p" = researcher preview
 * (preview bypasses status/expiry so drafts can be checked before launch).
 */
export function createRenderToken(shareId, mode) {
  return signPayload({ t: 'render', s: shareId, m: mode }, RENDER_TOKEN_TTL);
}

export function verifyRenderToken(token, shareId) {
  const payload = verifyPayload(token);
  if (!payload || payload.t !== 'render' || payload.s !== shareId) return null;
  return { mode: payload.m === 'p' ? 'p' : 's' };
}
