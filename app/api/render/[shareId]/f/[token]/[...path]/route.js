import { servePrototype } from '@/lib/serve-prototype';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * GET /api/render/:shareId/f/:token/<path>
 * Serves assets (CSS, JS, images, extra HTML pages) from zipped prototype bundles.
 * The token lives in the path because the sandboxed iframe has an opaque origin and
 * cannot send cookies.
 */
export async function GET(request, { params }) {
  const segments = (params.path || []).map((s) => {
    try {
      return decodeURIComponent(s);
    } catch {
      return s;
    }
  });
  const trailingSlash = new URL(request.url).pathname.endsWith('/');
  const path = segments.join('/') + (trailingSlash ? '/' : '');
  return servePrototype({ shareId: params.shareId, token: params.token, path });
}
