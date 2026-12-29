// The studio app on the phone: notifications, and a copy of the page's own files so that it opens at once. No data of his is kept here.
const SHELL = 'studio-v572361e46', FILES = ['studio.html', 'studio.css', 'studio.js', 'style.css', 'source.js', 'config.js', 'fonts/noto-sans-hebrew-var-hebrew.woff2', 'fonts/dm-sans-latin-400.woff2', 'fonts/dm-sans-latin-600.woff2', 'fonts/frank-ruhl-medium.woff2'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).catch(async e => { await caches.delete(SHELL); throw e; })); }); // all of one version, or none
self.addEventListener('activate', e => e.waitUntil(Promise.all([self.clients.claim(), caches.keys().then(all => Promise.all(all.filter(k => k.startsWith('studio-') && k !== SHELL).map(k => caches.delete(k))))])));
const isStudio = u => new URL(u).pathname.endsWith('/studio.html');
self.addEventListener('fetch', e => { const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (e.request.mode === 'navigate') { if (isStudio(u.href)) e.respondWith(caches.open(SHELL).then(c => c.match('studio.html')).then(r => r ?? fetch(e.request))); return; }
  const name = u.pathname.slice(new URL(self.registration.scope).pathname.length); if (!FILES.includes(name)) return;
  e.respondWith((async () => { const page = await self.clients.get(e.clientId || e.resultingClientId); const hit = page && isStudio(page.url) ? await (await caches.open(SHELL)).match(name) : null; return hit ?? fetch(e.request); })()); }); // the household's page always takes its files from the network
self.addEventListener('push', e => { let n = {}; try { n = e.data.json(); } catch { /* shown as is */ }
  e.waitUntil(self.registration.showNotification(n.title ?? 'הסטודיו', { body: n.body ?? 'משהו חדש מחכה לך', tag: n.key ?? undefined, icon: 'studio-192.png', lang: 'he', dir: 'rtl', data: /^#(?:[pd]\d+|t\/\d+|leads|chats?)?$/.test(n.at ?? '') ? n.at : '#' })); });
self.addEventListener('notificationclick', e => { e.notification.close(); const url = new URL(`studio.html${e.notification.data ?? ''}`, self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async all => { const c = all.find(x => isStudio(x.url)); if (!c) return self.clients.openWindow(url); await c.focus(); c.postMessage({ go: new URL(url).hash || '#' }); })); });
