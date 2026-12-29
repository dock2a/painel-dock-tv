/* Painel Dock Tv — service worker
   - Guarda o app no aparelho (abre offline, instalável)
   - Mostra notificação local e push (Web Push / FCM) quando chega
   Atualizar a versão do CACHE a cada publicação nova. */
const CACHE = "painel-dock-tv-v1";
const ARQUIVOS = [
  ".", "index.html", "styles.css", "app.js", "firebase-config.js",
  "manifest.webmanifest", "logo-entrada.jpg", "logo-pd.png",
  "icons/icon-96.png", "icons/icon-144.png", "icons/icon-192.png",
  "icons/icon-512.png", "icons/maskable-192.png", "icons/maskable-512.png"
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then(chaves => Promise.all(chaves.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return; // Firebase etc.: rede direto
  e.respondWith(
    fetch(e.request)
      .then(resp => {
        const copia = resp.clone();
        caches.open(CACHE).then(c => c.put(e.request, copia));
        return resp;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true })
        .then(r => r || caches.match("index.html")))
  );
});

/* Push com o app fechado (Web Push padrão ou FCM via este SW) */
self.addEventListener("push", (e) => {
  let dados = {};
  try { dados = e.data ? e.data.json() : {}; } catch { dados = { body: e.data && e.data.text() }; }
  const n = dados.notification || dados;
  const titulo = n.title || "Painel Dock Tv";
  e.waitUntil(self.registration.showNotification(titulo, {
    body: n.body || "Tem lembrete no painel para você.",
    icon: "icons/icon-192.png",
    badge: "icons/icon-96.png",
    lang: "pt-BR",
    data: { url: (dados.data && dados.data.url) || "." }
  }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const destino = (e.notification.data && e.notification.data.url) || ".";
  e.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then(janelas => {
      for (const j of janelas) if ("focus" in j) return j.focus();
      return clients.openWindow(destino);
    })
  );
});
