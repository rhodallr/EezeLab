'use client';

import JSZip from 'jszip';
import { getMimeType, isHtmlPath } from '@/lib/mime';
import { BUCKET } from '@/lib/storage-constants';

export { BUCKET };
const MAX_SINGLE_HTML = 50 * 1024 * 1024; // 50 MB
const MAX_ZIP_TOTAL = 200 * 1024 * 1024; // 200 MB uncompressed
const MAX_ZIP_FILES = 1000;

const IGNORED = [/^__MACOSX\//, /(^|\/)\.DS_Store$/, /(^|\/)Thumbs\.db$/, /(^|\/)\.git\//];

/**
 * Reads a dropped .html or .zip file and returns an upload plan:
 * { files: [{ path, blob, contentType }], entry, fileName, totalSize, fileCount }
 */
export async function preparePrototype(file) {
  const name = file.name || 'prototype';
  const lower = name.toLowerCase();

  if (lower.endsWith('.html') || lower.endsWith('.htm')) {
    if (file.size > MAX_SINGLE_HTML) throw new Error('HTML files must be 50 MB or smaller.');
    return {
      files: [{ path: 'index.html', blob: file, contentType: 'text/html; charset=utf-8' }],
      entry: 'index.html',
      fileName: name,
      totalSize: file.size,
      fileCount: 1,
    };
  }

  if (!lower.endsWith('.zip')) {
    throw new Error('Upload a standalone .html file or a .zip bundle that contains an index.html.');
  }

  let zip;
  try {
    zip = await JSZip.loadAsync(file);
  } catch {
    throw new Error('That .zip file could not be read. Try re-exporting it.');
  }

  let entries = Object.values(zip.files).filter(
    (f) => !f.dir && !IGNORED.some((re) => re.test(f.name))
  );
  if (entries.length === 0) throw new Error('The .zip bundle is empty.');
  if (entries.length > MAX_ZIP_FILES) throw new Error(`The .zip bundle has more than ${MAX_ZIP_FILES} files.`);

  // Strip a shared top-level folder (common when zipping a folder).
  const paths = entries.map((e) => e.name.replace(/\\/g, '/'));
  const firstSegs = new Set(paths.map((p) => (p.includes('/') ? p.split('/')[0] : '')));
  const stripRoot = firstSegs.size === 1 && !firstSegs.has('') ? `${[...firstSegs][0]}/` : '';

  const normalised = entries.map((e) => ({
    zipEntry: e,
    path: e.name.replace(/\\/g, '/').slice(stripRoot.length),
  }));

  for (const item of normalised) {
    if (item.path.split('/').some((seg) => seg === '..')) {
      throw new Error('The .zip bundle contains unsafe file paths.');
    }
  }

  const htmlFiles = normalised.filter((f) => isHtmlPath(f.path));
  if (htmlFiles.length === 0) throw new Error('No .html file was found in the .zip bundle.');

  const depth = (p) => p.split('/').length;
  const indexFiles = htmlFiles
    .filter((f) => /(^|\/)index\.html?$/i.test(f.path))
    .sort((a, b) => depth(a.path) - depth(b.path));

  let entry;
  if (indexFiles.length > 0) entry = indexFiles[0].path;
  else if (htmlFiles.length === 1) entry = htmlFiles[0].path;
  else {
    throw new Error(
      'The .zip contains several HTML files but no index.html. Rename the starting page to index.html and re-zip.'
    );
  }

  const files = [];
  let totalSize = 0;
  for (const item of normalised) {
    const data = await item.zipEntry.async('uint8array');
    totalSize += data.byteLength;
    if (totalSize > MAX_ZIP_TOTAL) throw new Error('The unzipped bundle is larger than 200 MB.');
    const contentType = getMimeType(item.path);
    files.push({ path: item.path, blob: new Blob([data], { type: contentType }), contentType });
  }

  return { files, entry, fileName: name, totalSize, fileCount: files.length };
}

function encodePath(path) {
  return path
    .split('/')
    .map((seg) => seg.replace(/[^\w.\-()@+~ ]/g, '_'))
    .join('/');
}

/**
 * Uploads every file of a prepared prototype to prototypes/<studyId>/v<timestamp>/…
 * Returns { prefix, entry } to save on the study row.
 */
export async function uploadPrototype(supabase, studyId, plan, onProgress) {
  const prefix = `${studyId}/v${Date.now()}`;
  const queue = plan.files.map((f) => ({ ...f, safePath: encodePath(f.path) }));
  let done = 0;
  const total = queue.length;
  onProgress?.(0, total);

  const worker = async () => {
    while (queue.length) {
      const item = queue.shift();
      const { error } = await supabase.storage.from(BUCKET).upload(`${prefix}/${item.safePath}`, item.blob, {
        contentType: item.contentType,
        upsert: true,
        cacheControl: '3600',
      });
      if (error) throw new Error(`Upload failed for ${item.path}: ${error.message}`);
      done += 1;
      onProgress?.(done, total);
    }
  };

  await Promise.all(Array.from({ length: Math.min(4, total) }, worker));
  return { prefix, entry: encodePath(plan.entry) };
}

/** Recursively lists every object path under a storage folder. */
async function listAllPaths(supabase, folder) {
  const out = [];
  const stack = [folder];
  while (stack.length) {
    const dir = stack.pop();
    let offset = 0;
    for (;;) {
      const { data, error } = await supabase.storage.from(BUCKET).list(dir, { limit: 1000, offset });
      if (error) throw error;
      if (!data || data.length === 0) break;
      for (const item of data) {
        const full = `${dir}/${item.name}`;
        if (item.id === null || item.metadata == null) stack.push(full);
        else out.push(full);
      }
      if (data.length < 1000) break;
      offset += data.length;
    }
  }
  return out;
}

/** Deletes every file under a storage folder (e.g. an old version or a whole study). */
export async function removeFolder(supabase, folder) {
  if (!folder) return;
  const paths = await listAllPaths(supabase, folder);
  for (let i = 0; i < paths.length; i += 100) {
    const { error } = await supabase.storage.from(BUCKET).remove(paths.slice(i, i + 100));
    if (error) throw error;
  }
}
