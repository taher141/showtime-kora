/* Showtime Kora — FCM service worker (background push) */
importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: "AIzaSyBaCSKjngxUrCPjzMSJmpEtqPxkG-n1jK4",
  appId: "1:174459325225:web:2a3ea7888c9134e5fa4538",
  projectId: "showtime-kora",
  messagingSenderId: "174459325225"
});

var messaging = firebase.messaging();

messaging.onBackgroundMessage(function (payload) {
  var d = (payload && payload.data) || {};
  var n = (payload && payload.notification) || {};
  var title = d.title || n.title || 'هدف!';
  var body  = d.body  || n.body  || '';
  return self.registration.showNotification(title, {
    body: body,
    icon: '/icon-192.png.jpg',
    badge: '/icon-192.png.jpg',
    tag: d.tag || ('goal-' + Date.now()),
    renotify: true,
    dir: 'rtl',
    lang: 'ar',
    vibrate: [120, 60, 120],
    data: { url: d.url || '/' }
  });
});

self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var url = (e.notification.data && e.notification.data.url) || '/';
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (c.url.indexOf(self.location.origin) === 0) { try { c.navigate(url); } catch (x) {} return c.focus(); }
    }
    return clients.openWindow(url);
  }));
});
