/* =====================================================================
   ÉLÈVES : suivi de ses élèves pour qui donne des cours, lisible par lui seul (firestore.rules : users/{uid}/…)
   users/{uid}/eleves/{id} { name, since (jour), info, created, lessons: { id: { d, seen, hw, at } }, goals: { id: { t, due, done } },
     songs: { id: { t, a, art, st, tempo, target, parts: [{ n, v: 0-2 }], notes, yt, bt, ug, log: [jours], at } }, exos: { id: { s: { niveau: 0-2 }, key, log: [jours] } } }
   users/{uid}/eleves/_moi { exos: { id: { name, desc, levels[], at } }, old } : exercices du professeur ; old : réponse donnée pour l'ancien suivi
   ===================================================================== */
const EL = { key: '', list: new Map(), mine: {}, ready: false, err: false, unsub: null, asked: false, old: null, tab: 'cours', id: '', song: '', exo: '', lv: 0, hits: [], find: 0, timer: 0 };
const EL_ST = [['todo', 'À apprendre'], ['wip', 'En cours'], ['hard', 'Difficultés'], ['done', 'Maîtrisé']], EL_PART = ['Pas commencé', 'Déchiffré', 'Maîtrisé'], EL_LV = ['À travailler', 'En cours', 'Validé'];
const elCol = () => AC.db.collection('users').doc(EL.key).collection('eleves'), elRef = id => elCol().doc(id);
const elFail = () => toast(navigator.onLine ? 'Enregistrement impossible, réessaie' : 'Il faut une connexion internet pour ça');
const elSet = (id, d) => elRef(id).update(d).catch(elFail);
const FVal = () => firebase.firestore.FieldValue;
const elCur = () => EL.list.get(EL.id);

/* ---------- Écoute en direct ---------- */
const elMap = o => Object.entries(o && typeof o === 'object' ? o : {}).filter(([k, v]) => /^[\w-]+$/.test(k) && v && typeof v === 'object').map(([k, v]) => ({ ...v, id: k }));
const elDays = l => (Array.isArray(l) ? l.filter(x => /^\d{4}-\d\d-\d\d$/.test(x)).sort() : []);
function elClean(d, id) {
  return { id, name: String(d.name || 'Élève'), since: elDays([d.since])[0] || '', info: String(d.info || ''), created: +d.created || 0,
    lessons: elMap(d.lessons).map(l => ({ ...l, d: elDays([l.d])[0] || today() })).sort((a, b) => b.d.localeCompare(a.d) || (b.at || 0) - (a.at || 0)),
    goals: elMap(d.goals).map(g => ({ ...g, due: elDays([g.due])[0] || '' })).sort((a, b) => !!a.done - !!b.done || (a.due || '9').localeCompare(b.due || '9')),
    songs: elMap(d.songs).map(s => ({ ...s, tempo: +s.tempo || 0, target: +s.target || 0, parts: Array.isArray(s.parts) ? s.parts : [], log: elDays(s.log) })),
    exos: Object.fromEntries(elMap(d.exos).map(x => [x.id, { ...x, s: x.s || {}, log: elDays(x.log) }])) };
}
function elListen() {
  const key = AC.user.uid; if (EL.key === key) return; elStop(); EL.key = key;
  EL.unsub = elCol().onSnapshot(s => {
    if (EL.key !== key) return;
    s.docChanges().forEach(c => { const id = c.doc.id; if (id === '_moi') EL.mine = c.type === 'removed' ? {} : c.doc.data(); else if (c.type === 'removed') EL.list.delete(id); else if (/^\w[\w-]*$/.test(id)) EL.list.set(id, elClean(c.doc.data(), id)); });
    EL.ready = true; if (EL.mine.old) EL.old = null; else elOldFind(); elShow();
  }, () => { EL.err = true; elShow(); });
}
function elStop() { if (EL.unsub) EL.unsub(); EL.list.clear(); Object.assign(EL, { key: '', mine: {}, ready: false, err: false, unsub: null, asked: false, old: null, id: '', song: '', exo: '' }); $('#hdrStu').hidden = true; }
function elShow() { $('#hdrStu').hidden = !EL.list.size && !EL.old; if (/^(eleves|groupes)$/.test(view())) rpRender(); }

/* ---------- Élèves déjà suivis avec ce compte dans l'ancien format : on propose de les reprendre, sans toucher aux anciennes données ---------- */
async function elRaw(k) { // { k, v } : v commence par « j » (texte) ou « z » (compressé)
  const d = await AC.db.collection('users').doc(EL.key).collection('data').doc(k.replace(/[^\w-]/g, '_')).get(), v = d.exists && d.data().v; if (!v) return null;
  if (v[0] === 'j') return JSON.parse(v.slice(1));
  const u = Uint8Array.from(atob(v.slice(1).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  return JSON.parse(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text());
}
async function elOldFind() {
  if (EL.asked) return; EL.asked = true; const key = EL.key;
  try { const l = await elRaw('st_students'); if (EL.key !== key || EL.mine.old || !Array.isArray(l)) return; const x = l.filter(s => s && s.id && s.name); if (x.length) { EL.old = x; elShow(); } } catch (e) {}
}
const elLog = l => [...new Set((Array.isArray(l) ? l : []).map(x => +x.d).filter(Boolean).map(d => iso(new Date(d))))].slice(-300);
function elFrom(s, learn, exo) {
  const by = (l, f) => Object.fromEntries((Array.isArray(l) ? l : []).map(x => [rpNewId(), f(x)]));
  return { name: String(s.name).slice(0, 40), since: s.since ? iso(new Date(s.since)) : '', info: String(s.info || '').slice(0, 300), created: Date.now(),
    lessons: by(s.lessons, l => ({ d: l.d, seen: l.seen || '', hw: l.hw || '' })), goals: by(s.goals, g => ({ t: g.t || '', due: g.due || '', done: !!g.done })),
    songs: by(Object.entries(learn || {}), ([k, r]) => { const m = r.meta || {}, [t, a] = k.split('|'), q = { t: m.t || t, a: m.a || a || '' }, seen = {};
      return { ...q, art: (rpSame(q.t, q.a) || {}).art || '', st: r.st || 'todo', tempo: +r.tempo || 0, target: +r.target || +m.b || 0, parts: (m.s || []).map((n, i) => ({ n: (seen[n] = (seen[n] || 0) + 1) > 1 ? `${n} ${seen[n]}` : String(n), v: clamp(+(r.parts || {})[i] || 0, 0, 2) })), notes: r.notes || '', yt: btLink(r.yt || ''), bt: btLink(r.bt || ''), ug: btLink(r.ug || ''), log: elLog(r.log), at: r.at || r.last || Date.now() }; }),
    exos: Object.fromEntries(Object.entries(exo || {}).filter(([k]) => /^[\w-]+$/.test(k)).map(([k, r]) => [k, { s: r.s || {}, ...(r.key === undefined ? {} : { key: +r.key || 0 }), log: elLog(r.log) }])) };
}
async function elTake(btn) {
  if (!navigator.onLine) { elFail(); return; } btn.disabled = true;
  try {
    const b = AC.db.batch(), l = EL.old, own = {}; ((await elRaw('st_exo_custom')) || []).forEach(x => { if (/^[\w-]+$/.test(x.id)) own[x.id] = { name: x.name || '', desc: x.desc || '', levels: x.levels || [], at: Date.now() }; });
    for (const s of l) { const id = String(s.id).replace(/[^\w-]/g, '').replace(/^_+/, '') || rpNewId(); if (!EL.list.has(id)) b.set(elRef(id), elFrom(s, await elRaw('st_learn@' + s.id), await elRaw('st_exo@' + s.id))); }
    b.set(elRef('_moi'), { exos: own, old: 'repris' }, { merge: true }); await b.commit(); toast(l.length > 1 ? 'Tes élèves sont là, avec leurs morceaux' : 'Ton élève est là, avec ses morceaux'); go('eleves');
  } catch (e) { elFail(); btn.disabled = false; }
}
const elOldHTML = () => (EL.old ? `<div class="v2-card el-old"><h3>${plural(EL.old.length, 'élève retrouvé')} sur ton compte</h3><p>${EL.old.map(s => esc(s.name)).join(', ')} : leurs cours, objectifs, morceaux et exercices peuvent venir ici.</p><div class="v2-acts"><button class="v2-btn main" data-el="take">${EL.old.length > 1 ? 'Les ajouter' : 'L\'ajouter'}</button><button class="v2-btn" data-el="skip">Non merci</button></div></div>` : '');

/* ---------- Liste des élèves ---------- */
/* Sur la page « Mes groupes » */
function elHomeHTML() {
  if (!EL.ready) return ''; const l = elSorted();
  return `<section class="el-home"><h4>Élèves</h4>${l.length ? `<a class="v2-card v2-band" href="#eleves"><b>Mes élèves</b><span class="v2-l2">${plural(l.length, 'élève')} · visible par toi seul</span><span class="v2-faces">${l.slice(0, 7).map(s => faceHTML(s.name)).join('')}${l.length > 7 ? `<span class="v2-face">+${l.length - 7}</span>` : ''}</span></a>`
    : elOldHTML() || `<p class="dim">Tu donnes des cours ? Note ici les cours, les devoirs, les morceaux et les objectifs de chaque élève. Toi seul les vois.</p><div class="v2-acts"><button class="v2-btn" data-el="new">${ico('user-plus')}Ajouter un élève</button></div>`}</section>`;
}
const elSorted = () => [...EL.list.values()].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
const elHead = (back, href, t, act) => `<div class="v2-crumb"><a class="v2-link back" href="#${href}">${ico('chevron-left')}${back}</a></div><div class="v2-head"><h2>${t}</h2><div class="el-act">${act}</div></div>`;
const elLast = s => (s.lessons[0] ? `Dernier cours ${fmtDate(s.lessons[0].d)}` : 'Aucun cours noté');
ROUTES.eleves = { t: 'Élèves', r: (el, id) => {
  if (!EL.ready) { el.innerHTML = emptyHTML(EL.err ? 'Impossible de lire tes élèves. Vérifie ta connexion, puis recharge la page.' : 'Chargement de tes élèves…'); return; }
  const s = EL.list.get(id); if (s) { elPage(el, s); return; } const l = elSorted();
  el.innerHTML = `${elHead('Mes groupes', 'groupes', 'Mes élèves', `<button class="v2-btn main" data-el="new">${ico('plus')}Élève</button>`)}${elOldHTML()}
    ${l.length ? `<ul class="v2-rows">${l.map(x => { const hw = (x.lessons[0] || {}).hw, n = x.songs.length; return `<li class="v2-row"><a class="v2-main" href="#eleves/${x.id}">${faceHTML(x.name)}<span class="v2-txt"><span class="v2-l1"><b>${esc(x.name)}</b></span><span class="v2-l2">${elLast(x)}${n ? ` · ${plural(n, 'morceau')}` : ''}</span>${hw ? `<span class="v2-l2 el-hw1">À travailler : ${esc(hw.replace(/\s*\n\s*/g, ', '))}</span>` : ''}</span>${ico('chevron-right')}</a></li>`; }).join('')}</ul><p class="v2-foot">Toi seul vois cette page.</p>`
      : EL.old ? '' : emptyHTML('Ajoute ton premier élève : tu pourras noter ses cours, ses devoirs, ses morceaux, ses exercices et ses objectifs. Toi seul les vois.', `<button class="v2-btn main" data-el="new">Ajouter un élève</button>`)}`;
} };

/* ---------- Page d'un élève ---------- */
const elGo = (k, i, t, cls = '') => `<button class="v2-btn ${cls}" data-el="${k}">${ico(i)}${t}</button>`;
const elDue = g => (g.due ? `<span class="${!g.done && g.due < today() ? 'el-late' : ''}">${!g.done && g.due < today() ? 'En retard, prévu' : 'Pour'} le ${fmtDate(g.due)}</span>` : '');
const elAgo = l => (l.length ? (l[l.length - 1] === today() ? 'travaillé aujourd\'hui' : `travaillé ${fmtDate(l[l.length - 1])}`) : '');
/* Un morceau maîtrisé mais pas rejoué depuis 30 jours revient « À revoir » */
const elState = r => { const d = dayOf(r.log[r.log.length - 1] || iso(new Date(+r.at || Date.now()))); return r.st === 'review' || (r.st === 'done' && Date.now() - d > 30 * 864e5) ? 'review' : EL_ST.some(x => x[0] === r.st) ? r.st : 'todo'; };
const elStateHTML = k => `<span class="v2-st el-${k}">${k === 'review' ? 'À revoir' : EL_ST.find(x => x[0] === k)[1]}</span>`;
const elStarted = s => Object.values(s.exos).filter(r => Object.values(r.s).some(v => v > 0));
function elPage(el, s) {
  EL.id = s.id; const hw = EL.tab !== 'cours' && s.lessons[0] && s.lessons[0].hw ? s.lessons[0] : null, open = s.goals.filter(g => !g.done);
  const tabs = [['cours', 'Cours', s.lessons.length], ['morceaux', 'Morceaux', s.songs.length], ['exos', 'Exercices', elStarted(s).length], ['buts', 'Objectifs', open.length]];
  const add = { cours: elGo('lesson:', 'plus', 'Cours', 'main'), morceaux: elGo('add', 'plus', 'Morceau', 'main'), exos: elGo('own:', 'plus', 'Exercice', 'main'), buts: elGo('goal:', 'plus', 'Objectif', 'main') }[EL.tab];
  el.innerHTML = `${elHead('Mes élèves', 'eleves', esc(s.name), `<button class="v2-btn sq" data-el="edit" aria-label="Modifier la fiche de ${esc(s.name)}">${ico('pencil')}</button>${add}`)}
    <p class="v2-l2 lead el-lead">${[s.since ? `Élève depuis ${dayOf(s.since).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}` : '', elLast(s)].filter(Boolean).join(' · ')}</p>${s.info ? `<p class="el-info pre">${esc(s.info)}</p>` : ''}
    ${hw ? `<div class="v2-card el-hw"><h3>À travailler depuis le ${fmtDate(hw.d)}</h3><p class="pre">${esc(hw.hw)}</p></div>` : ''}
    <div class="v2-tabs el-tabs" role="tablist" aria-label="Suivi de ${esc(s.name)}">${tabs.map(([k, l, n]) => `<button role="tab" data-el="tab:${k}" aria-selected="${EL.tab === k}">${l} <span>${n}</span></button>`).join('')}</div>
    ${{ cours: elLessonsHTML, morceaux: elSongsHTML, exos: elExosHTML, buts: elGoalsHTML }[EL.tab](s)}`;
}
const elLessonsHTML = s => (s.lessons.length ? `<ul class="el-lessons">${s.lessons.map((l, i) => `<li class="v2-card"><div class="el-top"><h3 class="cap">${fmtDate(l.d, true)}</h3><button class="v2-btn sq ghost" data-el="lesson:${l.id}" aria-label="Modifier le cours du ${fmtDate(l.d)}">${ico('pencil')}</button></div>${l.seen ? `<h5>Vu en cours</h5><p class="pre">${esc(l.seen)}</p>` : ''}${l.hw ? (i ? `<h5>Devoirs</h5><p class="pre">${esc(l.hw)}</p>` : `<div class="el-hw"><h5>À travailler</h5><p class="pre">${esc(l.hw)}</p></div>`) : ''}</li>`).join('')}</ul>`
  : emptyHTML(`Note le premier cours de ${esc(s.name)} : ce que vous avez vu, et ce qu'il y a à travailler pour la fois d'après.`));
function elSongsHTML(s) {
  const o = ['wip', 'hard', 'review', 'todo', 'done'], l = [...s.songs].sort((a, b) => o.indexOf(elState(a)) - o.indexOf(elState(b)) || String(a.t).localeCompare(b.t, 'fr'));
  return l.length ? `<ul class="v2-rows">${l.map(r => `<li class="v2-row"><button class="v2-main" data-el="song:${r.id}">${artHTML(r)}<span class="v2-txt"><span class="v2-l1"><b>${esc(r.t)}</b> <span>${esc(r.a)}</span></span><span class="v2-l2">${elStateHTML(elState(r))}${r.target || r.tempo ? `<span class="mono">${r.tempo && r.target ? `${r.tempo}/${r.target}` : r.tempo || r.target} BPM</span>` : ''}${elAgo(r.log) ? `<span>${elAgo(r.log)}</span>` : ''}</span></span></button></li>`).join('')}</ul>`
    : emptyHTML(`Ajoute les morceaux que ${esc(s.name)} travaille, du répertoire de ton groupe ou d'ailleurs.`);
}
const elGoalsHTML = s => (s.goals.length ? `<ul class="v2-rows">${s.goals.map(g => `<li class="v2-row ${g.done ? 'off' : ''}"><input type="checkbox" class="v2-check" data-el-goal="${g.id}" ${g.done ? 'checked' : ''} aria-label="Objectif atteint : ${esc(g.t)}"><button class="v2-main" data-el="goal:${g.id}"><span class="v2-txt"><span class="v2-l1"><b>${esc(g.t)}</b></span>${g.due ? `<span class="v2-l2">${elDue(g)}</span>` : ''}</span></button></li>`).join('')}</ul>`
  : emptyHTML(`Fixe un objectif à ${esc(s.name)}, avec une date si tu veux.`));

/* ---------- Exercices ---------- */
const elExoAll = () => [...EXO.list, ...elMap(EL.mine.exos).sort((a, b) => (a.at || 0) - (b.at || 0)).map(x => ({ id: x.id, cat: 'custom', name: String(x.name || ''), desc: String(x.desc || ''), levels: Array.isArray(x.levels) && x.levels.length ? x.levels.map(String) : ['Exercice'] }))];
const elExoRec = (s, id) => s.exos[id] || { s: {}, log: [] };
const elBpm = (x, i) => (x.bpm ? x.bpm[i] || 0 : +(/(\d{2,3})\s*bpm/i.exec(x.levels[i]) || [])[1] || 0);
function elExosHTML(s) {
  const on = new Set(elStarted(s).map(r => r.id)), all = elExoAll(), cats = [['on', 'Suivis', all.filter(x => on.has(x.id)).length], ...EXO.cats.filter(([k]) => k !== 'custom' || all.some(x => x.cat === k))];
  if (!cats.some(c => c[0] === UI.exo)) UI.exo = cats[0][2] ? 'on' : 'scales'; const l = all.filter(x => (UI.exo === 'on' ? on.has(x.id) : x.cat === UI.exo));
  return `${pillsHTML('exo', UI.exo, cats)}${l.length ? `<ul class="v2-rows">${l.map(x => { const r = elExoRec(s, x.id), n = x.levels.filter((_, i) => r.s[i] === 2).length;
    return `<li class="v2-row"><button class="v2-main" data-el="exo:${x.id}"><span class="v2-txt"><span class="v2-l1"><b>${esc(x.name)}</b></span><span class="v2-l2"><span class="el-dots" role="img" aria-label="${n} niveau${n > 1 ? 'x' : ''} sur ${x.levels.length}">${x.levels.map((_, i) => `<i class="s${r.s[i] || 0}"></i>`).join('')}</span><span>${n}/${x.levels.length} ${n > 1 ? 'validés' : 'validé'}</span>${elAgo(r.log) ? `<span>${elAgo(r.log)}</span>` : ''}</span></span>${ico('chevron-right')}</button></li>`; }).join('')}</ul>`
    : emptyHTML('Aucun exercice suivi pour l\'instant. Choisis-en un dans les autres rubriques et marque un niveau « En cours ».')}`;
}
function openExo(id) {
  const s = elCur(), x = elExoAll().find(y => y.id === id); if (!s || !x) return; const r = elExoRec(s, id), next = x.levels.findIndex((_, i) => r.s[i] !== 2);
  EL.exo = id; EL.song = ''; EL.lv = Math.max(0, next);
  v2Open(`<h3>${esc(x.name)}</h3>${x.desc ? `<p class="dim pre">${esc(x.desc)}</p>` : ''}<div id="elLive"></div>${x.cat === 'custom' ? `<button class="v2-link" data-el="own:${id}">${ico('pencil')}Modifier cet exercice</button>` : ''}`, x.name, elExoLive);
}
function elExoLive() {
  const s = elCur(), x = elExoAll().find(y => y.id === EL.exo), el = $('#elLive'); if (!el) return; if (!s || !x) { v2Close(); return; }
  const r = elExoRec(s, x.id), i = EL.lv = Math.min(EL.lv, x.levels.length - 1), key = r.key ?? x.key, bpm = elBpm(x, i), left = ($('.v2-pills', el) || {}).scrollLeft || 0;
  el.innerHTML = `<div class="v2-pills el-lv" role="group" aria-label="Niveau">${x.levels.map((l, k) => `<button data-el="lv:${k}" aria-pressed="${k === i}"><i class="s${r.s[k] || 0}"></i>${esc(l)}</button>`).join('')}</div>
    ${x.key === undefined ? '' : `<label class="v2-f el-key">Tonique<select class="inp" data-el-key>${EXO.NOTES.map((n, k) => `<option value="${k}" ${k === key ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`}
    ${EXO.body(x, i, key)}<div class="v2-acts">${EXO.notes(x, i, key) ? elGo('play', 'volume-2', 'Écouter') : ''}${bpm ? elClick(bpm) : ''}</div>
    <h4>${esc(s.name)} : ${esc(x.levels[i])}</h4><div class="v2-seg three" role="group" aria-label="Avancement">${EL_LV.map((l, k) => `<button data-el="mark:${k}" aria-pressed="${(r.s[i] || 0) === k}">${l}</button>`).join('')}</div>${elLogHTML(r.log)}`;
  $('.v2-pills', el).scrollLeft = left; clickLabel();
}
const elClick = bpm => `<button class="v2-btn" data-el="click:${bpm}" data-clic="Métronome ${bpm}" aria-pressed="false">Métronome ${bpm}</button>`;
const elLogHTML = l => { const now = l.includes(today()), n = l.length; return `<div class="el-log"><span>${n ? `Travaillé ${n} jour${n > 1 ? 's' : ''}, ${l[n - 1] === today() ? 'dont aujourd\'hui' : `la dernière fois ${fmtDate(l[n - 1])}`}` : 'Pas encore travaillé'}</span><button class="v2-btn" data-el="day" aria-pressed="${now}">${now ? ico('check') : ''}Travaillé aujourd'hui</button></div>`; };
/* Chaque progrès noté compte comme un jour de travail */
const elExoSet = d => elSet(EL.id, Object.fromEntries(Object.entries(d).map(([k, v]) => [`exos.${EL.exo}.${k}`, v])));
const elSongSet = (d, work) => elSet(EL.id, Object.fromEntries(Object.entries({ ...d, ...(work ? { log: FVal().arrayUnion(today()) } : {}) }).map(([k, v]) => [`songs.${EL.song}.${k}`, v])));

/* ---------- Morceau d'un élève ---------- */
const elSong = () => (elCur() || { songs: [] }).songs.find(r => r.id === EL.song);
function openElSong(id) {
  EL.song = id; EL.exo = ''; const r = elSong(); if (!r) return;
  v2Open(`<div id="elLive"></div>
    <details ${r.log.length || r.notes || r.parts.length ? '' : 'open'}><summary>Informations</summary><form data-form="elsong" data-id="${id}" class="v2-grid" autocomplete="off">
      ${field('Titre', `<input name="t" class="inp" required maxlength="120" value="${esc(r.t)}">`)}${field('Artiste', `<input name="a" class="inp" maxlength="120" value="${esc(r.a)}">`)}
      ${field('Tempo du morceau', `<input name="target" class="inp" type="number" min="20" max="300" placeholder="BPM" value="${r.target || ''}">`)}${field('Parties à suivre', `<input name="parts" class="inp" maxlength="400" placeholder="Intro, couplet, solo" value="${esc(r.parts.map(p => p.n).join(', '))}">`)}
      ${field('Notes', `<textarea name="notes" class="inp" rows="3" maxlength="2000" placeholder="Capo en case 2, attention au changement après le solo…">${esc(r.notes)}</textarea>`, 'full')}
      ${[['yt', 'Lien de la vidéo'], ['ug', 'Lien de la tablature'], ['bt', 'Lien de la backing track']].map(([k, l]) => field(l, `<input name="${k}" class="inp" inputmode="url" maxlength="500" placeholder="https://…" value="${esc(r[k])}">`, 'full')).join('')}
      <p class="v2-err hidden full" role="alert"></p><button class="v2-btn main full">Enregistrer</button></form></details><button class="v2-link danger" data-el="drop:songs:${id}">Retirer ce morceau</button>`, r.t, elSongLive);
}
function elSongLive() {
  const r = elSong(), el = $('#elLive'); if (!el) return; if (!r) { v2Close(); return; } const st = elState(r), bpm = r.tempo || r.target;
  const q = encodeURIComponent(`${r.a} ${r.t}`), link = (u, i, l) => `<a class="v2-btn" href="${esc(u)}" target="_blank" rel="noopener">${ico(i)}${l}</a>`, [yt, ug, bt] = [r.yt, r.ug, r.bt].map(u => btLink(u || ''));
  el.innerHTML = `<div class="v2-song">${artHTML(r, true)}<div><h3>${esc(r.t)}</h3><p>${esc(r.a)}</p></div></div><div class="v2-seg" role="group" aria-label="Avancement">${EL_ST.map(([k, l]) => `<button data-el="st:${k}" aria-pressed="${st === k}">${l}</button>`).join('')}</div>${st === 'review' ? `<p class="v2-warn">${ico('rotate-ccw')}<span>À revoir : maîtrisé, mais pas rejoué depuis longtemps.</span></p>` : ''}
    ${r.parts.length ? `<ul class="el-parts">${r.parts.map((p, i) => `<li><button data-el="part:${i}" class="s${+p.v || 0}"><b>${esc(p.n)}</b><small>${EL_PART[+p.v || 0]}</small></button></li>`).join('')}</ul>` : ''}
    <div class="el-tempo"><span>Tempo atteint</span><button class="v2-btn sq" data-el="bpm:-5" aria-label="5 BPM de moins" ${r.tempo ? '' : 'disabled'}>−5</button><b class="mono">${r.tempo || '–'}</b><button class="v2-btn sq" data-el="bpm:5" aria-label="5 BPM de plus">+5</button>${r.target ? `<span>sur ${r.target} BPM</span>` : ''}</div>${elLogHTML(r.log)}
    <div class="v2-acts">${bpm ? elClick(bpm) : ''}${link(yt || `https://www.youtube.com/results?search_query=${q}`, 'play', 'YouTube')}${link(ug || `https://www.ultimate-guitar.com/search.php?search_type=title&value=${q}`, 'guitar', 'Tablature')}${bt ? link(bt, 'audio-lines', 'Backing track') : ''}</div>`;
  clickLabel();
}
FORMS.elsong = (f, id) => {
  const r = elSong(), was = Object.fromEntries((r || { parts: [] }).parts.map(p => [p.n, +p.v || 0])), links = {}; if (!r) return;
  for (const k of ['yt', 'ug', 'bt']) { const v = val(f, k); links[k] = v ? btLink(v) : ''; if (v && !links[k]) { formErr(f, 'Colle une adresse complète, qui commence par https://'); f.elements[k].focus(); return; } }
  elSongSet({ t: val(f, 't'), a: val(f, 'a'), target: +val(f, 'target') || 0, notes: val(f, 'notes'), parts: [...new Set(val(f, 'parts').split(',').map(x => x.trim().slice(0, 40)).filter(Boolean))].slice(0, 20).map(n => ({ n, v: was[n] || 0 })), ...links }); f.closest('details').open = false; $('.v2-err', f).classList.add('hidden'); $('#v2Dlg').scrollTop = 0; toast('Morceau enregistré');
};
/* Ajout : répertoire du groupe affiché d'abord, puis recherche en ligne */
function openElAdd() {
  EL.hits = []; v2Open(`<h3>Ajouter un morceau</h3><form data-form="elnew" id="elNew" autocomplete="off">${field('Titre', '<input name="t" class="inp" required maxlength="120" placeholder="Zombie">')}${field('Artiste', '<input name="a" class="inp" maxlength="120" placeholder="The Cranberries">')}<ul id="elHits" class="v2-hits" aria-live="polite"></ul><button class="v2-btn main wide">Ajouter</button></form>`, 'Ajouter un morceau'); $('#elNew').elements.t.focus();
}
function elFind() {
  const f = $('#elNew'), q = `${val(f, 't')} ${val(f, 'a')}`.trim(), w = rpNorm(q).split(' ').filter(Boolean), n = ++EL.find; clearTimeout(EL.timer);
  const own = w.length && RP.ready ? all('songs').filter(s => { const x = rpNorm(`${s.title} ${s.artist}`); return w.every(y => x.includes(y)); }).slice(0, 4).map(s => ({ ...s, own: true })) : [];
  const show = l => { EL.hits = l; $('#elHits').innerHTML = l.map((h, i) => `<li><button type="button" data-el="hit:${i}">${artHTML(h)}<span class="v2-txt"><b>${esc(h.title)}</b><span>${esc(h.artist)}${h.own ? ` · ${esc(bandCur().name)}` : ''}</span></span></button></li>`).join(''); icons(); }; show(own);
  if (q.length > 2) EL.timer = setTimeout(async () => { let l = []; try { l = await itunes(q); } catch (e) {} if (n === EL.find && $('#elHits')) show([...own, ...l.filter(h => !own.some(s => rpNorm(s.title) === rpNorm(h.title) && rpNorm(s.artist) === rpNorm(h.artist)))].slice(0, 7)); }, 450);
}
function elAdd(h) {
  const s = elCur(), old = s && s.songs.find(r => rpNorm(r.t) === rpNorm(h.title) && rpNorm(r.a) === rpNorm(h.artist)); if (!s) return; if (old) { openElSong(old.id); toast('Ce morceau est déjà dans la liste'); return; }
  const id = rpNewId(); elSet(s.id, { [`songs.${id}`]: { t: h.title, a: h.artist || '', art: h.art || '', st: 'todo', tempo: 0, target: +h.bpm || 0, parts: [], notes: '', yt: '', bt: (h.bt || {}).url || '', ug: '', log: [], at: Date.now() } }); EL.tab = 'morceaux'; v2Close(); render(); toast(`« ${h.title} » ajouté`);
}
FORMS.elnew = f => elAdd({ title: val(f, 't'), artist: val(f, 'a') });

/* ---------- Formulaires : élève, cours, objectif, exercice à soi ---------- */
const elDrop = (k, t) => `<button class="v2-link danger" data-el="drop:${k}">${t}</button>`;
function openElStudent(s) {
  v2Open(`<h3>${s ? 'Modifier la fiche' : 'Nouvel élève'}</h3><form data-form="eleve" data-id="${s ? s.id : ''}" autocomplete="off">${field('Prénom ou nom', `<input name="name" class="inp" required maxlength="40" value="${esc(s ? s.name : '')}">`)}${field('Élève depuis', `<input name="since" type="date" class="inp" value="${s ? s.since : today()}">`)}
    ${field('À savoir', `<textarea name="info" class="inp" rows="2" maxlength="300" placeholder="Guitare, le mercredi à 18 h">${esc(s ? s.info : '')}</textarea>`)}<button class="v2-btn main wide">${s ? 'Enregistrer' : 'Ajouter'}</button></form>${s ? elDrop('eleve', 'Supprimer cet élève et tout son suivi') : ''}`, s ? s.name : 'Nouvel élève');
}
FORMS.eleve = (f, id) => {
  const d = { name: val(f, 'name'), since: val(f, 'since'), info: val(f, 'info') }; if (!d.name) return; v2Close(); if (id) { elSet(id, d); toast('Fiche enregistrée'); return; }
  const r = elRef(rpNewId()); r.set({ ...d, created: Date.now(), lessons: {}, goals: {}, songs: {}, exos: {} }).catch(elFail); EL.tab = 'cours'; go('eleves/' + r.id);
};
function openLesson(id) {
  const s = elCur(), l = s.lessons.find(x => x.id === id) || { d: today() };
  v2Open(`<h3>${id ? 'Modifier le cours' : `Cours de ${esc(s.name)}`}</h3><form data-form="cours" data-id="${id}" autocomplete="off">${field('Date', `<input name="d" type="date" class="inp" required value="${l.d}">`)}${field('Vu en cours', `<textarea name="seen" class="inp" rows="4" maxlength="4000">${esc(l.seen)}</textarea>`)}${field('Devoirs pour la prochaine fois', `<textarea name="hw" class="inp" rows="4" maxlength="4000">${esc(l.hw)}</textarea>`)}
    <p class="v2-err hidden" role="alert"></p><button class="v2-btn main wide">Enregistrer</button></form>${id ? elDrop('lessons:' + id, 'Supprimer ce cours') : ''}`, 'Cours');
}
FORMS.cours = (f, id) => { const d = { d: val(f, 'd'), seen: val(f, 'seen'), hw: val(f, 'hw') }; if (!d.seen && !d.hw) { formErr(f, 'Écris ce que vous avez vu, ou les devoirs.'); return; } elSet(EL.id, { [`lessons.${id || rpNewId()}`]: { ...d, at: (elCur().lessons.find(l => l.id === id) || {}).at || Date.now() } }); v2Close(); toast('Cours enregistré'); };
function openGoal(id) {
  const g = elCur().goals.find(x => x.id === id) || {};
  v2Open(`<h3>${id ? 'Modifier l\'objectif' : 'Nouvel objectif'}</h3><form data-form="but" data-id="${id}" autocomplete="off">${field('Objectif', `<input name="t" class="inp" required maxlength="160" value="${esc(g.t)}" placeholder="Jouer Zombie en entier">`)}${field('Pour le (facultatif)', `<input name="due" type="date" class="inp" value="${g.due || ''}">`)}<button class="v2-btn main wide">Enregistrer</button></form>${id ? elDrop('goals:' + id, 'Supprimer cet objectif') : ''}`, 'Objectif');
}
FORMS.but = (f, id) => { const g = elCur().goals.find(x => x.id === id) || {}; elSet(EL.id, { [`goals.${id || rpNewId()}`]: { t: val(f, 't'), due: val(f, 'due'), done: !!g.done } }); v2Close(); };
function openOwnExo(id) {
  const x = elExoAll().find(y => y.id === id && y.cat === 'custom') || { name: '', desc: '', levels: [] }; clickStop(); EXO.stop();
  v2Open(`<h3>${id ? 'Modifier l\'exercice' : 'Nouvel exercice'}</h3>${id ? '' : '<p class="dim v2-hint">Il servira pour tous tes élèves.</p>'}<form data-form="exo" data-id="${id}" autocomplete="off">${field('Nom', `<input name="name" class="inp" required maxlength="80" value="${esc(x.name)}">`)}${field('Consigne', `<textarea name="desc" class="inp" rows="3" maxlength="1000">${esc(x.desc)}</textarea>`)}
    ${field('Niveaux, un par ligne', `<textarea name="levels" class="inp" rows="4" placeholder="60 BPM&#10;80 BPM&#10;100 BPM">${esc(x.levels.join('\n'))}</textarea>`)}<button class="v2-btn main wide">Enregistrer</button></form>${id ? elDrop('exo:' + id, 'Supprimer cet exercice') : ''}`, 'Exercice');
}
FORMS.exo = (f, id) => {
  const was = (EL.mine.exos || {})[id], l = val(f, 'levels').split('\n').map(x => x.trim().slice(0, 60)).filter(Boolean).slice(0, 12); id = id || rpNewId();
  elRef('_moi').set({ exos: { [id]: { name: val(f, 'name'), desc: val(f, 'desc'), levels: l.length ? l : ['Exercice'], at: (was || {}).at || Date.now() } } }, { merge: true }).catch(elFail); UI.exo = 'custom'; v2Close(); render(); toast('Exercice enregistré');
};

function elAct(k, a, b, btn) {
  const s = elCur(), r = EL.song && elSong();
  if (k === 'take') elTake(btn);
  else if (k === 'skip') { EL.old = null; elRef('_moi').set({ old: 'non' }, { merge: true }).catch(elFail); elShow(); }
  else if (k === 'new') openElStudent();
  else if (!s) return;
  else if (k === 'edit') openElStudent(s);
  else if (k === 'tab') { EL.tab = a; render(); }
  else if (k === 'lesson') openLesson(a); else if (k === 'goal') openGoal(a); else if (k === 'own') openOwnExo(a);
  else if (k === 'add') openElAdd(); else if (k === 'hit') elAdd(EL.hits[+a]);
  else if (k === 'song') openElSong(a); else if (k === 'exo') openExo(a);
  else if (k === 'st') elSongSet({ st: a }, a !== 'todo');
  else if (k === 'part') { const p = r.parts.map((x, i) => (i === +a ? { ...x, v: ((+x.v || 0) + 1) % 3 } : x)); elSongSet({ parts: p, ...(r.st === 'todo' && +p[a].v ? { st: 'wip' } : {}) }, !!p[a].v); }
  else if (k === 'bpm') { const n = clamp(r.tempo ? r.tempo + +a : Math.round((r.target || 100) * .06) * 10, 20, 300); if (CK.timer) clickStart(n); elSongSet({ tempo: n, ...(r.st === 'todo' ? { st: 'wip' } : {}) }, true); }
  else if (k === 'click') { CK.timer ? clickStop() : clickStart(+a); }
  else if (k === 'play') { const x = elExoAll().find(y => y.id === EL.exo); EXO.play(x, EL.lv, elExoRec(s, x.id).key ?? x.key); }
  else if (k === 'lv') { clickStop(); EXO.stop(); EL.lv = +a; elExoLive(); icons(); const p = $('#elLive [data-el^="lv:"][aria-pressed=true]'); p.focus({ preventScroll: true }); p.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  else if (k === 'mark') elExoSet({ [`s.${EL.lv}`]: +a, ...(+a ? { log: FVal().arrayUnion(today()) } : {}) });
  else if (k === 'day') { const has = (r ? r.log : elExoRec(s, EL.exo).log).includes(today()), d = { log: has ? FVal().arrayRemove(today()) : FVal().arrayUnion(today()) }; r ? elSongSet(d) : elExoSet(d); }
  else if (k === 'drop') armConfirm(btn, 'Confirmer la suppression ?', () => {
    v2Close(); if (a === 'eleve') { elRef(s.id).delete().catch(elFail); go('eleves'); toast(`${s.name} : suivi supprimé`); return; }
    if (a === 'exo') elRef('_moi').update({ [`exos.${b}`]: FVal().delete() }).catch(elFail); else elSet(s.id, { [`${a}.${b}`]: FVal().delete() });
  });
}
function bindEleves() {
  document.addEventListener('click', e => { const b = e.target.closest('[data-el]'); if (b && !b.disabled) elAct(...[...b.dataset.el.split(':'), '', ''].slice(0, 3), b); });
  document.addEventListener('input', e => { if (e.target.closest('#elNew')) elFind(); });
  document.addEventListener('change', e => {
    const d = e.target.dataset; if (d.elGoal) { e.target.blur(); elSet(EL.id, { [`goals.${d.elGoal}.done`]: e.target.checked }); if (e.target.checked) toast('Objectif atteint, bravo !'); }
    else if (d.elKey !== undefined) { EXO.stop(); elExoSet({ key: +e.target.value }); }
  });
}
