/* =====================================================================
   COMPTES ET GROUPES (Firebase)
   bands/{id} { name, members:[uid], admins:[uid], info:{uid:{n,p}}, invite } ; invites/{token} { band }
   ===================================================================== */
const FIREBASE_CONFIG = { // configuration publique du projet Firebase (protégée par les règles de sécurité)
  apiKey: 'AIzaSyByxVfLFU9oCbbPG_BuflX5YlAnj1KzY5Y', authDomain: 'le-coin-d-alex.firebaseapp.com', projectId: 'le-coin-d-alex',
  storageBucket: 'le-coin-d-alex.firebasestorage.app', messagingSenderId: '31706558052', appId: '1:31706558052:web:4b9ac25b9becf97e01f971'
};
const FB_VER = '10.14.1';
const AC = { ready: false, user: null, all: [], bands: [], hide: '', blocked: false, unblock: null, bandsReady: false, cur: store.get('st_band', ''), mode: 'choice', msg: '', busy: false, unsub: null };
const acctOk = () => AC.user && (AC.user.emailVerified || AC.user.providerData.some(p => p.providerId === 'google.com'));
const me = () => ({ n: AC.user.displayName || (AC.user.email || '').split('@')[0], p: AC.user.photoURL || '' });
const bandCur = () => AC.bands.find(b => b.id === AC.cur);
const isAdmin = b => b && b.admins.includes(AC.user.uid);
const setBand = id => { AC.cur = id; store.set('st_band', id); };
const siteBase = () => location.origin + location.pathname.replace(/index\.html$/, '');

/* Réseau présent mais qui ne répond pas (salle de concert) : au démarrage, la vérification du compte n'attend pas plus de 3 s, on entre avec le compte gardé sur l'appareil */
const netFetch = window.fetch.bind(window);
window.fetch = (u, o) => (AC.ready || !/^https?:\/\/[^/]*(identitytoolkit|securetoken)\./.test(u.url || u) ? netFetch(u, o)
  : Promise.race([netFetch(u, o), new Promise((_, ko) => setTimeout(() => ko(new TypeError('réseau trop lent')), 3000))]));
async function fbLoad() {
  const add = s => new Promise((ok, ko) => { const e = document.createElement('script'); e.src = `https://www.gstatic.com/firebasejs/${FB_VER}/${s}`; e.onload = ok; e.onerror = ko; document.head.appendChild(e); });
  await add('firebase-app-compat.js'); await Promise.all([add('firebase-auth-compat.js'), add('firebase-firestore-compat.js')]);
  firebase.initializeApp(FIREBASE_CONFIG);
  AC.auth = firebase.auth(); AC.db = firebase.firestore();
  try { AC.db.enablePersistence({ synchronizeTabs: true }).catch(() => {}); } catch (e) {}
  AC.auth.languageCode = 'fr';
  AC.auth.onAuthStateChanged(u => { AC.user = u; AC.ready = true; AC.busy = false; acctWatch(); });
}
function acctError(e) {
  const c = (e && e.code) || ''; AC.busy = false;
  AC.msg = ({ 'auth/invalid-email': 'Adresse e-mail invalide.', 'auth/email-already-in-use': 'Un compte existe déjà avec cette adresse : connecte-toi.', 'auth/weak-password': 'Mot de passe trop court (6 caractères minimum).',
    'auth/invalid-credential': 'E-mail ou mot de passe incorrect.', 'auth/wrong-password': 'E-mail ou mot de passe incorrect.', 'auth/user-not-found': 'Aucun compte avec cette adresse.', 'auth/too-many-requests': 'Trop d\'essais : réessaie dans quelques minutes.',
    'auth/popup-closed-by-user': '', 'auth/cancelled-popup-request': '', 'auth/popup-blocked': 'Ton navigateur a bloqué la fenêtre de connexion : autorise les pop-up pour ce site, puis réessaie.',
    'auth/network-request-failed': 'Pas de connexion internet.' })[c] ?? 'La connexion n\'a pas abouti, réessaie.';
  renderLogin();
}
function acctWatch() {
  [AC.unsub, AC.unblock].forEach(f => f && f()); AC.unsub = AC.unblock = null;
  AC.bandsReady = false; AC.bands = []; AC.blocked = false;
  if (!acctOk()) { rpStop(); acctChanged(); return; }
  AC.msg = ''; AC.mode = 'choice'; acctChanged(); profileSave();
  AC.unblock = AC.db.collection('blocked').doc(AC.user.uid).onSnapshot(d => { // bloqué ou débloqué depuis la console, pris en compte en direct
    if (d.exists === AC.blocked) return; if (!d.exists) { acctWatch(); return; }
    AC.blocked = true; if (AC.unsub) { AC.unsub(); AC.unsub = null; } rpStop(); AC.bands = []; acctChanged();
  }, () => {});
  AC.unsub = AC.db.collection('bands').where('members', 'array-contains', AC.user.uid).onSnapshot(s => {
    const first = !AC.bandsReady;
    AC.all = s.docs.map(d => ({ id: d.id, ...d.data() })); AC.bandsReady = true; bandsSet();
    acctChanged(); if (first) acctJoin();
  }, () => { AC.bandsReady = true; RP.err = true; acctChanged(); });
}
/* Fiche du compte pour la console d'administration, au plus une fois toutes les 6 heures */
function profileSave() {
  const u = AC.user, m = me(), k = `${u.uid} ${m.n} ${m.p}`, [t, ...r] = store.get('v2_seen', '').split(' '); if (r.join(' ') === k && Date.now() - t < 216e5) return;
  AC.db.collection('people').doc(u.uid).set({ ...m, mail: u.email, created: Date.parse(u.metadata.creationTime) || Date.now(), last: Date.now() }).then(() => store.set('v2_seen', `${Date.now()} ${k}`)).catch(() => {});
}
function bandsSet() { AC.bands = AC.all.filter(b => b.id !== AC.hide); if (!bandCur() && AC.bandsReady) setBand(AC.bands.length ? AC.bands[0].id : ''); }
/* Le compte, le groupe ou ses membres ont changé : on remet l'écran à jour */
function acctChanged() {
  const ok = AC.ready && acctOk(), b = bandCur();
  document.body.dataset.in = ok && (!AC.bandsReady || AC.bands.length) ? '1' : ''; // la barre de navigation est celle du groupe
  $('#hdrBand').innerHTML = !ok || !b ? 'Répertoire et setlists' : `<a href="#groupes" aria-label="Groupe affiché : ${esc(b.name)}. Changer de groupe">${esc(b.name)}${ico('chevrons-up-down')}</a>`;
  $('#hdrAdmin').hidden = !ok || !isSuper(); if (!navigator.onLine) netOff();
  if (ok && b) rpListen(); else if (RP.key) rpStop();
  if (ok && !AC.blocked) elListen(); else if (EL.key) elStop();
  render();
}

/* ---------- Page de connexion ---------- */
ROUTES.connexion = { t: 'Connexion', r: el => { if (!$('#loginBox')) el.innerHTML = '<div class="v2-login"><h1>Le répertoire de ton groupe, prêt à jouer.</h1><p>Choisissez les morceaux ensemble, préparez vos setlists et calez vos concerts, au même endroit.</p><div id="loginBox"></div></div>'; renderLogin(); } };
const G_LOGO = '<svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.900-6.900C35.900 2.400 30.500 0 24 0 14.600 0 6.500 5.400 2.600 13.200l8 6.200C12.400 13.700 17.700 9.500 24 9.500z"/><path fill="#4285F4" d="M47 24.600c0-1.600-.2-3.100-.4-4.600H24v9h12.900c-.6 3-2.200 5.500-4.700 7.200l7.700 6C44.400 38 47 31.900 47 24.600z"/><path fill="#FBBC05" d="M10.500 28.600a14.500 14.500 0 0 1 0-9.200l-8-6.200a24 24 0 0 0 0 21.600z"/><path fill="#34A853" d="M24 48c6.500 0 11.900-2.100 15.900-5.800l-7.700-6c-2.200 1.500-4.900 2.300-8.200 2.300-6.300 0-11.600-4.200-13.500-9.900l-8 6.200C6.500 42.600 14.600 48 24 48z"/></svg>';
function renderLogin() {
  const el = $('#loginBox'); if (!el) return; const keep = Object.fromEntries($$('input', el).map(i => [i.name, i.value]));
  const err = AC.msg ? `<p class="v2-err" role="alert">${esc(AC.msg)}</p>` : '', join = store.get('st_join', '') ? '<p class="v2-note">Tu as reçu une invitation : connecte-toi pour rejoindre le groupe.</p>' : '';
  if (AC.user && !acctOk()) el.innerHTML = `<h2>Valide ton adresse</h2><p>Un mail a été envoyé à <b>${esc(AC.user.email)}</b>. Ouvre le lien qu'il contient (regarde aussi dans les indésirables), puis reviens ici.</p>
    <button class="v2-btn main wide" data-lg="checked">C'est fait</button><button class="v2-btn wide" data-lg="resend">Renvoyer le mail</button>${err}<button class="v2-link dim" data-lg="out">Utiliser un autre compte</button>`;
  else if (AC.mode === 'choice') el.innerHTML = `${join}<button class="v2-google" data-lg="google" ${AC.auth && !AC.busy ? '' : 'disabled'}>${G_LOGO}<span>${!AC.ready || AC.busy ? 'Connexion…' : 'Continuer avec Google'}</span></button>${err}
    <button class="v2-link dim" data-lg="login">Utiliser une adresse e-mail</button>`;
  else { const n = AC.mode === 'new'; el.innerHTML = `${join}<form id="lgForm"><h2>${n ? 'Créer un compte' : 'Se connecter'}</h2>${n ? '<label class="v2-f">Prénom, vu par le groupe<input name="name" class="inp" autocomplete="given-name" required maxlength="40"></label>' : ''}
    <label class="v2-f">Adresse e-mail<input name="email" class="inp" type="email" autocomplete="email" required></label><label class="v2-f">Mot de passe<input name="pw" class="inp" type="password" minlength="6" required autocomplete="${n ? 'new-password' : 'current-password'}"></label>
    ${err}<button class="v2-btn main wide" ${AC.auth && !AC.busy ? '' : 'disabled'}>${n ? 'Créer mon compte' : 'Se connecter'}</button></form>
    <div class="v2-row2"><button class="v2-link" data-lg="${n ? 'login' : 'new'}">${n ? 'J\'ai déjà un compte' : 'Créer un compte'}</button>${n ? '' : '<button class="v2-link dim" data-lg="forgot">Mot de passe oublié</button>'}<button class="v2-link dim" data-lg="choice">Retour</button></div>`; }
  $$('input', el).forEach(i => { if (keep[i.name]) i.value = keep[i.name]; });
}
async function loginEmail(f) {
  const v = n => (f.elements[n] ? f.elements[n].value.trim() : ''), pw = f.elements.pw.value; AC.msg = '';
  try {
    if (AC.mode === 'new') { const r = await AC.auth.createUserWithEmailAndPassword(v('email'), pw); await r.user.updateProfile({ displayName: v('name') }); await r.user.sendEmailVerification(); }
    else await AC.auth.signInWithEmailAndPassword(v('email'), pw);
  } catch (e) { acctError(e); }
}
function loginAct(k) {
  AC.msg = '';
  if (k === 'google') { AC.auth.signInWithPopup(new firebase.auth.GoogleAuthProvider()).catch(acctError); } // fenêtre : la redirection ne marche pas entre github.io et firebaseapp.com
  else if (k === 'login' || k === 'new' || k === 'choice') { AC.mode = k; renderLogin(); const i = $('#loginBox input'); if (i) i.focus(); }
  else if (k === 'forgot') { const em = $('#lgForm').elements.email.value.trim(); if (!em) { AC.msg = 'Écris d\'abord ton adresse e-mail.'; renderLogin(); return; } AC.auth.sendPasswordResetEmail(em).then(() => toast('Mail envoyé pour changer le mot de passe')).catch(acctError); }
  else if (k === 'checked') AC.user.reload().then(async () => { AC.user = AC.auth.currentUser; if (!acctOk()) { AC.msg = 'Adresse pas encore validée : ouvre le lien reçu par mail.'; renderLogin(); return; } await AC.user.getIdToken(true); acctWatch(); }).catch(acctError);
  else if (k === 'resend') AC.user.sendEmailVerification().then(() => toast('Mail renvoyé')).catch(acctError);
  else if (k === 'out') AC.auth.signOut();
}

/* ---------- Groupe : membres et invitations ---------- */
ROUTES.bloque = { t: 'Accès suspendu', r: el => { el.innerHTML = emptyHTML('L\'administrateur a suspendu l\'accès de ton compte. Contacte-le si tu penses que c\'est une erreur.', '<button class="v2-btn" data-gr="out">Se déconnecter</button>'); } };
const faceHTML = (n, p) => `<span class="v2-face">${p && /^https:\/\//.test(p) ? `<img src="${esc(p)}" alt="" referrerpolicy="no-referrer">` : esc((n || '?')[0].toUpperCase())}</span>`;
const acctHTML = () => { const m = me(); return `<section class="v2-acct">${faceHTML(m.n, m.p)}<div class="v2-txt"><b>${esc(m.n)}</b><span class="dim">${esc(AC.user.email || '')}</span></div><button class="v2-btn" data-gr="out">Se déconnecter</button></section>`; };
ROUTES.membres = { t: 'Membres', r: el => {
  const b = bandCur(), adm = isAdmin(b);
  el.innerHTML = `${headHTML('Membres', adm ? `<button class="v2-btn main" data-gr="invite">${ico('user-plus')}Inviter</button>` : '')}
    <ul class="v2-rows">${b.members.map(u => { const i = (b.info || {})[u] || { n: 'Membre' }; return `<li class="v2-row">${faceHTML(i.n, i.p)}<span class="v2-txt"><span class="v2-l1"><b>${esc(i.n)}</b>${u === AC.user.uid ? ' <span>toi</span>' : ''}</span><span class="v2-l2">${b.admins.includes(u) ? 'Admin' : 'Membre'}</span></span>
      ${adm && u !== AC.user.uid ? `${b.admins.includes(u) ? '' : `<button class="v2-btn" data-gr="admin" data-uid="${esc(u)}">Nommer admin</button>`}<button class="v2-btn sq ghost" data-gr="rm" data-uid="${esc(u)}" aria-label="Retirer ${esc(i.n)}">${ico('user-minus')}</button>` : ''}</li>`; }).join('')}</ul>
    <div class="v2-acts">${adm && b.invite ? '<button class="v2-btn" data-gr="inviteOff">Désactiver le lien d\'invitation</button>' : ''}${adm ? '<button class="v2-btn" data-gr="opts">Options du groupe</button>' : ''}<button class="v2-btn" data-gr="leave">Quitter le groupe</button></div>${acctHTML()}${adm ? '<button class="v2-link danger" data-gr="drop">Supprimer le groupe</button>' : ''}`;
} };
async function bandCreate(name) {
  if (!navigator.onLine) throw null;
  const uid = AC.user.uid, ref = AC.db.collection('bands').doc(); AC.hide = ref.id; // caché tant que le serveur ne l'a pas enregistré : ses données seraient refusées
  try { await ref.set({ name, members: [uid], admins: [uid], info: { [uid]: me() }, invite: null, created: Date.now() }); } catch (e) { AC.hide = ''; throw e; }
  document.activeElement.blur(); AC.hide = ''; bandsSet(); setBand(ref.id); acctChanged(); go('accueil'); toast(`Groupe « ${name} » créé`);
}
async function bandInvite() {
  const b = bandCur(); let t = b.invite;
  if (!t) { t = Array.from(crypto.getRandomValues(new Uint8Array(16)), x => (x % 36).toString(36)).join(''); await AC.db.collection('invites').doc(t).set({ band: b.id }); await AC.db.collection('bands').doc(b.id).update({ invite: t }); }
  const url = siteBase() + '#rejoindre=' + t, text = `Rejoins « ${b.name} » sur Le QG`;
  try { if (navigator.share) { await navigator.share({ title: text, text, url }); return; } } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(url); toast('Lien d\'invitation copié : envoie-le au groupe'); } catch (e) { window.prompt('Lien d\'invitation :', url); }
}
async function acctJoin() {
  const t = store.get('st_join', ''); if (!t) return;
  if (!navigator.onLine) { toast('Pas de connexion : tu rejoindras le groupe au retour du réseau'); return; }
  store.set('st_join', '');
  try {
    const inv = await AC.db.collection('invites').doc(t).get(); if (!inv.exists) { toast('Ce lien d\'invitation n\'est plus valable'); return; }
    const id = inv.data().band, uid = AC.user.uid, known = AC.bands.some(b => b.id === id);
    if (!known) await AC.db.collection('bands').doc(id).update({ members: firebase.firestore.FieldValue.arrayUnion(uid), [`info.${uid}`]: me(), joinToken: t });
    setBand(id); acctChanged(); go('accueil'); if (!known) toast('Bienvenue dans le groupe !');
  } catch (e) { toast('Impossible de rejoindre ce groupe'); }
}
function groupAct(k, btn) {
  const b = bandCur(), ref = b && AC.db.collection('bands').doc(b.id), FV = firebase.firestore.FieldValue, u = btn.dataset.uid;
  if (!navigator.onLine && ['new', 'invite', 'inviteOff', 'drop', 'out'].includes(k)) { toast(k === 'out' ? 'Reste connecté : sans internet, tu ne pourrais plus revenir' : 'Il faut une connexion internet pour ça'); return; }
  if (k === 'invite') bandInvite().catch(rpFail);
  else if (k === 'inviteOff') AC.db.collection('invites').doc(b.invite).delete().then(() => ref.update({ invite: null })).then(() => toast('Lien d\'invitation désactivé')).catch(rpFail);
  else if (k === 'admin') ref.update({ admins: FV.arrayUnion(u) }).catch(rpFail);
  else if (k === 'rm') armConfirm(btn, 'Sûr ?', () => ref.update({ members: FV.arrayRemove(u), admins: FV.arrayRemove(u) }).catch(rpFail));
  else if (k === 'leave') {
    if (b.members.length === 1) { toast('Tu es seul dans ce groupe : supprime-le plutôt'); return; }
    if (isAdmin(b) && b.admins.length === 1) { toast('Nomme d\'abord un autre admin'); return; }
    armConfirm(btn, 'Confirmer ?', () => ref.update({ members: FV.arrayRemove(AC.user.uid), admins: FV.arrayRemove(AC.user.uid) }).catch(rpFail));
  }
  else if (k === 'new') openNewBand();
  else if (k === 'open') { setBand(btn.dataset.id); acctChanged(); go('accueil'); }
  else if (k === 'drop') openDropBand(b);
  else if (k === 'opts') v2Open(`<h3>Options du groupe</h3><form data-form="band">${field('Nom du groupe', `<input name="name" class="inp" required maxlength="60" value="${esc(b.name)}">`)}
    <fieldset class="v2-parts"><legend>Rubriques affichées</legend><p class="dim">Décoche celles que le groupe n'utilise pas : elles disparaissent pour tous les membres. Rien n'est effacé, tout revient si tu les recoches.</p>
      ${PARTS.map(([p, l, x]) => `<label class="v2-chk"><input type="checkbox" name="${p}" ${partOn(p) ? 'checked' : ''}><span><b>${l}</b><small>${x}</small></span></label>`).join('')}</fieldset><button class="v2-btn main wide">Enregistrer</button></form>`, 'Options du groupe');
  else if (k === 'out') { AC.auth.signOut(); }
}
function bindComptes() {
  const m = /^#rejoindre=([a-z0-9]+)$/.exec(location.hash);
  if (m) { store.set('st_join', m[1]); try { history.replaceState(null, '', '#accueil'); } catch (e) {} }
  $('#v-connexion').addEventListener('click', e => { const b = e.target.closest('[data-lg]'); if (b) loginAct(b.dataset.lg); });
  $('#v-connexion').addEventListener('submit', e => { e.preventDefault(); loginEmail(e.target); });
  $('main').addEventListener('click', e => { const b = e.target.closest('[data-gr]'); if (b) groupAct(b.dataset.gr, b); });
  fbLoad().catch(() => { AC.ready = true; AC.msg = 'Le service de connexion ne répond pas. Vérifie ta connexion internet, puis recharge la page.'; acctChanged(); });
}
