import { createAdminClient } from '@/lib/supabase/server';
import { getStudyAvailability, UNAVAILABLE_COPY } from '@/lib/availability';
import { verifyRenderToken } from '@/lib/signing';
import { getMimeType, isHtmlPath } from '@/lib/mime';
import { dirname, prepareHtml, prototypeHeaders, safeJoin } from '@/lib/render-html';
import { BUCKET } from '@/lib/storage-constants';

function errorPage(status, title, body) {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:Inter,system-ui,sans-serif;background:#f5f6fb;color:#373c55}
.c{max-width:420px;padding:32px;text-align:center}h1{font-size:20px;color:#111326;margin:0 0 8px}p{font-size:14px;line-height:1.6;margin:0}</style></head>
<body><div class="c"><h1>${title}</h1><p>${body}</p></div></body></html>`;
  return new Response(html, { status, headers: prototypeHeaders('text/html; charset=utf-8') });
}

/**
 * Validates the render token + study state, then streams a prototype file from
 * private Supabase Storage.
 * @param {{ shareId: string, token: string|null, path: string|null }} args
 *        path = file path relative to the study's upload root; null = entry HTML
 */
export async function servePrototype({ shareId, token, path }) {
  const grant = verifyRenderToken(token, shareId);
  if (!grant) {
    return errorPage(403, 'Link expired', 'This prototype session has expired. Reload the study page to continue.');
  }

  const admin = createAdminClient();
  const { data: study } = await admin
    .from('studies')
    .select('id, status, expiry_type, expires_at, max_views, view_count, storage_prefix, entry_file')
    .eq('share_id', shareId)
    .maybeSingle();

  if (!study) return errorPage(404, UNAVAILABLE_COPY.not_found.title, UNAVAILABLE_COPY.not_found.body);

  if (grant.mode === 's') {
    // Participants: link must still be live. The view limit was enforced when their session started.
    const { available, reason } = getStudyAvailability(study, { ignoreViewLimit: true });
    if (!available) {
      const copy = UNAVAILABLE_COPY[reason] || UNAVAILABLE_COPY.inactive;
      return errorPage(410, copy.title, copy.body);
    }
  } else if (!study.storage_prefix || !study.entry_file) {
    return errorPage(404, UNAVAILABLE_COPY.no_file.title, UNAVAILABLE_COPY.no_file.body);
  }

  let relative = path == null ? study.entry_file : safeJoin(path);
  if (relative === null) return errorPage(400, 'Bad request', 'Invalid file path.');
  if (relative === '' || (path && path.endsWith('/'))) relative = safeJoin(relative, 'index.html');

  const { data: blob, error } = await admin.storage.from(BUCKET).download(`${study.storage_prefix}/${relative}`);
  if (error || !blob) {
    return new Response('Not found', { status: 404, headers: prototypeHeaders('text/plain; charset=utf-8') });
  }

  if (isHtmlPath(relative)) {
    const html = await blob.text();
    const dir = dirname(relative);
    const baseHref = `/api/render/${shareId}/f/${token}/${dir ? `${dir}/` : ''}`;
    return new Response(prepareHtml(html, baseHref), {
      status: 200,
      headers: prototypeHeaders('text/html; charset=utf-8'),
    });
  }

  return new Response(await blob.arrayBuffer(), {
    status: 200,
    headers: prototypeHeaders(getMimeType(relative)),
  });
}
