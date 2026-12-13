/* Entrena con Fede — service worker: notificaciones push. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { title: 'Entrena con Fede', body: event.data ? event.data.text() : '' }; }
  event.waitUntil((async () => {
    await self.registration.showNotification(data.title || 'Entrena con Fede', {
      body: data.body || '',
      icon: '/icon.svg',
      badge: '/icon.svg',
      tag: data.tag,
      renotify: data.tag === 'rest',
      vibrate: data.tag === 'rest' ? [250, 120, 250, 120, 400] : undefined,
      data: { url: data.url || '/' },
    });
    // Fin del descanso con la app a la vista: ya avisa el temporizador, así que se cierra.
    if (data.tag === 'rest') {
      const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      if (all.some((c) => c.visibilityState === 'visible')) {
        const ns = await self.registration.getNotifications({ tag: 'rest' });
        ns.forEach((n) => n.close());
      }
    }
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin).href;
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) {
      if (c.url.startsWith(self.location.origin) && 'focus' in c) { await c.focus(); if ('navigate' in c) await c.navigate(url); return; }
    }
    await self.clients.openWindow(url);
  })());
});
