/* TC Tacos Manager service worker: opens the app without a connection and
   shows push notifications. Business data (/api) is never stored here. */
const CACHE = 'tcm-v6';
const SHELL = ['/manager', '/manager/app.css', '/manager/app.js', '/manager/ui.js', '/manager/es.js', '/manager/statement.js', '/manager/settings.js', '/manager/app.webmanifest', '/manager/icon-192.png', '/assets/fonts/figtree-latin.woff2', '/assets/fonts/fraunces-latin.woff2'];

self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('tcm-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  const key = e.request.mode === 'navigate' ? '/manager' : url.pathname;
  if (!SHELL.includes(key)) return;
  // Newest version first; the saved copy only when offline.
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok && !r.redirected) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(key, copy))); }
    return r;
  }).catch(() => caches.match(key).then((r) => r || Response.error())));
});
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data.json(); } catch { /* shown with the default text */ }
  e.waitUntil(self.registration.showNotification(d.title || 'TC Tacos', { body: d.body || '', tag: d.tag, icon: '/manager/icon-192.png', data: { link: d.link } }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const link = String(e.notification.data?.link || '');
  const url = link.startsWith('/manager') ? link : '/manager';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (all) => {
    const open = all.find((c) => new URL(c.url).pathname.startsWith('/manager'));
    if (!open) return self.clients.openWindow(url);
    await open.focus();
    return open.navigate(url).catch(() => undefined);
  }));
});
