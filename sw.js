/* Service worker: permite mostrar notificaciones reales de Android (se pegan en la barra de notificaciones).
   No guarda archivos ni cambia cómo funciona tu página. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
// Al tocar la notificación, vuelve a abrir la página
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
    for (const c of list) if ("focus" in c) return c.focus();
    return self.clients.openWindow("./");
  }));
});
