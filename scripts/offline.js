/* Writes dist/sw.js after each build. The browser then keeps the whole site and its fonts, so Echo
   opens with no internet: the writing was always on this computer, now the page is too.
   With internet the newest page is always used; the kept one is only the fallback. */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const worker = (version, files, fonts) => `const SITE = 'echo-site-${version}', FONTS = 'echo-fonts-1';
const FILES = ${JSON.stringify(files)};
const SHEETS = ${JSON.stringify(fonts)};

/* Every Arabic and Latin font file of the pages, even those this visit has not needed yet. */
async function keepFonts() {
  const kept = await caches.open(FONTS);
  for (const sheet of SHEETS) {
    try {
      const answer = await fetch(sheet);
      if (!answer.ok) continue;
      const css = await answer.clone().text();
      await kept.put(sheet, answer);
      const wanted = [...css.matchAll(/\\/\\* (arabic|latin) \\*\\/[^}]*url\\((https:[^)]+)\\)/g)].map(m => m[2]);
      await Promise.all(wanted.map(async u => { if (!await kept.match(u, { ignoreVary: true })) { const f = await fetch(u); if (f.ok) await kept.put(u, f); } }));
    } catch { /* without them the system's Arabic font is used */ }
  }
}

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SITE).then(c => c.addAll(FILES)).then(() => { keepFonts(); return self.skipWaiting(); }));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(all => Promise.all(all.filter(n => n.startsWith('echo-') && n !== SITE && n !== FONTS).map(n => caches.delete(n)))).then(() => self.clients.claim()));
});

/* The page itself: the newest one, or the kept one when there is no answer in four seconds. */
async function page(request) {
  const late = new AbortController();
  const timer = setTimeout(() => late.abort(), 4000);
  try {
    const answer = await fetch(request, { signal: late.signal });
    if (answer.status < 500) return answer;
  } catch { /* no internet */ } finally { clearTimeout(timer); }
  return (await caches.open(SITE)).match('/', { ignoreVary: true });
}

self.addEventListener('fetch', e => {
  const { request } = e, url = new URL(request.url);
  if (request.method !== 'GET') return;
  if (/^fonts\\.(googleapis|gstatic)\\.com$/.test(url.hostname)) {
    e.respondWith(caches.open(FONTS).then(async c => await c.match(request.url, { ignoreVary: true }) || fetch(request).then(r => { if (r.ok) c.put(request, r.clone()); return r; })));
    return;
  }
  if (url.origin !== location.origin || url.pathname.startsWith('/EchoSetup')) return;   // the helper and the server are never kept
  if (request.mode === 'navigate') { e.respondWith(page(request)); return; }
  if (request.cache === 'no-store') return;   // SiteUpdate asking what is published
  if (FILES.includes(url.pathname)) e.respondWith(caches.open(SITE).then(async c => await c.match(url.pathname, { ignoreVary: true }) || fetch(request)));
});
`;

const every = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap(f => (f.isDirectory() ? every(join(dir, f.name)) : [join(dir, f.name)]));

export default function offline() {
  let out = 'dist';
  return {
    name: 'echo-offline',
    apply: 'build',
    configResolved(config) { out = config.build.outDir; },
    closeBundle() {
      const files = every(out).filter(f => !/sw\.js$|\.map$|EchoSetup/.test(f));
      const text = files.filter(f => /\.(css|html)$/.test(f)).map(f => readFileSync(f, 'utf8')).join('\n').replaceAll('&amp;', '&');
      const fonts = [...new Set(text.match(/https:\/\/fonts\.googleapis\.com\/css2\?[^"')\s]+/g) || [])];
      const hash = createHash('sha256');
      files.sort().forEach(f => hash.update(f).update(readFileSync(f)));
      const paths = files.map(f => `/${relative(out, f).replaceAll('\\', '/')}`).filter(p => p !== '/index.html');
      writeFileSync(join(out, 'sw.js'), worker(hash.digest('hex').slice(0, 12), ['/', ...paths], fonts));
    }
  };
}
