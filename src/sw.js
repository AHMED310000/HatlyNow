// Hatly Now service worker: shows push notifications and routes taps to the order.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(clients.claim()));
self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json(); } catch (_) {}
  e.waitUntil((async () => {
    const cs = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (cs.some(c => c.visibilityState === 'visible' && c.focused)) return;   // app is open: live updates already show it
    await self.registration.showNotification(d.title || 'حتلي ناو', { body: d.body || '', tag: d.tag, renotify: !!d.tag, lang: 'ar', dir: 'rtl', icon: '/icon-192.png', badge: '/icon-192.png', data: { url: d.url || '/' } });
  })());
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/';
  e.waitUntil((async () => {
    const cs = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of cs) { if ('focus' in c) { await c.focus(); c.postMessage({ open: url }); return; } }
    await clients.openWindow(url);
  })());
});
