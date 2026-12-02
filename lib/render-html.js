import { SANDBOX_DIRECTIVES } from '@/lib/sandbox';

/**
 * Server-side helpers for serving uploaded prototypes.
 */

// Prototypes run in a sandboxed, opaque-origin iframe (no allow-same-origin), which
// protects researcher sessions from untrusted HTML. In an opaque origin, touching
// localStorage / sessionStorage / document.cookie throws a SecurityError and breaks many
// prototypes. This shim swaps in in-memory versions. localStorage is mirrored into
// window.name so state survives page-to-page navigation inside multi-page prototypes.
const STORAGE_SHIM = `(function(){
  var KEY='__ezl_ls__:';
  function memoryStorage(persist){
    var d={};
    if(persist){try{if(typeof window.name==='string'&&window.name.indexOf(KEY)===0){d=JSON.parse(window.name.slice(KEY.length))||{};}}catch(e){d={};}}
    function save(){if(persist){try{window.name=KEY+JSON.stringify(d);}catch(e){}}}
    var api={
      getItem:function(k){k=String(k);return Object.prototype.hasOwnProperty.call(d,k)?d[k]:null;},
      setItem:function(k,v){d[String(k)]=String(v);save();},
      removeItem:function(k){delete d[String(k)];save();},
      clear:function(){d={};save();},
      key:function(i){var ks=Object.keys(d);return i<ks.length?ks[i]:null;}
    };
    Object.defineProperty(api,'length',{get:function(){return Object.keys(d).length;}});
    return api;
  }
  [['localStorage',true],['sessionStorage',false]].forEach(function(p){
    try{window[p[0]].getItem('__ezl_probe__');}
    catch(e){try{Object.defineProperty(window,p[0],{value:memoryStorage(p[1]),configurable:true});}catch(_){}}
  });
  try{void document.cookie;}
  catch(e){
    var jar={};
    try{Object.defineProperty(document,'cookie',{configurable:true,
      get:function(){return Object.keys(jar).map(function(k){return k+'='+jar[k];}).join('; ');},
      set:function(v){var pair=String(v).split(';')[0];var i=pair.indexOf('=');if(i>0){jar[pair.slice(0,i).trim()]=pair.slice(i+1).trim();}}
    });}catch(_){}
  }
})();`;

function escapeAttr(value) {
  return String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

/**
 * Injects <base href> (so relative asset URLs resolve to the signed asset route)
 * and the storage shim at the very top of <head>.
 */
export function prepareHtml(html, baseHref) {
  const injection = `<base href="${escapeAttr(baseHref)}"><script>${STORAGE_SHIM}</script>`;

  const headMatch = html.match(/<head(\s[^>]*)?>/i);
  if (headMatch) {
    const idx = headMatch.index + headMatch[0].length;
    return html.slice(0, idx) + injection + html.slice(idx);
  }
  const htmlMatch = html.match(/<html(\s[^>]*)?>/i);
  if (htmlMatch) {
    const idx = htmlMatch.index + htmlMatch[0].length;
    return html.slice(0, idx) + `<head>${injection}</head>` + html.slice(idx);
  }
  const doctypeMatch = html.match(/<!doctype[^>]*>/i);
  if (doctypeMatch) {
    const idx = doctypeMatch.index + doctypeMatch[0].length;
    return html.slice(0, idx) + `<head>${injection}</head>` + html.slice(idx);
  }
  return `<head>${injection}</head>` + html;
}

export { SANDBOX_DIRECTIVES };

/** Headers for every prototype response. */
export function prototypeHeaders(contentType) {
  return {
    'Content-Type': contentType,
    'Content-Security-Policy': `sandbox ${SANDBOX_DIRECTIVES}; frame-ancestors 'self'`,
    'X-Frame-Options': 'SAMEORIGIN',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'private, no-store, max-age=0',
    'X-Robots-Tag': 'noindex, nofollow',
    'Referrer-Policy': 'no-referrer',
  };
}

/** Normalises and validates a relative asset path (blocks traversal). */
export function safeJoin(...parts) {
  const segments = [];
  for (const part of parts.join('/').split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') return null;
    segments.push(part);
  }
  return segments.join('/');
}

export function dirname(path) {
  const i = path.lastIndexOf('/');
  return i === -1 ? '' : path.slice(0, i);
}
