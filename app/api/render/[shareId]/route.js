import { servePrototype } from '@/lib/serve-prototype';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * GET /api/render/:shareId?t=<render-token>
 *
 * Serves the study's entry HTML with Content-Type: text/html after validating:
 *   • the short-lived signed render token (issued only after the participant passed
 *     the access gate — passcode, status, expiry and view limit — or to a signed-in
 *     researcher for preview), and
 *   • that the study is still Active and not past its expiry date.
 *
 * The response carries a CSP `sandbox` directive and `frame-ancestors 'self'`, and a
 * <base href> pointing at /api/render/:shareId/f/:token/ so relative assets in zipped
 * bundles resolve through the same validation.
 */
export async function GET(request, { params }) {
  const token = new URL(request.url).searchParams.get('t');
  return servePrototype({ shareId: params.shareId, token, path: null });
}
