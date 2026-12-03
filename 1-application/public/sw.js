// sw.js : le « service worker » qui rend Yaqadha installable et utilisable avec un réseau faible.
// Règle simple : l'application (pages, scripts, styles, icônes) est gardée en cache ;
// les données médicales (Supabase) ne sont JAMAIS mises en cache, elles viennent toujours du serveur.
const CACHE = 'yaqadha-v2'; // nouveau nom : les téléphones jettent l'ancien cache et prennent le nouveau style

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(['/', '/manifest.webmanifest', '/icone-192.png'])));
  self.skipWaiting();
});

// Une nouvelle version efface les anciens caches
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(cles => Promise.all(cles.filter(c => c !== CACHE).map(c => caches.delete(c)))));
  self.clients.claim();
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return; // Supabase : pas touché

  // Pages : le réseau d'abord (version la plus récente), le cache si hors ligne
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).then(r => {
      const copie = r.clone();
      caches.open(CACHE).then(c => c.put('/', copie));
      return r;
    }).catch(() => caches.match('/')));
    return;
  }
  // Scripts, styles, icônes : le cache d'abord (leurs noms changent à chaque nouvelle version)
  e.respondWith(caches.match(e.request).then(enCache => enCache || fetch(e.request).then(r => {
    const copie = r.clone();
    caches.open(CACHE).then(c => c.put(e.request, copie));
    return r;
  })));
});
