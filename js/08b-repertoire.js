/* =====================================================================
   RÉPERTOIRE ET SETLISTS (V2) : partagés avec le groupe, ou dans « Mon espace »
   bands/{id}/songs, bands/{id}/setlists   (ou users/{uid}/songs, users/{uid}/setlists)
   morceau : { title, artist, album, art, dur (s), key, bpm, state, tags[], notes, votes{uid:±1}, nc, fiche, created, by }
   setlist : { name, sets: [{ id, name, items: [idMorceau] }], locked, archived, created, by }
   ===================================================================== */
const STATES = [['approved', 'Validés', 'Validé'], ['working', 'En travail', 'En travail'], ['backlog', 'Idées', 'Idée'], ['rejected', 'Refusés', 'Refusé']];
const RP = { key: '', songs: new Map(), lists: new Map(), unsub: [], ready: false, err: false, tab: '', q: '', tag: '', sort: 'title', sel: null,
  open: null, comments: [], cUnsub: null, list: null, arch: false, drag: null, dirty: false, wasOut: false, find: 0 };
const rpNewId = () => AC.db.collection('_').doc().id;
const rpPerso = () => store.get('v2_perso', '') === '1' || !bandCur();
const rpBase = () => (rpPerso() ? AC.db.collection('users').doc(AC.user.uid) : AC.db.collection('bands').doc(AC.cur));
const rpSongs = () => rpBase().collection('songs'), rpLists = () => rpBase().collection('setlists');
const rpFail = e => toast(e && e.code === 'permission-denied' ? 'Action refusée : tu n\'as pas accès à ce groupe' : 'Enregistrement impossible, réessaie');
const rpIcon = n => `<i data-lucide="${n}" class="v2-i"></i>`;
const fmtDur = s => { s = Math.round(s || 0); if (!s) return ''; const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = String(s % 60).padStart(2, '0'); return h ? `${h} h ${String(m).padStart(2, '0')}` : `${m}:${x}`; };
function parseDur(t) { t = String(t || '').trim(); if (!t) return 0; const m = /^(\d{1,3})[:'’h.](\d{1,2})$/.exec(t); return m ? +m[1] * 60 + +m[2] : /^\d{1,3}$/.test(t) ? +t * 60 : null; }
const rpScore = s => Object.values(s.votes || {}).reduce((a, b) => a + b, 0);
const rpNorm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
const rpSame = (t, a) => [...RP.songs.values()].find(s => rpNorm(s.title) === rpNorm(t) && rpNorm(s.artist) === rpNorm(a));
const rpTags = () => [...new Set([...RP.songs.values()].flatMap(s => s.tags || []))].sort((a, b) => a.localeCompare(b, 'fr'));
const tagHue = t => [...t].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
const tagHTML = t => `<span class="v2-tag" style="--h:${tagHue(t)}">${esc(t)}</span>`;
const artHTML = (s, big) => `<span class="v2-art${big ? ' big' : ''}">${s.art && /^https:\/\//.test(s.art) ? `<img src="${esc(s.art)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : rpIcon('music')}</span>`;
const listDur = l => l.sets.reduce((n, x) => n + setDur(x), 0);
const setDur = x => x.items.reduce((n, id) => n + ((RP.songs.get(id) || {}).dur || 0), 0);
const listCount = l => l.sets.reduce((n, x) => n + x.items.length, 0);
const plural = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;
const whoName = uid => ((bandCur() || {}).info || {})[uid]?.n || (AC.user && uid === AC.user.uid ? me().n : 'Membre');

/* ---------- Connexion : page d'entrée ---------- */
function renderLogin() {
  const el = $('#loginBox'); if (!el) return;
  const G = '<svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9C35.9 2.4 30.5 0 24 0 14.6 0 6.5 5.4 2.6 13.2l8 6.2C12.4 13.7 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M47 24.6c0-1.6-.2-3.1-.4-4.6H24v9h12.9c-.6 3-2.2 5.500-4.700 7.200l7.700 6C44.400 38 47 31.900 47 24.600z"/><path fill="#FBBC05" d="M10.500 28.600a14.500 14.500 0 0 1 0-9.200l-8-6.200a24 24 0 0 0 0 21.600z"/><path fill="#34A853" d="M24 48c6.500 0 11.900-2.100 15.900-5.800l-7.700-6c-2.200 1.500-4.900 2.300-8.200 2.300-6.300 0-11.600-4.200-13.500-9.900l-8 6.200C6.500 42.600 14.600 48 24 48z"/></svg>';
  const join = store.get('st_join', '');
  el.innerHTML = `${join ? '<p class="v2-note">Tu as reçu une invitation : connecte-toi pour rejoindre le groupe.</p>' : ''}
    ${IN_APP ? '' : `<button id="lgGoogle" class="v2-google" ${AC.ready && AC.auth ? '' : 'disabled'}>${G}<span>${AC.ready ? 'Continuer avec Google' : 'Connexion…'}</span></button>`}
    <button id="lgMail" class="${IN_APP ? 'v2-btn main wide' : 'v2-link'}">${IN_APP ? 'Me connecter avec mon e-mail' : 'Utiliser une adresse e-mail'}</button>
    ${AC.msg ? `<p class="v2-err" role="alert">${esc(AC.msg)}</p>` : ''}
    <button id="lgSkip" class="v2-link dim">Continuer sans compte vers les outils</button>`;
}

/* ---------- Suivi du compte : quel répertoire écouter ---------- */
const rpGate = v => { // vue à montrer selon la connexion
  if (!['songs', 'setlist'].includes(v) || !AC.ready) return v;
  return !AC.user ? 'login' : !acctOk() ? 'groupe' : v;
};
function rpScopeCheck() {
  renderLogin();
  const v = document.body.dataset.view, ok = AC.ready && acctOk();
  $('#hdrAcct').innerHTML = ok ? (AC.user.photoURL ? `<img src="${esc(AC.user.photoURL)}" alt="" referrerpolicy="no-referrer">` : `<b>${esc((me().n[0] || '?').toUpperCase())}</b>`) : rpIcon('user');
  if (!ok) {
    rpStop();
    if (AC.ready) { RP.wasOut = true; if (rpGate(v) !== v) setView(rpGate(v)); }
    icons(); return;
  }
  if (v === 'login' || (RP.wasOut && v === 'groupe')) { RP.wasOut = false; setView('songs'); try { history.replaceState(null, '', '#morceaux'); } catch (e) {} }
  RP.wasOut = false;
  if (!AC.bandsReady || AC.cur === '__new') { icons(); return; }
  const key = rpBase().path;
  if (key === RP.key) { rpRender(); return; }
  rpStop(); RP.key = key;
  const got = { s: false, l: false };
  const watch = (col, map, k) => RP.unsub.push(col.onSnapshot(snap => {
    if (RP.key !== key) return;
    snap.docChanges().forEach(c => { if (c.type === 'removed') map.delete(c.doc.id); else map.set(c.doc.id, { id: c.doc.id, ...c.doc.data() }); });
    got[k] = true; RP.ready = got.s && got.l; rpRender();
  }, () => { if (RP.key === key) { RP.err = true; rpRender(); } }));
  watch(rpSongs(), RP.songs, 's'); watch(rpLists(), RP.lists, 'l');
  rpRender();
}
function rpStop() {
  RP.unsub.forEach(f => f()); RP.unsub = []; rpCloseSong();
  RP.songs.clear(); RP.lists.clear(); Object.assign(RP, { key: '', ready: false, err: false, tab: '', q: '', tag: '', sel: null, list: null, dirty: false });
}
function rpRender() {
  const v = document.body.dataset.view;
  if (v === 'songs') renderSongs(); else if (v === 'setlist') renderSetlist();
  if (RP.open) renderSongLive();
}
const scopeHTML = () => `<select class="v2-scope" data-rp-scope aria-label="Répertoire affiché">${AC.bands.map(b => `<option value="${esc(b.id)}" ${!rpPerso() && b.id === AC.cur ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}<option value="" ${rpPerso() ? 'selected' : ''}>Mon espace</option></select>`;
const rpWait = () => `<div class="v2-empty">${RP.err ? 'Impossible de lire ce répertoire. Vérifie ta connexion, puis recharge la page.' : 'Chargement du répertoire…'}</div>`;

/* ---------- Liste des morceaux ---------- */
function rpFiltered() {
  const q = rpNorm(RP.q), cmp = (a, b) => a.title.localeCompare(b.title, 'fr');
  return [...RP.songs.values()].filter(s => s.state === RP.tab && (!RP.tag || (s.tags || []).includes(RP.tag)) && (!q || rpNorm(`${s.title} ${s.artist} ${(s.tags || []).join(' ')}`).includes(q)))
    .sort({ title: cmp, artist: (a, b) => (a.artist || '').localeCompare(b.artist || '', 'fr') || cmp(a, b), votes: (a, b) => rpScore(b) - rpScore(a) || cmp(a, b), recent: (a, b) => (b.created || 0) - (a.created || 0) }[RP.sort]);
}
const songSub = s => [fmtDur(s.dur), s.key ? keyShort(s.key) : '', s.bpm ? `${s.bpm} BPM` : ''].filter(Boolean).join(' · ');
const keyShort = k => String(k).replace(/\s*Major$/i, '').replace(/\s*Minor$/i, 'm');
function voteHTML(s) {
  if (rpPerso()) return '';
  const mine = (s.votes || {})[AC.user.uid] || 0, n = rpScore(s);
  return `<span class="v2-vote"><button data-vote="1" data-id="${s.id}" class="${mine > 0 ? 'up' : ''}" aria-label="Voter pour ${esc(s.title)}" aria-pressed="${mine > 0}">${rpIcon('thumbs-up')}</button><b aria-label="Score">${n > 0 ? '+' : ''}${n}</b><button data-vote="-1" data-id="${s.id}" class="${mine < 0 ? 'down' : ''}" aria-label="Voter contre ${esc(s.title)}" aria-pressed="${mine < 0}">${rpIcon('thumbs-down')}</button></span>`;
}
function renderSongs() {
  const el = $('#songsBox');
  if (!RP.ready) { el.innerHTML = rpWait(); return; }
  const count = k => [...RP.songs.values()].filter(s => s.state === k).length;
  if (!RP.tab) RP.tab = (STATES.find(([k]) => count(k)) || ['backlog'])[0];
  if (!$('#rpList') || el.dataset.key !== RP.key) {
    el.dataset.key = RP.key;
    el.innerHTML = `<div class="v2-head"><div class="v2-title"><h2>Morceaux</h2><span id="rpScope"></span></div><button class="v2-btn main" data-rp="add">${rpIcon('plus')}Morceau</button></div>
      <div id="rpTabs" class="v2-tabs" role="tablist" aria-label="Avancement"></div>
      <div class="v2-filters"><input id="rpQ" class="inp" type="search" placeholder="Titre, artiste ou étiquette" aria-label="Rechercher dans le répertoire"><select id="rpTag" class="inp" aria-label="Filtrer par étiquette"></select>
        <select id="rpSort" class="inp" aria-label="Trier">${[['title', 'Titre'], ['artist', 'Artiste'], ['votes', 'Votes'], ['recent', 'Ajout récent']].map(([k, l]) => `<option value="${k}">Tri : ${l}</option>`).join('')}</select><button class="v2-btn" data-rp="select" id="rpSelBtn">Sélectionner</button></div>
      <div id="rpBulk"></div><ul id="rpList" class="v2-rows"></ul>`;
    $('#rpQ').value = RP.q; $('#rpSort').value = RP.sort;
  }
  $('#rpScope').innerHTML = scopeHTML();
  $('#rpTabs').innerHTML = STATES.map(([k, l]) => `<button role="tab" data-rp-tab="${k}" aria-selected="${RP.tab === k}">${l} <span>${count(k)}</span></button>`).join('');
  const tags = rpTags(); if (RP.tag && !tags.includes(RP.tag)) RP.tag = '';
  $('#rpTag').innerHTML = `<option value="">Étiquettes</option>${tags.map(t => `<option ${t === RP.tag ? 'selected' : ''}>${esc(t)}</option>`).join('')}`;
  $('#rpTag').classList.toggle('hidden', !tags.length);
  $('#rpSort').querySelector('[value=votes]').hidden = rpPerso();
  $('#rpSelBtn').textContent = RP.sel ? 'Terminer' : 'Sélectionner'; $('#rpSelBtn').classList.toggle('hidden', !RP.songs.size);
  if (RP.sel) RP.sel.forEach(id => { if (!RP.songs.has(id)) RP.sel.delete(id); });
  $('#rpBulk').innerHTML = RP.sel ? `<div class="v2-bulk"><b>${plural(RP.sel.size, 'morceau').replace('morceaus', 'morceaux')}</b><select class="inp" data-rp-bulk="state" ${RP.sel.size ? '' : 'disabled'} aria-label="Changer l'avancement"><option value="">Passer en…</option>${STATES.map(([k, , l]) => `<option value="${k}">${l}</option>`).join('')}</select>
    <select class="inp" data-rp-bulk="list" ${RP.sel.size ? '' : 'disabled'} aria-label="Ajouter à une setlist"><option value="">Ajouter à la setlist…</option>${listOptions()}</select></div>` : '';
  const rows = rpFiltered();
  $('#rpList').innerHTML = rows.map(s => `<li class="v2-row">${RP.sel ? `<input type="checkbox" class="v2-check" data-rp-sel="${s.id}" ${RP.sel.has(s.id) ? 'checked' : ''} aria-label="Sélectionner ${esc(s.title)}">` : ''}
      <button class="v2-main" data-song="${s.id}">${artHTML(s)}<span class="v2-txt"><span class="v2-l1"><b>${esc(s.title)}</b> <span>${esc(s.artist)}</span></span>
        <span class="v2-l2">${(s.tags || []).map(tagHTML).join('')}<span class="mono">${songSub(s)}</span>${s.nc ? `<span class="v2-ico">${rpIcon('message-square')}${s.nc}</span>` : ''}${s.fiche ? `<span class="v2-ico" title="Grille d'accords disponible">${rpIcon('list-music')}</span>` : ''}</span></span></button>${voteHTML(s)}</li>`).join('')
    || `<li class="v2-empty">${RP.songs.size ? (RP.q || RP.tag ? 'Aucun morceau ne correspond à ce filtre.' : 'Aucun morceau à ce stade.') : `Ton répertoire est vide. Ajoute un premier morceau${legacyCount() ? ', ou reprends ceux que tu as déjà analysés.' : '.'}<span class="v2-acts"><button class="v2-btn main" data-rp="add">Ajouter un morceau</button>${legacyCount() ? `<button class="v2-btn" data-rp="legacy">Reprendre mes ${legacyCount()} morceaux et mes setlists</button>` : ''}${AC.bands.length ? '' : '<button class="v2-btn" data-goto-acct>Créer ou rejoindre un groupe</button>'}</span>`}</li>`;
  icons();
}
const listOptions = () => [...RP.lists.values()].filter(l => !l.locked && !l.archived).sort((a, b) => (b.created || 0) - (a.created || 0)).map(l => `<option value="${l.id}">${esc(l.name)}</option>`).join('') + '<option value="__new">+ Nouvelle setlist</option>';

/* ---------- Fenêtre (ajout, fiche morceau, impression) ---------- */
function v2Open(html, label) { const d = $('#v2Dlg'); d.setAttribute('aria-label', label); d.innerHTML = `<button class="v2-x" data-dlg-close aria-label="Fermer">${rpIcon('x')}</button>${html}`; if (!d.open) d.showModal(); d.scrollTop = 0; icons(); }
function v2Close() { const d = $('#v2Dlg'); if (d.open) d.close(); }

/* ---------- Ajouter un morceau ---------- */
function openAdd() {
  const have = libAll().filter(e => !rpSame(e.song.title, e.song.artist));
  v2Open(`<h3>Ajouter un morceau</h3><form id="addForm" autocomplete="off">
    <label class="v2-f">Titre<input id="adTitle" class="inp" required maxlength="120" placeholder="Zombie"></label>
    <label class="v2-f">Artiste<input id="adArtist" class="inp" required maxlength="120" placeholder="The Cranberries"></label>
    <ul id="adHits" class="v2-hits" aria-live="polite"></ul>
    <label class="v2-f">Avancement<select id="adState" class="inp">${STATES.map(([k, , l]) => `<option value="${k}" ${k === (RP.tab || 'backlog') ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <p id="adMsg" class="v2-err hidden" role="alert"></p><button class="v2-btn main wide">Ajouter</button></form>
    ${have.length ? `<h4>Déjà analysés dans l'appli</h4><button type="button" class="v2-btn wide" data-add-all>Tout reprendre, setlists comprises</button><ul class="v2-hits">${have.slice(0, 40).map(e => `<li><button type="button" data-add-lib="${esc(e.id)}"><span class="v2-txt"><b>${esc(e.song.title)}</b><span>${esc(e.song.artist)}</span></span>${rpIcon('plus')}</button></li>`).join('')}</ul>` : ''}`, 'Ajouter un morceau');
  RP.pick = null; $('#adTitle').focus();
}
async function itunes(q) { // recherche publique d'Apple Music : pochette, durée, album (sans clé)
  const r = await fetch(`https://itunes.apple.com/search?media=music&entity=song&country=FR&limit=6&term=${encodeURIComponent(q)}`);
  return (await r.json()).results.map(x => ({ title: x.trackName, artist: x.artistName, album: x.collectionName || '', art: String(x.artworkUrl100 || '').replace('100x100', '200x200'), dur: Math.round((x.trackTimeMillis || 0) / 1000) }));
}
let adTimer = 0;
function addLookup() {
  clearTimeout(adTimer); RP.pick = null;
  const q = `${$('#adTitle').value} ${$('#adArtist').value}`.trim(), n = ++RP.find;
  if (q.length < 3) { $('#adHits').innerHTML = ''; return; }
  adTimer = setTimeout(async () => {
    let hits = []; try { hits = await itunes(q); } catch (e) {}
    if (n !== RP.find || !$('#adHits')) return;
    RP.hits = hits; $('#adHits').innerHTML = hits.map((h, i) => `<li><button type="button" data-hit="${i}">${artHTML(h)}<span class="v2-txt"><b>${esc(h.title)}</b><span>${esc(h.artist)} · ${fmtDur(h.dur)}</span></span></button></li>`).join(''); icons();
  }, 450);
}
function newSong(o) { return { title: o.title.trim(), artist: (o.artist || '').trim(), album: o.album || '', art: o.art || '', dur: o.dur || 0, key: o.key || '', bpm: o.bpm || 0, state: o.state || 'backlog', tags: o.tags || [], notes: o.notes || '', votes: {}, nc: 0, fiche: o.fiche || '', created: Date.now(), by: AC.user.uid }; }
function addSubmit() {
  const t = $('#adTitle').value.trim(), a = $('#adArtist').value.trim(), dup = rpSame(t, a);
  if (dup) { const m = $('#adMsg'); m.textContent = `« ${dup.title} » est déjà dans le répertoire (${STATES.find(x => x[0] === dup.state)[2].toLowerCase()}).`; m.classList.remove('hidden'); return; }
  const state = $('#adState').value;
  rpSongs().add(newSong({ ...(RP.pick || {}), title: t, artist: a, state })).catch(rpFail);
  RP.tab = state; v2Close(); toast(`« ${t} » ajouté`); rpRender();
}
/* Une fiche de l'Analyseur (grille d'accords comprise) → morceau du répertoire */
const ficheFields = async s => ({ key: keyOf(s.key, (s.view || {}).t || 0) || '', bpm: Math.round(s.bpm) || 0, fiche: await packStr(JSON.stringify(s)) });
async function rpAddFiche(s, state) {
  if (!AC.ready || !acctOk()) { setView('login'); toast('Connecte-toi pour enregistrer dans ton répertoire'); return; }
  if (!RP.ready) { toast('Le répertoire se charge, réessaie dans un instant'); return; }
  const f = await ficheFields(s), dup = rpSame(s.title, s.artist);
  if (dup) { rpSongs().doc(dup.id).update(f).catch(rpFail); toast('Fiche mise à jour dans le répertoire'); return; }
  rpSongs().add(newSong({ title: s.title, artist: s.artist, album: s.album || '', state: state || 'backlog', ...f })).catch(rpFail);
  toast(`« ${s.title} » ajouté au répertoire`);
}

/* Reprise des morceaux et setlists de la première version */
const legacyCount = () => libAll().length;
async function importLegacy(btn) {
  btn.disabled = true;
  try {
    const lib = libAll(), used = new Set(SL.lists.flatMap(l => l.items)), ids = {}, b = AC.db.batch(), t = Date.now();
    for (const e of lib) {
      const dup = rpSame(e.song.title, e.song.artist); if (dup) { ids[e.id] = dup.id; continue; }
      const ref = rpSongs().doc(); ids[e.id] = ref.id;
      b.set(ref, newSong({ title: e.song.title, artist: e.song.artist, album: e.song.album || '', state: used.has(e.id) ? 'approved' : 'backlog', ...(await ficheFields(e.song)) }));
    }
    const names = new Set([...RP.lists.values()].map(l => l.name));
    SL.lists.filter(l => l.items.length && !names.has(l.name)).forEach((l, i) => b.set(rpLists().doc(), { name: l.name, sets: [{ id: 'a', name: 'Set 1', items: l.items.map(x => ids[x]).filter(Boolean) }], locked: false, archived: false, created: t - i, by: AC.user.uid }));
    RP.tab = ''; v2Close(); b.commit().catch(rpFail); toast('Morceaux et setlists repris');
  } catch (e) { btn.disabled = false; rpFail(e); }
}

/* ---------- Détail d'un morceau ---------- */
function openSongCard(id) {
  const s = RP.songs.get(id); if (!s) return;
  rpCloseSong(); RP.open = id; RP.comments = [];
  const q = encodeURIComponent(`${s.artist} ${s.title}`), link = (u, i, l) => `<a class="v2-btn" href="${u}" target="_blank" rel="noopener">${rpIcon(i)}${l}</a>`;
  v2Open(`<div class="v2-song">${artHTML(s, true)}<div><h3>${esc(s.title)}</h3><p>${esc(s.artist)}${s.album ? ` · ${esc(s.album)}` : ''}</p></div></div>
    <div id="sgLive"></div>
    <div class="v2-acts">${s.fiche ? `<button class="v2-btn main" data-sg="fiche">${rpIcon('list-music')}Ouvrir la grille</button>` : `<button class="v2-btn main" data-sg="analyze">${rpIcon('sparkles')}Analyser les accords</button>`}
      ${link(`https://www.youtube.com/results?search_query=${q}`, 'play', 'YouTube')}${link(`https://www.ultimate-guitar.com/search.php?search_type=title&value=${q}`, 'guitar', 'Tablatures')}${link(`https://genius.com/search?q=${q}`, 'mic', 'Paroles')}</div>
    <label class="v2-f">Ajouter à une setlist<select class="inp" data-sg-list><option value="">Choisir…</option>${listOptions()}</select></label>
    <details ${s.dur && s.key ? '' : 'open'}><summary>Informations</summary><form id="sgForm" class="v2-grid">
      <label class="v2-f">Titre<input name="title" class="inp" required maxlength="120" value="${esc(s.title)}"></label><label class="v2-f">Artiste<input name="artist" class="inp" maxlength="120" value="${esc(s.artist)}"></label>
      <label class="v2-f">Durée<input name="dur" class="inp" placeholder="4:30" value="${fmtDur(s.dur)}"></label><label class="v2-f">Tonalité<input name="key" class="inp" maxlength="20" placeholder="Em" value="${esc(s.key)}"></label>
      <label class="v2-f">Tempo<input name="bpm" class="inp" type="number" min="30" max="300" placeholder="BPM" value="${s.bpm || ''}"></label><label class="v2-f">Étiquettes<input name="tags" class="inp" list="sgTags" placeholder="drop D, rappel" value="${esc((s.tags || []).join(', '))}"></label><datalist id="sgTags">${rpTags().map(t => `<option value="${esc(t)}">`).join('')}</datalist>
      <label class="v2-f full">Notes de jeu<textarea name="notes" class="inp" rows="3" maxlength="2000" placeholder="Intro à la basse, solo doublé…">${esc(s.notes)}</textarea></label>
      <p id="sgMsg" class="v2-err hidden full" role="alert"></p><button class="v2-btn main">Enregistrer</button><button type="button" class="v2-btn" data-sg="lookup">Trouver pochette et durée</button></form></details>
    <h4>Commentaires</h4><ul id="sgCom" class="v2-com"></ul><form id="comForm" class="v2-inline"><input id="comTxt" class="inp" maxlength="1000" required placeholder="Écrire un commentaire" aria-label="Écrire un commentaire"><button class="v2-btn">Envoyer</button></form>
    <button class="v2-link danger" data-sg="del">Supprimer du répertoire</button>`, s.title);
  renderSongLive();
  RP.cUnsub = rpSongs().doc(id).collection('comments').orderBy('at').onSnapshot(x => { RP.comments = x.docs.map(d => ({ id: d.id, ...d.data() })); renderComments(); }, () => {});
}
function rpCloseSong() { if (RP.cUnsub) RP.cUnsub(); RP.cUnsub = null; if (RP.open) { RP.open = null; v2Close(); } }
function renderSongLive() { // ce qui bouge quand un autre membre agit (le formulaire en cours de saisie n'est pas touché)
  const s = RP.songs.get(RP.open), el = $('#sgLive'); if (!s) { if (RP.ready) rpCloseSong(); return; } if (!el) return;
  const v = Object.entries(s.votes || {});
  el.innerHTML = `<div class="v2-seg" role="group" aria-label="Avancement">${STATES.map(([k, , l]) => `<button data-sg-state="${k}" aria-pressed="${s.state === k}">${l}</button>`).join('')}</div>
    ${rpPerso() ? '' : `<div class="v2-voters">${voteHTML(s)}<span>${v.length ? v.map(([u, n]) => `${esc(whoName(u))} ${n > 0 ? 'pour' : 'contre'}`).join(', ') : 'Personne n\'a encore voté'}</span></div>`}`;
  icons();
}
function renderComments() {
  const el = $('#sgCom'); if (!el) return;
  el.innerHTML = RP.comments.map(c => `<li><div><b>${esc(c.n)}</b> <time>${new Date(c.at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</time>${c.by === AC.user.uid ? `<button data-com-del="${c.id}" class="v2-link dim">Supprimer</button>` : ''}</div><p>${esc(c.t)}</p></li>`).join('') || '<li class="dim">Aucun commentaire.</li>';
}
function songSave(f) {
  const v = n => f.elements[n].value.trim(), dur = parseDur(v('dur')), msg = $('#sgMsg');
  if (dur === null) { msg.textContent = 'Écris la durée en minutes et secondes, par exemple 4:30.'; msg.classList.remove('hidden'); f.elements.dur.focus(); return; }
  msg.classList.add('hidden');
  const tags = [...new Set(v('tags').split(',').map(t => t.trim().slice(0, 30)).filter(Boolean))].slice(0, 12);
  rpSongs().doc(RP.open).update({ title: v('title'), artist: v('artist'), dur, key: v('key'), bpm: +v('bpm') || 0, tags, notes: v('notes') }).catch(rpFail);
  toast('Morceau enregistré');
}
async function songLookup(btn) {
  const f = $('#sgForm'), id = RP.open; btn.disabled = true;
  try {
    const h = (await itunes(`${f.elements.title.value} ${f.elements.artist.value}`))[0];
    if (!h) toast('Rien trouvé pour ce titre');
    else { await rpSongs().doc(id).update({ art: h.art, album: h.album, dur: h.dur }); if (RP.open === id) { openSongCard(id); toast('Pochette et durée trouvées'); } }
  } catch (e) { toast('Recherche impossible pour le moment'); }
  btn.disabled = false;
}
async function openFiche(id) {
  try { const s = revive(JSON.parse(await unpackStr(RP.songs.get(id).fiche))); if (BT.running) btStop(); stopGrid(); loadSong(s); libSave(s); rpCloseSong(); setView('analyzer'); location.hash = '#analyseur'; }
  catch (e) { toast('Cette grille est illisible'); }
}
function vote(id, n) { const cur = (RP.songs.get(id).votes || {})[AC.user.uid] || 0; rpSongs().doc(id).update({ [`votes.${AC.user.uid}`]: cur === n ? firebase.firestore.FieldValue.delete() : n }).catch(rpFail); }
function songDelete(id) {
  const b = AC.db.batch();
  RP.comments.forEach(c => b.delete(rpSongs().doc(id).collection('comments').doc(c.id)));
  RP.lists.forEach(l => { if (l.sets.some(x => x.items.includes(id))) b.update(rpLists().doc(l.id), { sets: l.sets.map(x => ({ ...x, items: x.items.filter(i => i !== id) })) }); });
  b.delete(rpSongs().doc(id)); b.commit().catch(rpFail); rpCloseSong(); toast('Morceau supprimé');
}
/* Ajoute des morceaux au dernier set d'une setlist (ou d'une nouvelle) */
function addToList(lid, ids) {
  if (lid === '__new') { const id = createList('Nouvelle setlist', ids); rpCloseSong(); RP.sel = null; goList(id); return; }
  const l = RP.lists.get(lid); if (!l) return;
  const have = new Set(l.sets.flatMap(x => x.items)), add = ids.filter(i => !have.has(i));
  if (!add.length) { toast(`Déjà dans « ${l.name} »`); return; }
  saveSets(lid, l.sets.map((x, i) => (i === l.sets.length - 1 ? { ...x, items: [...x.items, ...add] } : x))); toast(`Ajouté à « ${l.name} »`);
}

/* ---------- Setlists ---------- */
function createList(name, items = [], sets) {
  const ref = rpLists().doc(), d = { name, sets: sets || [{ id: rpNewId(), name: 'Set 1', items }], locked: false, archived: false, created: Date.now(), by: AC.user.uid };
  RP.lists.set(ref.id, { id: ref.id, ...d }); ref.set(d).catch(rpFail); return ref.id;
}
function goList(id) { RP.list = id; if (document.body.dataset.view !== 'setlist') { setView('setlist'); try { history.replaceState(null, '', '#setlist'); } catch (e) {} } else renderSetlist(); window.scrollTo(0, 0); }
function saveSets(id, sets) { const l = RP.lists.get(id); l.sets = sets; rpLists().doc(id).update({ sets }).catch(rpFail); }
function renderSetlist() {
  const el = $('#setlistBox');
  if (RP.drag) { RP.dirty = true; return; }
  const a = document.activeElement; if (el.contains(a) && a.tagName === 'INPUT') { RP.dirty = true; return; } // saisie en cours : on attend
  RP.dirty = false;
  if (!RP.ready) { el.innerHTML = rpWait(); return; }
  const l = RP.list && RP.lists.get(RP.list);
  if (l) renderEditor(el, l); else {
    RP.list = null;
    const all = [...RP.lists.values()], arch = all.filter(x => x.archived), rows = (RP.arch ? arch : all.filter(x => !x.archived)).sort((x, y) => (y.created || 0) - (x.created || 0));
    el.innerHTML = `<div class="v2-head"><div class="v2-title"><h2>Setlists</h2>${scopeHTML()}</div><button class="v2-btn main" data-ls="new">${rpIcon('plus')}Setlist</button></div>
      ${arch.length ? `<div class="v2-tabs" role="tablist"><button role="tab" data-ls="active" aria-selected="${!RP.arch}">En cours <span>${all.length - arch.length}</span></button><button role="tab" data-ls="arch" aria-selected="${RP.arch}">Archivées <span>${arch.length}</span></button></div>` : ''}
      <ul class="v2-rows">${rows.map(x => `<li class="v2-row"><button class="v2-main" data-list="${x.id}"><span class="v2-art">${rpIcon(x.locked ? 'lock' : 'list-ordered')}</span><span class="v2-txt"><span class="v2-l1"><b>${esc(x.name)}</b></span><span class="v2-l2"><span class="mono">${[plural(listCount(x), 'titre'), fmtDur(listDur(x)), x.sets.length > 1 ? `${x.sets.length} sets` : ''].filter(Boolean).join(' · ')}</span></span></span></button>
        ${listCount(x) ? `<button class="v2-btn sq" data-list-stage="${x.id}" aria-label="Mode scène : ${esc(x.name)}">${rpIcon('presentation')}</button>` : ''}</li>`).join('') || `<li class="v2-empty">${RP.arch ? 'Aucune setlist archivée.' : 'Aucune setlist. Crée la première pour ta prochaine répète ou ton prochain concert.'}</li>`}</ul>`;
  }
  icons();
}
function renderEditor(el, l) {
  const ro = l.locked || l.archived, miss = l.sets.flatMap(x => x.items).filter(i => !(RP.songs.get(i) || {}).dur).length; let n = 0;
  const act = (k, i, t) => `<button class="v2-btn" data-ed2="${k}">${rpIcon(i)}<span>${t}</span></button>`;
  el.innerHTML = `<button class="v2-link back" data-ls="back">${rpIcon('chevron-left')}Setlists</button>
    <div class="v2-head">${ro ? `<h2>${esc(l.name)}</h2>` : `<input id="edName" class="v2-name" value="${esc(l.name)}" maxlength="80" aria-label="Nom de la setlist">`}
      <button class="v2-btn main" data-ed2="stage" ${listCount(l) ? '' : 'disabled'}>${rpIcon('presentation')}Scène</button></div>
    <p class="v2-sum mono">${plural(listCount(l), 'titre')}${listDur(l) ? ` · ${fmtDur(listDur(l))}` : ''}${miss && listDur(l) ? ` · durée inconnue pour ${miss}` : ''}</p>
    <div class="v2-acts">${IN_APP ? '' : act('print', 'printer', 'Imprimer')}${l.archived ? '' : act('lock', l.locked ? 'lock-open' : 'lock', l.locked ? 'Déverrouiller' : 'Verrouiller')}${act('clone', 'copy', 'Dupliquer')}${act('arch', 'archive', l.archived ? 'Désarchiver' : 'Archiver')}</div>
    ${l.sets.map((x, si) => `<section class="v2-set"><header>${ro ? `<h3>${esc(x.name)}</h3>` : `<input class="v2-name" data-set-name="${si}" value="${esc(x.name)}" maxlength="40" aria-label="Nom du set">`}<span class="mono">${plural(x.items.length, 'titre')}${setDur(x) ? ` · ${fmtDur(setDur(x))}` : ''}</span>${!ro && l.sets.length > 1 ? `<button class="v2-btn sq" data-set-del="${si}" aria-label="Supprimer ce set">${rpIcon('trash-2')}</button>` : ''}</header>
      <ol class="v2-drop" data-set="${si}">${x.items.map(id => { const s = RP.songs.get(id) || { title: 'Morceau supprimé', artist: '' }; n++; return `<li class="v2-row" data-item="${id}">${ro ? '' : `<button class="v2-grip" data-grip aria-label="Déplacer ${esc(s.title)} (flèches haut et bas)">${rpIcon('grip-vertical')}</button>`}<span class="v2-n mono">${n}</span>
        <button class="v2-main" data-song="${id}"><span class="v2-txt"><span class="v2-l1"><b>${esc(s.title)}</b> <span>${esc(s.artist)}</span></span><span class="v2-l2">${(s.tags || []).map(tagHTML).join('')}<span class="mono">${songSub(s)}</span></span></span></button>
        ${ro ? '' : `<button class="v2-btn sq ghost" data-item-del="${id}" aria-label="Retirer ${esc(s.title)}">${rpIcon('x')}</button>`}</li>`; }).join('')}</ol>
      ${ro ? '' : `<div class="v2-addsong"><input class="inp" data-set-q="${si}" type="search" placeholder="Ajouter un morceau à ce set" aria-label="Ajouter un morceau à ${esc(x.name)}"><ul class="v2-hits" data-set-hits="${si}"></ul></div>`}</section>`).join('')}
    ${ro ? '' : `<button class="v2-btn wide dashed" data-ed2="set">${rpIcon('plus')}Ajouter un set</button>`}
    <button class="v2-link danger" data-ed2="del">Supprimer la setlist</button>`;
}
function setHits(inp) {
  const l = RP.lists.get(RP.list), si = +inp.dataset.setQ, q = rpNorm(inp.value), have = new Set(l.sets.flatMap(x => x.items)), rank = { approved: 0, working: 1, backlog: 2 };
  const hits = [...RP.songs.values()].filter(s => s.state !== 'rejected' && !have.has(s.id) && (!q || rpNorm(`${s.title} ${s.artist} ${(s.tags || []).join(' ')}`).includes(q))).sort((a, b) => rank[a.state] - rank[b.state] || a.title.localeCompare(b.title, 'fr')).slice(0, 8);
  $(`[data-set-hits="${si}"]`).innerHTML = hits.map(s => `<li><button type="button" data-set-add="${si}:${s.id}"><span class="v2-txt"><b>${esc(s.title)}</b><span>${esc(s.artist)}${s.state === 'approved' ? '' : ` · ${STATES.find(x => x[0] === s.state)[2].toLowerCase()}`}</span></span>${rpIcon('plus')}</button></li>`).join('') || `<li class="dim">${RP.songs.size ? 'Aucun autre morceau trouvé dans le répertoire.' : 'Ton répertoire est vide.'}</li>`; icons();
}
/* Glisser-déposer au doigt ou à la souris, aussi d'un set à l'autre */
function bindDrag(el) {
  const read = () => { const l = RP.lists.get(RP.list); return l.sets.map((x, i) => ({ ...x, items: $$(`[data-set="${i}"] > [data-item]`, el).map(n => n.dataset.item) })); };
  const place = (li, x, y) => {
    const zones = $$('.v2-drop', el); let z = zones.find(o => { const r = o.parentElement.getBoundingClientRect(); return y >= r.top && y <= r.bottom; });
    if (!z) return; const next = [...z.children].find(o => o !== li && y < o.getBoundingClientRect().top + o.offsetHeight / 2);
    if (next ? li.nextElementSibling !== next : z.lastElementChild !== li) z.insertBefore(li, next || null);
  };
  el.addEventListener('pointerdown', e => {
    const g = e.target.closest('[data-grip]'); if (!g || e.button) return; e.preventDefault(); g.focus();
    const li = g.closest('li'), before = JSON.stringify(read()); let y = e.clientY, raf = 0; RP.drag = li; li.classList.add('drag'); 
    const tick = () => { const m = y < 110 ? -9 : y > innerHeight - 110 ? 9 : 0; if (m) { scrollBy(0, m); place(li, 0, y); } raf = requestAnimationFrame(tick); }; tick();
    const move = v => { if (v.pointerId === e.pointerId) { y = v.clientY; place(li, 0, y); } };
    const end = v => {
      if (v.pointerId !== e.pointerId) return;
      cancelAnimationFrame(raf); removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end);
      li.classList.remove('drag'); RP.drag = null; const l = RP.lists.get(RP.list);
      if (l && !l.locked && v.type === 'pointerup') { const s = read(); if (JSON.stringify(s) !== before) saveSets(l.id, s); }
      renderSetlist();
    };
    addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end);
  });
  el.addEventListener('keydown', e => {
    const g = e.target.closest('[data-grip]'), d = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (!g || !d) return; e.preventDefault();
    const id = g.closest('li').dataset.item, sets = read(), si = sets.findIndex(x => x.items.includes(id)), i = sets[si].items.indexOf(id), to = i + d;
    sets[si].items.splice(i, 1);
    if (to >= 0 && to <= sets[si].items.length) sets[si].items.splice(to, 0, id);
    else if (sets[si + d]) { if (d < 0) sets[si + d].items.push(id); else sets[si + d].items.unshift(id); } else return;
    saveSets(RP.list, sets); renderSetlist(); $(`[data-item="${id}"] [data-grip]`, el).focus();
  });
}
/* Mode scène : la grille si le morceau en a une, sinon titre, tonalité et notes */
async function stageList(id) {
  const m = new Map(), ids = RP.lists.get(id).sets.flatMap(x => x.items);
  for (const i of ids) {
    const s = RP.songs.get(i); if (!s) continue; let f = null;
    if (s.fiche) try { f = revive(JSON.parse(await unpackStr(s.fiche))); } catch (e) {}
    m.set(i, f ? { ...f, title: s.title, artist: s.artist, notes: s.notes } : { title: s.title, artist: s.artist, key: s.key, bpm: s.bpm, notes: s.notes, timeSignature: '', sections: [] });
  }
  openStage(ids, 0, i => m.get(i));
}
/* ---------- Impression ---------- */
const PR = Object.assign({ size: 22, dur: true, key: true, tags: true, notes: false }, (() => { try { return JSON.parse(store.get('v2_print', '{}')); } catch (e) { return {}; } })());
function openPrint() {
  const c = (k, l) => `<label class="v2-chk"><input type="checkbox" name="${k}" ${PR[k] ? 'checked' : ''}>${l}</label>`;
  v2Open(`<h3>Imprimer la setlist</h3><form id="prForm">${c('dur', 'Durées')}${c('key', 'Tonalité et tempo')}${c('tags', 'Étiquettes')}${c('notes', 'Notes de jeu')}
    <label class="v2-f">Taille du texte<select name="size" class="inp">${[[16, 'Petite'], [22, 'Moyenne'], [30, 'Grande'], [38, 'Très grande']].map(([v, l]) => `<option value="${v}" ${v === PR.size ? 'selected' : ''}>${l}</option>`).join('')}</select></label><button class="v2-btn main wide">Imprimer ou enregistrer en PDF</button></form>`, 'Imprimer la setlist');
}
function printList(f) {
  ['dur', 'key', 'tags', 'notes'].forEach(k => (PR[k] = f.elements[k].checked)); PR.size = +f.elements.size.value; store.set('v2_print', JSON.stringify(PR)); v2Close();
  const l = RP.lists.get(RP.list); let n = 0;
  $('#printArea').style.fontSize = PR.size + 'px';
  $('#printArea').innerHTML = `<h1>${esc(l.name)}</h1>${l.sets.map(x => `<section>${l.sets.length > 1 ? `<h2>${esc(x.name)}${PR.dur && setDur(x) ? ` <small>${fmtDur(setDur(x))}</small>` : ''}</h2>` : ''}<table>${x.items.map(i => RP.songs.get(i)).filter(Boolean).map(s => `<tr><td>${++n}</td><td><b>${esc(s.title)}</b>${PR.tags && (s.tags || []).length ? ` <em>${esc(s.tags.join(', '))}</em>` : ''}${PR.notes && s.notes ? `<p>${esc(s.notes)}</p>` : ''}</td><td>${PR.key ? esc([s.key ? keyShort(s.key) : '', s.bpm || ''].filter(Boolean).join(' · ')) : ''}</td><td>${PR.dur ? fmtDur(s.dur) : ''}</td></tr>`).join('')}</table></section>`).join('')}`;
  window.print();
}

/* ---------- Fiches analysées gardées sur l'appareil (dans l'Analyseur) ---------- */
function renderLib() {
  const el = $('#libList'), lib = libAll(); $('#libBox').classList.toggle('hidden', !lib.length); if (!lib.length) return;
  $('#libCount').textContent = lib.length;
  el.innerHTML = lib.map(e => `<li class="v2-row"><button class="v2-main" data-lib-open="${esc(e.id)}"><span class="v2-txt"><span class="v2-l1"><b>${esc(e.song.title)}</b> <span>${esc(e.song.artist)}</span></span><span class="v2-l2 mono">${esc(songMeta(e.song))}</span></span></button><button class="v2-btn" data-lib-del="${esc(e.id)}">Suppr.</button></li>`).join('');
}

function bindRepertoire() {
  const songsEl = $('#songsBox'), listEl = $('#setlistBox'), dlg = $('#v2Dlg');
  $('#loginBox').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; AC.msg = '';
    if (b.id === 'lgGoogle') acctGoogle();
    else if (b.id === 'lgMail') { AC.mode = 'login'; setView('groupe'); renderAcct(); }
    else if (b.id === 'lgSkip') { store.set('v2_skip', '1'); setView('metro'); try { history.replaceState(null, '', '#metronome'); } catch (err) {} }
  });
  document.addEventListener('change', e => {
    if (!e.target.matches('[data-rp-scope]')) return; const v = e.target.value;
    store.set('v2_perso', v ? '' : '1'); if (v) { AC.cur = v; store.set('st_band', v); } renderAcct();
  });
  document.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return; const d = b.dataset;
    if (d.vote) vote(d.id, +d.vote);
    else if (d.song && RP.songs.has(d.song)) openSongCard(d.song);
    else if (d.libOpen) openSong(d.libOpen);
    else if (d.libDel) armConfirm(b, 'Sûr ?', () => { libWrite(libAll().filter(x => x.id !== d.libDel)); renderLib(); });
  });
  songsEl.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.rpTab) { RP.tab = d.rpTab; if (RP.sel) RP.sel.clear(); renderSongs(); }
    else if (d.rp === 'add') openAdd();
    else if (d.rp === 'legacy') importLegacy(b);
    else if (d.rp === 'select') { RP.sel = RP.sel ? null : new Set(); renderSongs(); }
  });
  songsEl.addEventListener('input', e => { if (e.target.id === 'rpQ') { RP.q = e.target.value; renderSongs(); } });
  songsEl.addEventListener('change', e => {
    const t = e.target, d = t.dataset;
    if (t.id === 'rpTag') { RP.tag = t.value; renderSongs(); }
    else if (t.id === 'rpSort') { RP.sort = t.value; renderSongs(); }
    else if (d.rpSel) { t.checked ? RP.sel.add(d.rpSel) : RP.sel.delete(d.rpSel); renderSongs(); const n = $(`[data-rp-sel="${d.rpSel}"]`); if (n) n.focus(); }
    else if (d.rpBulk === 'list' && t.value) { const ids = rpFiltered().map(s => s.id).filter(i => RP.sel.has(i)); addToList(t.value, ids); RP.sel = null; rpRender(); }
    else if (d.rpBulk === 'state' && t.value) { const b = AC.db.batch(); RP.sel.forEach(i => b.update(rpSongs().doc(i), { state: t.value })); b.commit().catch(rpFail); RP.sel = null; renderSongs(); }
  });
  dlg.addEventListener('close', () => { if (!dlg.open) rpCloseSong(); }); // rouverte aussitôt : on garde la nouvelle fiche
  dlg.addEventListener('click', e => {
    if (e.target === dlg) { v2Close(); return; }
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset, id = RP.open;
    if (d.dlgClose !== undefined) v2Close();
    else if (d.hit) { const h = RP.hits[+d.hit]; $('#adTitle').value = h.title; $('#adArtist').value = h.artist; RP.pick = h; $('#adHits').innerHTML = `<li class="v2-picked">${artHTML(h)}<span>Pochette et durée (${fmtDur(h.dur)}) retenues</span></li>`; }
    else if (d.addAll !== undefined) importLegacy(b);
    else if (d.addLib) { const s = libGet(d.addLib), st = $('#adState').value; if (s) { rpAddFiche(s, st); RP.tab = st; b.closest('li').remove(); } }
    else if (d.sgState) rpSongs().doc(id).update({ state: d.sgState }).catch(rpFail);
    else if (d.comDel) { const x = AC.db.batch(); x.delete(rpSongs().doc(id).collection('comments').doc(d.comDel)); x.update(rpSongs().doc(id), { nc: firebase.firestore.FieldValue.increment(-1) }); x.commit().catch(rpFail); }
    else if (d.sg === 'fiche') openFiche(id);
    else if (d.sg === 'analyze') { const s = RP.songs.get(id); rpCloseSong(); setView('analyzer'); $('#searchInput').value = `${s.title} ${s.artist}`; $('#searchForm').requestSubmit(); }
    else if (d.sg === 'lookup') songLookup(b);
    else if (d.sg === 'del') armConfirm(b, 'Confirmer la suppression ?', () => songDelete(id));
  });
  dlg.addEventListener('input', e => { if (e.target.id === 'adTitle' || e.target.id === 'adArtist') addLookup(); });
  dlg.addEventListener('change', e => { if (e.target.matches('[data-sg-list]') && e.target.value) { addToList(e.target.value, [RP.open]); e.target.value = ''; } });
  dlg.addEventListener('submit', e => {
    e.preventDefault(); const f = e.target;
    if (f.id === 'addForm') addSubmit(); else if (f.id === 'sgForm') songSave(f); else if (f.id === 'prForm') printList(f);
    else if (f.id === 'comForm') {
      const t = $('#comTxt').value.trim(); if (!t) return; const ref = rpSongs().doc(RP.open), x = AC.db.batch();
      x.set(ref.collection('comments').doc(), { t, n: me().n, by: AC.user.uid, at: Date.now() }); x.update(ref, { nc: firebase.firestore.FieldValue.increment(1) }); x.commit().catch(rpFail); $('#comTxt').value = '';
    }
  });
  listEl.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return; const d = b.dataset, l = RP.lists.get(RP.list);
    if (d.ls === 'new') { goList(createList(`Setlist du ${new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`)); $('#edName').select(); }
    else if (d.ls === 'back') { RP.list = null; renderSetlist(); }
    else if (d.ls === 'active' || d.ls === 'arch') { RP.arch = d.ls === 'arch'; renderSetlist(); }
    else if (d.list) goList(d.list);
    else if (d.listStage) stageList(d.listStage);
    else if (!l) return;
    else if (d.setAdd) { const i = d.setAdd.indexOf(':'), si = +d.setAdd.slice(0, i), id = d.setAdd.slice(i + 1); saveSets(l.id, l.sets.map((x, k) => (k === si ? { ...x, items: [...x.items, id] } : x))); b.blur(); renderSetlist(); const q = $(`[data-set-q="${si}"]`); q.focus({ preventScroll: true }); }
    else if (d.itemDel) { saveSets(l.id, l.sets.map(x => ({ ...x, items: x.items.filter(i => i !== d.itemDel) }))); renderSetlist(); }
    else if (d.setDel) { const x = l.sets[+d.setDel], go = () => { saveSets(l.id, l.sets.filter(y => y !== x)); renderSetlist(); }; x.items.length ? armConfirm(b, 'Sûr ?', go) : go(); }
    else if (d.ed2 === 'stage') stageList(l.id);
    else if (d.ed2 === 'print') openPrint();
    else if (d.ed2 === 'lock') rpLists().doc(l.id).update({ locked: !l.locked }).catch(rpFail);
    else if (d.ed2 === 'arch') { rpLists().doc(l.id).update({ archived: !l.archived }).catch(rpFail); toast(l.archived ? 'Setlist désarchivée' : 'Setlist archivée'); }
    else if (d.ed2 === 'clone') { goList(createList(`${l.name} (copie)`, [], l.sets)); toast('Setlist dupliquée'); }
    else if (d.ed2 === 'set') { saveSets(l.id, [...l.sets, { id: rpNewId(), name: `Set ${l.sets.length + 1}`, items: [] }]); renderSetlist(); }
    else if (d.ed2 === 'del') armConfirm(b, 'Confirmer la suppression ?', () => { const id = l.id; RP.list = null; RP.lists.delete(id); rpLists().doc(id).delete().catch(rpFail); renderSetlist(); });
  });
  listEl.addEventListener('focusin', e => { if (e.target.dataset.setQ) setHits(e.target); });
  listEl.addEventListener('input', e => { if (e.target.dataset.setQ) setHits(e.target); });
  listEl.addEventListener('change', e => {
    const l = RP.lists.get(RP.list), t = e.target; if (!l) return;
    if (t.id === 'edName') { l.name = t.value.trim() || 'Setlist'; rpLists().doc(l.id).update({ name: l.name }).catch(rpFail); }
    else if (t.dataset.setName) saveSets(l.id, l.sets.map((x, i) => (i === +t.dataset.setName ? { ...x, name: t.value.trim() || `Set ${i + 1}` } : x)));
  });
  listEl.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('.v2-name')) e.target.blur(); });
  listEl.addEventListener('focusout', () => setTimeout(() => { if (listEl.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return; if (RP.dirty) renderSetlist(); else $$('[data-set-hits]').forEach(x => (x.innerHTML = '')); }, 200));
  bindDrag(listEl);
}
