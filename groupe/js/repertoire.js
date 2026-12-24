/* =====================================================================
   RÉPERTOIRE : morceaux, setlists et setlists automatiques du groupe
   bands/{id}/songs     { title, artist, album, art, dur (s), key, bpm, tune, gtr, state, tags[], notes, bt, votes{uid:±1}, nc }
   bands/{id}/setlists  { name, sets: [{ id, name, items: [idMorceau] }], alt, locked, archived }
   bands/{id}/autos     { name, state, tag, noTag, tune, gtr, artist, days, venue, sort, max }
   Chaque document porte aussi created (date) et by (auteur).
   ===================================================================== */
const STATES = [['approved', 'Validés', 'Validé'], ['working', 'En travail', 'En travail'], ['backlog', 'Idées', 'Idée'], ['rejected', 'Refusés', 'Refusé']];
const COLS = ['songs', 'setlists', 'autos', 'events', 'venues', 'away', 'talks', 'money', 'polls'];
const RP = { key: '', at: '', c: Object.fromEntries(COLS.map(k => [k, new Map()])), got: new Set(), unsub: [], ready: false, err: false,
  tab: '', q: '', tag: '', sort: 'title', sel: null, open: null, arch: false, drag: null, dirty: false, find: 0 };
RP.songs = RP.c.songs; RP.lists = RP.c.setlists;
const all = n => [...RP.c[n].values()];
const col = n => AC.db.collection('bands').doc(AC.cur).collection(n);
const rpSongs = () => col('songs'), rpLists = () => col('setlists');
const addDoc = (n, d) => { const r = col(n).doc(); r.set({ ...d, created: Date.now(), by: AC.user.uid }).catch(rpFail); return r.id; };
const updDoc = (n, id, d) => col(n).doc(id).update(d).catch(rpFail);
const delDoc = (n, id) => { const b = AC.db.batch(); if (CM.id === id) CM.list.forEach(c => b.delete(col(n).doc(id).collection('comments').doc(c.id))); b.delete(col(n).doc(id)); b.commit().catch(rpFail); };
const rpNewId = () => AC.db.collection('_').doc().id;
const rpFail = e => toast(e && e.code === 'permission-denied' ? 'Action refusée : tu n\'as pas accès à ce groupe' : navigator.onLine ? 'Enregistrement impossible, réessaie' : 'Il faut une connexion internet pour ça');
const fmtDur = s => { s = Math.round(s || 0); if (!s) return ''; const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = String(s % 60).padStart(2, '0'); return h ? `${h} h ${String(m).padStart(2, '0')}` : `${m}:${x}`; };
function parseDur(t) { t = String(t || '').trim(); if (!t) return 0; const m = /^(\d{1,3})[:'’h.](\d{1,2})$/.exec(t); return m ? +m[1] * 60 + +m[2] : /^\d{1,3}$/.test(t) ? +t * 60 : null; }
const rpScore = s => Object.values(s.votes || {}).reduce((a, b) => a + b, 0);
const rpNorm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
const rpSame = (t, a) => [...RP.songs.values()].find(s => rpNorm(s.title) === rpNorm(t) && rpNorm(s.artist) === rpNorm(a));
const rpTags = () => [...new Set([...RP.songs.values()].flatMap(s => s.tags || []))].sort((a, b) => a.localeCompare(b, 'fr'));
const tagHue = t => [...t].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
const tagHTML = t => `<span class="v2-tag" style="--h:${tagHue(t)}">${esc(t)}</span>`;
const artHTML = (s, big) => `<span class="v2-art${big ? ' big' : ''}">${s.art && /^https:\/\//.test(s.art) ? `<img src="${esc(s.art)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ico('music')}</span>`;
const listDur = l => l.sets.reduce((n, x) => n + setDur(x), 0);
const setDur = x => x.items.reduce((n, id) => n + ((RP.songs.get(id) || {}).dur || 0), 0);
const listCount = l => l.sets.reduce((n, x) => n + x.items.length, 0);
const whoName = uid => ((bandCur() || {}).info || {})[uid]?.n || (AC.user && uid === AC.user.uid ? me().n : 'Membre');

/* ---------- Écoute en direct du groupe affiché ---------- */
/* Codes, dates et nombres sont affichés tels quels : on ne garde que la forme attendue */
const CODES = ['type', 'status', 'state', 'date', 'end', 'arrive', 'check', 'start', 'stop', 'from', 'to', 'setlist', 'venue', 'event'], NUMS = ['dur', 'bpm', 'nc', 'fee', 'amount', 'cap', 'days', 'max', 'created', 'at'];
function clean(d) {
  CODES.forEach(k => { if (d[k] !== undefined) d[k] = String(d[k] ?? '').replace(/[^\w:.-]/g, ''); }); NUMS.forEach(k => { if (d[k] !== undefined) d[k] = +d[k] || 0; });
  const kit = x => ['tune', 'gtr'].forEach(k => { if (x[k] !== undefined) x[k] = String(x[k] || '').slice(0, 30); }); kit(d);
  if (d.alt) { if (typeof d.alt !== 'object') delete d.alt; else Object.keys(d.alt).forEach(i => { if (d.alt[i] && typeof d.alt[i] === 'object') kit(d.alt[i] = { ...d.alt[i] }); else delete d.alt[i]; }); }
  if (d.bt !== undefined) { d.bt = btClean(d.bt); if (!d.bt) delete d.bt; }
  if (d.votes) Object.keys(d.votes).forEach(u => { if (!Array.isArray(d.votes[u])) d.votes[u] = Math.sign(d.votes[u]) || 0; });
  if (d.opts) d.opts.forEach(o => { o.id = String(o.id).replace(/\W/g, ''); });
  return d;
}
function rpListen() {
  const key = AC.cur; if (key === RP.key) return;
  rpStop(); RP.key = key;
  COLS.forEach(n => RP.unsub.push(col(n).onSnapshot(snap => {
    if (RP.key !== key) return; const map = RP.c[n];
    snap.docChanges().forEach(c => { const f = ((map.get(c.doc.id) || {}).bt || {}).id; if (f && (c.type === 'removed' || (c.doc.data().bt || {}).id !== f)) btForget(f); // backing track retirée ou remplacée
      if (c.type === 'removed') map.delete(c.doc.id); else if (/^[\w-]+$/.test(c.doc.id)) map.set(c.doc.id, { ...clean(c.doc.data()), id: c.doc.id }); });
    RP.got.add(n); RP.ready = RP.got.size === COLS.length; if (RP.ready) { rpRender(); artKeep(); }
  }, () => { if (RP.key === key) { RP.err = true; rpRender(); } })));
}
/* Pochettes confiées au service worker, pour les avoir aussi hors connexion */
function artKeep() {
  const sw = (navigator.serviceWorker || {}).controller, l = [...RP.songs.values()].map(s => s.art).filter(Boolean), k = l.join();
  if (sw && navigator.onLine && k !== artKeep.k) { artKeep.k = k; sw.postMessage({ art: l }); }
}
function rpStop() {
  btStop();
  RP.unsub.forEach(f => f()); RP.unsub = []; if (view() !== 'admin') v2Close(); // la console garde sa fiche ouverte
  RP.got.clear(); COLS.forEach(n => RP.c[n].clear());
  Object.assign(RP, { key: '', ready: false, err: false, tab: '', q: '', tag: '', sel: null, dirty: false });
}
function rpRender() { render(); if (DL.live) { keepFocus(DL.live); icons(); } }
const rpWait = () => emptyHTML(RP.err ? 'Impossible de lire les données du groupe. Vérifie ta connexion, puis recharge la page.' : 'Chargement du répertoire…');

/* ---------- Commentaires : morceaux, événements, discussions ---------- */
const CM = { id: '', n: '', list: [], unsub: null };
function comStop() { if (CM.unsub) CM.unsub(); Object.assign(CM, { id: '', n: '', list: [], unsub: null }); }
function comStart(n, id) { comStop(); CM.n = n; CM.id = id; CM.unsub = col(n).doc(id).collection('comments').orderBy('at').onSnapshot(x => { CM.list = x.docs.map(d => ({ id: d.id, ...d.data() })); comRender(); }, () => {}); }
const comOn = (n, id) => { if (CM.id === id) comRender(); else if (!$('#v2Dlg').open) comStart(n, id); }; // page affichée : on garde l'écoute en cours
const comHTML = id => `<h4>Commentaires</h4><ul data-com="${id}" class="v2-com"></ul><form data-com-form class="v2-inline"><input name="t" class="inp" maxlength="1000" required placeholder="Écrire un commentaire" aria-label="Écrire un commentaire" autocomplete="off"><button class="v2-btn">Envoyer</button></form>`;
function comRender() {
  const el = $(`[data-com="${CM.id}"]`); if (!el) return;
  el.innerHTML = CM.list.map(c => `<li><div><b>${esc(c.n)}</b> <time>${new Date(c.at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</time>${c.by === AC.user.uid ? `<button data-com-del="${c.id}" class="v2-link dim">Supprimer</button>` : ''}</div><p>${esc(c.t)}</p></li>`).join('') || '<li class="dim">Aucun commentaire.</li>';
}
function comWrite(ref, data, n) { const x = AC.db.batch(); if (data) x.set(ref, data); else x.delete(ref); x.update(col(CM.n).doc(CM.id), { nc: firebase.firestore.FieldValue.increment(n), at: Date.now() }); x.commit().catch(rpFail); }

/* ---------- Liste des morceaux ---------- */
const rpKit = () => KITS.find(k => RP.tag.startsWith(k + ':')); // filtre par accordage ou par guitare
function rpFiltered() {
  const q = rpNorm(RP.q), cmp = (a, b) => a.title.localeCompare(b.title, 'fr');
  return [...RP.songs.values()].filter(s => (RP.tab === 'all' || s.state === RP.tab) && (!RP.tag || (rpKit() ? KIT[rpKit()].of(s) === RP.tag.slice(rpKit().length + 1) : (s.tags || []).includes(RP.tag))) && (!q || rpNorm(`${s.title} ${s.artist} ${tuneOf(s)} ${gtrOf(s)} ${(s.tags || []).join(' ')}`).includes(q)))
    .sort({ title: cmp, artist: (a, b) => (a.artist || '').localeCompare(b.artist || '', 'fr') || cmp(a, b), votes: (a, b) => rpScore(b) - rpScore(a) || cmp(a, b), recent: (a, b) => (b.created || 0) - (a.created || 0) }[RP.sort]);
}
const songSub = s => [fmtDur(s.dur), s.key ? esc(keyShort(s.key)) : '', s.bpm ? `${s.bpm} BPM` : ''].filter(Boolean).join(' · ');
function voteHTML(s) {
  const mine = (s.votes || {})[AC.user.uid] || 0, n = rpScore(s);
  return `<span class="v2-vote"><button data-vote="1" data-id="${s.id}" class="${mine > 0 ? 'up' : ''}" aria-label="Voter pour ${esc(s.title)}" aria-pressed="${mine > 0}">${ico('thumbs-up')}</button><b aria-label="Score">${n > 0 ? '+' : ''}${n}</b><button data-vote="-1" data-id="${s.id}" class="${mine < 0 ? 'down' : ''}" aria-label="Voter contre ${esc(s.title)}" aria-pressed="${mine < 0}">${ico('thumbs-down')}</button></span>`;
}
const stateName = k => (STATES.find(x => x[0] === k) || STATES[2])[2];
ROUTES.morceaux = { t: 'Morceaux', r: (el, id) => {
  if (!RP.ready) { el.innerHTML = rpWait(); return; }
  if (id && RP.tab !== id) { RP.tab = id; if (RP.sel) RP.sel.clear(); }
  const count = k => [...RP.songs.values()].filter(s => s.state === k).length;
  if (RP.tab !== 'all' && !STATES.some(x => x[0] === RP.tab)) RP.tab = (STATES.find(([k]) => count(k)) || ['backlog'])[0];
  if (!$('#rpList') || el.dataset.key !== RP.key) {
    el.dataset.key = RP.key;
    el.innerHTML = `${headHTML('Morceaux', `<button class="v2-btn main" data-rp="add">${ico('plus')}Morceau</button>`)}
      <div id="rpTabs" class="v2-tabs" role="tablist" aria-label="Avancement"></div>
      <div class="v2-filters"><input id="rpQ" class="inp" type="search" placeholder="Titre, artiste, étiquette, guitare…" aria-label="Rechercher dans le répertoire"><select id="rpTag" class="inp" aria-label="Filtrer par étiquette"></select>
        <select id="rpSort" class="inp" aria-label="Trier">${[['title', 'Titre'], ['artist', 'Artiste'], ['votes', 'Votes'], ['recent', 'Ajout récent']].map(([k, l]) => `<option value="${k}">Tri : ${l}</option>`).join('')}</select><button class="v2-btn" data-rp="select" id="rpSelBtn">Sélectionner</button></div>
      <div id="rpBulk"></div><ul id="rpList" class="v2-rows"></ul>`;
    $('#rpQ').value = RP.q; $('#rpSort').value = RP.sort;
  }
  $('#rpTabs').innerHTML = [...STATES, ['all', 'Tous']].map(([k, l]) => `<button role="tab" data-rp-tab="${k}" aria-selected="${RP.tab === k}">${l} <span>${k === 'all' ? RP.songs.size : count(k)}</span></button>`).join('');
  const used = Object.fromEntries(KITS.map(k => [k, kitUsed(k)])), kits = KITS.filter(k => used[k].length), tags = rpTags().filter(t => !kits.some(k => used[k].includes(kitKnown(k, t)))), fk = rpKit();
  if (RP.tag && !(fk ? used[fk].length && ['', ...used[fk]].includes(RP.tag.slice(fk.length + 1)) : tags.includes(RP.tag))) RP.tag = '';
  $('#rpTag').innerHTML = `<option value="">${kits.length ? 'Filtrer' : 'Étiquettes'}</option>${tags.map(t => `<option ${t === RP.tag ? 'selected' : ''}>${esc(t)}</option>`).join('')}${kits.map(k => `<optgroup label="${KIT[k].l}">${['', ...used[k]].map(t => `<option value="${k}:${esc(t)}" ${`${k}:${t}` === RP.tag ? 'selected' : ''}>${esc(t || KIT[k].std)}</option>`).join('')}</optgroup>`).join('')}`;
  $('#rpTag').classList.toggle('hidden', !tags.length && !kits.length);
  $('#rpSelBtn').textContent = RP.sel ? 'Terminer' : 'Sélectionner'; $('#rpSelBtn').classList.toggle('hidden', !RP.songs.size);
  if (RP.sel) RP.sel.forEach(id => { if (!RP.songs.has(id)) RP.sel.delete(id); });
  $('#rpBulk').innerHTML = RP.sel ? `<div class="v2-bulk"><b>${plural(RP.sel.size, 'morceau')}</b><select class="inp" data-rp-bulk="state" ${RP.sel.size ? '' : 'disabled'} aria-label="Changer l'avancement"><option value="">Passer en…</option>${STATES.map(([k, , l]) => `<option value="${k}">${l}</option>`).join('')}</select>
    <select class="inp" data-rp-bulk="list" ${RP.sel.size ? '' : 'disabled'} aria-label="Ajouter à une setlist"><option value="">Ajouter à la setlist…</option>${listOptions()}</select>
    ${KITS.map(k => `<select class="inp" data-rp-bulk="${k}" ${RP.sel.size ? '' : 'disabled'} aria-label="${KIT[k].l}">${kitOptions(k, '', `<option value="">${KIT[k].l}…</option><option value="__std">${KIT[k].std}</option>`)}</select>`).join('')}</div>` : '';
  const rows = rpFiltered();
  $('#rpList').innerHTML = rows.map(s => `<li class="v2-row">${RP.sel ? `<input type="checkbox" class="v2-check" data-rp-sel="${s.id}" ${RP.sel.has(s.id) ? 'checked' : ''} aria-label="Sélectionner ${esc(s.title)}">` : ''}
      <button class="v2-main" data-song="${s.id}">${artHTML(s)}<span class="v2-txt"><span class="v2-l1"><b>${esc(s.title)}</b> <span>${esc(s.artist)}</span></span>
        <span class="v2-l2">${RP.tab === 'all' ? `<span class="v2-st ${s.state}">${stateName(s.state)}</span>` : ''}${kitHTML(s)}${kitTags(s).map(tagHTML).join('')}<span class="mono">${songSub(s)}</span>${btIco(s)}${s.nc ? `<span class="v2-ico">${ico('message-square')}${s.nc}</span>` : ''}</span></span></button>${voteHTML(s)}</li>`).join('')
    || `<li class="v2-empty">${RP.songs.size ? (RP.q || RP.tag ? 'Aucun morceau ne correspond à ce filtre.' : 'Aucun morceau à ce stade.') : `<p>Ton répertoire est vide. Ajoute un premier morceau.</p><div class="v2-acts"><button class="v2-btn main" data-rp="add">Ajouter un morceau</button></div>`}</li>`;
} };
const listOptions = () => [...RP.lists.values()].filter(l => !l.locked && !l.archived).sort((a, b) => (b.created || 0) - (a.created || 0)).map(l => `<option value="${l.id}">${esc(l.name)}</option>`).join('') + '<option value="__new">+ Nouvelle setlist</option>';

/* ---------- Ajouter un morceau ---------- */
function openAdd() {
  v2Open(`<h3>Ajouter un morceau</h3><form id="addForm" autocomplete="off">
    <label class="v2-f">Titre<input id="adTitle" class="inp" required maxlength="120" placeholder="Zombie"></label>
    <label class="v2-f">Artiste<input id="adArtist" class="inp" required maxlength="120" placeholder="The Cranberries"></label>
    <ul id="adHits" class="v2-hits" aria-live="polite"></ul>
    <label class="v2-f">Avancement<select id="adState" class="inp">${STATES.map(([k, , l]) => `<option value="${k}" ${k === (STATES.some(x => x[0] === RP.tab) ? RP.tab : 'backlog') ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <p id="adMsg" class="v2-err hidden" role="alert"></p><button class="v2-btn main wide">Ajouter</button></form>`, 'Ajouter un morceau');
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
function newSong(o) { return { title: o.title.trim(), artist: (o.artist || '').trim(), album: o.album || '', art: o.art || '', dur: o.dur || 0, key: o.key || '', bpm: o.bpm || 0, state: o.state || 'backlog', tags: o.tags || [], notes: o.notes || '', votes: {}, nc: 0, created: Date.now(), by: AC.user.uid }; }
function addSubmit() {
  const t = $('#adTitle').value.trim(), a = $('#adArtist').value.trim(), dup = rpSame(t, a);
  if (dup) { const m = $('#adMsg'); m.textContent = `« ${dup.title} » est déjà dans le répertoire (${stateName(dup.state).toLowerCase()}).`; m.classList.remove('hidden'); return; }
  const state = $('#adState').value;
  rpSongs().add(newSong({ ...(RP.pick || {}), title: t, artist: a, state })).catch(rpFail);
  v2Close(); toast(`« ${t} » ajouté`); if (route().k === 'morceaux') go('morceaux/' + state);
}

/* ---------- Détail d'un morceau ---------- */
function openSongCard(id, lid) { // lid : la setlist d'où on ouvre la fiche
  const s = RP.songs.get(id), l = lid && RP.lists.get(lid); if (!s) return;
  v2Close(); RP.open = id; RP.from = l ? lid : null;
  const q = encodeURIComponent(`${s.artist} ${s.title}`), link = (u, i, l) => `<a class="v2-btn" href="${u}" target="_blank" rel="noopener">${ico(i)}${l}</a>`;
  v2Open(`<div class="v2-song">${artHTML(s, true)}<div><h3>${esc(s.title)}</h3><p>${esc(s.artist)}${s.album ? ` · ${esc(s.album)}` : ''}</p></div></div>
    ${l ? altHTML(l, id) : ''}<div id="sgLive"></div>
    <div class="v2-acts">${link(`https://www.youtube.com/results?search_query=${q}`, 'play', 'YouTube')}${link(`https://www.ultimate-guitar.com/search.php?search_type=title&value=${q}`, 'guitar', 'Tablatures')}${link(`https://genius.com/search?q=${q}`, 'mic', 'Paroles')}</div>
    <div id="sgBt"></div>
    <label class="v2-f">Ajouter à une setlist<select class="inp" data-sg-list><option value="">Choisir…</option>${listOptions()}</select></label>
    <details ${s.dur && s.key ? '' : 'open'}><summary>Informations</summary><form id="sgForm" class="v2-grid">
      <label class="v2-f">Titre<input name="title" class="inp" required maxlength="120" value="${esc(s.title)}"></label><label class="v2-f">Artiste<input name="artist" class="inp" maxlength="120" value="${esc(s.artist)}"></label>
      <label class="v2-f">Durée<input name="dur" class="inp" placeholder="4:30" value="${fmtDur(s.dur)}"></label><label class="v2-f">Tonalité<input name="key" class="inp" maxlength="20" placeholder="Em" value="${esc(s.key)}"></label>
      <label class="v2-f">Tempo<input name="bpm" class="inp" type="number" min="30" max="300" placeholder="BPM" value="${s.bpm || ''}"></label>${KITS.map(k => field(KIT[k].l, `<select name="${k}" class="inp" data-kit="${k}">${kitOptions(k, KIT[k].of(s), `<option value="">${KIT[k].std}</option>`, KIT_NEW)}</select>`)).join('')}<label class="v2-f">Étiquettes<input name="tags" class="inp" list="sgTags" placeholder="rappel, reprise" value="${esc((s.tags || []).join(', '))}"></label><datalist id="sgTags">${rpTags().map(t => `<option value="${esc(t)}">`).join('')}</datalist>
      <label class="v2-f full">Notes de jeu<textarea name="notes" class="inp" rows="3" maxlength="2000" placeholder="Intro à la basse, solo doublé…">${esc(s.notes)}</textarea></label>
      <p id="sgMsg" class="v2-err hidden full" role="alert"></p><button class="v2-btn main">Enregistrer</button><button type="button" class="v2-btn" data-sg="lookup">Trouver pochette et durée</button></form></details>
    ${comHTML(id)}<button class="v2-link danger" data-sg="del">Supprimer du répertoire</button>`, s.title, renderSongLive);
  comStart('songs', id);
}
function renderSongLive() { // ce qui bouge quand un autre membre agit (le formulaire en cours de saisie n'est pas touché)
  const s = RP.songs.get(RP.open), el = $('#sgLive'); if (!s) { if (RP.ready) v2Close(); return; } if (!el) return;
  const v = Object.entries(s.votes || {});
  el.innerHTML = `<div class="v2-seg" role="group" aria-label="Avancement">${STATES.map(([k, , l]) => `<button data-sg-state="${k}" aria-pressed="${s.state === k}">${l}</button>`).join('')}</div>
    <div class="v2-voters">${voteHTML(s)}<span>${v.length ? v.map(([u, n]) => `${esc(whoName(u))} ${n > 0 ? 'pour' : 'contre'}`).join(', ') : 'Personne n\'a encore voté'}</span></div>`;
  btDraw();
}
function songSave(f) {
  const v = n => f.elements[n].value.trim(), dur = parseDur(v('dur')), msg = $('#sgMsg');
  if (dur === null) { msg.textContent = 'Écris la durée en minutes et secondes, par exemple 4:30.'; msg.classList.remove('hidden'); f.elements.dur.focus(); return; }
  msg.classList.add('hidden');
  const kv = k => (v(k) === '__new' ? '' : kitKnown(k, v(k)) || v(k));
  // une étiquette d'accordage qu'on vient d'ajouter remplit le champ Accordage resté sur Standard
  const tags = [...new Set(v('tags').split(',').map(t => t.trim().slice(0, 30)).filter(Boolean))].slice(0, 12);
  rpSongs().doc(RP.open).update({ title: v('title'), artist: v('artist'), dur, key: v('key'), bpm: +v('bpm') || 0, tune: kv('tune') || tags.filter(t => !(RP.songs.get(RP.open).tags || []).includes(t)).map(tuneKnown).find(Boolean) || '', gtr: kv('gtr'), tags, notes: v('notes') }).catch(rpFail);
  toast('Morceau enregistré');
}
async function songLookup(btn) {
  const f = $('#sgForm'), id = RP.open; btn.disabled = true;
  try {
    const h = (await itunes(`${f.elements.title.value} ${f.elements.artist.value}`))[0];
    if (!h) toast('Rien trouvé pour ce titre');
    else { await rpSongs().doc(id).update({ art: h.art, album: h.album, dur: h.dur }); if (RP.open === id) { openSongCard(id, RP.from); toast('Pochette et durée trouvées'); } }
  } catch (e) { toast('Recherche impossible pour le moment'); }
  btn.disabled = false;
}
function vote(id, n) { const cur = (RP.songs.get(id).votes || {})[AC.user.uid] || 0; rpSongs().doc(id).update({ [`votes.${AC.user.uid}`]: cur === n ? firebase.firestore.FieldValue.delete() : n }).catch(rpFail); }
function songDelete(id) {
  const b = AC.db.batch();
  CM.list.forEach(c => b.delete(rpSongs().doc(id).collection('comments').doc(c.id)));
  RP.lists.forEach(l => { if (l.sets.some(x => x.items.includes(id))) b.update(rpLists().doc(l.id), { sets: l.sets.map(x => ({ ...x, items: x.items.filter(i => i !== id) })), ...altDrop(l, i => i !== id) }); });
  btRefs(AC.db.collection('bands').doc(AC.cur), RP.songs.get(id).bt).forEach(r => b.delete(r));
  b.delete(rpSongs().doc(id)); b.commit().catch(rpFail); v2Close(); toast('Morceau supprimé');
}
/* Ajoute des morceaux au dernier set d'une setlist (ou d'une nouvelle) */
function addToList(lid, ids) {
  if (lid === '__new') { const id = createList('Nouvelle setlist', ids); v2Close(); RP.sel = null; goList(id); return; }
  const l = RP.lists.get(lid); if (!l) return;
  const have = new Set(l.sets.flatMap(x => x.items)), add = ids.filter(i => !have.has(i));
  if (!add.length) { toast(`Déjà dans « ${l.name} »`); return; }
  saveSets(lid, l.sets.map((x, i) => (i === l.sets.length - 1 ? { ...x, items: [...x.items, ...add] } : x))); toast(`Ajouté à « ${l.name} »`);
}

/* ---------- Setlists ---------- */
function createList(name, items = [], sets, alt) {
  const ref = rpLists().doc(), d = { name, sets: sets || [{ id: rpNewId(), name: 'Set 1', items }], ...(alt ? { alt } : {}), locked: false, archived: false, nc: 0, created: Date.now(), by: AC.user.uid };
  RP.lists.set(ref.id, { id: ref.id, ...d }); ref.set(d).catch(rpFail); return ref.id;
}
const goList = id => go('setlists/' + id);
const altDrop = (l, keep) => Object.fromEntries(Object.keys(l.alt || {}).filter(i => !keep(i)).map(i => [`alt.${i}`, firebase.firestore.FieldValue.delete()])); // réglages des morceaux qui quittent la setlist
function saveSets(id, sets) {
  const l = RP.lists.get(id), has = new Set(sets.flatMap(x => x.items)), gone = altDrop(l, i => has.has(i)); l.sets = sets; Object.keys(gone).forEach(k => delete l.alt[k.slice(4)]);
  rpLists().doc(id).update({ sets, ...gone }).catch(rpFail);
}
const renderSetlist = () => { if (view() === 'setlists') { ROUTES.setlists.r($('#v-setlists'), route().id); icons(); } };
ROUTES.setlists = { t: 'Setlists', r: (el, id) => {
  RP.list = id;
  if (RP.drag) { RP.dirty = true; return; }
  const a = document.activeElement; if (el.dataset.cur === id && el.contains(a) && a.tagName === 'INPUT') { RP.dirty = true; return; } // saisie en cours : on attend
  el.dataset.cur = id;
  RP.dirty = false;
  if (!RP.ready) { el.innerHTML = rpWait(); return; }
  const l = id && RP.lists.get(id);
  if (l) { renderEditor(el, l); if (RP.pickName && $('#edName')) { RP.pickName = false; setTimeout(() => $('#edName') && $('#edName').select(), 0); } } else {
    const tot = all('setlists'), arch = tot.filter(x => x.archived), rows = (RP.arch ? arch : tot.filter(x => !x.archived)).sort((x, y) => (y.created || 0) - (x.created || 0));
    el.innerHTML = `${headHTML('Setlists', `<button class="v2-btn main" data-ls="new">${ico('plus')}Setlist</button>`, partOn('auto') ? `<a class="v2-link" href="#auto">${ico('wand-sparkles')}Setlists auto</a>` : '')}
      ${arch.length ? `<div class="v2-tabs" role="tablist"><button role="tab" data-ls="active" aria-selected="${!RP.arch}">En cours <span>${tot.length - arch.length}</span></button><button role="tab" data-ls="arch" aria-selected="${RP.arch}">Archivées <span>${arch.length}</span></button></div>` : ''}
      <ul class="v2-rows">${rows.map(x => `<li class="v2-row"><button class="v2-main" data-list="${x.id}"><span class="v2-art">${ico(x.locked ? 'lock' : 'list-ordered')}</span><span class="v2-txt"><span class="v2-l1">${x.locked ? `<em class="v2-lk">${ico('lock')}</em>` : ''}<b>${esc(x.name)}</b></span><span class="v2-l2"><span class="mono">${[plural(listCount(x), 'titre'), fmtDur(listDur(x)), x.sets.length > 1 ? `${x.sets.length} sets` : ''].filter(Boolean).join(' · ')}</span></span></span></button>
        ${listCount(x) ? `<a class="v2-btn sq" href="#imprimer/${x.id}" aria-label="Imprimer : ${esc(x.name)}">${ico('printer')}</a><button class="v2-btn sq" data-list-stage="${x.id}" aria-label="Mode scène : ${esc(x.name)}">${ico('presentation')}</button>` : ''}</li>`).join('') || `<li class="v2-empty">${RP.arch ? 'Aucune setlist archivée.' : 'Aucune setlist. Crée la première pour ta prochaine répète ou ton prochain concert.'}</li>`}</ul>`;
  }
} };
function renderEditor(el, l) {
  const ro = l.locked || l.archived, miss = l.sets.flatMap(x => x.items).filter(i => !(RP.songs.get(i) || {}).dur).length; let n = 0;
  const songs = playSets(l), flow = kitFlow(songs), chg = kitCount(songs);
  const act = (k, i, t) => `<button class="v2-btn" data-ed2="${k}">${ico(i)}<span>${t}</span></button>`;
  el.innerHTML = `<div class="v2-crumb"><a class="v2-link back" href="#setlists">${ico('chevron-left')}Setlists</a></div>
    <div class="v2-head">${ro ? `<h2>${esc(l.name)}</h2>` : `<input id="edName" class="v2-name" value="${esc(l.name)}" maxlength="80" aria-label="Nom de la setlist">`}
      <button class="v2-btn main" data-ed2="stage" ${listCount(l) ? '' : 'disabled'}>${ico('presentation')}Scène</button></div>
    <p class="v2-sum mono">${plural(listCount(l), 'titre')}${listDur(l) ? ` · ${fmtDur(listDur(l))}` : ''}${miss && listDur(l) ? ` · durée inconnue pour ${miss}` : ''}${chg ? ` · ${chg}` : ''}</p>
    <div class="v2-acts">${act('print', 'printer', 'Imprimer')}${l.archived ? '' : act('lock', l.locked ? 'lock-open' : 'lock', l.locked ? 'Déverrouiller' : 'Verrouiller')}${act('clone', 'copy', 'Dupliquer')}${act('share', 'share-2', 'Partager')}${act('com', 'message-square', `Commentaires${l.nc ? ` (${l.nc})` : ''}`)}${act('arch', 'archive', l.archived ? 'Désarchiver' : 'Archiver')}</div>
    <div id="edBt"></div><div class="v2-sets">${l.sets.map((x, si) => `<section class="v2-set"><header>${ro ? `<h3>${esc(x.name)}</h3>` : `<input class="v2-name" data-set-name="${si}" value="${esc(x.name)}" maxlength="40" aria-label="Nom du set">`}<span class="mono">${plural(x.items.length, 'titre')}${setDur(x) ? ` · ${fmtDur(setDur(x))}` : ''}</span>${!ro && l.sets.length > 1 ? `<button class="v2-btn sq" data-set-del="${si}" aria-label="Supprimer ce set">${ico('trash-2')}</button>` : ''}</header>
      <ol class="v2-drop" data-set="${si}">${x.items.map((id, i) => { const s = songs[si][i] || { title: 'Morceau supprimé', artist: '' }, c = flow[si][i]; n++; return `<li class="v2-row${c ? ' chg' : ''}" data-item="${id}">${c ? `<span class="v2-chg">${ico(c.back ? 'undo-2' : KIT[c.gtr ? 'gtr' : 'tune'].i)}<span>${esc(c.text)}</span></span>` : ''}${ro ? '' : `<button class="v2-grip" data-grip aria-label="Déplacer ${esc(s.title)} (flèches haut et bas)">${ico('grip-vertical')}</button>`}<span class="v2-n mono">${n}</span>
        <button class="v2-main" data-song="${id}"><span class="v2-txt"><span class="v2-l1"><b>${esc(s.title)}</b> <span>${esc(s.artist)}</span></span><span class="v2-l2">${kitHTML(s)}${kitTags(s).map(tagHTML).join('')}<span class="mono">${songSub(s)}</span>${btIco(s)}</span></span></button>
        ${ro ? '' : `<button class="v2-btn sq ghost" data-item-del="${id}" aria-label="Retirer ${esc(s.title)}">${ico('x')}</button>`}</li>`; }).join('')}</ol>
      ${ro ? '' : `${kitButton(l, si)}<div class="v2-addsong"><input class="inp" data-set-q="${si}" type="search" placeholder="Ajouter un morceau à ce set" aria-label="Ajouter un morceau à ${esc(x.name)}"><ul class="v2-hits" data-set-hits="${si}"></ul></div>`}</section>`).join('')}</div>
    ${ro ? '' : `<button class="v2-btn wide dashed" data-ed2="set">${ico('plus')}Ajouter un set</button>`}
    <button class="v2-link danger" data-ed2="del">Supprimer la setlist</button>`;
  btDraw();
}
function setHits(inp) {
  const l = RP.lists.get(RP.list), si = +inp.dataset.setQ, q = rpNorm(inp.value), have = new Set(l.sets.flatMap(x => x.items)), rank = { approved: 0, working: 1, backlog: 2 };
  const hits = [...RP.songs.values()].filter(s => s.state !== 'rejected' && !have.has(s.id) && (!q || rpNorm(`${s.title} ${s.artist} ${tuneOf(s)} ${gtrOf(s)} ${(s.tags || []).join(' ')}`).includes(q))).sort((a, b) => rank[a.state] - rank[b.state] || a.title.localeCompare(b.title, 'fr')).slice(0, 8);
  $(`[data-set-hits="${si}"]`).innerHTML = hits.map(s => `<li><button type="button" data-set-add="${si}:${s.id}"><span class="v2-txt"><b>${esc(s.title)}</b><span>${esc(s.artist)}${KITS.map(k => KIT[k].of(s)).filter(Boolean).map(x => ` · ${esc(x)}`).join('')}${s.state === 'approved' ? '' : ` · ${STATES.find(x => x[0] === s.state)[2].toLowerCase()}`}</span></span>${ico('plus')}</button></li>`).join('') || `<li class="dim">${RP.songs.size ? 'Aucun autre morceau trouvé dans le répertoire.' : 'Ton répertoire est vide.'}</li>`; icons();
}
/* Set et rang d'une ligne : l'identifiant ne suffit pas, un morceau peut figurer deux fois */
const itemAt = n => { const li = n.closest('li'), ol = li.parentElement; return { si: +ol.dataset.set, i: [...ol.children].indexOf(li) }; };
/* Glisser-déposer au doigt ou à la souris, aussi d'un set à l'autre */
function bindDrag(el) {
  const read = () => { const l = RP.lists.get(RP.list); return l.sets.map((x, i) => ({ ...x, items: $$(`[data-set="${i}"] > [data-item]`, el).map(n => n.dataset.item) })); };
  const place = (li, x, y) => {
    const zones = $$('.v2-drop', el); let z = zones.find(o => { const r = o.parentElement.getBoundingClientRect(); return x >= r.left - 12 && x <= r.right + 12 && y >= r.top && y <= r.bottom; });
    if (!z) return; const next = [...z.children].find(o => o !== li && y < o.getBoundingClientRect().top + o.offsetHeight / 2);
    if (next ? li.nextElementSibling !== next : z.lastElementChild !== li) z.insertBefore(li, next || null);
  };
  el.addEventListener('pointerdown', e => {
    const g = e.target.closest('[data-grip]'); if (!g || e.button) return; e.preventDefault(); g.focus();
    const li = g.closest('li'), before = JSON.stringify(read()); let x = e.clientX, y = e.clientY, raf = 0; RP.drag = li; li.classList.add('drag');
    const tick = () => { const m = y < 110 ? -9 : y > innerHeight - 110 ? 9 : 0; if (m) { scrollBy(0, m); place(li, x, y); } raf = requestAnimationFrame(tick); }; tick();
    const move = v => { if (v.pointerId === e.pointerId) { x = v.clientX; y = v.clientY; place(li, x, y); } };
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
    const id = g.closest('li').dataset.item, sets = read(), { si, i } = itemAt(g), to = i + d; let at = [si, to];
    sets[si].items.splice(i, 1);
    if (to >= 0 && to <= sets[si].items.length) sets[si].items.splice(to, 0, id);
    else if (sets[si + d]) { if (d < 0) sets[si + d].items.push(id); else sets[si + d].items.unshift(id); at = [si + d, d < 0 ? sets[si + d].items.length - 1 : 0]; } else return;
    saveSets(RP.list, sets); renderSetlist(); $$(`[data-set="${at[0]}"] [data-grip]`, el)[at[1]].focus();
  });
}
const stageList = id => openStage(playSets(RP.lists.get(id)).flat().filter(Boolean));
async function shareList(l) {
  let n = 0; const text = `${l.name}\n${l.sets.map(x => `${l.sets.length > 1 ? `\n${x.name}${setDur(x) ? ` (${fmtDur(setDur(x))})` : ''}\n` : ''}${x.items.map(i => playAs(l, i)).filter(Boolean).map(s => `${++n}. ${s.title} – ${s.artist}${[s.key ? keyShort(s.key) : '', tuneOf(s), gtrOf(s) ? `guitare ${gtrOf(s)}` : ''].filter(Boolean).map((x, i, a) => (i ? '' : ` (${a.join(', ')})`)).join('')}`).join('\n')}`).join('\n')}`;
  try { if (navigator.share) { await navigator.share({ title: l.name, text }); return; } } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(text); toast('Setlist copiée : colle-la dans un message'); } catch (e) { toast('Copie impossible sur ce navigateur'); }
}

/* ---------- Setlists automatiques : un filtre qui se met à jour tout seul ---------- */
const AUTO_SORT = [['title', 'Titre'], ['artist', 'Artiste'], ['votes', 'Votes'], ['recent', 'Ajout récent'], ['random', 'Au hasard']];
const playedAt = v => new Set(all('events').filter(e => e.venue === v && RP.lists.has(e.setlist)).flatMap(e => RP.lists.get(e.setlist).sets.flatMap(x => x.items)));
function autoSongs(a) {
  const cmp = (x, y) => x.title.localeCompare(y.title, 'fr'), no = a.venue ? playedAt(a.venue) : new Set(), h = s => [...(s.id + (a.seed || ''))].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7);
  const l = all('songs').filter(s => (!a.state || s.state === a.state) && (!a.tag || (s.tags || []).includes(a.tag)) && (!a.noTag || !(s.tags || []).includes(a.noTag)) && KITS.every(k => !a[k] || KIT[k].of(s) === (a[k] === '__std' ? '' : a[k])) && (!a.artist || rpNorm(s.artist).includes(rpNorm(a.artist))) && (!a.days || s.created > Date.now() - a.days * 864e5) && !no.has(s.id))
    .sort({ title: cmp, artist: (x, y) => x.artist.localeCompare(y.artist, 'fr') || cmp(x, y), votes: (x, y) => rpScore(y) - rpScore(x) || cmp(x, y), recent: (x, y) => y.created - x.created, random: (x, y) => h(x) - h(y) }[a.sort || 'title']);
  return a.max ? l.slice(0, a.max) : l;
}
const autoText = a => [a.state ? stateName(a.state) : 'Tous les morceaux', a.tag ? `avec « ${a.tag} »` : '', a.noTag ? `sans « ${a.noTag} »` : '', ...KITS.map(k => (a[k] ? `${KIT[k].l.toLowerCase()} ${a[k] === '__std' ? KIT[k].std.toLowerCase() : a[k]}` : '')), a.artist ? `artiste « ${a.artist} »` : '', a.days ? `ajoutés depuis ${a.days} jours` : '', a.venue && RP.c.venues.has(a.venue) ? `jamais joués à ${RP.c.venues.get(a.venue).name}` : '', a.max ? `${a.max} au maximum` : '', a.sort === 'random' ? 'au hasard' : ''].filter(Boolean).join(', ');
ROUTES.auto = { t: 'Setlists auto', r: (el, id) => {
  if (!RP.ready) { el.innerHTML = rpWait(); return; }
  const a = id && RP.c.autos.get(id);
  if (!a) { el.innerHTML = `${headHTML('Setlists auto', `<button class="v2-btn main" data-au="new">${ico('plus')}Setlist auto</button>`, `<a class="v2-link" href="#setlists">${ico('list-ordered')}Setlists</a>`)}
    ${all('autos').length ? `<ul class="v2-rows">${all('autos').sort((x, y) => x.name.localeCompare(y.name, 'fr')).map(x => { const s = autoSongs(x), d = s.reduce((n, y) => n + (y.dur || 0), 0); return `<li class="v2-row"><a class="v2-main" href="#auto/${x.id}"><span class="v2-art">${ico('wand-sparkles')}</span><span class="v2-txt"><span class="v2-l1"><b>${esc(x.name)}</b></span><span class="v2-l2">${esc(autoText(x))}</span></span></a><span class="v2-l2 mono">${plural(s.length, 'titre')}${d ? ` · ${fmtDur(d)}` : ''}</span></li>`; }).join('')}</ul>` : emptyHTML('Une setlist auto se remplit toute seule selon tes critères, par exemple « 10 morceaux validés jamais joués dans ce bar ».')}`; return; }
  const s = autoSongs(a), d = s.reduce((n, y) => n + (y.dur || 0), 0);
  el.innerHTML = `<div class="v2-crumb"><a class="v2-link back" href="#auto">${ico('chevron-left')}Setlists auto</a></div><div class="v2-head"><h2>${esc(a.name)}</h2><button class="v2-btn main" data-au="make" ${s.length ? '' : 'disabled'}>Créer une setlist</button></div>
    <p class="v2-sum">${esc(autoText(a))} · ${plural(s.length, 'titre')}${d ? ` · ${fmtDur(d)}` : ''}</p>
    <div class="v2-acts"><button class="v2-btn" data-au="edit">${ico('sliders-horizontal')}Critères</button>${a.sort === 'random' ? `<button class="v2-btn" data-au="mix">${ico('shuffle')}Remélanger</button>` : ''}<button class="v2-btn" data-au="print" ${s.length ? '' : 'disabled'}>${ico('printer')}Imprimer</button><button class="v2-btn" data-au="stage" ${s.length ? '' : 'disabled'}>${ico('presentation')}Scène</button></div>
    ${s.length ? `<ol class="v2-rows">${s.map((x, i) => `<li class="v2-row"><span class="v2-n mono">${i + 1}</span><button class="v2-main" data-song="${x.id}">${artHTML(x)}<span class="v2-txt"><span class="v2-l1"><b>${esc(x.title)}</b> <span>${esc(x.artist)}</span></span><span class="v2-l2">${kitHTML(x)}${kitTags(x).map(tagHTML).join('')}<span class="mono">${songSub(x)}</span>${btIco(x)}</span></span></button></li>`).join('')}</ol>` : emptyHTML('Aucun morceau ne correspond à ces critères.')}`;
} };
function openAuto(id) {
  const a = RP.c.autos.get(id) || { name: '', state: 'approved', sort: 'title' }, o = (l, cur, first) => `<option value="">${first}</option>${l.map(([k, t]) => `<option value="${esc(k)}" ${k === cur ? 'selected' : ''}>${esc(t)}</option>`).join('')}`, tags = rpTags().map(t => [t, t]);
  v2Open(`<h3>${id ? 'Critères' : 'Nouvelle setlist auto'}</h3><form data-form="auto" data-id="${id || ''}" class="v2-grid">${field('Nom', `<input name="name" class="inp" required maxlength="80" value="${esc(a.name)}" placeholder="Validés, jamais joués ici">`, 'full')}
    ${field('Avancement', `<select name="state" class="inp">${o(STATES.map(x => [x[0], x[1]]), a.state, 'Tous')}</select>`)}${field('Artiste contient', `<input name="artist" class="inp" value="${esc(a.artist || '')}">`)}
    ${field('Avec l\'étiquette', `<select name="tag" class="inp">${o(tags, a.tag, 'Peu importe')}</select>`)}${field('Sans l\'étiquette', `<select name="noTag" class="inp">${o(tags, a.noTag, 'Peu importe')}</select>`)}
    ${partOn('agenda') || a.venue ? field('Jamais joués à', `<select name="venue" class="inp">${o(all('venues').map(v => [v.id, v.name]), a.venue, 'Peu importe')}</select>`) : ''}${field('Ajoutés depuis (jours)', `<input name="days" type="number" min="1" class="inp" value="${a.days || ''}">`)}
    ${KITS.map(k => field(KIT[k].l, `<select name="${k}" class="inp">${kitOptions(k, a[k] === '__std' ? '' : a[k] || '', `<option value="">Peu importe</option><option value="__std" ${a[k] === '__std' ? 'selected' : ''}>${KIT[k].std}</option>`)}</select>`)).join('')}${field('Tri', `<select name="sort" class="inp">${AUTO_SORT.map(([k, t]) => `<option value="${k}" ${k === a.sort ? 'selected' : ''}>${t}</option>`).join('')}</select>`)}${field('Nombre maximum', `<input name="max" type="number" min="1" class="inp" value="${a.max || ''}">`)}
    <button class="v2-btn main full">Enregistrer</button></form>${id ? '<button class="v2-link danger" data-au="del">Supprimer cette setlist auto</button>' : ''}`, 'Setlist auto');
}
const FORMS = {}; // formulaires des fenêtres : nom → fonction(formulaire, identifiant)
FORMS.auto = (f, id) => {
  const d = Object.fromEntries(['name', 'state', 'artist', 'tag', 'noTag', 'tune', 'gtr', 'venue', 'sort'].map(k => [k, val(f, k)])); d.days = +val(f, 'days') || 0; d.max = +val(f, 'max') || 0;
  if (id) updDoc('autos', id, d); else { id = addDoc('autos', d); RP.c.autos.set(id, { id, ...d, created: Date.now() }); } v2Close(); go('auto/' + id);
};

function bindRepertoire() {
  const songsEl = $('#v-morceaux'), listEl = $('#v-setlists'), autoEl = $('#v-auto'), dlg = $('#v2Dlg');
  document.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return; const d = b.dataset;
    if (d.vote) vote(d.id, +d.vote);
    else if (d.comDel) comWrite(col(CM.n).doc(CM.id).collection('comments').doc(d.comDel), null, -1);
    else if (d.song && RP.songs.has(d.song)) openSongCard(d.song, listEl.contains(b) && b.closest('[data-item]') ? RP.list : null);
  });
  document.addEventListener('submit', e => {
    const f = e.target; if (f.dataset.comForm === undefined) return; e.preventDefault(); const t = val(f, 't'); if (!t) return;
    comWrite(col(CM.n).doc(CM.id).collection('comments').doc(), { t, n: me().n, by: AC.user.uid, at: Date.now() }, 1); f.reset();
  });
  $('main').addEventListener('submit', e => { const f = e.target; if (f.dataset.form) { e.preventDefault(); FORMS[f.dataset.form](f, f.dataset.id); } });
  songsEl.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.rpTab) go('morceaux/' + d.rpTab);
    else if (d.rp === 'add') openAdd();
    else if (d.rp === 'select') { RP.sel = RP.sel ? null : new Set(); render(); }
  });
  songsEl.addEventListener('input', e => { if (e.target.id === 'rpQ') { RP.q = e.target.value; render(); } });
  songsEl.addEventListener('change', e => {
    const t = e.target, d = t.dataset;
    if (t.id === 'rpTag') { RP.tag = t.value; render(); }
    else if (t.id === 'rpSort') { RP.sort = t.value; render(); }
    else if (d.rpSel) { t.checked ? RP.sel.add(d.rpSel) : RP.sel.delete(d.rpSel); render(); const n = $(`[data-rp-sel="${d.rpSel}"]`); if (n) n.focus(); }
    else if (d.rpBulk === 'list' && t.value) { const ids = rpFiltered().map(s => s.id).filter(i => RP.sel.has(i)); addToList(t.value, ids); RP.sel = null; rpRender(); }
    else if (KIT[d.rpBulk] && t.value) { const b = AC.db.batch(), k = d.rpBulk, v = t.value === '__std' ? '' : t.value; RP.sel.forEach(i => b.update(rpSongs().doc(i), { [k]: v })); b.commit().catch(rpFail); toast(`${KIT[k].l} : ${v || KIT[k].std.toLowerCase()}`); RP.sel = null; render(); }
    else if (d.rpBulk === 'state' && t.value) { const b = AC.db.batch(); RP.sel.forEach(i => b.update(rpSongs().doc(i), { state: t.value })); b.commit().catch(rpFail); RP.sel = null; render(); }
  });
  dlg.addEventListener('close', () => { if (!dlg.open) { dlgClosed(); render(); } }); // rouverte aussitôt : on garde la nouvelle fenêtre
  dlg.addEventListener('click', e => {
    if (e.target === dlg) { v2Close(); return; }
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset, id = RP.open;
    if (d.dlgClose !== undefined) v2Close();
    else if (d.hit) { const h = RP.hits[+d.hit]; $('#adTitle').value = h.title; $('#adArtist').value = h.artist; RP.pick = h; $('#adHits').innerHTML = `<li class="v2-picked">${artHTML(h)}<span>Pochette et durée (${fmtDur(h.dur)}) retenues</span></li>`; }
    else if (d.sgState) rpSongs().doc(id).update({ state: d.sgState }).catch(rpFail);
    else if (d.sg === 'lookup') songLookup(b);
    else if (d.sg === 'del') armConfirm(b, 'Confirmer la suppression ?', () => songDelete(id));
  });
  dlg.addEventListener('input', e => { if (e.target.id === 'adTitle' || e.target.id === 'adArtist') addLookup(); });
  dlg.addEventListener('change', e => {
    const t = e.target, k = t.dataset.kit;
    if (k && t.value === '__new') { const n = document.createElement('input'); Object.assign(n, { name: t.name || '', className: 'inp', maxLength: 30, placeholder: KIT[k].ph }); if (t.dataset.alt) n.dataset.alt = k; t.replaceWith(n); n.focus(); return; } // un nom à soi
    if (t.dataset.alt) { const a = t.dataset.alt, v = t.value.trim(), l = RP.lists.get(RP.from); if (l) { altSet(l, RP.open, a, v === '__std' ? '' : v || '__def'); toast('Enregistré pour cette setlist'); } return; }
    if (e.target.matches('[data-sg-list]') && e.target.value) { addToList(e.target.value, [RP.open]); e.target.value = ''; } });
  dlg.addEventListener('submit', e => {
    e.preventDefault(); const f = e.target;
    if (f.id === 'addForm') addSubmit(); else if (f.id === 'sgForm') songSave(f);
    else if (f.dataset.form) FORMS[f.dataset.form](f, f.dataset.id);
  });
  listEl.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return; const d = b.dataset, l = RP.lists.get(RP.list);
    if (d.ls === 'new') { goList(createList(`Setlist du ${new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`)); RP.pickName = true; }
    else if (d.ls === 'active' || d.ls === 'arch') { RP.arch = d.ls === 'arch'; renderSetlist(); }
    else if (d.list) goList(d.list);
    else if (d.listStage) stageList(d.listStage);
    else if (!l) return;
    else if (d.setAdd) { const i = d.setAdd.indexOf(':'), si = +d.setAdd.slice(0, i), id = d.setAdd.slice(i + 1); saveSets(l.id, l.sets.map((x, k) => (k === si ? { ...x, items: [...x.items, id] } : x))); b.blur(); renderSetlist(); const q = $(`[data-set-q="${si}"]`); q.focus({ preventScroll: true }); }
    else if (d.itemDel) { const { si, i } = itemAt(b); saveSets(l.id, l.sets.map((x, k) => (k === si ? { ...x, items: x.items.filter((y, n) => n !== i || y !== d.itemDel) } : x))); renderSetlist(); }
    else if (d.setDel) { const x = l.sets[+d.setDel], go = () => { saveSets(l.id, l.sets.filter(y => y !== x)); renderSetlist(); }; x.items.length ? armConfirm(b, 'Sûr ?', go) : go(); }
    else if (d.kitGroup) { kitMove(l, +d.kitGroup, kitGather(l, l.sets[+d.kitGroup].items), true); toast('Morceaux regroupés'); }
    else if (d.kitBack) kitMove(l, +d.kitBack, RP.undo.was, false);
    else if (d.ed2 === 'stage') stageList(l.id);
    else if (d.ed2 === 'print') go('imprimer/' + l.id);
    else if (d.ed2 === 'share') shareList(l);
    else if (d.ed2 === 'com') { v2Open(`<h3>${esc(l.name)}</h3>${comHTML(l.id)}`, 'Commentaires'); comStart('setlists', l.id); }
    else if (d.ed2 === 'lock') rpLists().doc(l.id).update({ locked: !l.locked }).catch(rpFail);
    else if (d.ed2 === 'arch') { rpLists().doc(l.id).update({ archived: !l.archived }).catch(rpFail); toast(l.archived ? 'Setlist désarchivée' : 'Setlist archivée'); }
    else if (d.ed2 === 'clone') { goList(createList(`${l.name} (copie)`, [], l.sets, l.alt)); toast('Setlist dupliquée'); }
    else if (d.ed2 === 'set') { saveSets(l.id, [...l.sets, { id: rpNewId(), name: `Set ${l.sets.length + 1}`, items: [] }]); renderSetlist(); }
    else if (d.ed2 === 'del') armConfirm(b, 'Confirmer la suppression ?', () => { const id = l.id; RP.lists.delete(id); rpLists().doc(id).delete().catch(rpFail); go('setlists'); });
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
  const auAct = e => {
    const b = e.target.closest('[data-au]'); if (!b || b.disabled) return; const k = b.dataset.au, id = route().id, a = RP.c.autos.get(id);
    if (k === 'new') openAuto(); else if (k === 'edit') openAuto(id); else if (k === 'stage') openStage(autoSongs(a)); else if (k === 'print') go('imprimer/' + id);
    else if (k === 'mix') updDoc('autos', id, { seed: String(Date.now()) }); else if (k === 'make') { goList(createList(a.name, autoSongs(a).map(s => s.id))); toast('Setlist créée : tu peux la réorganiser'); }
    else if (k === 'del') armConfirm(b, 'Confirmer la suppression ?', () => { delDoc('autos', id); v2Close(); go('auto'); });
  };
  autoEl.addEventListener('click', auAct); dlg.addEventListener('click', auAct);
}
