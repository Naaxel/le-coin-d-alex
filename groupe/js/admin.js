/* =====================================================================
   MES GROUPES, puis CONSOLE D'ADMINISTRATION (super-admin seulement : firestore.rules le vérifie aussi)
   people/{uid} { n, p, mail, created, last } : fiche écrite par chaque compte à sa connexion
   blocked/{uid} { at } : comptes privés de tout accès aux groupes
   ===================================================================== */
const roleOf = (b, u) => (b.admins.includes(u) ? 'Admin' : 'Membre');
ROUTES.groupes = { t: 'Mes groupes', r: el => {
  const uid = AC.user.uid, l = [...AC.bands].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  if (!l.length) { el.innerHTML = `<div class="v2-head"><h2>Crée ton groupe</h2></div><form data-form="newband" class="v2-inline"><input class="inp" name="name" required maxlength="60" placeholder="Nom du groupe" aria-label="Nom du groupe"><button class="v2-btn main">Créer</button></form>
    <p class="dim v2-hint">Pour rejoindre un groupe qui existe déjà, ouvre le lien d'invitation envoyé par un de ses membres.</p>${elHomeHTML()}${acctHTML()}`; return; }
  el.innerHTML = `<div class="v2-head"><h2>Mes groupes</h2><button class="v2-btn main" data-gr="new">${ico('plus')}Groupe</button></div>
    <div class="v2-cards">${l.map(b => `<button class="v2-card v2-band ${b.id === AC.cur ? 'cur' : ''}" data-gr="open" data-id="${b.id}"><b>${esc(b.name)}</b><span class="v2-l2"><span class="v2-st ${roleOf(b, uid)}">${roleOf(b, uid)}</span>${plural(b.members.length, 'membre')}${b.id === AC.cur ? ' · affiché' : ''}</span>
      <span class="v2-faces">${b.members.slice(0, 7).map(u => { const i = (b.info || {})[u] || {}; return faceHTML(i.n, i.p); }).join('')}${b.members.length > 7 ? `<span class="v2-face">+${b.members.length - 7}</span>` : ''}</span></button>`).join('')}</div>${elHomeHTML()}${acctHTML()}`;
} };
const openNewBand = () => v2Open(`<h3>Nouveau groupe</h3><form data-form="newband" autocomplete="off">${field('Nom du groupe', '<input name="name" class="inp" required maxlength="60">')}<button class="v2-btn main wide">Créer le groupe</button></form>`, 'Nouveau groupe');
const openDropBand = b => v2Open(`<h3>Supprimer « ${esc(b.name)} » ?</h3><p>Les morceaux, backing tracks, setlists, événements, discussions et opérations de cagnotte de ce groupe seront effacés pour tous ses membres. Il n'y a pas de retour en arrière.</p>
  <form data-form="dropband" data-id="${b.id}" autocomplete="off" class="v2-drop-form">${field(`Pour confirmer, écris le nom du groupe : ${esc(b.name)}`, '<input name="name" class="inp" required>')}<p class="v2-err hidden" role="alert"></p><button class="v2-btn main wide">Supprimer définitivement</button></form>`, 'Supprimer le groupe');
/* Efface le contenu puis le groupe (Firestore ne supprime pas les sous-collections tout seul) */
async function bandDrop(b) {
  const ref = AC.db.collection('bands').doc(b.id), refs = [];
  if (RP.key === b.id) rpStop(); AC.hide = b.id; bandsSet(); acctChanged(); // on quitte d'abord le groupe à l'écran
  try {
    for (const n of COLS) for (const d of (await ref.collection(n).get()).docs) { if (d.data().nc) (await d.ref.collection('comments').get()).docs.forEach(c => refs.push(c.ref)); refs.push(d.ref); }
    for (const d of (await ref.collection('audio').get()).docs) refs.push(...btRefs(ref, { id: d.id, n: Math.min(+d.data().n || 0, 100) }));
    for (let i = 0; i < refs.length; i += 400) { const x = AC.db.batch(); refs.slice(i, i + 400).forEach(r => x.delete(r)); await x.commit(); }
    if (b.invite) await AC.db.collection('invites').doc(b.invite).delete();
    await ref.delete(); toast(`Groupe « ${b.name} » supprimé`);
  } catch (e) { rpFail(e); }
  AC.hide = ''; bandsSet(); acctChanged();
}
FORMS.newband = (f, id) => { // depuis la console, un autre membre peut en être le responsable
  const name = val(f, 'name'), who = val(f, 'who') || AC.user.uid; if (!name) return;
  if (who === AC.user.uid) { v2Close(); bandCreate(name).catch(rpFail); return; }
  const p = SA.people.get(who); AC.db.collection('bands').add({ name, members: [who], admins: [who], info: { [who]: { n: p.n, p: p.p } }, invite: null, created: Date.now() }).then(() => toast(`Groupe « ${name} » créé`)).catch(rpFail); v2Close();
};
FORMS.dropband = (f, id) => {
  const b = AC.bands.find(x => x.id === id) || SA.bands.get(id); if (rpNorm(val(f, 'name')) !== rpNorm(b.name)) { formErr(f, 'Ce n\'est pas le nom du groupe.'); return; }
  v2Close(); go(route().k === 'admin' ? 'admin/groupes' : 'groupes'); bandDrop(b);
};

/* ---------- Console d'administration ---------- */
const SUPER_UID = 'B1YYz9Kam0XtulH67YdtqvVijpg2';
const isSuper = () => !!AC.user && AC.user.uid === SUPER_UID;
const SA = { on: false, unsub: [], got: new Set(), err: false, people: new Map(), bands: new Map(), blocked: new Map(), q: '', groups: false };
function saStart() {
  if (SA.on) return; SA.on = true; SA.err = false;
  ['people', 'bands', 'blocked'].forEach(n => SA.unsub.push(AC.db.collection(n).onSnapshot(s => {
    s.docChanges().forEach(c => { if (c.type === 'removed') SA[n].delete(c.doc.id); else if (/^[\w-]+$/.test(c.doc.id)) SA[n].set(c.doc.id, { ...c.doc.data(), id: c.doc.id }); });
    SA.got.add(n); if (SA.got.size === 3) rpRender();
  }, () => { SA.err = true; rpRender(); })));
}
function saStop() { SA.unsub.forEach(f => f()); Object.assign(SA, { on: false, unsub: [], q: '' }); SA.got.clear(); ['people', 'bands', 'blocked'].forEach(n => SA[n].clear()); }
/* Tous les comptes : ceux qui se sont connectés ici, et les membres de groupes pas encore passés */
function saUsers() {
  const m = new Map(); SA.bands.forEach(b => b.members.forEach(u => { const i = (b.info || {})[u] || {}; if (!m.has(u)) m.set(u, { id: u, n: i.n || 'Membre', p: i.p || '' }); }));
  SA.people.forEach((p, u) => m.set(u, p)); return [...m.values()].sort((a, b) => (b.last || 0) - (a.last || 0) || a.n.localeCompare(b.n, 'fr'));
}
const saBandsOf = u => [...SA.bands.values()].filter(b => b.members.includes(u)).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
const dayAgo = t => (t ? fmtDate(iso(new Date(t))) : '');
ROUTES.admin = { t: 'Administration', r: (el, id) => {
  saStart(); const groups = id === 'groupes'; if (SA.groups !== groups) { SA.groups = groups; SA.q = ''; }
  if (SA.err || SA.got.size < 3) { el.innerHTML = emptyHTML(SA.err ? 'La console ne peut pas lire les comptes. Les règles de la base ne sont peut-être pas à jour.' : 'Chargement de la console…'); return; }
  el.innerHTML = `<div class="v2-crumb"><a class="v2-link back" href="#groupes">${ico('chevron-left')}Mes groupes</a></div><div class="v2-head"><h2>Administration</h2>${groups ? `<button class="v2-btn main" data-ad="newband">${ico('plus')}Groupe</button>` : ''}</div>
    <div class="v2-tabs" role="tablist"><a role="tab" href="#admin" aria-selected="${!groups}">Utilisateurs <span>${saUsers().length}</span></a><a role="tab" href="#admin/groupes" aria-selected="${groups}">Groupes <span>${SA.bands.size}</span></a></div>
    <div class="v2-filters"><input id="adQ" class="inp" type="search" value="${esc(SA.q)}" placeholder="${groups ? 'Nom du groupe ou d\'un membre' : 'Nom, e-mail ou groupe'}" aria-label="Rechercher"></div><ul id="adList" class="v2-rows"></ul>
    ${groups ? '' : '<p class="v2-foot">Un compte apparaît ici dès sa première connexion à cette appli.</p>'}`;
  saList();
} };
function saList() {
  const q = rpNorm(SA.q), groups = route().id === 'groupes', hit = t => !q || rpNorm(t).includes(q);
  $('#adList').innerHTML = (groups
    ? [...SA.bands.values()].sort((a, b) => (b.created || 0) - (a.created || 0)).filter(b => hit(`${b.name} ${b.members.map(u => saName(u, b)).join(' ')}`)).map(b => `<li class="v2-row"><button class="v2-main" data-ad="band:${b.id}"><span class="v2-art">${ico('users')}</span><span class="v2-txt"><span class="v2-l1"><b>${esc(b.name)}</b></span><span class="v2-l2">${plural(b.members.length, 'membre')}${b.created ? ` · créé ${dayAgo(b.created)}` : ''}${b.invite ? ' · invitation active' : ''}</span></span></button></li>`)
    : saUsers().filter(u => hit(`${u.n} ${u.mail || ''} ${saBandsOf(u.id).map(b => b.name).join(' ')}`)).map(u => `<li class="v2-row"><button class="v2-main" data-ad="user:${u.id}">${faceHTML(u.n, u.p)}<span class="v2-txt"><span class="v2-l1"><b>${esc(u.n)}</b>${u.id === AC.user.uid ? ' <span>toi</span>' : ''}</span><span class="v2-l2">${SA.blocked.has(u.id) ? '<span class="v2-st annule">Bloqué</span>' : ''}${esc(u.mail || 'Pas encore venu sur cette appli')}</span><span class="v2-l2">${esc(saBandsOf(u.id).map(b => b.name).join(', ') || 'Aucun groupe')}</span></span></button><span class="v2-l2 v2-last">${dayAgo(u.last)}</span></li>`)
  ).join('') || '<li class="v2-empty">Aucun résultat.</li>';
}
const saName = (u, b) => (SA.people.get(u) || ((b || {}).info || {})[u] || {}).n || 'Membre';
/* Fiche d'un utilisateur ou d'un groupe : redessinée à chaque changement reçu */
const saRole = (b, u) => `<button class="v2-btn" data-ad="role:${b.id}:${u}">${b.admins.includes(u) ? 'Retirer admin' : 'Nommer admin'}</button><button class="v2-btn sq ghost" data-ad="rm:${b.id}:${u}" aria-label="Retirer ${esc(saName(u, b))} de ${esc(b.name)}">${ico('user-minus')}</button>`;
const saPick = (key, first, l) => (l.length ? field(first, `<select class="inp" data-ad-pick="${key}"><option value="">Choisir…</option>${l.map(([v, t]) => `<option value="${v}">${esc(t)}</option>`).join('')}</select>`) : '');
function openUser(u) {
  const p = saUsers().find(x => x.id === u); if (!p) return; const self = u === AC.user.uid;
  v2Open(`<div class="v2-song">${faceHTML(p.n, p.p)}<div><h3>${esc(p.n)}</h3><p>${esc(p.mail || 'Pas encore venu sur cette appli')}</p></div></div>${p.created ? `<p class="dim">Compte créé ${dayAgo(p.created)}, dernière visite ${dayAgo(p.last)}</p>` : ''}<div id="saLive"></div>
    ${self ? '' : `<button class="v2-link danger" data-ad="wipe:${u}">Retirer de tous les groupes et effacer sa fiche</button><p class="v2-foot">Pour supprimer aussi son compte de connexion, passe par <a class="v2-link" href="https://console.firebase.google.com/project/le-coin-d-alex/authentication/users" target="_blank" rel="noopener">Firebase ${ico('external-link')}</a>.</p>`}`, p.n, () => {
    const l = saBandsOf(u), off = SA.blocked.has(u);
    $('#saLive').innerHTML = `${self ? '' : `<div class="v2-acts"><button class="v2-btn ${off ? 'main' : ''}" data-ad="block:${u}">${ico(off ? 'lock-open' : 'lock')}${off ? 'Débloquer' : 'Bloquer ce compte'}</button></div>${off ? '<p class="v2-warn">Bloqué : ce compte ne voit plus aucun groupe et ne peut ni en créer, ni en rejoindre.</p>' : ''}`}
      <h4>Groupes</h4>${l.length ? `<ul class="v2-rows">${l.map(b => `<li class="v2-row"><button class="v2-main" data-ad="band:${b.id}"><span class="v2-txt"><span class="v2-l1"><b>${esc(b.name)}</b></span><span class="v2-l2">${roleOf(b, u)}</span></span></button>${saRole(b, u)}</li>`).join('')}</ul>` : '<p class="dim">Aucun groupe.</p>'}
      <div class="v2-gap">${saPick('user:' + u, 'Ajouter à un groupe', [...SA.bands.values()].filter(b => !b.members.includes(u)).map(b => [b.id, b.name]))}</div>`;
  });
}
function openBand(id) {
  const b0 = SA.bands.get(id); if (!b0) return;
  v2Open(`<h3>${esc(b0.name)}</h3><form data-form="saname" data-id="${id}" class="v2-inline"><input name="name" class="inp" required maxlength="60" value="${esc(b0.name)}" aria-label="Nom du groupe"><button class="v2-btn">Renommer</button></form><div id="saLive"></div>`, b0.name, () => {
    const b = SA.bands.get(id); if (!b) { v2Close(); return; }
    $('#saLive').innerHTML = `<div class="v2-acts">${b.members.includes(AC.user.uid) ? `<button class="v2-btn" data-ad="open:${id}">Ouvrir le groupe</button>` : `<button class="v2-btn" data-ad="join:${id}">M'ajouter comme admin</button>`}${b.invite ? `<button class="v2-btn" data-ad="inv:${id}">Désactiver l'invitation</button>` : ''}</div>
      <h4>${plural(b.members.length, 'membre')}</h4><ul class="v2-rows">${b.members.map(u => `<li class="v2-row"><button class="v2-main" data-ad="user:${u}">${faceHTML(saName(u, b), (SA.people.get(u) || (b.info || {})[u] || {}).p)}<span class="v2-txt"><span class="v2-l1"><b>${esc(saName(u, b))}</b></span><span class="v2-l2">${roleOf(b, u)}${SA.blocked.has(u) ? ' · bloqué' : ''}</span></span></button>${saRole(b, u)}</li>`).join('')}</ul>
      <div class="v2-gap">${saPick('band:' + id, 'Ajouter un membre', [...SA.people.values()].filter(p => !b.members.includes(p.id)).map(p => [p.id, `${p.n} (${p.mail})`]))}</div><button class="v2-link danger" data-ad="drop:${id}">Supprimer le groupe</button>`;
  });
}
FORMS.saname = (f, id) => { AC.db.collection('bands').doc(id).update({ name: val(f, 'name') }).then(() => toast('Groupe renommé')).catch(rpFail); };
const saAdd = (id, u, admin) => { const p = SA.people.get(u) || me(), FV = firebase.firestore.FieldValue; return AC.db.collection('bands').doc(id).update({ members: FV.arrayUnion(u), [`info.${u}`]: { n: p.n, p: p.p }, ...(admin ? { admins: FV.arrayUnion(u) } : {}) }).catch(rpFail); };
/* Un groupe garde toujours au moins un membre et un admin */
const saHeld = (b, u) => (b.members.length === 1 && b.members[0] === u ? 'est le dernier membre' : b.admins.length === 1 && b.admins[0] === u ? 'est le seul admin' : '');
function saAct(b) {
  const [k, id, u] = b.dataset.ad.split(':'), FV = firebase.firestore.FieldValue, band = SA.bands.get(id), ref = band && AC.db.collection('bands').doc(id);
  if (k === 'user') openUser(id); else if (k === 'band') openBand(id);
  else if (k === 'newband') v2Open(`<h3>Nouveau groupe</h3><form data-form="newband" autocomplete="off">${field('Nom du groupe', '<input name="name" class="inp" required maxlength="60">')}${field('Responsable', `<select name="who" class="inp">${[...SA.people.values()].sort((x, y) => (y.id === AC.user.uid) - (x.id === AC.user.uid) || x.n.localeCompare(y.n, 'fr')).map(p => `<option value="${p.id}">${esc(p.n)} (${esc(p.mail)})</option>`).join('')}</select>`)}<button class="v2-btn main wide">Créer le groupe</button></form>`, 'Nouveau groupe');
  else if (k === 'open') { v2Close(); setBand(id); acctChanged(); go('accueil'); }
  else if (k === 'join') saAdd(id, AC.user.uid, true);
  else if (k === 'inv') AC.db.collection('invites').doc(band.invite).delete().then(() => ref.update({ invite: null })).then(() => toast('Lien d\'invitation désactivé')).catch(rpFail);
  else if (k === 'drop') openDropBand(band);
  else if (k === 'role') { if (band.admins.includes(u) && band.admins.length === 1) { toast('Nomme d\'abord un autre admin'); return; } ref.update({ admins: band.admins.includes(u) ? FV.arrayRemove(u) : FV.arrayUnion(u) }).catch(rpFail); }
  else if (k === 'rm') { const h = saHeld(band, u); if (h) { toast(`Impossible : ${saName(u, band)} ${h} de « ${band.name} »`); return; } armConfirm(b, 'Sûr ?', () => ref.update({ members: FV.arrayRemove(u), admins: FV.arrayRemove(u) }).catch(rpFail)); }
  else if (k === 'block') { const doc = AC.db.collection('blocked').doc(id); if (SA.blocked.has(id)) doc.delete().then(() => toast('Compte débloqué')).catch(rpFail); else armConfirm(b, 'Confirmer le blocage ?', () => doc.set({ at: Date.now() }).then(() => toast('Compte bloqué')).catch(rpFail)); }
  else if (k === 'wipe') {
    const l = saBandsOf(id), held = l.filter(x => saHeld(x, id)); if (held.length) { toast(`Nomme d'abord un autre admin ou supprime le groupe : ${held.map(x => x.name).join(', ')}`); return; }
    armConfirm(b, 'Confirmer ?', () => { const x = AC.db.batch(); l.forEach(g => x.update(AC.db.collection('bands').doc(g.id), { members: FV.arrayRemove(id), admins: FV.arrayRemove(id) })); x.delete(AC.db.collection('people').doc(id)); x.commit().then(() => toast('Fiche effacée')).catch(rpFail); v2Close(); });
  }
}
function bindAdmin() {
  document.addEventListener('click', e => { const b = e.target.closest('[data-ad]'); if (b && isSuper()) saAct(b); });
  document.addEventListener('input', e => { if (e.target.id === 'adQ') { SA.q = e.target.value; saList(); icons(); } });
  document.addEventListener('change', e => { const v = e.target.value, p = e.target.dataset.adPick; if (!p || !v) return; const [k, id] = p.split(':'); e.target.blur(); saAdd(k === 'user' ? v : id, k === 'user' ? id : v).then(() => toast('Ajouté au groupe')); });
}
