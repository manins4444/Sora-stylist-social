self.addEventListener("push", (event) => {
  let payload = { title: "Salon Sora", body: "Take a before photo of your next client", url: "/today" };
  try {
    payload = { ...payload, ...event.data.json() };
  } catch {
    // Keep the generic reminder if the payload is empty.
  }
  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      data: { url: payload.url },
      icon: "/icons/icon-192.png",
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = event.notification.data?.url || "/today";
  event.waitUntil(self.clients.openWindow(url));
});
