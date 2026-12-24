/* =====================================================================
   BACKING TRACKS : un fichier audio ou un lien par morceau
   bands/{id}/songs { bt } : fichier { id, n, size, type, name, dur, by } ou lien { url, name, by }
   bands/{id}/audio/{id} { song, n, size, type, by, at }, puis parts/0…n-1 { b } : le fichier en morceaux
   Firestore limite un document à 1 Mio, et le stockage de fichiers de Firebase demande un abonnement payant.
   Les morceaux de fichier passent par l'API REST : la copie locale de Firestore ne grossit pas, et un envoi sans réseau échoue tout de suite.
   Chaque fichier entendu ou préparé reste sur l'appareil (IndexedDB), pour jouer sans réseau.
   ===================================================================== */
const BT_PART = 900 * 1024, BT_MAX = 15e6, BT_BAND = 300e6; // un fichier : 15 Mo ; un groupe : 300 Mo (1 Go gratuit pour toute l'appli)
const BT = { a: new Audio(), song: '', id: '', url: '', want: '', have: new Set(), load: new Map(), send: new Map(), seek: false };
BT.a.preload = 'auto';
const btMo = n => `${(n / 1e6).toLocaleString('fr-FR', { maximumFractionDigits: n < 1e7 ? 1 : 0 })} Mo`;
const btTime = s => `${Math.floor((s || 0) / 60)}:${String(Math.floor((s || 0) % 60)).padStart(2, '0')}`;
const btUsed = () => [...RP.songs.values()].reduce((n, s) => n + ((s.bt || {}).size || 0), 0);
const btHost = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } };
const btLink = u => { try { const x = new URL(/^\w+:/.test(u) ? u : 'https://' + u); return x.protocol === 'https:' && x.hostname.includes('.') ? x.href : ''; } catch (e) { return ''; } };
function btClean(t) { // la fiche vient d'un autre membre : on ne garde que la forme attendue
  if (!t || typeof t !== 'object') return null; const name = String(t.name || '').slice(0, 120), by = String(t.by || '');
  if (t.url) { const url = btLink(String(t.url)); return url ? { url, name, by } : null; }
  const n = +t.n, type = /^audio\/[\w.+-]+$/.test(t.type) ? t.type : 'audio/mpeg';
  return /^\w+$/.test(t.id || '') && n > 0 && n < 100 ? { id: t.id, n, size: +t.size || 0, dur: +t.dur || 0, type, name, by } : null;
}

/* ---------- Copie sur l'appareil ---------- */
const btDB = new Promise((ok, no) => { const r = indexedDB.open('qg_audio', 1); r.onupgradeneeded = () => r.result.createObjectStore('f'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const btStore = (mode, fn) => btDB.then(d => new Promise((ok, no) => { const x = d.transaction('f', mode), r = fn(x.objectStore('f')); x.oncomplete = () => ok(r && r.result); x.onerror = x.onabort = () => no(x.error); }));
btStore('readonly', s => s.getAllKeys()).then(k => { k.forEach(i => BT.have.add(i)); btDraw(); if (view() === 'setlists') renderSetlist(); }).catch(() => {});
const btKeep = (id, band, blob) => btStore('readwrite', s => s.put({ band, blob }, id)).then(() => { BT.have.add(id); }).catch(() => {}); // appareil plein : on lira en ligne
const btForget = id => { BT.have.delete(id); return btStore('readwrite', s => s.delete(id)).catch(() => {}); };

/* ---------- Serveur ---------- */
async function btCall(path, body) {
  const r = await fetch(`https://firestore.googleapis.com/v1/projects/${FIREBASE_CONFIG.projectId}/databases/(default)/documents/${path}`, { method: body ? 'PATCH' : 'GET', headers: { Authorization: 'Bearer ' + await AC.user.getIdToken(), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify({ fields: body }) });
  if (!r.ok) throw Object.assign(Error('HTTP ' + r.status), { status: r.status }); return r.json();
}
const btB64 = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = no; r.readAsDataURL(b); });
async function btPool(n, fn) { let i = 0; await Promise.all([0, 1, 2].map(async () => { while (i < n) await fn(i++); })); } // trois à la fois
const btFail = e => toast(e && e.status === 403 ? 'Action refusée : tu n\'as pas accès à ce groupe' : e && e.status === 429 ? 'Limite gratuite atteinte pour aujourd\'hui, réessaie demain' : e && e.status ? 'Backing track indisponible, réessaie' : 'Pas de réseau : réessaie une fois connecté');
const btPart = (band, id, i) => `bands/${band}/audio/${id}/parts/${i}`;
const btRefs = (band, t) => { if (!t || !t.id) return []; const r = band.collection('audio').doc(t.id); return [...Array.from({ length: t.n }, (_, i) => r.collection('parts').doc(String(i))), r]; };
function btErase(band, t) { const b = AC.db.batch(); btRefs(AC.db.collection('bands').doc(band), t).forEach(r => b.delete(r)); b.commit().catch(() => {}); btForget(t.id); }

function btGet(t) { // le fichier, depuis l'appareil sinon depuis le serveur
  if (BT.load.has(t.id)) return BT.load.get(t.id).job;
  const band = RP.key, l = { done: 0, n: t.n }; BT.load.set(t.id, l);
  l.job = (async () => {
    const hit = BT.have.has(t.id) && await btStore('readonly', s => s.get(t.id)).catch(() => null); if (hit) return hit.blob;
    const p = []; btDraw();
    await btPool(t.n, async i => { const d = await btCall(btPart(band, t.id, i)); p[i] = await (await fetch('data:application/octet-stream;base64,' + d.fields.b.bytesValue)).blob(); l.done++; btDraw(); });
    const blob = new Blob(p, { type: t.type }); if (t.size && blob.size !== t.size) throw Object.assign(Error('incomplet'), { status: 500 });
    await btKeep(t.id, band, blob); return blob;
  })().finally(() => { BT.load.delete(t.id); btDraw(); });
  return l.job;
}
const btMissing = songs => songs.filter(s => s && s.bt && s.bt.id && !BT.have.has(s.bt.id));
async function btPrepare(songs) { // avant de jouer : tout télécharger, l'un après l'autre
  const l = btMissing(songs), band = RP.key; if (!l.length || !navigator.onLine) return;
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); for (const s of l) if (RP.key === band) await btGet(s.bt); } catch (e) { btFail(e); }
  if (view() === 'setlists') renderSetlist();
}

/* ---------- Ajout, lien, retrait ---------- */
function btPick(song) {
  const i = BT.input = document.createElement('input'); i.type = 'file'; i.accept = 'audio/*,.mp3,.m4a,.aac,.ogg,.opus,.wav,.flac'; i.onchange = () => { if (i.files[0]) btSend(song, i.files[0]); }; i.click();
}
const btProbe = f => new Promise(ok => { const a = new Audio(), u = URL.createObjectURL(f), end = d => { URL.revokeObjectURL(u); ok(d); }; a.onloadedmetadata = () => end(isFinite(a.duration) ? a.duration : 0); a.onerror = () => end(-1); a.preload = 'metadata'; a.src = u; });
async function btSend(song, f) {
  const s = RP.songs.get(song), old = s && s.bt, band = RP.key, ref = rpSongs().doc(song); if (!s || BT.send.has(song)) return;
  if (f.size > BT_MAX) { toast(`Ce fichier fait ${btMo(f.size)}, le maximum est ${btMo(BT_MAX)} : enregistre-le en MP3`); return; }
  if (btUsed() - ((old || {}).size || 0) + f.size > BT_BAND) { toast(`Le groupe a atteint ses ${btMo(BT_BAND)} de backing tracks : retires-en une avant`); return; }
  const go = { p: 0 }; BT.send.set(song, go); btDraw();
  const id = rpNewId(), n = Math.ceil(f.size / BT_PART), int = v => ({ integerValue: String(v) }), str = v => ({ stringValue: v }), type = /^audio\/[\w.+-]+$/.test(f.type) ? f.type : 'audio/mpeg';
  let sent = false;
  try {
    const dur = await btProbe(f); if (dur < 0) { toast('Ce fichier ne se lit pas ici : essaie en MP3'); return; }
    await btCall(`bands/${band}/audio/${id}`, { song: str(song), n: int(n), size: int(f.size), type: str(type), by: str(AC.user.uid), at: int(Date.now()) }); sent = true;
    let done = 0; await btPool(n, async i => { await btCall(btPart(band, id, i), { b: { bytesValue: await btB64(f.slice(i * BT_PART, (i + 1) * BT_PART)) } }); go.p = ++done / n; btDraw(); });
    await btKeep(id, band, f.slice(0, f.size, type));
    await ref.update({ bt: { id, n, size: f.size, type, name: f.name.replace(/\.\w{2,4}$/, '').slice(0, 120), dur: Math.round(dur * 10) / 10, by: AC.user.uid } });
    if (old && old.id) btErase(band, old); toast('Backing track ajoutée');
  } catch (e) { if (sent) btErase(band, { id, n }); btFail(e); }
  finally { BT.send.delete(song); btDraw(); }
}
function btSet(song, bt) { const s = RP.songs.get(song), old = s.bt; if (BT.song === song) btStop(); rpSongs().doc(song).update({ bt: bt || firebase.firestore.FieldValue.delete() }).catch(rpFail); if (old && old.id) btErase(RP.key, old); }
FORMS.btlink = (f, id) => {
  const url = btLink(val(f, 'url')); if (!url) { formErr(f, 'Colle une adresse complète, qui commence par https://'); return; }
  BT.want = ''; btSet(id, { url, name: '', by: AC.user.uid }); toast('Lien enregistré');
};

/* ---------- Lecture ---------- */
async function btPlay(song) {
  const s = ST.on ? ST.list[ST.i] : RP.songs.get(song), t = s && s.bt; if (!t || !t.id) return;
  if (BT.id === t.id) { if (BT.a.paused) { clickStop(); BT.a.play().catch(() => {}); } else BT.a.pause(); return; }
  btStop(); BT.song = s.id; BT.id = t.id; const mine = t.id;
  try {
    const b = await btGet(t); if (BT.id !== mine) return; // on est déjà passé à autre chose
    BT.url = URL.createObjectURL(b); BT.a.src = BT.url; clickStop(); await BT.a.play();
  } catch (e) { if (BT.id !== mine) return; if (e && e.name === 'NotAllowedError') btDraw(); else if (!e || e.name !== 'AbortError') { btStop(); btFail(e && e.name === 'NotSupportedError' ? { status: 1 } : e); } }
}
function btStop() { const u = BT.url; BT.song = BT.id = BT.url = ''; BT.a.pause(); if (u) { BT.a.removeAttribute('src'); BT.a.load(); URL.revokeObjectURL(u); } btDraw(); }
function btTick() { // position de lecture, sans tout redessiner
  $$(`[data-bt-box="${BT.song || '-'}"]`).forEach(x => { const r = $('input', x), d = +r.max; if (!BT.seek) r.value = BT.a.currentTime; $('.mono', x).textContent = `${btTime(BT.seek ? +r.value : BT.a.currentTime)} / ${btTime(d)}`; });
}
['timeupdate', 'seeked'].forEach(e => BT.a.addEventListener(e, btTick));
['play', 'pause'].forEach(e => BT.a.addEventListener(e, () => btDraw()));
BT.a.addEventListener('ended', () => { BT.a.currentTime = 0; btDraw(); });

/* ---------- Affichage ---------- */
const btIco = s => (s.bt ? `<span class="v2-ico" title="Backing track">${ico('disc-3')}<span class="sr">Backing track</span></span>` : '');
function btPlayer(s) {
  const t = s.bt, l = BT.load.get(t.id), here = BT.id === t.id, on = here && !BT.a.paused, wait = l && !BT.have.has(t.id), d = Math.max(t.dur || (here && BT.a.duration) || 0, 1);
  return `<div class="bt-play" data-bt-box="${s.id}"><button type="button" class="v2-btn main sq" data-bt="play" data-id="${s.id}" ${wait ? 'disabled' : ''} aria-label="${on ? 'Pause' : 'Lire la backing track'}">${ico(on ? 'pause' : 'play')}</button>
    ${wait ? `<progress max="${l.n}" value="${l.done}" aria-label="Téléchargement"></progress>` : `<input type="range" min="0" max="${d}" step="0.1" value="${here ? BT.a.currentTime : 0}" data-bt-seek aria-label="Position dans la backing track" ${here ? '' : 'disabled'}>`}<span class="mono">${wait ? `${Math.round(l.done / l.n * 100)} %` : `${btTime(here ? BT.a.currentTime : 0)} / ${btTime(d)}`}</span></div>`;
}
const btOpen = t => `<a class="v2-btn" href="${esc(t.url)}" target="_blank" rel="noopener">${ico('external-link')}Ouvrir la backing track</a>`;
function btCard() { // partie « Backing track » de la fiche d'un morceau
  const s = RP.songs.get(RP.open), t = s && s.bt, up = s && BT.send.get(s.id); if (!s) return '';
  const btn = (k, i, l) => `<button type="button" class="v2-btn" data-bt="${k}" data-id="${s.id}">${ico(i)}${l}</button>`, small = (k, l) => `<button type="button" class="v2-link${k === 'del' ? ' danger' : ''}" data-bt="${k}" data-id="${s.id}">${l}</button>`;
  return `<h4>Backing track</h4>${up ? `<div class="bt-play"><progress max="1" value="${up.p}" aria-label="Envoi"></progress><span class="mono">${Math.round(up.p * 100)} %</span></div><p class="dim">Envoi en cours, garde la page ouverte.</p>`
    : BT.want === s.id ? `<form data-form="btlink" data-id="${s.id}" autocomplete="off"><div class="v2-inline"><input name="url" class="inp" type="text" inputmode="url" required maxlength="500" placeholder="https://…" aria-label="Lien de la backing track" value="${esc((t || {}).url || '')}"><button class="v2-btn main">Enregistrer</button></div><p class="v2-err hidden" role="alert"></p>${small('back', 'Annuler')}</form>`
    : !t ? `<div class="v2-acts">${btn('file', 'upload', 'Ajouter un fichier')}${btn('link', 'link', 'Coller un lien')}</div><p class="dim">MP3 ou M4A, ${btMo(BT_MAX)} au plus. Un lien s'ouvre à part et demande du réseau.</p>`
    : `${t.url ? `<div class="v2-acts">${btOpen(t)}</div>` : btPlayer(s)}<p class="dim bt-name">${esc(t.url ? btHost(t.url) : [t.name, btMo(t.size), BT.have.has(t.id) ? 'sur cet appareil' : ''].filter(Boolean).join(' · '))}</p><div class="bt-links">${small('file', t.url ? 'Mettre un fichier' : 'Remplacer')}${small('link', t.url ? 'Changer le lien' : 'Mettre un lien')}${small('del', 'Retirer')}</div>`}`;
}
const btStage = s => (!s.bt ? '' : `<div class="bt-stage">${s.bt.url ? btOpen(s.bt) : btPlayer(s)}</div>`);
function btListHTML(l) { // dans une setlist : ce qu'il reste à télécharger avant le concert
  const s = playSets(l).flat().filter(x => x && x.bt), web = s.filter(x => x.bt.url).length, miss = btMissing(s), busy = miss.some(x => BT.load.has(x.bt.id)), size = miss.reduce((n, x) => n + x.bt.size, 0);
  return !s.length ? '' : `<div class="bt-list">${ico('disc-3')}<span>${s.length} backing track${s.length > 1 ? 's' : ''}${web ? `, dont ${plural(web, 'lien')} (réseau nécessaire)` : ''}${miss.length ? ` · ${miss.length} à télécharger` : web < s.length ? ' · prêt hors connexion' : ''}</span>${miss.length ? `<button class="v2-btn" data-bt="all" ${busy ? 'disabled' : ''}>${busy ? 'Téléchargement…' : `Télécharger (${btMo(size)})`}</button>` : ''}</div>`;
}
function btDraw() { // redessine les lecteurs visibles, sans toucher à une saisie en cours
  const put = (el, h) => { if (!el || BT.seek || el.bt === h || (el.contains(document.activeElement) && /^(INPUT)$/.test(document.activeElement.tagName) && document.activeElement.type !== 'range')) return; const f = el.contains(document.activeElement) && document.activeElement.dataset.bt; el.bt = h; el.innerHTML = h; if (f && $(`[data-bt="${f}"]`, el)) $(`[data-bt="${f}"]`, el).focus({ preventScroll: true }); icons(); };
  if (RP.open) put($('#sgBt'), btCard());
  if (ST.on && ST.list[ST.i]) put($('#stBt'), btStage(ST.list[ST.i]));
  if ($('#edBt') && RP.lists.has(RP.list)) put($('#edBt'), btListHTML(RP.lists.get(RP.list)));
}
function bindPistes() {
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-bt]'); if (!b || b.disabled) return; const k = b.dataset.bt, id = b.dataset.id;
    if (k === 'play') btPlay(id); else if (k === 'file') btPick(id);
    else if (k === 'link' || k === 'back') { BT.want = k === 'link' ? id : ''; b.blur(); btDraw(); const i = $('#sgBt input[name=url]'); if (i) i.focus(); }
    else if (k === 'del') armConfirm(b, 'Confirmer ?', () => { btSet(id); toast('Backing track retirée'); });
    else if (k === 'all') btPrepare(playSets(RP.lists.get(RP.list)).flat());
  });
  document.addEventListener('input', e => { if (e.target.dataset.btSeek !== undefined) { BT.seek = true; btTick(); } });
  document.addEventListener('change', e => { if (e.target.dataset.btSeek !== undefined) { BT.seek = false; if (BT.url) BT.a.currentTime = +e.target.value; } });
  addEventListener('beforeunload', e => { if (BT.send.size) e.preventDefault(); });
}
