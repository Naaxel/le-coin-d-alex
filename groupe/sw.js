// Le QG — service worker : appli installable, utilisable sans réseau (Firestore garde ses données de son côté).
// Réseau d'abord, copie gardée au bout de 3 s ou hors ligne. Ne touche qu'à ses propres caches : d'autres applis partagent ce domaine.
const CACHE = 'qg-v6', ART = 'qg-pochettes'; // les pochettes restent d'une version à l'autre
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'css/style.css', 'icons/icon-192.png', 'fonts/Barlow-Bold.ttf', 'fonts/BarlowCondensed-Bold.ttf', 'fonts/Barlow-Medium.ttf', 'js/base.js', 'js/comptes.js', 'js/scene.js', 'js/accordages.js', 'js/repertoire.js', 'js/vie.js', 'js/pistes.js', 'js/feuilles.js', 'js/admin.js', 'js/exercices.js', 'js/eleves.js', 'js/demarrage.js'];
const LIBS = ['https://unpkg.com/lucide@1.94.0/dist/umd/lucide.min.js', ...['app', 'auth', 'firestore'].map(x => `https://www.gstatic.com/firebasejs/10.14.1/firebase-${x}-compat.js`)];
const CDN = ['unpkg.com', 'www.gstatic.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'no-cache' }))).then(() => { LIBS.forEach(u => c.add(u).catch(() => {})); })).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('qg-') && n !== CACHE && n !== ART).map(n => caches.delete(n)))).then(() => self.clients.claim())));
const isArt = u => u.protocol === 'https:' && u.hostname.endsWith('.mzstatic.com');
async function art(url) {
  const c = await caches.open(ART), hit = await c.match(url); if (hit) return hit;
  const x = await fetch(url, { mode: 'cors', credentials: 'omit' });
  if (x.ok) { await c.put(url, x.clone()).catch(() => {}); const k = await c.keys(); for (const o of k.slice(0, Math.max(0, k.length - 600))) await c.delete(o); }
  return x;
}
self.addEventListener('message', e => { // pochettes du groupe, gardées d'avance pour le hors connexion
  const l = e.data && Array.isArray(e.data.art) ? e.data.art : []; e.waitUntil((async () => { for (const u of l) try { if (isArt(new URL(u))) await art(u); } catch (err) {} })());
});
let slow = 0; // le réseau n'a pas répondu à temps : on sert la copie tout de suite pendant 30 s
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url), own = u.origin === location.origin;
  if (r.method === 'GET' && isArt(u)) { e.respondWith(art(r.url).catch(() => Response.error())); return; }
  if (r.method !== 'GET' || !(own ? u.href.startsWith(self.registration.scope) : CDN.includes(u.hostname))) return; // Firebase, recherche de titres : réseau direct
  e.respondWith((async () => {
    const c = await caches.open(CACHE), key = r.mode === 'navigate' ? 'index.html' : r;
    if (!own || u.searchParams.has('v')) { const hit = await c.match(r); if (hit) return hit; } // l'adresse contient la version : la copie est la bonne
    const net = fetch(own ? new Request(r.url, { cache: 'no-cache' }) : r).then( // sans attendre les 10 min de cache de GitHub Pages
      x => { slow = 0; if (x.ok || x.type === 'opaque') c.put(key, x.clone()); return x; });
    let done = false; net.catch(() => {}).then(() => { done = true; });
    const kept = new Promise(ok => setTimeout(ok, Date.now() < slow ? 0 : 3000)).then(() => { if (!done) slow = Date.now() + 3e4; return c.match(key); });
    try { return (await Promise.race([net, kept])) || (await net); } catch (err) { return (await c.match(key)) || Response.error(); }
  })());
});
