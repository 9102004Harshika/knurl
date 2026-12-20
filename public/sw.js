self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { notification: { body: event.data ? event.data.text() : "" } };
  }

  const notification = payload.notification || {};
  const data = payload.data || {};
  const fcmOptions = (payload.fcmOptions && payload.fcmOptions.link) || "";
  const title = notification.title || data.title || "Maison Knurl · Order Update";
  const body =
    notification.body ||
    data.message ||
    payload.body ||
    "There is a new update for your order.";
  const orderId = data.orderId || "";
  const url =
    data.url ||
    fcmOptions ||
    (orderId ? `/orders?highlight=${encodeURIComponent(orderId)}` : "/orders");

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: notification.icon || "/icons/knurl-192.png",
      badge: notification.badge || "/icons/knurl-badge-72.png",
      vibrate: notification.vibrate || [160, 80, 160, 80, 260],
      silent: false,
      tag: notification.tag || orderId || "knurl-order-update",
      renotify: notification.renotify ?? true,
      data: { url, orderId },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const rawUrl = (event.notification.data && event.notification.data.url) || "/orders";
  let targetUrl = "/orders";
  try {
    const resolved = new URL(rawUrl, self.location.origin);
    if (resolved.origin === self.location.origin) {
      targetUrl = resolved.pathname + resolved.search + resolved.hash;
    }
  } catch {
    targetUrl = "/orders";
  }

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clients) => {
        for (const client of clients) {
          if ("focus" in client) {
            if ("navigate" in client) {
              client.navigate(targetUrl);
            }
            return client.focus();
          }
        }
        return self.clients.openWindow(targetUrl);
      })
  );
});
