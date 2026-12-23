/* =====================================================================
   ANALYSE D'UN FICHIER AUDIO : tempo, tonalité, grille approximative
   ===================================================================== */
function fftIn(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang), half = len >> 1;
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < half; k++) { const a = i + k, b = a + half, xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr; re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } }
  }
}
const hann = n => Float32Array.from({ length: n }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (n - 1)));
const yieldUI = () => new Promise(r => setTimeout(r, 0));
async function analyzeAudioFile(file) {
  const st = $('#audioStatus'); const say = t => { st.classList.remove('hidden'); st.textContent = t; };
  try {
    say('Lecture du fichier…'); await initAudio();
    const dec = await A.ctx.decodeAudioData(await file.arrayBuffer());
    const SR = 22050, dur = Math.min(dec.duration, 480);
    const off = new OfflineAudioContext(1, Math.ceil(dur * SR), SR), s0 = off.createBufferSource(); s0.buffer = dec; s0.connect(off.destination); s0.start(0);
    const x = (await off.startRendering()).getChannelData(0);
    // 1) Enveloppe d'attaques (flux spectral)
    say('Recherche du tempo…');
    const N1 = 1024, H1 = 512, w1 = hann(N1), nF = Math.floor((x.length - N1) / H1), flux = new Float32Array(nF);
    let prev = new Float32Array(N1 / 2); const re = new Float32Array(N1), im = new Float32Array(N1);
    for (let f = 0; f < nF; f++) {
      for (let i = 0; i < N1; i++) { re[i] = x[f * H1 + i] * w1[i]; im[i] = 0; }
      fftIn(re, im); let s = 0; const cur = new Float32Array(N1 / 2);
      for (let k = 1; k < N1 / 2; k++) { const m = Math.log1p(10 * Math.hypot(re[k], im[k])); cur[k] = m; const d = m - prev[k]; if (d > 0) s += d; }
      flux[f] = s; prev = cur; if (f % 400 === 0) await yieldUI();
    }
    const fr = SR / H1, on = new Float32Array(nF);
    for (let i = 0; i < nF; i++) { let m = 0, c = 0; for (let j = Math.max(0, i - 8); j <= Math.min(nF - 1, i + 8); j++) { m += flux[j]; c++; } on[i] = Math.max(0, flux[i] - m / c); }
    let best = 0, bl = 0; const sc = {};
    for (let lag = Math.floor(fr * 60 / 200); lag <= Math.ceil(fr * 60 / 60); lag++) {
      let s = 0; for (let i = 0; i + lag < nF; i++) s += on[i] * on[i + lag];
      const bpm = 60 * fr / lag; s *= Math.exp(-0.5 * Math.pow(Math.log2(bpm / 115) / 0.9, 2)); sc[lag] = s;
      if (s > best) { best = s; bl = lag; }
    }
    const y0 = sc[bl - 1] || 0, y2 = sc[bl + 1] || 0, dl = (y0 - y2) / (2 * (y0 - 2 * best + y2) || 1);
    let bpm = 60 * fr / (bl + (Math.abs(dl) < 1 ? dl : 0)); while (bpm < 70) bpm *= 2; while (bpm > 180) bpm /= 2;
    const P = fr * 60 / bpm;
    let ph = 0, phS = -1;
    for (let p = 0; p < P; p += 0.5) { let s = 0; for (let t = p; t < nF; t += P) s += on[Math.round(t)] || 0; if (s > phS) { phS = s; ph = p; } }
    // 2) Chromagramme par temps
    say('Recherche de la tonalité et des accords…');
    const N2 = 4096, w2 = hann(N2), r2 = new Float32Array(N2), i2 = new Float32Array(N2), beats = [];
    const binPc = new Int8Array(N2 / 2).fill(-1);
    for (let k = 3; k < N2 / 2; k++) { const f = k * SR / N2; if (f > 2000) break; binPc[k] = ((Math.round(12 * Math.log2(f / 440) + 69) % 12) + 12) % 12; }
    const chromaAt = s => {
      const ch = new Float32Array(12); if (s < 0 || s + N2 > x.length) return ch;
      for (let i = 0; i < N2; i++) { r2[i] = x[s + i] * w2[i]; i2[i] = 0; }
      fftIn(r2, i2); for (let k = 3; k < N2 / 2; k++) { const pc = binPc[k]; if (pc < 0) break; ch[pc] += Math.sqrt(Math.hypot(r2[k], i2[k])); }
      return ch;
    };
    for (let t = ph, b = 0; t + P < nF; t += P, b++) {
      const s = Math.round(t * H1), len = Math.round(P * H1), ch = new Float32Array(12);
      for (let q = s; q + N2 <= s + Math.max(len, N2); q += 2048) { const c = chromaAt(q); for (let k = 0; k < 12; k++) ch[k] += c[k]; }
      const mx = Math.max(...ch) || 1; beats.push(ch.map(v => v / mx));
      if (b % 16 === 0) await yieldUI();
    }
    if (beats.length < 8) throw new Error('trop court');
    // 3) Tonalité (profils de Krumhansl)
    const tot = new Float32Array(12); beats.forEach(c => c.forEach((v, k) => (tot[k] += v)));
    const KM = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88], Km = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
    const corr = (a, b) => { const ma = a.reduce((s, v) => s + v, 0) / 12, mb = b.reduce((s, v) => s + v, 0) / 12; let n = 0, da = 0, db = 0; for (let i = 0; i < 12; i++) { n += (a[i] - ma) * (b[i] - mb); da += (a[i] - ma) ** 2; db += (b[i] - mb) ** 2; } return n / Math.sqrt(da * db || 1); };
    let key = { r: 0, minor: false, s: -9 };
    for (let r = 0; r < 12; r++) for (const [prof, minor] of [[KM, false], [Km, true]]) { const rot = Array.from({ length: 12 }, (_, i) => tot[(i + r) % 12]); const s = corr(rot, prof); if (s > key.s) key = { r, minor, s }; }
    const majR = key.minor ? (key.r + 3) % 12 : key.r;
    const diat = new Map([[0, ''], [2, 'm'], [4, 'm'], [5, ''], [7, ''], [9, 'm']].map(([iv, q]) => [(majR + iv) % 12 + q, 1]));
    // 4) Accords : gabarits majeur / mineur, bonus pour les accords de la tonalité
    const TPL = []; for (let r = 0; r < 12; r++) for (const [q, iv] of [['', [0, 4, 7]], ['m', [0, 3, 7]]]) { const v = new Float32Array(12); v[r] = 1; v[(r + iv[1]) % 12] = 0.8; v[(r + iv[2]) % 12] = 0.9; TPL.push({ name: XNAMES[r] + q, key: r + q, v }); }
    const cos = (a, b) => { let n = 0, da = 0, db = 0; for (let i = 0; i < 12; i++) { n += a[i] * b[i]; da += a[i] * a[i]; db += b[i] * b[i]; } return n / Math.sqrt(da * db || 1); };
    const bestChord = c => { let b = null; for (const t of TPL) { const s = cos(c, t.v) + (diat.has(t.key) ? 0.06 : 0); if (!b || s > b.s) b = { name: t.name, s }; } return b; };
    const avg = arr => { const v = new Float32Array(12); arr.forEach(c => c.forEach((x2, k) => (v[k] += x2))); return v; };
    let down = 0, dS = -1;
    for (let d = 0; d < 4; d++) { let s = 0; for (let b = d; b + 4 <= beats.length; b += 4) s += bestChord(avg(beats.slice(b, b + 4))).s; if (s > dS) { dS = s; down = d; } }
    const bars = [];
    for (let b = down; b + 4 <= beats.length; b += 4) {
      const all = bestChord(avg(beats.slice(b, b + 4))), h1 = bestChord(avg(beats.slice(b, b + 2))), h2 = bestChord(avg(beats.slice(b + 2, b + 4)));
      bars.push(h1.name !== h2.name && h1.s > 0.86 && h2.s > 0.86 && Math.min(h1.s, h2.s) > all.s ? `${h1.name} ${h2.name}` : all.name);
    }
    const sections = []; for (let i = 0; i < bars.length; i += 8) sections.push({ name: `Partie ${sections.length + 1}`, bars: bars.slice(i, i + 8) });
    const kName = XNAMES[key.r] + (key.minor ? ' Minor' : ' Major');
    const scales = key.minor ? [{ name: `${XNAMES[key.r]} pentatonique mineure`, root: XNAMES[key.r], type: 'minor_pentatonic', usage: 'Gamme sûre pour improviser sur tout le morceau' }, { name: `${XNAMES[key.r]} mineure naturelle`, root: XNAMES[key.r], type: 'natural_minor', usage: 'Pour des phrases plus mélodiques' }]
      : [{ name: `${XNAMES[key.r]} pentatonique majeure`, root: XNAMES[key.r], type: 'major_pentatonic', usage: 'Gamme sûre pour improviser' }, { name: `${XNAMES[key.r]} majeure`, root: XNAMES[key.r], type: 'major', usage: 'Gamme complète de la tonalité' }];
    const s = normalizeSong({ title: file.name.replace(/\.[^.]+$/, ''), artist: 'Fichier audio', key: kName, bpm: Math.round(bpm), timeSignature: '4/4', groove: 'Analyse automatique : tempo et grille approximatifs, à vérifier (bouton ✎ pour corriger)', sections, scales });
    loadSong(s); libSave(s); setTab('theory');
    say(`✓ Analyse terminée : ${Math.round(bpm)} BPM, ${XNAMES[key.r]} ${key.minor ? 'mineur' : 'majeur'}, ${bars.length} mesures. Les accords sont approximatifs : corrige-les avec ✎.`);
  } catch (e) {
    say(e && e.message === 'trop court' ? 'Fichier trop court pour être analysé.' : 'Impossible de lire ce fichier audio (formats conseillés : MP3, M4A, WAV).');
  }
}


/* =====================================================================
   COMPTES ET GROUPES (Firebase : Google ou e-mail + mot de passe)
   La configuration est vide tant que le projet Firebase n'est pas créé :
   l'interface reste alors cachée.
   ===================================================================== */
const FIREBASE_CONFIG = { // configuration publique du projet Firebase (protégée par les règles de sécurité)
  apiKey: 'AIzaSyByxVfLFU9oCbbPG_BuflX5YlAnj1KzY5Y', authDomain: 'le-coin-d-alex.firebaseapp.com', projectId: 'le-coin-d-alex',
  storageBucket: 'le-coin-d-alex.firebasestorage.app', messagingSenderId: '31706558052', appId: '1:31706558052:web:4b9ac25b9becf97e01f971'
};
const FB_VER = '10.14.1';
const AC = { ready: false, user: null, bands: [], cur: store.get('st_band', ''), mode: 'choice', msg: '', unsub: null };
function fbLoad() {
  if (AC.loading) return AC.loading;
  const add = s => new Promise((ok, ko) => { const e = document.createElement('script'); e.src = `https://www.gstatic.com/firebasejs/${FB_VER}/${s}`; e.onload = ok; e.onerror = ko; document.head.appendChild(e); });
  AC.loading = add('firebase-app-compat.js').then(() => Promise.all([add('firebase-auth-compat.js'), add('firebase-firestore-compat.js')])).then(() => {
    firebase.initializeApp(FIREBASE_CONFIG);
    AC.auth = firebase.auth(); AC.db = firebase.firestore();
    try { AC.db.enablePersistence({ synchronizeTabs: true }).catch(() => {}); } catch (e) {}
    AC.auth.languageCode = 'fr';
    AC.auth.onAuthStateChanged(u => { AC.user = u; AC.ready = true; acctWatch(); });
  });
  return AC.loading;
}
const acctOk = () => AC.user && (AC.user.emailVerified || AC.user.providerData.some(p => p.providerId === 'google.com'));
function acctError(e) {
  const c = (e && e.code) || '';
  AC.msg = ({ 'auth/invalid-email': 'Adresse e-mail invalide.', 'auth/email-already-in-use': 'Un compte existe déjà avec cette adresse : connecte-toi.', 'auth/weak-password': 'Mot de passe trop court (6 caractères minimum).',
    'auth/invalid-credential': 'E-mail ou mot de passe incorrect.', 'auth/wrong-password': 'E-mail ou mot de passe incorrect.', 'auth/user-not-found': 'Aucun compte avec cette adresse.', 'auth/too-many-requests': 'Trop d\'essais : réessaie dans quelques minutes.',
    'auth/popup-closed-by-user': '', 'auth/network-request-failed': 'Pas de connexion internet.' })[c] ?? 'Une erreur est survenue, réessaie.';
  renderAcct();
}
const IN_APP = /LeCoinAlexApp/.test(navigator.userAgent);
async function acctPwForApp() {
  const p1 = prompt('Choisis un mot de passe (6 caractères minimum) pour te connecter dans l\'appli Android avec ton adresse ' + AC.user.email + ' :'); if (!p1) return;
  if (p1.length < 6) { toast('6 caractères minimum'); return; }
  const p2 = prompt('Retape le mot de passe :'); if (p2 !== p1) { toast('Les deux mots de passe sont différents'); return; }
  try { await AC.user.linkWithCredential(firebase.auth.EmailAuthProvider.credential(AC.user.email, p1)); toast('Mot de passe créé : utilise-le dans l\'appli Android'); renderAcct(); }
  catch (e) { if (e.code === 'auth/requires-recent-login') { AC.msg = 'Par sécurité, déconnecte-toi puis reconnecte-toi avec Google, et recommence.'; renderAcct(); } else acctError(e); }
}
async function acctGoogle() {
  const p = new firebase.auth.GoogleAuthProvider();
  // Fenêtre de connexion (la redirection ne marche pas entre github.io et firebaseapp.com)
  try { await AC.auth.signInWithPopup(p); }
  catch (e) {
    if (e.code === 'auth/popup-blocked') { AC.msg = 'Ton navigateur a bloqué la fenêtre de connexion : autorise les fenêtres pop-up pour ce site, ou connecte-toi avec ton e-mail.'; renderAcct(); }
    else if (e.code !== 'auth/cancelled-popup-request') acctError(e);
  }
}
async function acctEmail(create) {
  const email = $('#acEmail').value.trim(), pw = $('#acPw').value, name = ($('#acName') || {}).value;
  try {
    if (create) { const r = await AC.auth.createUserWithEmailAndPassword(email, pw); if (name) await r.user.updateProfile({ displayName: name.trim() }); await r.user.sendEmailVerification(); }
    else await AC.auth.signInWithEmailAndPassword(email, pw);
    AC.msg = '';
  } catch (e) { acctError(e); }
}
/* Groupes : bands/{id} { name, members:[uid], admins:[uid], info:{uid:{n,p}}, invite } ; invites/{token} { band } */
function acctWatch() {
  if (AC.unsub) { AC.unsub(); AC.unsub = null; }
  AC.bandsReady = false;
  if (!acctOk()) { AC.bands = []; syncStop(); renderAcct(); return; }
  syncStart();
  AC.unsub = AC.db.collection('bands').where('members', 'array-contains', AC.user.uid).onSnapshot(s => {
    AC.bands = s.docs.map(d => ({ id: d.id, ...d.data() })); AC.bandsReady = true;
    if (!AC.bands.find(b => b.id === AC.cur)) AC.cur = AC.bands[0] ? AC.bands[0].id : '';
    store.set('st_band', AC.cur); renderAcct();
  }, () => { AC.bandsReady = true; renderAcct(); });
  acctJoinPending();
}
const me = () => ({ n: AC.user.displayName || (AC.user.email || '').split('@')[0], p: AC.user.photoURL || '' });
async function acctCreateBand() {
  const name = $('#acBand').value.trim(); if (!name) return;
  const uid = AC.user.uid, ref = await AC.db.collection('bands').add({ name, members: [uid], admins: [uid], info: { [uid]: me() }, invite: null, created: Date.now() });
  AC.cur = ref.id; store.set('st_band', AC.cur); store.set('v2_perso', ''); renderAcct(); toast(`Groupe « ${name} » créé`);
}
const bandCur = () => AC.bands.find(b => b.id === AC.cur);
const isAdmin = b => b && b.admins.includes(AC.user.uid);
async function acctInvite() {
  const b = bandCur(); let t = b.invite;
  if (!t) { t = Array.from(crypto.getRandomValues(new Uint8Array(12)), x => (x % 36).toString(36)).join(''); await AC.db.collection('invites').doc(t).set({ band: b.id }); await AC.db.collection('bands').doc(b.id).update({ invite: t }); }
  const url = siteBase() + '#rejoindre=' + t, text = `Rejoins « ${b.name} » sur Le coin d'Alex`;
  try { if (navigator.share) { await navigator.share({ title: text, text, url }); return; } } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(url); toast('Lien d\'invitation copié : envoie-le au groupe'); } catch (e) { window.prompt('Lien d\'invitation :', url); }
}
async function acctInviteOff() { const b = bandCur(); if (!b.invite) return; await AC.db.collection('invites').doc(b.invite).delete(); await AC.db.collection('bands').doc(b.id).update({ invite: null }); toast('Lien d\'invitation désactivé'); }
async function acctJoinPending() {
  const t = store.get('st_join', ''); if (!t || !acctOk()) return;
  store.set('st_join', '');
  try {
    const inv = await AC.db.collection('invites').doc(t).get(); if (!inv.exists) { toast('Ce lien d\'invitation n\'est plus valable'); return; }
    const id = inv.data().band, uid = AC.user.uid;
    await AC.db.collection('bands').doc(id).update({ members: firebase.firestore.FieldValue.arrayUnion(uid), [`info.${uid}`]: me(), joinToken: t });
    AC.cur = id; store.set('st_band', id); store.set('v2_perso', ''); renderAcct(); toast('Bienvenue dans le groupe !');
  } catch (e) { toast('Impossible de rejoindre ce groupe'); }
}
async function acctMember(uid, act) {
  const b = bandCur(), ref = AC.db.collection('bands').doc(b.id), FV = firebase.firestore.FieldValue;
  if (act === 'rm') await ref.update({ members: FV.arrayRemove(uid), admins: FV.arrayRemove(uid) });
  if (act === 'admin') await ref.update({ admins: FV.arrayUnion(uid) });
  if (act === 'leave') { if (isAdmin(b) && b.admins.length === 1 && b.members.length > 1) { toast('Nomme d\'abord un autre admin'); return; } await ref.update({ members: FV.arrayRemove(AC.user.uid), admins: FV.arrayRemove(AC.user.uid) }); }
}
function renderAcct() {
  const el = $('#acctCard'); if (!el || !FIREBASE_CONFIG) return;
  rpScopeCheck();
  if (typeof renderSuper === 'function') renderSuper();
  el.classList.remove('hidden');
  const msg = AC.msg ? `<p class="text-sm text-rose-300 mt-2">${esc(AC.msg)}</p>` : '';
  const btn = (id, label, cls = 'bg-gradient-to-r from-red-600 to-rose-600 text-white font-bold') => `<button id="${id}" class="h-11 px-4 rounded-xl ${cls} text-sm w-full">${label}</button>`;
  const ghost = 'border border-white/15 bg-white/5 font-semibold hover:bg-white/10';
  if (!AC.ready) { el.innerHTML = '<p class="text-sm text-white/50">Connexion…</p>'; return; }
  if (!AC.user) {
    if (AC.mode === 'choice') el.innerHTML = `<h3 class="font-bold">Mon compte</h3><p class="text-sm text-white/55 mt-1 mb-3">Connecte-toi pour sauvegarder tes morceaux, setlists et ton suivi sur tous tes appareils, et pour les partager avec ton groupe.</p>
      <div class="grid gap-2 sm:grid-cols-2">${btn('acG', '<span class="inline-flex items-center gap-2"><b class="w-5 h-5 rounded-full bg-white text-[#4285f4] grid place-items-center text-xs">G</b>Continuer avec Google</span>', 'bg-white/90 text-black font-bold')}${btn('acE', 'Avec mon e-mail', ghost)}</div>${msg}`;
    else el.innerHTML = `<h3 class="font-bold">${AC.mode === 'new' ? 'Créer un compte' : 'Se connecter'}</h3>
      <div class="grid gap-2 mt-3">${AC.mode === 'new' ? '<input id="acName" class="inp" placeholder="Prénom (vu par le groupe)" autocomplete="given-name">' : ''}
      <input id="acEmail" class="inp" type="email" placeholder="Adresse e-mail" autocomplete="email">
      <input id="acPw" class="inp" type="password" placeholder="Mot de passe (6 caractères minimum)" autocomplete="${AC.mode === 'new' ? 'new-password' : 'current-password'}">
      ${btn('acGo', AC.mode === 'new' ? 'Créer mon compte' : 'Se connecter')}</div>${msg}
      <div class="flex flex-wrap justify-between gap-2 mt-3 text-xs"><button id="acSwap" class="text-red-300">${AC.mode === 'new' ? 'J\'ai déjà un compte' : 'Créer un compte'}</button>${AC.mode === 'login' ? '<button id="acForgot" class="text-white/50">Mot de passe oublié ?</button>' : ''}<button id="acBack" class="text-white/50">← Retour</button></div>`;
    if (IN_APP) { const g = $('#acG'); if (g) g.outerHTML = '<p class="text-[12px] text-white/55 sm:col-span-2">Dans l\'appli Android, Google ne permet pas sa connexion : utilise ton e-mail. Tu as un compte Google ? Sur le site, dans Mon compte, crée un mot de passe pour l\'appli, ou utilise « Mot de passe oublié ».</p>'; }
    return;
  }
  if (!acctOk()) {
    el.innerHTML = `<h3 class="font-bold">Valide ton adresse</h3><p class="text-sm text-white/60 mt-1">Un mail a été envoyé à <b>${esc(AC.user.email)}</b>. Clique sur le lien qu'il contient (regarde aussi dans les spams), puis reviens ici.</p>
      <div class="grid sm:grid-cols-3 gap-2 mt-3">${btn('acChecked', 'C\'est fait')}${btn('acResend', 'Renvoyer le mail', ghost)}${btn('acOut', 'Se déconnecter', ghost)}</div>${msg}`;
    return;
  }
  const b = bandCur(), adm = isAdmin(b), m = me();
  const head = `<div class="flex items-center gap-3">${m.p ? `<img src="${esc(m.p)}" class="w-9 h-9 rounded-full" alt="" referrerpolicy="no-referrer">` : `<span class="w-9 h-9 rounded-full bg-red-600/30 grid place-items-center font-bold">${esc(m.n[0] || '?').toUpperCase()}</span>`}
    <div class="min-w-0 flex-1"><div class="font-bold truncate">${esc(m.n)}</div><div class="text-[11px] text-white/45 truncate">${esc(AC.user.email || '')}</div><div id="acSyncLine" class="text-[11px] text-emerald-300/80">${syncLabel()}</div></div><button id="acOut" class="text-xs text-white/50 hover:text-white">Déconnexion</button></div>${!IN_APP && AC.user.providerData && !AC.user.providerData.some(x => x.providerId === 'password') ? '<button id="acPwApp" class="mt-2 text-[12px] text-red-300 underline underline-offset-2">📱 Créer un mot de passe pour l\'appli Android</button>' : ''}`;
  if (!b) {
    el.innerHTML = `${head}<div class="mt-4"><h3 class="font-bold">Créer mon groupe</h3><div class="flex gap-2 mt-2"><input id="acBand" class="inp flex-1" placeholder="Nom du groupe"><button id="acMake" class="h-11 px-4 rounded-xl bg-gradient-to-r from-red-600 to-rose-600 text-white font-bold text-sm">Créer</button></div>
      <p class="text-xs text-white/45 mt-2">Pour rejoindre un groupe existant, ouvre simplement le lien d'invitation qu'on t'a envoyé.</p></div>`;
    return;
  }
  const members = b.members.map(uid => { const i = (b.info || {})[uid] || { n: 'Membre' }; return `<li class="flex items-center gap-2 py-1.5">
      ${i.p ? `<img src="${esc(i.p)}" class="w-7 h-7 rounded-full" alt="" referrerpolicy="no-referrer">` : `<span class="w-7 h-7 rounded-full bg-white/10 grid place-items-center text-xs font-bold">${esc((i.n || '?')[0]).toUpperCase()}</span>`}
      <span class="flex-1 min-w-0 truncate text-sm">${esc(i.n)}${uid === AC.user.uid ? ' (toi)' : ''}</span>
      ${b.admins.includes(uid) ? '<span class="text-[10px] mono text-amber-300 border border-amber-300/30 rounded px-1.5">admin</span>' : ''}
      ${adm && uid !== AC.user.uid ? `${b.admins.includes(uid) ? '' : `<button data-acm="admin:${uid}" class="text-[11px] text-white/50 hover:text-white">Nommer admin</button>`}<button data-acm="rm:${uid}" class="text-[11px] text-rose-300/80 hover:text-rose-200 ml-2">Retirer</button>` : ''}</li>`; }).join('');
  el.innerHTML = `${head}
    <div class="flex items-center gap-2 mt-4">${AC.bands.length > 1 ? `<select id="acSel" class="inp flex-1">${AC.bands.map(x => `<option value="${x.id}" ${x.id === b.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>` : `<h3 class="font-bold text-lg flex-1 truncate">${esc(b.name)}</h3>`}</div>
    <ul class="mt-2 divide-y divide-white/5">${members}</ul>
    <div class="flex flex-wrap gap-2 mt-3">${adm ? `<button id="acInv" class="h-10 px-4 rounded-xl bg-gradient-to-r from-red-600 to-rose-600 text-white font-bold text-sm">Inviter des membres</button>${b.invite ? `<button id="acInvOff" class="h-10 px-3 rounded-xl ${ghost} text-xs">Désactiver le lien</button>` : ''}` : ''}
      <button id="acLeave" class="h-10 px-3 rounded-xl ${ghost} text-xs">Quitter le groupe</button><button id="acNew" class="h-10 px-3 rounded-xl ${ghost} text-xs">+ Autre groupe</button></div>`;
}
function bindAcct() {
  if (!FIREBASE_CONFIG) return;
  const m = /^#rejoindre=([a-z0-9]+)$/.exec(location.hash);
  if (m) { store.set('st_join', m[1]); try { history.replaceState(null, '', '#morceaux'); } catch (e) {} }
  fbLoad().catch(() => { AC.ready = true; AC.msg = 'Connexion au service de comptes impossible.'; renderAcct(); });
  $('#acctCard').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const id = b.id; AC.msg = '';
    if (id === 'acG') acctGoogle();
    else if (id === 'acPwApp') acctPwForApp();
    else if (id === 'acE') { AC.mode = 'login'; renderAcct(); }
    else if (id === 'acSwap') { AC.mode = AC.mode === 'new' ? 'login' : 'new'; renderAcct(); }
    else if (id === 'acBack') { AC.mode = 'choice'; renderAcct(); }
    else if (id === 'acGo') acctEmail(AC.mode === 'new');
    else if (id === 'acForgot') { const em = $('#acEmail').value.trim(); if (!em) { AC.msg = 'Tape d\'abord ton adresse e-mail.'; renderAcct(); return; } AC.auth.sendPasswordResetEmail(em).then(() => toast('Mail envoyé pour changer le mot de passe')).catch(acctError); }
    else if (id === 'acChecked') AC.user.reload().then(() => { AC.user = AC.auth.currentUser; if (!acctOk()) { AC.msg = 'Adresse pas encore validée : clique le lien du mail.'; } acctWatch(); });
    else if (id === 'acResend') AC.user.sendEmailVerification().then(() => toast('Mail renvoyé')).catch(acctError);
    else if (id === 'acOut') { AC.auth.signOut(); AC.mode = 'choice'; }
    else if (id === 'acMake') acctCreateBand().catch(acctError);
    else if (id === 'acInv') acctInvite().catch(acctError);
    else if (id === 'acInvOff') acctInviteOff().catch(acctError);
    else if (id === 'acLeave') armConfirm(b, 'Confirmer ?', () => acctMember(null, 'leave').catch(acctError));
    else if (id === 'acNew') { AC.cur = '__new'; renderAcct(); }
    else if (b.dataset.acm) { const [act, uid] = b.dataset.acm.split(':'); if (act === 'rm') armConfirm(b, 'Sûr ?', () => acctMember(uid, 'rm').catch(acctError)); else acctMember(uid, act).catch(acctError); }
  });
  $('#acctCard').addEventListener('change', e => { if (e.target.id === 'acSel') { AC.cur = e.target.value; store.set('st_band', AC.cur); renderAcct(); } });
}


/* =====================================================================
   SUPER-ADMIN : réservé au compte du créateur (vérifié aussi par les règles de la base)
   ===================================================================== */
const SUPER_UID = 'B1YYz9Kam0XtulH67YdtqvVijpg2';
const SA = { open: false, bands: [], loading: false };
async function saLoad() {
  SA.loading = true; renderSuper();
  try { const s = await AC.db.collection('bands').get(); SA.bands = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.created || 0) - (a.created || 0)); }
  catch (e) { toast('Lecture impossible : vérifie les règles de la base'); }
  SA.loading = false; renderSuper();
}
function renderSuper() {
  const el = $('#superCard'); if (!el) return;
  const show = !!(AC.user && AC.user.uid === SUPER_UID); el.classList.toggle('hidden', !show); if (!show) return;
  if (!SA.open) { el.innerHTML = `<button id="saOpen" class="w-full text-left flex items-center justify-between"><span class="font-bold">🛠️ Super-admin</span><span class="text-xs text-white/45">Ouvrir</span></button>`; return; }
  const people = new Set(); SA.bands.forEach(b => (b.members || []).forEach(u => people.add(u)));
  el.innerHTML = `<div class="flex items-center justify-between gap-2"><h3 class="font-bold">🛠️ Super-admin</h3>
      <div class="flex gap-2"><button id="saRefresh" class="chip-btn sm">Actualiser</button><button id="saClose" class="chip-btn sm">Fermer</button></div></div>
    <div class="grid grid-cols-2 gap-2 mt-3 text-center">
      <div class="rounded-xl bg-black/30 border border-white/10 p-3"><div class="text-2xl font-extrabold">${SA.bands.length}</div><div class="text-[11px] text-white/45">groupes</div></div>
      <div class="rounded-xl bg-black/30 border border-white/10 p-3"><div class="text-2xl font-extrabold">${people.size}</div><div class="text-[11px] text-white/45">membres dans un groupe</div></div></div>
    <p class="text-[11px] text-white/45 mt-2">Pour désactiver ou supprimer un compte : <a class="cr-link" href="https://console.firebase.google.com/project/le-coin-d-alex/authentication/users" target="_blank" rel="noopener">console Firebase › Authentication</a>.</p>
    ${SA.loading ? '<p class="text-sm text-white/50 mt-3">Chargement…</p>' : `<ul class="mt-3 space-y-2">${SA.bands.map(b => `<li class="rounded-xl border border-white/10 bg-black/30 p-3">
      <div class="flex items-center justify-between gap-2"><div class="min-w-0"><div class="font-bold truncate">${esc(b.name || 'Sans nom')}</div>
        <div class="text-[11px] text-white/45">${(b.members || []).length} membre(s) · créé le ${b.created ? new Date(b.created).toLocaleDateString('fr-FR') : '?'}${b.invite ? ' · invitation active' : ''}</div></div></div>
      <ul class="mt-2 text-sm">${(b.members || []).map(u => { const i = (b.info || {})[u] || { n: u.slice(0, 6) }; return `<li class="flex items-center gap-2 py-1"><span class="flex-1 truncate">${esc(i.n)}${(b.admins || []).includes(u) ? ' <span class="text-[10px] text-amber-300">admin</span>' : ''}</span><button data-sa="rm:${b.id}:${u}" class="text-[11px] text-rose-300/80">Retirer</button></li>`; }).join('')}</ul>
      <div class="flex flex-wrap gap-2 mt-2"><button data-sa="take:${b.id}" class="chip-btn sm">Me rendre admin</button>${b.invite ? `<button data-sa="inv:${b.id}" class="chip-btn sm">Désactiver l'invitation</button>` : ''}<button data-sa="del:${b.id}" class="chip-btn sm" style="color:#fda4af">Supprimer le groupe</button></div></li>`).join('') || '<li class="text-sm text-white/45">Aucun groupe pour l\'instant.</li>'}</ul>`}`;
}
async function saAct(b, btn) {
  const [act, id, uid] = b.split(':'), ref = AC.db.collection('bands').doc(id), FV = firebase.firestore.FieldValue, band = SA.bands.find(x => x.id === id);
  try {
    if (act === 'take') await ref.update({ members: FV.arrayUnion(AC.user.uid), admins: FV.arrayUnion(AC.user.uid), [`info.${AC.user.uid}`]: me() });
    if (act === 'rm') await ref.update({ members: FV.arrayRemove(uid), admins: FV.arrayRemove(uid) });
    if (act === 'inv' && band.invite) { await AC.db.collection('invites').doc(band.invite).delete(); await ref.update({ invite: null }); }
    if (act === 'del') { if (band.invite) await AC.db.collection('invites').doc(band.invite).delete(); await ref.delete(); }
    toast('Fait'); saLoad();
  } catch (e) { toast('Action refusée : ' + (e.code || 'erreur')); }
}
function bindSuper() {
  const el = $('#superCard'); if (!el) return;
  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'saOpen') { SA.open = true; saLoad(); }
    else if (b.id === 'saClose') { SA.open = false; renderSuper(); }
    else if (b.id === 'saRefresh') saLoad();
    else if (b.dataset.sa) { const a = b.dataset.sa; if (/^(rm|del)/.test(a)) armConfirm(b, 'Sûr ?', () => saAct(a, b)); else saAct(a, b); }
  });
}
