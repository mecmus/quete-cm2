// Garde les fichiers statiques sous la main. Les appels à /api ne sont jamais interceptés.
const CACHE = "quete-statique-v1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((cles) => Promise.all(cles.filter((c) => c !== CACHE).map((c) => caches.delete(c)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api") || url.pathname === "/healthz" || e.request.headers.has("range")) return;
  // Le réseau d'abord : on ne reste jamais sur une ancienne version. Le cache sert hors connexion.
  e.respondWith(
    fetch(e.request)
      .then((rep) => {
        if (rep.status === 200) {
          const copie = rep.clone();
          e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copie)));
        }
        return rep;
      })
      .catch(async () => (await caches.match(e.request)) ?? Response.error()),
  );
});
