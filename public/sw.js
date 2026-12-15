// Service worker : permet d'installer l'application et de l'ouvrir même sans réseau.
// Les données (Supabase) ne sont jamais mises en cache : elles viennent toujours du serveur.
// Les fichiers JS/CSS produits par Vite ont un nom qui change à chaque version : ils sont mis en cache au premier chargement.
const CACHE = 'pointage-v5';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png',
               'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;
  if (url.origin !== location.origin) return; // Supabase (données, login) : toujours le réseau

  if (req.mode === 'navigate') {
    // Page : réseau d'abord (toujours la dernière version), copie en cache si hors ligne
    e.respondWith(fetch(req)
      .then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put('./', copy)); return r; })
      .catch(() => caches.match('./')));
    return;
  }
  // Fichiers de l'application : réseau d'abord, cache si hors ligne
  e.respondWith(fetch(req).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); return r; })
    .catch(() => caches.match(req)));
});
