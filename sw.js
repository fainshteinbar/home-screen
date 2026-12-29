// The studio app on the phone. It only shows notifications and opens the right place; it keeps no copy of anything.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => { let n = {}; try { n = e.data.json(); } catch { /* shown as is */ }
  e.waitUntil(self.registration.showNotification(n.title ?? 'הסטודיו', { body: n.body ?? 'משהו חדש מחכה לך', tag: n.key ?? undefined, icon: 'studio-192.png', lang: 'he', dir: 'rtl', data: /^#(?:p\d+|leads)?$/.test(n.at ?? '') ? n.at : '#' })); });
self.addEventListener('notificationclick', e => { e.notification.close(); const url = new URL(`studio.html${e.notification.data ?? ''}`, self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async all => { const c = all.find(x => new URL(x.url).pathname.endsWith('/studio.html')); if (!c) return self.clients.openWindow(url); await c.focus(); c.postMessage({ go: new URL(url).hash || '#' }); })); });
