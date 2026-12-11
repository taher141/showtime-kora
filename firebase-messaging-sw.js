/* Showtime Kora — push service worker (goal notifications) */
self.addEventListener('install', function (e) { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });

self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { try { d = { body: e.data.text() }; } catch (y) { d = {}; } }
  var title = d.title || 'هدف!';
  var body = d.body || '';
  e.waitUntil(self.registration.showNotification(title, {
    body: body,
    icon: '/icon-192.png.jpg',
    badge: '/icon-192.png.jpg',
    tag: d.tag || ('goal-' + Date.now()),
    renotify: true,
    dir: 'rtl',
    lang: 'ar',
    vibrate: [120, 60, 120],
    data: { url: d.url || '/' }
  }));
});

self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var url = (e.notification.data && e.notification.data.url) || '/';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (c.url.indexOf(self.location.origin) === 0) { try { c.navigate(url); } catch (x) {} return c.focus(); }
    }
    return self.clients.openWindow(url);
  }));
});
