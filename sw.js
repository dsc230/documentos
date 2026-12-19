/* Service worker: (1) notificaciones reales de Android y (2) caché para abrir rápido, incluso sin internet.
   Al cambiar la versión de la página (?v=NN en index.html) cambia VER aquí también. */
const VER = "42", CACHE = "biblioteca-v" + VER;
const CORE = ["./", "index.html", "styles.css?v=" + VER, "app.js?v=" + VER, "boot.js?v=" + VER, "crypto.js?v=" + VER, "qr.js?v=" + VER, "zip.js?v=" + VER, "theme.js?v=" + VER, "config.js?v=" + VER, "office.js?v=" + VER, "icon-192.png", "favicon.png", "logo.png", "manifest.webmanifest", "juego.html?v=" + VER, "juego.css?v=" + VER, "juego.js?v=" + VER];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(CORE.map((u) => c.add(new Request(u, { cache: "reload" })).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin || req.headers.has("range")) return;   // solo archivos de la propia página
  if (url.pathname.includes("/data/") || url.pathname.includes("/files/")) return;                   // la lista y los archivos siempre van a internet
  if (req.mode === "navigate") return e.respondWith(navegar(req));
  e.respondWith(url.search.includes("v=") ? primeroCache(req) : cacheYActualiza(req));
});

// Páginas: internet primero (si tarda más de 3.5 s o no hay internet, usa la copia guardada)
async function navegar(req) {
  const c = await caches.open(CACHE);
  try {
    const net = await Promise.race([fetch(req), new Promise((_, no) => setTimeout(() => no(new Error("lento")), 3500))]);
    if (net.ok) c.put(req, net.clone());
    return net;
  } catch { return (await c.match(req, { ignoreSearch: true })) || (await c.match("./")) || (await c.match("index.html")) || Response.error(); }
}
// Archivos con versión (?v=): la copia guardada nunca queda vieja porque al cambiar la versión cambia la dirección
async function primeroCache(req) {
  const c = await caches.open(CACHE), hit = await c.match(req); if (hit) return hit;
  const net = await fetch(req); if (net.ok) c.put(req, net.clone()); return net;
}
// Imágenes y demás: muestra la copia al instante y la actualiza en segundo plano
async function cacheYActualiza(req) {
  const c = await caches.open(CACHE), hit = await c.match(req);
  const up = fetch(req).then((net) => { if (net.ok) c.put(req, net.clone()); return net; }).catch(() => hit);
  return hit || up;
}

// Al tocar una notificación, vuelve a abrir la página
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
    for (const c of list) if ("focus" in c) return c.focus();
    return self.clients.openWindow("./");
  }));
});
