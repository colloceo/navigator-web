/* TinyDrop driver alerts: imported into the generated service worker (workbox importScripts). */
/* global self, clients */

self.addEventListener('push', (event) => {
  let alert = {};
  try {
    alert = event.data ? event.data.json() : {};
  } catch (e) {
    alert = { title: 'TinyDrop', body: event.data ? event.data.text() : '' };
  }

  const title = alert.title || 'TinyDrop';
  const options = {
    body: alert.body || '',
    tag: alert.id || undefined,
    renotify: Boolean(alert.urgent),
    requireInteraction: Boolean(alert.urgent),
    vibrate: alert.urgent ? [300, 120, 300, 120, 300] : [200],
    icon: '/brand/icon-192.png',
    badge: '/brand/favicon.png',
    data: { url: alert.url || '/school' },
  };

  event.waitUntil(
    Promise.all([
      self.registration.showNotification(title, options),
      // An open app refreshes its inbox and shows the banner straight away.
      clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => list.forEach((c) => c.postMessage({ type: 'tinydrop-alert', alert }))),
    ])
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/school';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ('focus' in c) {
          c.navigate ? c.navigate(url).catch(() => undefined) : c.postMessage({ type: 'tinydrop-open', url });
          return c.focus();
        }
      }
      return clients.openWindow(url);
    })
  );
});
