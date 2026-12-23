/* =====================================================================
   JAMS : backing tracks YouTube pour improviser
   - « Jam du jour » : une tonalité/un style différent chaque jour, avec la gamme conseillée
   - Explorer par style + tonalité (résultats gardés 7 jours pour économiser le quota)
   - Favoris : st_bt_favs = [{ id, t, c, tag, at }]
   ===================================================================== */
const MPENTA = [0, 2, 4, 7, 9];
const JAM_DAYS = [
  { q: 'slow blues backing track A', label: 'Slow blues en La', root: 9, iv: PENTA, n: 2, scale: 'La pentatonique mineure (+ la blue note Ré♯)' },
  { q: 'funk jam backing track E minor', label: 'Funk en Mi mineur', root: 4, iv: modeIv(1), n: 3, scale: 'Mi dorien (ou Mi pentatonique mineure)' },
  { q: 'rock ballad backing track D major', label: 'Ballade rock en Ré', root: 2, iv: MPENTA, n: 2, scale: 'Ré pentatonique majeure' },
  { q: 'shuffle blues backing track E', label: 'Shuffle blues en Mi', root: 4, iv: PENTA, n: 2, scale: 'Mi pentatonique mineure' },
  { q: 'dorian groove backing track A minor', label: 'Groove dorien en La', root: 9, iv: modeIv(1), n: 3, scale: 'La dorien' },
  { q: 'hard rock backing track G', label: 'Hard rock en Sol', root: 4, iv: PENTA, n: 2, scale: 'Mi pentatonique mineure (= Sol pentatonique majeure)' },
  { q: 'mixolydian jam backing track D', label: 'Jam mixolydienne en Ré', root: 2, iv: modeIv(4), n: 3, scale: 'Ré mixolydien' },
  { q: 'minor blues backing track C', label: 'Blues mineur en Do', root: 0, iv: PENTA, n: 2, scale: 'Do pentatonique mineure' },
  { q: 'pop rock backing track C major', label: 'Pop rock en Do', root: 0, iv: MAJ, n: 3, scale: 'Do majeur' },
  { q: 'southern rock backing track A', label: 'Southern rock en La', root: 9, iv: MPENTA, n: 2, scale: 'La pentatonique majeure, mélangée à la mineure' },
  { q: 'Gilmour style backing track B minor', label: 'Ambiance Gilmour en Si mineur', root: 11, iv: PENTA, n: 2, scale: 'Si pentatonique mineure' },
  { q: 'reggae backing track G', label: 'Reggae en Sol', root: 7, iv: MPENTA, n: 2, scale: 'Sol pentatonique majeure' },
  { q: 'metal backing track E minor', label: 'Métal en Mi mineur', root: 4, iv: modeIv(5), n: 3, scale: 'Mi mineur naturel (éolien)' },
  { q: 'jazz blues backing track F', label: 'Jazz blues en Fa', root: 5, iv: modeIv(4), n: 3, scale: 'Fa mixolydien (et Fa pentatonique mineure)' },
  { q: 'acoustic ballad backing track G', label: 'Ballade acoustique en Sol', root: 7, iv: MAJ, n: 3, scale: 'Sol majeur' },
  { q: 'Santana style backing track A minor', label: 'Latin rock en La mineur', root: 9, iv: modeIv(1), n: 3, scale: 'La dorien' },
  { q: 'Texas blues backing track E', label: 'Texas blues en Mi', root: 4, iv: PENTA, n: 2, scale: 'Mi pentatonique mineure' },
  { q: 'phrygian backing track E', label: 'Ambiance espagnole en Mi phrygien', root: 4, iv: modeIv(2), n: 3, scale: 'Mi phrygien' },
  { q: 'funk rock backing track A', label: 'Funk rock en La', root: 9, iv: PENTA, n: 2, scale: 'La pentatonique mineure' },
  { q: 'emotional backing track D minor', label: 'Mélancolique en Ré mineur', root: 2, iv: modeIv(5), n: 3, scale: 'Ré mineur naturel' }
];
const JAM_STYLES = [['blues', 'Blues'], ['rock', 'Rock'], ['funk', 'Funk'], ['ballad', 'Ballade'], ['jazz', 'Jazz'], ['metal', 'Métal'], ['reggae', 'Reggae'], ['pop', 'Pop'], ['acoustic', 'Acoustique'], ['latin', 'Latin']];
const KEYS_EN = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const JAM = { tab: store.get('st_jam_tab', 'find'), style: store.get('st_jam_style', 'blues'), key: store.get('st_jam_key', ''), q: '', play: null };
const jamFavs = () => { try { return JSON.parse(store.get('st_bt_favs', '[]')) || []; } catch (e) { return []; } };
const jamIsFav = id => jamFavs().some(f => f.id === id);
function jamCacheGet(q) { try { const c = JSON.parse(localStorage.getItem('jam_cache') || '{}'); const e = c[q]; return e && Date.now() - e.at < 7 * 864e5 ? e.items : null; } catch (e) { return null; } }
function jamCachePut(q, items) { try { const c = JSON.parse(localStorage.getItem('jam_cache') || '{}'); c[q] = { at: Date.now(), items }; const ks = Object.keys(c).sort((a, b) => c[b].at - c[a].at).slice(0, 40); localStorage.setItem('jam_cache', JSON.stringify(Object.fromEntries(ks.map(k => [k, c[k]])))); } catch (e) {} }
async function ytSearch(q, n = 10) {
  const hit = jamCacheGet(q); if (hit) return hit;
  const r = await fetch(`https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&maxResults=${n}&q=${encodeURIComponent(q)}&key=${FIREBASE_CONFIG.apiKey}`);
  const j = await r.json(); if (!r.ok) throw new Error((j.error && j.error.message) || r.status);
  const dec = s => { const t = document.createElement('textarea'); t.innerHTML = s || ''; return t.value; };
  const items = (j.items || []).filter(x => x.id && x.id.videoId).map(x => ({ id: x.id.videoId, t: dec(x.snippet.title), c: dec(x.snippet.channelTitle) }));
  jamCachePut(q, items); return items;
}
const jamDayIdx = () => { const d = new Date(); return Math.floor(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / 864e5) % JAM_DAYS.length; };
function jamVideo(id, big, title) { return dockThumb(id, title || 'Backing track', big ? 'rounded-2xl' : ''); }
const jamStar = (v, tag) => `<button data-jamfav="${v.id}" data-jamt="${esc(v.t)}" data-jamc="${esc(v.c || '')}" data-jamtag="${esc(tag || '')}" class="shrink-0 w-10 h-10 rounded-xl border ${jamIsFav(v.id) ? 'border-amber-400/50 bg-amber-500/15 text-amber-300' : 'border-white/15 bg-white/5 text-white/50'} text-lg" aria-label="${jamIsFav(v.id) ? 'Retirer des favoris' : 'Ajouter aux favoris'}">${jamIsFav(v.id) ? '★' : '☆'}</button>`;
const jamCard = (v, tag) => `<div class="card overflow-hidden min-w-0">${jamVideo(v.id, false, v.t)}<div class="p-3 flex items-center gap-2"><div class="min-w-0 flex-1"><div class="text-sm font-semibold line-clamp-2">${esc(v.t)}</div><div class="text-[12px] text-white/45 truncate">${esc(v.c || '')}${tag ? ' · ' + esc(tag) : ''}</div></div>${jamStar(v, tag)}</div></div>`;
async function renderJamDay() {
  const box = $('#jamDay'), J = JAM_DAYS[jamDayIdx()];
  let v = null; try { v = (await ytSearch(J.q, 5))[0]; } catch (e) {}
  const ns = seq(J.iv, J.root, 0, J.n);
  box.innerHTML = `<div class="rounded-3xl border border-red-500/30 bg-gradient-to-br from-red-950/50 to-black/40 p-4 sm:p-5 overflow-hidden min-w-0">
    <div class="text-[11px] font-bold uppercase tracking-[.15em] text-red-300">🎸 Jam du jour</div>
    <h3 class="text-xl font-extrabold mt-1">${esc(J.label)}</h3>
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-3">
      <div class="min-w-0">${v ? jamVideo(v.id, true, J.label + ' · ' + v.t) + `<div class="flex items-center gap-2 mt-2"><div class="min-w-0 flex-1 text-[13px] text-white/60 truncate">${esc(v.t)}</div>${jamStar(v, J.label)}</div>` : `<a target="_blank" rel="noopener" href="https://www.youtube.com/results?search_query=${encodeURIComponent(J.q)}" class="h-12 rounded-xl border border-white/15 bg-white/5 font-semibold grid place-items-center">Ouvrir sur YouTube ↗</a>`}</div>
      <div class="min-w-0"><div class="text-xs font-semibold text-white/50 uppercase tracking-wider mb-1">Gamme conseillée</div><div class="font-semibold mb-2">${esc(J.scale)}</div>${neckFor(ns)}
        <button data-jamlisten class="mt-2 h-9 px-3 rounded-lg border border-white/15 bg-white/5 text-xs font-semibold">▶ Écouter la gamme</button></div>
    </div></div>`;
}
async function renderJamFind() {
  $('#jamStyles').innerHTML = JAM_STYLES.map(([k, l]) => `<button data-jamstyle="${k}" class="chip-btn sm ${JAM.style === k && !JAM.q ? 'on' : ''}" style="font-family:inherit">${l}</button>`).join('');
  const sel = $('#jamKey'); if (!sel.options.length) sel.innerHTML = '<option value="">Toutes tonalités</option>' + KEYS_EN.map((k, i) => `<option value="${k}">${XNAMES[i]}</option><option value="${k}m">${XNAMES[i]} mineur</option>`).join('');
  sel.value = JAM.key;
  const q = JAM.q || `${JAM.style} backing track ${JAM.key ? (JAM.key.endsWith('m') ? JAM.key.slice(0, -1) + ' minor' : JAM.key + ' major') : 'jam'}`;
  const tag = JAM.q ? '' : (JAM_STYLES.find(s => s[0] === JAM.style) || ['', ''])[1] + (JAM.key ? ' · ' + $('#jamKey').selectedOptions[0].textContent : '');
  const box = $('#jamRes'); box.innerHTML = '<p class="text-sm text-white/50 py-6 sm:col-span-2 text-center">Recherche…</p>';
  try { const items = await ytSearch(q, 10); box.innerHTML = items.map(v => jamCard(v, tag)).join('') || '<p class="text-sm text-white/50 py-6 sm:col-span-2 text-center">Aucune vidéo trouvée.</p>'; }
  catch (e) { box.innerHTML = `<p class="text-sm text-white/60 py-4 sm:col-span-2">La recherche n'est pas disponible pour le moment (quota du jour atteint ?). <a class="text-red-300 underline" target="_blank" rel="noopener" href="https://www.youtube.com/results?search_query=${encodeURIComponent(q)}">Chercher sur YouTube ↗</a></p>`; }
}
function renderJamFavs() {
  const f = jamFavs().slice().sort((a, b) => b.at - a.at);
  $('#jamFavN').textContent = f.length ? `(${f.length})` : '';
  $('#jamFavList').innerHTML = f.map(v => jamCard(v, v.tag)).join('') || '<p class="text-sm text-white/45 py-8 sm:col-span-2 text-center">Touche ☆ sur une backing track pour la garder ici.</p>';
}
function jamTabs() {
  $$('#view-jams [data-jamtab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.jamtab === JAM.tab)));
  $('#jamFind').classList.toggle('hidden', JAM.tab !== 'find'); $('#jamFavs').classList.toggle('hidden', JAM.tab !== 'favs');
}
function renderJams() { jamTabs(); renderJamDay(); renderJamFavs(); if (JAM.tab === 'find') renderJamFind(); }
function bindJams() {
  const v = $('#view-jams');
  v.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.jamtab) { JAM.tab = d.jamtab; store.set('st_jam_tab', JAM.tab); jamTabs(); if (JAM.tab === 'find' && !$('#jamRes').children.length) renderJamFind(); renderJamFavs(); return; }
    if (d.jamstyle) { JAM.style = d.jamstyle; JAM.q = ''; $('#jamQ').value = ''; store.set('st_jam_style', JAM.style); renderJamFind(); return; }
    if (d.jamfav) {
      const f = jamFavs(), i = f.findIndex(x => x.id === d.jamfav);
      if (i >= 0) { f.splice(i, 1); toast('Retiré des favoris'); } else { f.push({ id: d.jamfav, t: d.jamt, c: d.jamc, tag: d.jamtag, at: Date.now() }); toast('Ajouté aux favoris ★'); }
      store.set('st_bt_favs', JSON.stringify(f));
      $$(`#view-jams [data-jamfav="${d.jamfav}"]`).forEach(x => { const on = i < 0; x.textContent = on ? '★' : '☆'; x.className = `shrink-0 w-10 h-10 rounded-xl border ${on ? 'border-amber-400/50 bg-amber-500/15 text-amber-300' : 'border-white/15 bg-white/5 text-white/50'} text-lg`; });
      renderJamFavs(); return;
    }
    if ('jamlisten' in d) { const J = JAM_DAYS[jamDayIdx()]; (async () => { await initAudio(); const ns = upDown(seq(J.iv, J.root, 0, J.n)), st = 0.3, t0 = A.ctx.currentTime + 0.08; ns.forEach((n, k) => strum([n.m], t0 + k * st, 'D', 0.85, st * 1.6)); })(); return; }
  });
  $('#jamKey').addEventListener('change', e => { JAM.key = e.target.value; JAM.q = ''; $('#jamQ').value = ''; store.set('st_jam_key', JAM.key); renderJamFind(); });
  $('#jamForm').addEventListener('submit', e => { e.preventDefault(); JAM.q = $('#jamQ').value.trim(); if (JAM.q && !/backing|jam/i.test(JAM.q)) JAM.q += ' backing track'; renderJamFind(); });
}


/* =====================================================================
   LECTEUR VIDÉO FLOTTANT : boucle A-B et vitesse de lecture
   Un seul lecteur pour toute l'appli (Suivi, Jams) : il reste ouvert quand on change de page.
   Points A-B et vitesse gardés par vidéo : st_loops = { [videoId]: { a, b, r } }
   ===================================================================== */
const DOCK = { p: null, id: null, ready: false, loop: false, a: null, b: null, r: 1, timer: 0, api: null, small: false };
const dockLoops = () => { try { return JSON.parse(store.get('st_loops', '{}')) || {}; } catch (e) { return {}; } };
function dockSaveLoop() { const l = dockLoops(); l[DOCK.id] = { a: DOCK.a, b: DOCK.b, r: DOCK.r }; store.set('st_loops', JSON.stringify(l)); }
const fmtT = t => (t == null ? '—' : `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`);
function ytApi() {
  if (DOCK.api) return DOCK.api;
  DOCK.api = new Promise((res, rej) => {
    if (window.YT && window.YT.Player) return res(window.YT);
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { if (prev) prev(); res(window.YT); };
    const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = () => { DOCK.api = null; rej(new Error('api')); };
    document.head.appendChild(s); setTimeout(() => { if (!(window.YT && window.YT.Player)) { DOCK.api = null; rej(new Error('timeout')); } }, 12000);
  });
  return DOCK.api;
}
function dockEl() {
  let d = $('#dock'); if (d) return d;
  d = document.createElement('div'); d.id = 'dock';
  d.className = 'hidden fixed z-[60] left-2 right-2 sm:left-auto sm:right-4 sm:w-[420px] rounded-2xl bg-[#121116]/95 backdrop-blur border border-white/15 shadow-2xl shadow-black/70 overflow-hidden';
  d.style.bottom = 'calc(env(safe-area-inset-bottom, 0px) + 72px)';
  d.innerHTML = `<div class="flex items-center gap-2 px-3 pt-2.5 pb-2"><i data-lucide="repeat" class="w-4 h-4 text-red-400 shrink-0"></i><div id="dockTitle" class="text-[13px] font-semibold truncate flex-1"></div>
      <button data-dk="small" class="w-8 h-8 rounded-lg bg-white/5 text-white/70 text-sm" aria-label="Réduire ou agrandir"><span id="dockSz">▾</span></button>
      <button data-dk="close" class="w-8 h-8 rounded-lg bg-white/5 text-white/70 text-lg leading-none" aria-label="Fermer le lecteur">×</button></div>
    <div id="dockVid" class="aspect-video bg-black"><div id="dockPlayer" class="w-full h-full"></div></div>
    <div class="p-2.5 space-y-2">
      <div class="flex items-center gap-1.5"><span class="text-[11px] text-white/45 w-14 shrink-0">Vitesse</span>
        <div class="grid grid-cols-5 gap-1 flex-1">${[0.5, 0.75, 0.9, 1, 1.25].map(r => `<button data-dkrate="${r}" class="h-8 rounded-lg border border-white/10 bg-black/30 text-[12px] font-semibold">${r === 1 ? '100 %' : Math.round(r * 100) + ' %'}</button>`).join('')}</div></div>
      <div class="flex items-center gap-1.5"><span class="text-[11px] text-white/45 w-14 shrink-0">Boucle</span>
        <div class="grid grid-cols-4 gap-1 flex-1">
          <button data-dk="a" class="h-9 rounded-lg border border-white/10 bg-black/30 text-[12px] font-semibold">A <span id="dockA" class="mono text-white/60"></span></button>
          <button data-dk="b" class="h-9 rounded-lg border border-white/10 bg-black/30 text-[12px] font-semibold">B <span id="dockB" class="mono text-white/60"></span></button>
          <button data-dk="loop" id="dockLoop" class="h-9 rounded-lg border text-[12px] font-bold">Boucle</button>
          <button data-dk="clear" class="h-9 rounded-lg border border-white/10 bg-black/30 text-[12px] text-white/60">Effacer</button></div></div>
      <div class="flex items-center gap-1.5"><span class="text-[11px] text-white/45 w-14 shrink-0">Aller à</span>
        <div class="grid grid-cols-3 gap-1 flex-1"><button data-dk="back5" class="h-8 rounded-lg border border-white/10 bg-black/30 text-[12px]">− 5 s</button><button data-dk="toA" class="h-8 rounded-lg border border-white/10 bg-black/30 text-[12px]">⟲ Point A</button><button data-dk="fwd5" class="h-8 rounded-lg border border-white/10 bg-black/30 text-[12px]">+ 5 s</button></div></div>
    </div>`;
  document.body.appendChild(d);
  d.addEventListener('click', dockClick);
  icons();
  return d;
}
function dockUI() {
  const L = DOCK.loop && DOCK.a != null && DOCK.b != null && DOCK.b > DOCK.a;
  $('#dockA').textContent = fmtT(DOCK.a); $('#dockB').textContent = fmtT(DOCK.b);
  const lp = $('#dockLoop'); lp.className = `h-9 rounded-lg border text-[12px] font-bold ${L ? 'bg-gradient-to-r from-red-600 to-rose-600 border-transparent text-white' : 'border-white/10 bg-black/30 text-white/60'}`; lp.textContent = L ? 'Boucle ✓' : 'Boucle';
  $$('#dock [data-dkrate]').forEach(b => { const on = +b.dataset.dkrate === DOCK.r; b.classList.toggle('bg-red-600', on); b.classList.toggle('text-white', on); b.classList.toggle('border-transparent', on); b.classList.toggle('bg-black/30', !on); });
  $('#dockVid').classList.toggle('hidden', DOCK.small); $('#dockSz').textContent = DOCK.small ? '▴' : '▾';
  $('#dock').style.bottom = innerWidth >= 640 ? '16px' : 'calc(env(safe-area-inset-bottom, 0px) + 72px)';
  document.body.style.paddingBottom = $('#dock').classList.contains('hidden') ? '' : `${$('#dock').offsetHeight + 16}px`;
}
async function dockOpen(id, title, start = 0) {
  const d = dockEl(); d.classList.remove('hidden');
  $('#dockTitle').textContent = title || 'Vidéo';
  const saved = dockLoops()[id] || {};
  Object.assign(DOCK, { id, a: saved.a ?? null, b: saved.b ?? null, r: saved.r || 1, loop: saved.a != null && saved.b != null, small: false });
  dockUI();
  try {
    const YT = await ytApi();
    if (DOCK.p && DOCK.ready) { DOCK.p.loadVideoById({ videoId: id, startSeconds: DOCK.loop ? DOCK.a : start }); DOCK.p.setPlaybackRate(DOCK.r); }
    else {
      if (DOCK.p) { try { DOCK.p.destroy(); } catch (e) {} $('#dockVid').innerHTML = '<div id="dockPlayer" class="w-full h-full"></div>'; }
      DOCK.ready = false;
      DOCK.p = new YT.Player('dockPlayer', { host: 'https://www.youtube-nocookie.com', videoId: id, width: '100%', height: '100%',
        playerVars: { autoplay: 1, rel: 0, playsinline: 1, modestbranding: 1, start: Math.floor(DOCK.loop ? DOCK.a : start) },
        events: { onReady: e => { DOCK.ready = true; e.target.setPlaybackRate(DOCK.r); e.target.playVideo(); } } });
    }
  } catch (e) {
    $('#dockVid').innerHTML = `<iframe class="w-full h-full" src="https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&start=${Math.floor(start)}" allow="autoplay; encrypted-media; fullscreen" allowfullscreen></iframe>`;
    toast('Boucle et vitesse indisponibles (hors ligne ?) : lecture simple');
  }
  clearInterval(DOCK.timer);
  DOCK.timer = setInterval(() => {
    if (!DOCK.p || !DOCK.ready || !DOCK.loop || DOCK.a == null || DOCK.b == null || DOCK.b <= DOCK.a) return;
    const t = DOCK.p.getCurrentTime(); if (t >= DOCK.b || t < DOCK.a - 1) DOCK.p.seekTo(DOCK.a, true);
  }, 150);
}
function dockClose() {
  clearInterval(DOCK.timer); if (DOCK.p) { try { DOCK.p.stopVideo(); DOCK.p.destroy(); } catch (e) {} }
  DOCK.p = null; DOCK.ready = false; DOCK.id = null;
  const d = $('#dock'); if (d) { d.classList.add('hidden'); $('#dockVid').innerHTML = '<div id="dockPlayer" class="w-full h-full"></div>'; }
  document.body.style.paddingBottom = '';
}
function dockClick(e) {
  const b = e.target.closest('button'); if (!b) return; const k = b.dataset.dk, P = DOCK.ready ? DOCK.p : null, now = P ? P.getCurrentTime() : null;
  if (k === 'close') return dockClose();
  if (k === 'small') { DOCK.small = !DOCK.small; return dockUI(); }
  if (b.dataset.dkrate) { DOCK.r = +b.dataset.dkrate; if (P) P.setPlaybackRate(DOCK.r); dockSaveLoop(); return dockUI(); }
  if (!P) { toast('La vidéo se charge…'); return; }
  if (k === 'a') { DOCK.a = Math.max(0, now); if (DOCK.b != null && DOCK.b <= DOCK.a) DOCK.b = null; }
  else if (k === 'b') { if (DOCK.a == null || now <= DOCK.a + 0.5) { toast('Place d\'abord le point A, puis B plus loin'); return; } DOCK.b = now; DOCK.loop = true; P.seekTo(DOCK.a, true); }
  else if (k === 'loop') { if (DOCK.a == null || DOCK.b == null) { toast('Touche A au début du passage, puis B à la fin'); return; } DOCK.loop = !DOCK.loop; if (DOCK.loop) P.seekTo(DOCK.a, true); }
  else if (k === 'clear') { DOCK.a = DOCK.b = null; DOCK.loop = false; }
  else if (k === 'back5') P.seekTo(Math.max(0, now - 5), true);
  else if (k === 'fwd5') P.seekTo(now + 5, true);
  else if (k === 'toA') P.seekTo(DOCK.a ?? 0, true);
  dockSaveLoop(); dockUI();
}
// Toute miniature avec data-dock ouvre le lecteur flottant
document.addEventListener('click', e => {
  const t = e.target.closest('[data-dock]'); if (!t) return;
  e.preventDefault(); dockOpen(t.dataset.dock, t.dataset.dockt || '', +(t.dataset.dockstart || 0));
});
const dockThumb = (id, title, cls = '', start = 0) => `<button data-dock="${id}" data-dockt="${esc(title || '')}" data-dockstart="${start}" class="relative block w-full aspect-video bg-black overflow-hidden ${cls}" aria-label="Lire ${esc(title || 'la vidéo')} avec boucle A-B"><img src="https://i.ytimg.com/vi/${id}/hqdefault.jpg" alt="" loading="lazy" class="absolute inset-0 w-full h-full object-cover opacity-75"><span class="absolute inset-0 grid place-items-center"><span class="w-14 h-14 rounded-full bg-red-600/90 grid place-items-center text-2xl text-white">▶</span></span><span class="absolute left-2 bottom-2 text-[11px] font-semibold bg-black/70 rounded-md px-2 py-0.5">⟲ Boucle A-B · vitesse</span></button>`;


/* ---------- Hors ligne : bandeau + reprise de la synchro au retour du réseau ---------- */
function netBanner() {
  let b = $('#netBanner');
  if (!b) {
    b = document.createElement('div'); b.id = 'netBanner'; b.setAttribute('role', 'status');
    b.className = 'hidden fixed top-0 inset-x-0 z-[80] text-center text-[12px] font-semibold px-3 py-1.5 bg-amber-500 text-black';
    document.body.appendChild(b);
  }
  if (navigator.onLine) { if (!b.classList.contains('hidden')) { b.textContent = '✓ De retour en ligne'; b.className = b.className.replace('bg-amber-500', 'bg-emerald-500'); setTimeout(() => b.classList.add('hidden'), 2500); } return; }
  b.textContent = 'Hors ligne : tes morceaux, setlists, suivi, métronome et accordeur marchent. L\'IA, YouTube et la synchro reprendront au retour du réseau.';
  b.className = b.className.replace('bg-emerald-500', 'bg-amber-500'); b.classList.remove('hidden');
}
window.addEventListener('offline', netBanner);
window.addEventListener('online', () => { netBanner(); if (typeof SYNC !== 'undefined' && SYNC.on && SYNC.pending.size) syncPush(); });

/* ---------- Démarrage ---------- */
bind();
bindMetro();
bindTuner();
bindG7();
bindBacking();
renderLeds();
renderMetroUI();
{ const raw = libGet(store.get('st_last_song', '')); loadSong(raw ? revive(raw) : normalizeSong(PURPLE_RAIN)); }
bindRepertoire();
bindStage();
bindExtras();
bindLearnPick();
bindAcct();
bindProgress();
bindExo();
bindStudents();
bindJams();
if (!navigator.onLine) netBanner();
if (IN_APP) { const l = $('#apkLink'); if (l) l.remove(); }
bindSuper();
$('#audioFile').addEventListener('change', e => { const f = e.target.files[0]; if (f) analyzeAudioFile(f); e.target.value = ''; });
document.addEventListener('click', e => { const b = e.target.closest('[data-tview]'); if (b) setTunerView(b.dataset.tview); });
setTunerView(STROBE.on ? 'strobe' : 'needle');
bindGuitarPick();
document.addEventListener('click', e => { const b = e.target.closest('[data-cinst]'); if (b) { COURS.inst = b.dataset.cinst; store.set('st_cours_inst', COURS.inst); setView('cours'); } });
window.addEventListener('hashchange', routeFromHash);
routeFromHash();
updateMetroBtn();
refreshAiBadge();
icons();
