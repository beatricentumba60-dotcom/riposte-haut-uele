/* Fonctionnement hors connexion. À chaque nouvelle mise en ligne, changez VERSION ici et ?v= dans index.html. */
const VERSION = "riposte-v6";
const FICHIERS = ["./","index.html","style.css","config.js","lecture.js","carte.js","base.js","graphiques.js","qualite.js","piliers.js","rapports.js","jour.js","acces.js","app.js","fflate.js","supabase.js","manifest.webmanifest","icon-192.png","inter-latin-400-normal.woff2","inter-latin-500-normal.woff2","inter-latin-600-normal.woff2","sora-latin-600-normal.woff2"];
self.addEventListener("install", e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FICHIERS.map(f => new Request(f, {cache:"reload"})))).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith("riposte-") && x !== VERSION).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url); if (e.request.method !== "GET" || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request.url, {cache:"no-cache"}).then(r => { if (r.ok) { const c = r.clone(); caches.open(VERSION).then(x => x.put(e.request, c)); } return r; }).catch(() => caches.match(e.request).then(r => r || caches.match(e.request, {ignoreSearch:true})).then(r => r || (e.request.mode === "navigate" ? caches.match("index.html") : Response.error()))));
});
