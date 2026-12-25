/* Fonctionnement hors connexion. Changez VERSION à chaque nouvelle mise en ligne. */
const VERSION = "riposte-v1";
const FICHIERS = ["./","index.html","style.css","config.js","lecture.js","carte.js","base.js","graphiques.js","app.js","lib/fflate.js","lib/supabase.js","manifest.webmanifest","icons/icon-192.png","polices/inter-latin-400-normal.woff2","polices/inter-latin-500-normal.woff2","polices/inter-latin-600-normal.woff2","polices/sora-latin-600-normal.woff2"];
self.addEventListener("install", e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FICHIERS)).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith("riposte-") && x !== VERSION).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url); if (e.request.method !== "GET" || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(VERSION).then(x => x.put(e.request, c)); } return r; }).catch(() => caches.match(e.request, {ignoreSearch:true}).then(r => r || (e.request.mode === "navigate" ? caches.match("index.html") : Response.error()))));
});
