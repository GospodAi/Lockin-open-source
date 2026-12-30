/* Native Web Push Service Worker for LOCKIN Squad */

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let raw = {};
  try {
    raw = event.data ? event.data.json() : {};
  } catch {
    const text = event.data ? event.data.text() : '';
    raw = text ? { data: { body: text } } : {};
  }

  const d = raw.data || raw.notification || {};
  const fallbackNotification = raw.notification || {};

  const title = d.title || fallbackNotification.title || 'LOCKIN Squad';
  const body = d.body || fallbackNotification.body || '';
  const tag = d.tag || 'lockin-squad';
  const url = d.url || '/';

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      tag,
      renotify: false,
      icon: '/icon-192x192.png',
      data: { url },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const destination = event.notification.data?.url;
  let targetUrl = new URL('/', self.location.origin);
  try {
    const candidate = new URL(destination || '/', self.location.origin);
    if (candidate.origin === self.location.origin) targetUrl = candidate;
  } catch {
    // Use the app home page for malformed URLs.
  }

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if ('focus' in client) {
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl.href);
        }
        return undefined;
      })
  );
});
