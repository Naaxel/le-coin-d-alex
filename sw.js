// Le coin d'Alex — service worker : rend l'appli installable et utilisable hors ligne.
// - « coquille » (page, scripts, styles, icônes) : un cache par version, remplacé à chaque mise à jour
// - sons et bibliothèques : un cache durable, gardé d'une version à l'autre (pas de re-téléchargement)
// Les appels aux IA, à YouTube et à Firebase (données) ne sont jamais mis en cache.
const VERSION = 'coin-alex-v28';
const SHELL_CACHE = 'coin-alex-shell-' + VERSION;
const ASSET_CACHE = 'coin-alex-assets-v1';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png',
  './css/tailwind.css', './css/app.css', './css/v2.css',
  './js/01-base.js', './js/02-metronome.js', './js/03-accordeur.js', './js/04-fiche.js', './js/05-piano.js', './js/06-bibliotheque-cours.js', './js/07-comptes.js', './js/08-suivi.js', './js/08b-repertoire.js', './js/09-jams-lecteur.js'];
// Préchargés en arrière-plan à l'installation, pour que l'appli marche hors ligne dès la 1re visite
const WARM = [
  'https://unpkg.com/lucide@1.94.0/dist/umd/lucide.min.js',
  'https://cdn.jsdelivr.net/npm/soundfont-player@0.12.0/dist/soundfont-player.min.js',
  'https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js',
  'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth-compat.js',
  'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore-compat.js',
  './sounds/acoustic-kit.json',
  './sounds/acoustic_guitar_steel-mp3.js'
];
const CDN = ['unpkg.com', 'cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com', 'www.gstatic.com'];
const isAsset = url => url.origin !== self.location.origin || url.pathname.includes('/sounds/');

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL_CACHE).then(c => c.addAll(SHELL)).then(() => {
    // sans attendre : bibliothèques et sons principaux
    caches.open(ASSET_CACHE).then(c => Promise.all(WARM.map(u => c.match(u).then(hit => hit || fetch(u, { mode: u.startsWith('http') ? 'cors' : 'same-origin' }).then(r => (r.ok ? c.put(u, r) : null)).catch(() => null)))));
    return self.skipWaiting();
  }));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== SHELL_CACHE && k !== ASSET_CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const same = url.origin === self.location.origin;
  if (!same && !CDN.includes(url.hostname)) return; // IA, YouTube, Firebase… : réseau direct
  // Page : réseau d'abord (dernière version), mais pas plus de 3,5 s : sinon la version gardée (réseau faible en répète)
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      const cache = await caches.open(SHELL_CACHE);
      const net = fetch(req).then(r => { if (r.ok) cache.put('./index.html', r.clone()); return r; });
      const slow = new Promise(res => setTimeout(res, 3500)).then(() => cache.match('./index.html'));
      try { return (await Promise.race([net, slow])) || (await net); }
      catch (err) { return (await cache.match('./index.html')) || (await caches.match('./')) || Response.error(); }
    })());
    return;
  }
  // Fichiers : cache d'abord, mis à jour en arrière-plan
  e.respondWith(caches.open(isAsset(url) ? ASSET_CACHE : SHELL_CACHE).then(async cache => {
    const hit = await cache.match(req) || (isAsset(url) ? null : await caches.match(req));
    const net = fetch(req).then(r => { if (r.ok || r.type === 'opaque') cache.put(req, r.clone()); return r; }).catch(() => hit || Response.error());
    return hit || net;
  }));
});
