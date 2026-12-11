/* Hors ligne : l'appli et les données en cache dès l'installation ; les tuiles de carte vues sont gardées (au plus 800). */
const VERSION = 'roma-v4';
const TUILES = 'roma-tuiles';
const COQUILLE = ['./', 'index.html', 'css/style.css', 'js/app.js', 'vendor/leaflet/leaflet.js', 'vendor/leaflet/leaflet.css',
  'data/lieux.json', 'data/programme.json', 'data/trajets.json', 'data/pratique.json', 'manifest.webmanifest',
  'img/icone-180.png', 'img/icone-192.png', 'img/icone-512.png'];

self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(COQUILLE))); self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION && k !== TUILES).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
async function rogner() { const c = await caches.open(TUILES); const ks = await c.keys(); for (const k of ks.slice(0, Math.max(0, ks.length - 800))) await c.delete(k); }

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (u.hostname === 'tile.openstreetmap.org') {          // tuiles : cache d'abord
    e.respondWith(caches.open(TUILES).then(async c => {
      const r = await c.match(e.request); if (r) return r;
      const n = await fetch(e.request); if (n.ok) { c.put(e.request, n.clone()); rogner(); } return n;
    }));
    return;
  }
  if (u.origin !== location.origin) return;
  // pages et données : réseau d'abord (pour les mises à jour), cache si hors ligne
  e.respondWith(fetch(e.request).then(r => { if (r.ok) caches.open(VERSION).then(c => c.put(e.request, r.clone())); return r; })
    .catch(() => caches.match(e.request, {ignoreSearch: true}).then(r => r || caches.match('index.html'))));
});
