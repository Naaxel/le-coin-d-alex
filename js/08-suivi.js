/* =====================================================================
   SUIVI D'APPRENTISSAGE DES MORCEAUX
   st_learn = { [songId]: { st, tempo, target, parts:{i:0-3}, notes, log:[{d,m}], last } }
   ===================================================================== */
const LG_ST = [['todo', 'À apprendre', 'text-sky-300 border-sky-400/30 bg-sky-500/10'], ['wip', 'En cours', 'text-amber-300 border-amber-400/30 bg-amber-500/10'], ['hard', 'Difficultés', 'text-orange-300 border-orange-400/30 bg-orange-500/10'], ['done', 'Maîtrisé', 'text-emerald-300 border-emerald-400/30 bg-emerald-500/10'], ['review', 'À revoir', 'text-rose-300 border-rose-400/30 bg-rose-500/10']];
const LG_LV = ['Pas commencé', 'Déchiffré', 'Maîtrisé'];
const lgLv = v => Math.min(2, v || 0);
const LG = { filter: store.get('st_learn_f', 'all'), open: null, tab: store.get('st_learn_tab', 'songs') };
function lgPanes() {
  const det = !!LG.open;
  $('#lgTabs').classList.toggle('hidden', det);
  $('#lgPaneSongs').classList.toggle('hidden', det || LG.tab !== 'songs');
  $('#lgPaneActivity').classList.toggle('hidden', det || LG.tab !== 'activity');
  $('#lgPaneExo').classList.toggle('hidden', det || LG.tab !== 'exo');
  $('#lgPaneLessons').classList.toggle('hidden', det || LG.tab !== 'lessons');
  $('#lgPaneGoals').classList.toggle('hidden', det || LG.tab !== 'goals');
  $('#stuBar').classList.toggle('hidden', det);
  $$('.lg-tab').forEach(b => b.setAttribute('aria-selected', String(b.dataset.lgtab === LG.tab)));
}
const ytId = u => { const m = /(?:youtu\.be\/|[?&]v=|\/(?:embed|shorts|live)\/)([\w-]{11})/.exec(u || ''); return m ? m[1] : null; };
const ytStart = u => { const m = /[?&#]t=(?:(\d+)h)?(?:(\d+)m)?(\d+)?s?/.exec(u || ''); return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0; };
const safeUrl = u => /^https:\/\//i.test(u || '') ? u : '';
function lgAll() { try { return JSON.parse(store.get(stuKey('st_learn'), '{}')) || {}; } catch (e) { return {}; } }
function lgSave(d) { store.set(stuKey('st_learn'), JSON.stringify(d)); }
function lgGet(id, song) { const d = lgAll(); return Object.assign({ st: 'todo', tempo: 0, target: song ? song.bpm : 0, parts: {}, notes: '', log: [], last: 0 }, d[id] || {}); }
// Fiche du morceau suivi : celle de la bibliothèque si elle existe, sinon le résumé gardé dans le suivi
function lgSong(id) { const s = libGet(id); if (s) return s; const r = lgAll()[id]; return r && r.meta ? { title: r.meta.t, artist: r.meta.a, bpm: r.meta.b || 0, sections: (r.meta.s || []).map(n => ({ name: n })), noSheet: true } : null; }
function lgMeta(s) { return { t: s.title, a: s.artist || '', b: s.bpm || 0, s: (s.sections || []).map(x => x.name) }; }
function lgTrack(s, id) { id = id || songId(s); const d = lgAll(); if (!d[id]) d[id] = { st: 'todo', target: s.bpm || 0, parts: {}, log: [], at: Date.now() }; d[id].meta = lgMeta(s); lgSave(d); LG.open = id; $('#lgSearch').value = ''; $('#lgResults').innerHTML = ''; renderProgress(); window.scrollTo(0, 0); toast(`« ${s.title} » ajouté à ton suivi`); }
function lgSearchRender() {
  const q = $('#lgSearch').value.trim(), box = $('#lgResults'); if (!q) { box.innerHTML = ''; return; }
  const n = x => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const words = n(q).split(/\s+/), tracked = lgAll();
  const hits = libAll().filter(e => words.every(w => n(e.song.title + ' ' + e.song.artist).includes(w))).slice(0, 5);
  const row = (inner, attrs) => `<button ${attrs} class="w-full text-left rounded-xl border border-white/10 bg-black/30 hover:border-red-500/40 px-3 py-2 text-sm flex items-center gap-2">${inner}</button>`;
  box.innerHTML = hits.map(e => row(`<span class="min-w-0 flex-1 truncate"><b>${esc(e.song.title)}</b> <span class="text-white/45">· ${esc(e.song.artist)}</span></span><span class="text-xs font-semibold ${tracked[e.id] ? 'text-white/40' : 'text-red-300'}">${tracked[e.id] ? 'Déjà suivi' : '+ Suivre'}</span>`, `data-lgadd="${esc(e.id)}"`)).join('')
    + row(`<i data-lucide="sparkles" class="w-4 h-4 text-red-300 shrink-0"></i><span class="flex-1">Chercher « ${esc(q)} » avec l'IA <span class="text-white/45">(accords et parties)</span></span>`, 'data-lgai')
    + row(`<i data-lucide="plus" class="w-4 h-4 text-white/50 shrink-0"></i><span class="flex-1">Ajouter « ${esc(q)} » sans fiche <span class="text-white/45">(juste le suivi)</span></span>`, 'data-lgplain');
  icons();
}
async function lgSearchAI(q) {
  const ai = claudeAI || (window.claude ? await claudeReady : null);
  if (!ai && !aiKey()) { openSettings("Pour chercher un morceau avec l'IA, choisis une IA et colle sa clé (gratuite chez Gemini, Mistral, Groq ou OpenRouter)."); return; }
  const b = $('[data-lgai]'); if (b) { b.disabled = true; b.innerHTML = '<i data-lucide="loader-circle" class="w-4 h-4 animate-spin"></i><span>Recherche en cours…</span>'; icons(); }
  try {
    const d = normalizeSong(ai ? await fetchSongClaude(q, ai) : await fetchSong(q));
    if (!d.sections.length) throw new Error("L'IA n'a pas trouvé de grille pour ce morceau.");
    libSave(d); lgTrack(d);
  } catch (e) { toast(e.message || String(e)); lgSearchRender(); }
}
// act : l'action compte comme du travail sur le morceau (une séance par jour, notée automatiquement)
function lgPut(id, rec, act = true) {
  if (act) { const now = Date.now(); rec.log = rec.log || []; if (!rec.log.some(l => dayKey(l.d) === dayKey(now))) rec.log = [...rec.log, { d: now }].slice(-300); rec.last = now; }
  const d = lgAll(); d[id] = rec; lgSave(d);
}
const dayKey = t => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
function lgProgress(rec) { return { todo: 0, hard: 30, wip: 50, review: 75, done: 100 }[rec.st] ?? 0; }
function lgStatus(rec) { return rec.st === 'done' && rec.last && Date.now() - rec.last > 30 * 864e5 ? 'review' : rec.st; }
const ago = t => { if (!t) return 'jamais travaillé'; const d = Math.floor((Date.now() - t) / 864e5); return d === 0 ? 'travaillé aujourd\'hui' : d === 1 ? 'hier' : `il y a ${d} j`; };
function lgDays() { const days = {}; Object.values(lgAll()).forEach(r => (r.log || []).forEach(l => { const k = dayKey(l.d); days[k] = (days[k] || 0) + 1; })); return exoDays(days); }
function renderProgress() {
  const data = lgAll(), days = lgDays(), lib = Object.keys(data).map(id => ({ id, song: lgSong(id) })).filter(e => e.song);
  // Statistiques
  let weekDays = 0; for (let i = 0; i < 7; i++) if (days[dayKey(Date.now() - i * 864e5)]) weekDays++;
  let streak = 0; for (let i = 0; ; i++) { const k = dayKey(Date.now() - i * 864e5); if (days[k]) streak++; else if (i > 0) break; if (i > 400) break; }
  const st = lib.map(e => lgStatus(lgGet(e.id, e.song)));
  const card = (v, l) => `<div class="card p-3 text-center"><div class="text-2xl font-extrabold">${v}</div><div class="text-[11px] text-white/45">${l}</div></div>`;
  $('#lgStats').innerHTML = card(`${weekDays}/7`, 'jours joués cette semaine') + card(`${streak} j`, 'série en cours') + card(st.filter(s => s === 'wip').length, 'en cours') + card(st.filter(s => s === 'done').length, 'maîtrisés');
  // Calendrier d'activité
  const start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - 56 - ((start.getDay() + 6) % 7));
  let cells = '';
  for (let w = 0; w < 9; w++) { cells += '<div class="flex flex-col gap-1">'; for (let d = 0; d < 7; d++) { const t = new Date(start.getFullYear(), start.getMonth(), start.getDate() + w * 7 + d).getTime(); if (t > Date.now()) { cells += '<span class="w-4 h-4"></span>'; continue; } const m = days[dayKey(t)] || 0; const a = m ? Math.min(1, 0.3 + m * 0.2) : 0; cells += `<span class="w-4 h-4 rounded-[4px]" title="${new Date(t).toLocaleDateString('fr-FR')} : ${m} morceau${m > 1 ? 'x' : ''}" style="background:${m ? `rgba(239,68,68,${a})` : 'rgba(255,255,255,.06)'}"></span>`; } cells += '</div>'; }
  $('#lgHeat').innerHTML = `<div class="flex gap-1">${cells}</div>`;
  // Liste
  const F = [['all', 'Tous'], ...LG_ST.map(s => [s[0], s[1]])];
  $('#lgFilters').innerHTML = F.map(([k, l]) => `<button data-lgf="${k}" class="chip-btn sm ${LG.filter === k ? 'on' : ''}">${l}</button>`).join('');
  const rows = lib.map(e => ({ e, r: lgGet(e.id, e.song) })).filter(x => LG.filter === 'all' || lgStatus(x.r) === LG.filter)
    .sort((a, b) => ({ hard: 0, wip: 1, review: 2, todo: 3, done: 4 })[lgStatus(a.r)] - ({ hard: 0, wip: 1, review: 2, todo: 3, done: 4 })[lgStatus(b.r)] || (b.r.last || 0) - (a.r.last || 0));
  $('#lgList').innerHTML = rows.length ? rows.map(({ e, r }) => {
    const s = LG_ST.find(x => x[0] === lgStatus(r)), p = lgProgress(r, e.song);
    return `<li><button data-lgo="${esc(e.id)}" class="card w-full text-left p-3 hover:border-red-500/40 transition">
      <div class="flex items-center gap-2"><div class="min-w-0 flex-1"><div class="font-bold truncate">${esc(e.song.title)}</div><div class="text-[11px] text-white/45 truncate">${esc(e.song.artist)} · ${ago(r.last)}${r.tempo ? ` · ${r.tempo}/${r.target || e.song.bpm} BPM` : ''}</div></div>
      <span class="text-[11px] font-semibold border rounded-full px-2 py-0.5 shrink-0 ${s[2]}">${s[1]}</span></div>
      <div class="h-1.5 rounded-full bg-white/10 mt-2 overflow-hidden"><div class="h-full bg-gradient-to-r from-red-600 to-rose-500" style="width:${p}%"></div></div></button></li>`;
  }).join('') : `<li class="text-sm text-white/45 text-center py-8">${lib.length ? 'Aucun morceau dans cette catégorie.' : 'Aucun morceau suivi pour l\'instant. Cherche un morceau ci-dessus pour commencer.'}</li>`;
  const recent = []; Object.entries(data).forEach(([id, r]) => (r.log || []).forEach(l => recent.push({ id, d: l.d })));
  const exoN = Object.fromEntries(exoAll().map(x => [x.id, x.name])); Object.entries(exoState()).forEach(([id, r]) => (r.log || []).forEach(l => recent.push({ exo: exoN[id] || 'Exercice', d: l.d })));
  recent.sort((a, b) => b.d - a.d);
  $('#lgRecent').innerHTML = recent.slice(0, 10).map(x => { const s = x.exo ? null : lgSong(x.id); return `<li class="flex justify-between gap-2"><span class="truncate">${x.exo ? '🎯 ' + esc(x.exo) : esc(s ? s.title : '?')}</span><span class="text-white/45 shrink-0">${new Date(x.d).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })}</span></li>`; }).join('') || '<li class="text-white/45">Aucune séance pour l\'instant.</li>';
  renderStuBar();
  if (LG.tab === 'exo') renderExo();
  if (LG.tab === 'lessons') renderLessons();
  if (LG.tab === 'goals') renderGoals();
  lgPanes();
  $('#lgSync').innerHTML = typeof syncLabel === 'function' ? syncLabel() : '';
  if (LG.open) renderLgDetail();
}
function renderLgDetail() {
  const box = $('#lgDetail'), song = lgSong(LG.open);
  if (!song) { LG.open = null; box.classList.add('hidden'); lgPanes(); return; }
  const r = lgGet(LG.open, song);
  if (r.pn && Object.values(r.pn).some(Boolean)) { const add = Object.entries(r.pn).filter(([, v]) => v).map(([i, v]) => `${(song.sections || [])[i] ? song.sections[i].name : 'Partie ' + (+i + 1)} : ${v}`).join('\n'); r.notes = [r.notes, add].filter(Boolean).join('\n'); delete r.pn; lgPut(LG.open, r, false); }
  box.classList.remove('hidden'); lgPanes();
  box.innerHTML = `<div class="card p-4 sm:p-5">
    <div class="flex items-center justify-between gap-2"><button data-lg="back" class="text-xs font-semibold text-white/55 hover:text-white">← Tous les morceaux</button>${song.noSheet ? '' : '<button data-lg="open" class="text-xs font-semibold text-red-300">Ouvrir la fiche →</button>'}</div>
    <h3 class="text-xl font-extrabold mt-2">${esc(song.title)}</h3><div class="text-sm text-white/50">${esc(song.artist)} · ${ago(r.last)}</div>
    <div class="grid grid-cols-3 sm:grid-cols-5 gap-1.5 mt-3">${LG_ST.map(s => `<button data-lgst="${s[0]}" class="chip-btn sm ${r.st === s[0] ? 'on' : ''}">${s[1]}</button>`).join('')}</div>
    <div class="mt-4"><div class="text-xs font-semibold text-white/50 uppercase tracking-wider mb-2">Mes notes</div>
      <textarea id="lgNotes" rows="12" class="inp w-full leading-relaxed" style="min-height:16rem;resize:vertical" placeholder="Passages difficiles, doigtés, structure, réglages du son, ce qu'il reste à travailler…">${esc(r.notes || '')}</textarea></div>
    <div class="mt-4"><div class="text-xs font-semibold text-white/50 uppercase tracking-wider mb-2">Liens</div>
      <div class="space-y-3">
        ${[['yt', 'Vidéo de référence', 'Lien YouTube (cours, live, version originale…)'], ['bt', 'Backing track', 'Lien YouTube d\'une backing track']].map(([k, label, ph]) => `<div>
          <div class="text-xs text-white/60 mb-1">${label}</div>
          ${ytId(r[k]) ? `<div class="rounded-xl overflow-hidden border border-white/10 mb-1.5">${dockThumb(ytId(r[k]), song.title + ' · ' + label, '', ytStart(r[k]))}</div>` : ''}
          <div class="flex gap-2"><input data-lglink="${k}" type="url" inputmode="url" class="inp flex-1 min-w-0" placeholder="${ph}" value="${esc(r[k] || '')}">
          <button data-ytsearch="${k}" class="shrink-0 h-[46px] px-3 rounded-xl border border-red-500/30 bg-red-600/10 text-xs font-semibold flex items-center gap-1.5"><i data-lucide="search" class="w-3.5 h-3.5"></i>Chercher</button></div></div>`).join('')}
        <div><div class="text-xs text-white/60 mb-1">Ultimate Guitar</div>
        <div class="flex gap-2"><input data-lglink="ug" type="url" inputmode="url" class="inp flex-1 min-w-0" placeholder="Lien Ultimate Guitar (tab ou accords)" value="${esc(r.ug || '')}">
        <a target="_blank" rel="noopener" href="${esc(safeUrl(r.ug) || 'https://www.ultimate-guitar.com/search.php?search_type=title&value=' + encodeURIComponent((song.title + ' ' + (song.artist || '')).trim()))}" class="shrink-0 h-[46px] px-3 rounded-xl border border-white/15 bg-white/5 text-xs font-semibold grid place-items-center">${safeUrl(r.ug) ? 'Ouvrir ↗' : 'Chercher ↗'}</a></div>
      </div></div></div>
    <div class="mt-4"><div class="text-xs font-semibold text-white/50 uppercase tracking-wider mb-2">Tempo</div>
      <div class="flex flex-wrap items-center gap-2 text-sm"><span class="text-white/60">Je le joue à</span>
        <div class="flex items-center rounded-xl bg-black/40 border border-white/10 h-10"><button data-lg="t-" class="w-9 h-full text-lg font-bold">−</button><span class="mono font-bold w-10 text-center">${r.tempo || '—'}</span><button data-lg="t+" class="w-9 h-full text-lg font-bold">+</button></div>
        <span class="text-white/60">sur ${r.target || song.bpm} BPM</span>
        <button data-lg="metro" class="h-10 px-3 rounded-xl border border-white/15 bg-white/5 text-xs font-semibold">Métronome à ce tempo</button></div></div>
    <button data-lg="del" class="mt-4 text-xs font-semibold text-white/40 hover:text-rose-300">Retirer de mon suivi</button>
    <div class="mt-3 text-[11px] text-white/40">${(r.log || []).length ? `Travaillé le : ${r.log.slice(-8).reverse().map(l => new Date(l.d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })).join(' · ')}` : 'Les jours où tu modifies ce morceau sont notés tout seuls dans ton activité.'}</div>
  </div>`;
}
function bindProgress() {
  $('#view-progress').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.lgf) { LG.filter = d.lgf; store.set('st_learn_f', LG.filter); renderProgress(); return; }
    if (d.lgtab) { LG.tab = d.lgtab; store.set('st_learn_tab', LG.tab); renderProgress(); return; }
    if (d.lgo) { LG.open = d.lgo; LG.play = null; renderProgress(); window.scrollTo(0, 0); return; }
    if (d.ytsearch) { ytsOpen(d.ytsearch); return; }
    if (d.lgadd) { const s = libGet(d.lgadd); if (s) lgTrack(s, d.lgadd); return; }
    if ('lgai' in d) { lgSearchAI($('#lgSearch').value.trim()); return; }
    if ('lgplain' in d) { const q = $('#lgSearch').value.trim(), m = /^(.*?)\s+[-–—]\s+(.*)$/.exec(q); lgTrack(m ? { title: m[1], artist: m[2] } : { title: q, artist: '' }); return; }
    const id = LG.open; if (!id) return; const song = lgSong(id), r = lgGet(id, song);
    if (d.lg === 'back') { LG.open = null; $('#lgDetail').classList.add('hidden'); lgPanes(); renderProgress(); return; }
    if (d.lg === 'open') { openSong(id); return; }
    if (d.lg === 'del') { if (!confirm(`Retirer « ${song.title} » de ton suivi ? Ton historique pour ce morceau sera effacé.`)) return; const all = lgAll(); delete all[id]; lgSave(all); LG.open = null; $('#lgDetail').classList.add('hidden'); lgPanes(); renderProgress(); return; }
    if (d.lgst) { r.st = d.lgst; if (d.lgst === 'done') r.last = r.last || Date.now(); lgPut(id, r); }
    else if (d.lgp) { const [i, v] = d.lgp.split(':').map(Number); r.parts[i] = v; if (r.st === 'todo' && v > 0) r.st = 'wip'; lgPut(id, r); }
    else if (d.lg === 't-' || d.lg === 't+') { r.tempo = clamp((r.tempo || Math.round((r.target || song.bpm) * 0.7)) + (d.lg === 't+' ? 2 : -2), 30, 260); lgPut(id, r); }
    else if (d.lg === 'metro') { setBpm(r.tempo || Math.round((r.target || song.bpm) * 0.7)); setView('metro'); return; }
    renderProgress();
  });
  $('#lgSearch').addEventListener('input', lgSearchRender);
  $('#view-progress').addEventListener('input', e => { if (e.target.id !== 'lgNotes' || !LG.open) return; clearTimeout(LG.nt); const id = LG.open, v = e.target.value; LG.nt = setTimeout(() => { const r = lgGet(id, lgSong(id)); r.notes = v; lgPut(id, r, false); }, 600); });
  $('#lgSearch').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); const first = $('#lgResults [data-lgadd]'); if (first && !first.textContent.includes('Déjà')) first.click(); else lgSearchAI(e.target.value.trim()); } });
  $('#view-progress').addEventListener('change', e => { const lk = e.target.dataset.lglink, pn = e.target.dataset.lgpn;
    if (lk && LG.open) { const r = lgGet(LG.open, lgSong(LG.open)), v = e.target.value.trim(); if (lk !== 'ug' && v && !ytId(v)) { toast('Ce lien YouTube n\'est pas reconnu'); return; } if (lk === 'ug' && v && !safeUrl(v)) { toast('Colle un lien qui commence par https://'); return; } r[lk] = v; if (LG.play === LG.open + '|' + lk) LG.play = null; lgPut(LG.open, r, false); setTimeout(renderProgress, 0); return; }
    if (pn != null && LG.open) { const r = lgGet(LG.open, lgSong(LG.open)); r.pn = Object.assign({}, r.pn, { [pn]: e.target.value.trim() }); lgPut(LG.open, r, false); return; }
    if (e.target.id === 'lgNotes' && LG.open) { const r = lgGet(LG.open, lgSong(LG.open)); r.notes = e.target.value; lgPut(LG.open, r, false); } });
}

/* =====================================================================
   SYNCHRONISATION PERSONNELLE (compte Firebase) : users/{uid}/data/{clé}
   Dernière modification gagnante, clé par clé. Les clés d'IA ne quittent jamais l'appareil.
   ===================================================================== */
const SYNC = { on: false, unsub: null, pending: new Set(), timer: 0, applying: false, last: 0, err: '' };
const syncable = k => k && k.startsWith('st_') && !/^st_(key_|gemini_key|sync|join|band$)/.test(k);
function syncStamps() { try { return JSON.parse(localStorage.getItem('st_sync_at') || '{}'); } catch (e) { return {}; } }
const _lsSet = localStorage.setItem.bind(localStorage), _lsDel = localStorage.removeItem.bind(localStorage);
localStorage.setItem = (k, v) => { _lsSet(k, v); if (!SYNC.applying && syncable(k)) syncMark(k); };
localStorage.removeItem = k => { _lsDel(k); if (!SYNC.applying && syncable(k)) syncMark(k); };
function syncMark(k) {
  const s = syncStamps(); s[k] = Date.now(); _lsSet('st_sync_at', JSON.stringify(s));
  if (!SYNC.on) return; SYNC.pending.add(k); clearTimeout(SYNC.timer); SYNC.timer = setTimeout(syncPush, 1500);
}
const syncCol = () => AC.db.collection('users').doc(AC.user.uid).collection('data');
const syncDocId = k => k.replace(/[^\w-]/g, '_');
async function syncPush() {
  if (!SYNC.on) return; const keys = [...SYNC.pending]; SYNC.pending.clear(); const s = syncStamps();
  try {
    const batch = AC.db.batch();
    for (const k of keys) { const v = localStorage.getItem(k); batch.set(syncCol().doc(syncDocId(k)), { k, v: v === null ? null : await packStr(v), at: s[k] || Date.now() }); }
    await batch.commit(); SYNC.last = Date.now(); SYNC.err = '';
  } catch (e) { keys.forEach(k => SYNC.pending.add(k)); SYNC.err = 'hors ligne'; }
  syncRefresh();
}
async function packStr(str) { if (!window.CompressionStream) return 'j' + str; const st = new Blob([str]).stream().pipeThrough(new CompressionStream('deflate-raw')); return 'z' + b64u(new Uint8Array(await new Response(st).arrayBuffer())); }
async function unpackStr(v) { if (v[0] === 'j') return v.slice(1); let b = v.slice(1).replace(/-/g, '+').replace(/_/g, '/'); while (b.length % 4) b += '='; const u8 = Uint8Array.from(atob(b), c => c.charCodeAt(0)); return new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text(); }
async function syncStart() {
  if (SYNC.on || !acctOk()) return; SYNC.on = true;
  // Premier envoi de tout ce qui est local et plus récent que le serveur, puis écoute en direct
  SYNC.unsub = syncCol().onSnapshot(async snap => {
    const s = syncStamps(); let changed = false;
    for (const ch of snap.docChanges()) {
      const d = ch.doc.data(); if (!d || !syncable(d.k)) continue;
      if ((s[d.k] || 0) >= d.at) continue;
      SYNC.applying = true;
      try { if (d.v === null) _lsDel(d.k); else _lsSet(d.k, await unpackStr(d.v)); s[d.k] = d.at; changed = true; } catch (e) {}
      SYNC.applying = false;
    }
    _lsSet('st_sync_at', JSON.stringify(s));
    if (!SYNC.first) {
      SYNC.first = true; const remote = new Map(snap.docs.map(x => [x.data().k, x.data().at]));
      for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (syncable(k) && (s[k] || 1) > (remote.get(k) || 0)) { if (!s[k]) s[k] = 1; SYNC.pending.add(k); } }
      _lsSet('st_sync_at', JSON.stringify(s)); if (SYNC.pending.size) syncPush();
    }
    SYNC.last = Date.now(); syncRefresh();
    if (changed) syncApplied();
  }, () => { SYNC.err = 'erreur de synchro'; syncRefresh(); });
}
function syncStop() { if (SYNC.unsub) SYNC.unsub(); Object.assign(SYNC, { on: false, unsub: null, first: false }); syncRefresh(); }
function syncApplied() {
  // Recharge l'écran courant avec les données reçues de l'autre appareil
  const v = document.body.dataset.view; toast('Données synchronisées');
  try { SL.lists = (JSON.parse(store.get('st_setlists', 'null')) || SL).lists || SL.lists; } catch (e) {}
  if (v === 'progress') renderProgress(); else if (v === 'setlist') renderSetlist();
}
function syncLabel() {
  if (!FIREBASE_CONFIG) return '';
  if (!AC.user || !acctOk()) return '<button data-goto-acct class="text-red-300 underline underline-offset-2">☁️ Connecte-toi pour sauvegarder et synchroniser</button>';
  return SYNC.err ? `☁️ ${SYNC.err}` : `☁️ Synchronisé${SYNC.last ? ' à ' + new Date(SYNC.last).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : ''}`;
}
function syncRefresh() { const el = $('#lgSync'); if (el) el.innerHTML = syncLabel(); const a = $('#acSyncLine'); if (a) a.innerHTML = syncLabel(); }
document.addEventListener('click', e => { if (e.target.closest('[data-goto-acct]')) { setView('setlist'); setTimeout(() => $('#acctCard').scrollIntoView({ block: 'center' }), 50); } });


/* =====================================================================
   EXERCICES (onglet Suivi) : une page par exercice, avec tab / diagrammes,
   et un état par niveau : 0 à travailler · 1 en cours · 2 validé
   st_exo = { [id]: { s:{ [i]: 0|1|2 }, key, log:[{d}] } } · st_exo_custom = [{ id, cat, name, desc, levels }]
   ===================================================================== */
const EXO_CATS = [['scales', 'Gammes'], ['chords', 'Accords'], ['rhythm', 'Rythme'], ['tech', 'Technique'], ['ear', 'Oreille'], ['custom', 'Perso']];
const bpmLv = a => a.map(b => `${b} BPM`);
const PENTA = [0, 3, 5, 7, 10], MAJ = [0, 2, 4, 5, 7, 9, 11];
const MODES = [['Dorien', 1], ['Mixolydien', 4], ['Lydien', 3], ['Phrygien', 2], ['Éolien', 5], ['Locrien', 6]];
const modeIv = k => MAJ.map(x => (x - MAJ[k] + 12) % 12).sort((a, b) => a - b);
const EXO_BASE = [
  { id: 'penta-pos', cat: 'scales', name: 'Pentatonique mineure : les 5 positions', desc: 'Joue chaque position de bas en haut puis retour, sans regarder le manche. Les notes rouges sont la tonique.', levels: ['Position 1', 'Position 2', 'Position 3', 'Position 4', 'Position 5', 'Les 5 enchaînées'], key: 9 },
  { id: 'penta-tempo', cat: 'scales', name: 'Pentatonique en croches au métronome', desc: 'Position 1, deux notes par clic, aller-retour au médiator.', levels: bpmLv([60, 80, 100, 120]), bpm: [60, 80, 100, 120], key: 9 },
  { id: 'major-3nps', cat: 'scales', name: 'Gamme majeure : 3 notes par corde', desc: 'Les 7 doigtés, chacun part d\'un degré différent sur la corde de Mi grave.', levels: ['Doigté 1', 'Doigté 2', 'Doigté 3', 'Doigté 4', 'Doigté 5', 'Doigté 6', 'Doigté 7'], key: 7 },
  { id: 'modes', cat: 'scales', name: 'Modes', desc: 'Chaque mode joué depuis la même tonique, pour entendre sa couleur. Joue-le sur un accord tenu de la tonique.', levels: MODES.map(m => m[0]), key: 9 },
  { id: 'arp-caged', cat: 'scales', name: 'Arpèges majeurs (CAGED)', desc: 'Les notes de l\'accord dans chacune des 5 formes, puis sur tout le manche.', levels: ['Forme C', 'Forme A', 'Forme G', 'Forme E', 'Forme D', 'Tout le manche'], key: 0 },
  { id: 'open-chords', cat: 'chords', name: 'Accords ouverts', desc: 'Chaque accord doit sonner propre : gratte-le corde par corde pour vérifier.', levels: ['Majeurs', 'Mineurs', 'Septièmes', 'Sus et add9'] },
  { id: 'barre', cat: 'chords', name: 'Accords barrés', desc: 'Sans frisure, puis en rythme.', levels: ['Forme E', 'Forme A', 'Mineurs barrés', 'Enchaînés à 80 BPM'], bpm: [null, null, null, 80] },
  { id: 'changes', cat: 'chords', name: 'Changements d\'accords en 1 minute', desc: 'Passe d\'un accord à l\'autre pendant une minute et compte. Valide le niveau quand tu atteins le nombre.', levels: ['20 / min', '30 / min', '40 / min', '60 / min'] },
  { id: 'triads', cat: 'chords', name: 'Triades sur les cordes aiguës', desc: 'Les 3 renversements de l\'accord sur chaque groupe de 3 cordes.', levels: ['Sol-Si-Mi', 'Ré-Sol-Si', 'La-Ré-Sol', 'Mineures (Sol-Si-Mi)'], key: 0 },
  { id: 'piano-chords', cat: 'chords', name: 'Piano : accords dans les 12 tons', desc: 'Main droite puis mains ensemble.', levels: ['12 majeurs', '12 mineurs', 'Renversements', 'Septièmes'] },
  { id: 'strum-8', cat: 'rhythm', name: 'Grattage en croches', desc: 'Main toujours en mouvement : bas sur les temps, haut entre. Sur un accord de Sol, puis en changeant d\'accord.', levels: bpmLv([60, 80, 100, 120]), bpm: [60, 80, 100, 120] },
  { id: 'strum-16', cat: 'rhythm', name: 'Doubles croches', desc: 'Quatre coups par clic, réguliers.', levels: bpmLv([60, 75, 90, 105]), bpm: [60, 75, 90, 105] },
  { id: 'funk', cat: 'rhythm', name: 'Funk : notes étouffées', desc: 'Doubles croches, la main gauche relâche entre les accents pour étouffer (x).', levels: bpmLv([70, 85, 100, 110]), bpm: [70, 85, 100, 110] },
  { id: 'shuffle', cat: 'rhythm', name: 'Ternaire / shuffle', desc: 'Le boogie blues en La : la première croche longue, la deuxième courte.', levels: bpmLv([80, 100, 120, 140]), bpm: [80, 100, 120, 140] },
  { id: 'alt-pick', cat: 'tech', name: 'Aller-retour chromatique 1-2-3-4', desc: 'Un doigt par case, aller-retour strict (⊓ bas, V haut), deux notes par clic.', levels: bpmLv([60, 80, 100, 120, 140]), bpm: [60, 80, 100, 120, 140] },
  { id: 'legato', cat: 'tech', name: 'Legato (hammer-on / pull-off)', desc: 'Gratte seulement la première note de chaque groupe : h = hammer-on, p = pull-off.', levels: bpmLv([60, 80, 100]), bpm: [60, 80, 100] },
  { id: 'bends', cat: 'tech', name: 'Bends justes et vibrato', desc: 'Joue d\'abord la note cible, puis monte le bend jusqu\'à elle. Vérifie avec l\'accordeur.', levels: ['Demi-ton', 'Un ton', 'Un ton et demi', 'Vibrato régulier'] },
  { id: 'palm', cat: 'tech', name: 'Palm mute', desc: 'Le tranchant de la main droite posé sur les cordes près du chevalet : son court et serré.', levels: bpmLv([80, 100, 120, 140]), bpm: [80, 100, 120, 140] },
  { id: 'wah', cat: 'tech', name: 'Wah-wah', desc: 'La pédale suit le rythme : talon sur les temps, pointe entre.', levels: ['En croches', 'Funk en doubles croches', 'Phrasé en solo'] },
  { id: 'intervals', cat: 'ear', name: 'Reconnaître les intervalles', desc: 'Utilise l\'entraînement d\'oreille du cours de guitare.', levels: ['Octave et quinte', 'Tierces', 'Quartes et sixtes', 'Tous'], tool: 'guitar' },
  { id: 'chord-qual', cat: 'ear', name: 'Majeur, mineur ou septième ?', desc: 'Utilise l\'entraînement d\'oreille du cours de guitare.', levels: ['Majeur / mineur', '+ septièmes', '+ sus et dim'], tool: 'guitar' },
  { id: 'transcribe', cat: 'ear', name: 'Repiquer à l\'oreille', desc: 'Retrouve un riff ou une mélodie sans tab, en t\'aidant de la vidéo ralentie.', levels: ['1 riff', '3 riffs', 'Un solo court'] }
];
const EXO = { cat: store.get('st_exo_cat', 'scales'), open: null };
const exoState = () => { try { const s = JSON.parse(store.get(stuKey('st_exo'), '{}')) || {}; Object.values(s).forEach(r => { if (!r.s) { r.s = {}; for (let i = 0; i < (r.lv || 0); i++) r.s[i] = 2; } }); return s; } catch (e) { return {}; } };
const exoCustom = () => { try { return JSON.parse(store.get('st_exo_custom', '[]')) || []; } catch (e) { return []; } };
const exoAll = () => [...EXO_BASE, ...exoCustom()];
const exoRec = id => exoState()[id] || { s: {}, log: [] };
function exoSave(id, r, act = true) {
  const st = exoState(), now = Date.now();
  if (act) { r.log = r.log || []; if (!r.log.some(l => dayKey(l.d) === dayKey(now))) r.log = [...r.log, { d: now }].slice(-300); }
  delete r.lv; st[id] = r; store.set(stuKey('st_exo'), JSON.stringify(st));
}
function exoDays(days) { Object.values(exoState()).forEach(r => (r.log || []).forEach(l => { const k = dayKey(l.d); days[k] = (days[k] || 0) + 1; })); return days; }
const exoDone = (x, r) => x.levels.filter((l, i) => (r.s || {})[i] === 2).length;

/* ---------- Générateurs : gammes, tabs, manche ---------- */
// N notes par corde à partir du degré k (2 = boîtes de pentatonique, 3 = gammes 3 notes par corde)
function nps(iv, root, k, n) {
  const pcs = iv.map(x => (root + x) % 12), out = [];
  let m = OPEN_MIDI[0] + ((pcs[k] - OPEN_MIDI[0]) % 12 + 12) % 12, d = k;
  for (let s = 0; s < 6; s++) for (let j = 0; j < n; j++) {
    out.push({ s, m, f: m - OPEN_MIDI[s], root: m % 12 === root });
    d = (d + 1) % iv.length; let nm = m + 1; while (nm % 12 !== pcs[d]) nm++; m = nm;
  }
  // garde le motif sur le manche (cases 0 à 17)
  const lo = Math.min(...out.map(x => x.f)), hi = Math.max(...out.map(x => x.f));
  const sh = lo < 0 ? 12 : hi > 20 ? -12 : 0;
  return out.map(x => ({ ...x, f: x.f + sh, m: x.m + sh }));
}
// Positions dans l'ordre du manche : la position k ne redescend pas sous la position 1
function seq(iv, root, k, n) {
  const f0 = nps(iv, root, 0, n)[0].f; let r = nps(iv, root, k, n);
  if (r[0].f < f0 && Math.max(...r.map(x => x.f)) + 12 <= 20) r = r.map(x => ({ ...x, f: x.f + 12, m: x.m + 12 }));
  return r;
}
function windowNotes(iv, root, a, b) {
  const pcs = new Set(iv.map(x => (root + x) % 12)), out = [];
  OPEN_MIDI.forEach((o, s) => { for (let f = Math.max(0, a); f <= b; f++) if (pcs.has((o + f) % 12)) out.push({ s, f, m: o + f, root: (o + f) % 12 === root }); });
  return out.sort((x, y) => x.m - y.m || x.s - y.s);
}
function cagedWindows(r) {
  const rE = ((r - 4) % 12 + 12) % 12, rA = ((r - 9) % 12 + 12) % 12, rD = ((r - 2) % 12 + 12) % 12, fix = (a, b) => (a < 0 ? [a + 12, b + 12] : [a, b]);
  return [fix(rA - 3, rA + 1), fix(rA - 1, rA + 3), fix(rE - 3, rE + 1), fix(rE - 1, rE + 3), fix(rD - 1, rD + 3)];
}
const upDown = ns => [...ns, ...ns.slice(0, -1).reverse()];
// Tab texte : events = [{ s, t }] (t = texte de la case) ou null pour une barre de mesure ; découpé en lignes courtes pour le téléphone
function tabText(events, per = 12) {
  const rows = [];
  for (let i = 0; i < events.length; i += per) rows.push(events.slice(i, i + per));
  return rows.map(row => {
    const L = ['e', 'B', 'G', 'D', 'A', 'E'].map(n => n + '|');
    row.forEach(ev => {
      if (ev === null) { for (let k = 0; k < 6; k++) L[k] += '|'; return; }
      const w = Math.max(...(Array.isArray(ev) ? ev : [ev]).map(e => String(e.t).length)) + 1;
      for (let k = 0; k < 6; k++) { const e = (Array.isArray(ev) ? ev : [ev]).find(x => 5 - x.s === k); L[k] += e ? ('-' + e.t).padEnd(w + 1, '-') : '-'.repeat(w + 1); }
    });
    return L.map(l => l + '-|').join('\n');
  }).join('\n\n');
}
const tabBox = (events, per) => `<pre class="mono text-[12px] sm:text-[13px] leading-[1.35] text-white/85 bg-black/40 border border-white/10 rounded-xl p-3 overflow-x-auto">${esc(tabText(events, per))}</pre>`;
const notesTab = ns => ns.map(n => ({ s: n.s, t: n.f }));
function miniNeck(notes, a, b) {
  a = Math.max(0, a); b = Math.max(b, a + 4);
  const nF = b - a + 1, open = a === 0, x0 = open ? 46 : 30, W = x0 + 10 + nF * 44, H = 168, fw = (W - x0 - 6) / nF, sy = s => 16 + (5 - s) * 26;
  const fx = f => x0 + (f - a + 0.5) * fw;
  let g = `<rect x="${x0}" y="10" width="${W - x0 - 6}" height="142" rx="4" fill="#1a130e"/>`;
  for (let i = 0; i <= nF; i++) g += `<line x1="${x0 + i * fw}" y1="10" x2="${x0 + i * fw}" y2="152" stroke="${i === 0 && open ? '#e8e2d6' : '#6b6359'}" stroke-width="${i === 0 && open ? 4 : 1.2}"/>`;
  for (let s = 0; s < 6; s++) g += `<line x1="${x0}" y1="${sy(s)}" x2="${W - 6}" y2="${sy(s)}" stroke="#bdb5a8" stroke-width="${1 + (5 - s) * 0.3}"/><text x="6" y="${sy(s) + 4}" font-size="11" fill="#77746c" font-family="JetBrains Mono">${'EADGBe'[s]}</text>`;
  for (let f = a; f <= b; f++) if (f > 0) g += `<text x="${fx(f)}" y="166" text-anchor="middle" font-size="10" fill="#77746c" font-family="JetBrains Mono">${f}</text>`;
  notes.forEach(n => {
    if (n.f < a || n.f > b) return;
    const x = n.f === 0 ? x0 - 10 : fx(n.f);
    g += `<circle cx="${x}" cy="${sy(n.s)}" r="10" fill="${n.root ? '#dc2626' : '#e5e7eb'}"/><text x="${x}" y="${sy(n.s) + 4}" text-anchor="middle" font-size="10" font-weight="700" fill="${n.root ? '#fff' : '#111'}" font-family="JetBrains Mono">${XNAMES[n.m % 12]}</text>`;
  });
  return `<div class="overflow-x-auto max-w-full"><svg viewBox="0 0 ${W} ${H}" class="h-auto select-none block" style="width:100%;max-width:${Math.min(W, 560)}px" role="img" aria-label="Positions sur le manche">${g}</svg></div>`;
}
const neckFor = ns => { const fs = ns.map(n => n.f); return miniNeck(ns, Math.min(...fs) - (Math.min(...fs) > 0 ? 1 : 0), Math.max(...fs)); };
const chordBox = (name, frets) => `<div class="w-[112px]"><div class="text-center font-bold text-sm mb-0.5">${esc(name)}</div>${chordSVG({ frets, ...fingering(frets) })}</div>`;
const chordRow = list => `<div class="flex flex-wrap gap-2">${list.map(([n, f]) => chordBox(n, f)).join('')}</div>`;
const OPEN = { C: [_N, 3, 2, 0, 1, 0], A: [_N, 0, 2, 2, 2, 0], G: [3, 2, 0, 0, 0, 3], E: [0, 2, 2, 1, 0, 0], D: [_N, _N, 0, 2, 3, 2], Am: [_N, 0, 2, 2, 1, 0], Em: [0, 2, 2, 0, 0, 0], Dm: [_N, _N, 0, 2, 3, 1],
  A7: [_N, 0, 2, 0, 2, 0], B7: [_N, 2, 1, 2, 0, 2], C7: [_N, 3, 2, 3, 1, 0], D7: [_N, _N, 0, 2, 1, 2], E7: [0, 2, 0, 1, 0, 0], G7: [3, 2, 0, 0, 0, 1],
  Asus2: [_N, 0, 2, 2, 0, 0], Asus4: [_N, 0, 2, 2, 3, 0], Dsus2: [_N, _N, 0, 2, 3, 0], Dsus4: [_N, _N, 0, 2, 3, 3], Cadd9: [_N, 3, 2, 0, 3, 0],
  F: [1, 3, 3, 2, 1, 1], Bb: [_N, 1, 3, 3, 3, 1], Fm: [1, 3, 3, 1, 1, 1], Bbm: [_N, 1, 3, 3, 2, 1], Gm: [3, 5, 5, 3, 3, 3], Cm: [_N, 3, 5, 5, 4, 3], B: [_N, 2, 4, 4, 4, 2], Bm: [_N, 2, 4, 4, 3, 2] };
const chords = names => chordRow(names.map(n => [n, OPEN[n]]));
// Triades : les 3 renversements (graves → aigus) sur 3 cordes voisines
function triads(root, minor, s0) {
  const pcs = [root, (root + (minor ? 3 : 4)) % 12, (root + 7) % 12], names = ['Fondamentale', '1er renv.', '2e renv.'], out = [];
  for (let inv = 0; inv < 3; inv++) {
    const order = [0, 1, 2].map(k => pcs[(k + inv) % 3]);
    let best = null;
    for (let f = 0; f <= 12 && !best; f++) {
      if ((OPEN_MIDI[s0] + f) % 12 !== order[0]) continue;
      const fr = [f]; let ok = true;
      for (let k = 1; k < 3; k++) { const s = s0 + k; let g = fr[k - 1] - 3; while (g <= fr[k - 1] + 4 && ((OPEN_MIDI[s] + g) % 12 !== order[k] || g < 0)) g++; if (g > fr[k - 1] + 4) { ok = false; break; } fr.push(g); }
      if (ok) best = fr;
    }
    if (best) { const frets = [_N, _N, _N, _N, _N, _N]; best.forEach((f, k) => (frets[s0 + k] = f)); out.push([names[inv], frets]); }
  }
  return chordRow(out);
}
const strumGrid = (cells, sub) => `<div class="grid gap-1" style="grid-template-columns:repeat(${cells.length},minmax(0,1fr))">${cells.map((c, i) => `<div class="text-center rounded-lg py-1.5 ${i % sub === 0 ? 'bg-red-600/20 border border-red-500/30' : 'bg-white/5 border border-white/10'}"><div class="text-lg font-bold ${c.includes('!') ? 'text-red-300' : c.includes('x') ? 'text-white/45' : ''}">${c.replace('!', '')}</div><div class="text-[10px] text-white/40 mono">${sub === 2 ? ['1', 'et', '2', 'et', '3', 'et', '4', 'et'][i] : sub === 4 ? ['1', 'e', 'et', 'a'][i % 4] : ['1', '', '3'][i % 3]}</div></div>`).join('')}</div>`;
const tip = t => `<p class="text-[13px] text-white/60 mt-2">${t}</p>`;
// Notes à faire écouter pour chaque niveau (null = rien à écouter)
function exoPlayable(x, i, key) {
  if (x.id === 'penta-pos' && i < 5) return upDown(seq(PENTA, key, i, 2));
  if (x.id === 'penta-tempo') return upDown(nps(PENTA, key, 0, 2));
  if (x.id === 'major-3nps') return upDown(seq(MAJ, key, i, 3));
  if (x.id === 'modes') return upDown(nps(modeIv(MODES[i][1]), key, 0, 3));
  if (x.id === 'arp-caged' && i < 5) { const w = cagedWindows(key)[i]; return upDown(windowNotes([0, 4, 7], key, w[0], w[1])); }
  return null;
}
function exoContent(x, i, key) {
  const ns = exoPlayable(x, i, key);
  switch (x.id) {
    case 'penta-pos':
      if (i === 5) return miniNeck(windowNotes(PENTA, key, 0, 15), 0, 15) + tip('Monte la position 1, glisse dans la position 2 sur la dernière note, et ainsi de suite jusqu\'à la 5, puis redescends.');
      return neckFor(seq(PENTA, key, i, 2)) + tabBox(notesTab(ns));
    case 'penta-tempo': return tabBox(notesTab(ns), 16) + tip('Deux notes par clic du métronome. Ne passe au tempo suivant que si c\'est propre trois fois de suite.');
    case 'major-3nps': case 'modes': return neckFor(exoPlayable(x, i, key).slice(0, 18)) + tabBox(notesTab(ns), 18);
    case 'arp-caged':
      if (i === 5) return miniNeck(windowNotes([0, 4, 7], key, 0, 15), 0, 15) + tip('Relie les 5 formes en montant sur le manche, sans t\'arrêter.');
      { const w = cagedWindows(key)[i]; return miniNeck(windowNotes([0, 4, 7], key, w[0], w[1]), w[0] - (w[0] > 0 ? 1 : 0), w[1]) + tabBox(notesTab(ns)); }
    case 'open-chords': return chords([['C', 'A', 'G', 'E', 'D'], ['Am', 'Em', 'Dm'], ['A7', 'B7', 'C7', 'D7', 'E7', 'G7'], ['Asus2', 'Asus4', 'Dsus2', 'Dsus4', 'Cadd9']][i]);
    case 'barre': return [chords(['F', 'G', 'A'].slice(0, 1)) + tip('Forme de Mi barrée en case 1 = Fa. Déplace-la : case 3 = Sol, case 5 = La.'), chords(['Bb', 'B']) + tip('Forme de La barrée : case 1 = Si♭, case 2 = Si, case 3 = Do.'), chords(['Fm', 'Bbm', 'Bm', 'Gm']), chords(['F', 'Bb', 'Gm', 'Cm']) + tip('Un accord par mesure, 4 coups par mesure, à 80 BPM.')][i];
    case 'changes': return chords([['C', 'G'], ['Am', 'E'], ['D', 'A', 'G'], ['G', 'Em', 'C', 'D']][i]) + tip('Chrono d\'une minute, compte chaque changement réussi (accord qui sonne).');
    case 'triads': return [triads(key, false, 3), triads(key, false, 2), triads(key, false, 1), triads((key + 9) % 12, true, 3)][i] + tip('Joue les trois formes à la suite en montant sur le manche : c\'est le même accord.');
    case 'piano-chords': {
      const pc = 0, list = [[pc, 'maj', 0], [5, 'maj', 0], [7, 'maj', 0]], mins = [[9, 'min', 0], [2, 'min', 0], [4, 'min', 0]], inv = [[0, 'maj', 0], [0, 'maj', 1], [0, 'maj', 2]], sev = [[7, '7', 0], [0, 'maj7', 0], [9, 'm7', 0]];
      const show = [list, mins, inv, sev][i];
      return `<div class="grid sm:grid-cols-3 gap-2">${show.map(([p, t, v]) => `<div class="rounded-xl bg-black/30 border border-white/10 p-2">${chordDiagram(p, t, v, true)}</div>`).join('')}</div>` + tip('Quelques exemples : fais ensuite le tour des 12 tons (cycle des quintes) dans le cours de piano.');
    }
    case 'strum-8': return strumGrid(['↓', '↑', '↓', '↑', '↓', '↑', '↓', '↑'], 2) + chords(['G']);
    case 'strum-16': return strumGrid(['↓', '↑', '↓', '↑', '↓', '↑', '↓', '↑', '↓', '↑', '↓', '↑', '↓', '↑', '↓', '↑'], 4);
    case 'funk': return strumGrid(['↓', 'x↑', 'x↓', '↑', '!↓', 'x↑', 'x↓', '↑', '↓', 'x↑', 'x↓', '↑', '!↓', 'x↑', 'x↓', '↑'], 4) + chords(['E7']) + tip('Rouge = accent sur les temps 2 et 4 ; x = coup étouffé.');
    case 'shuffle': return tabBox([[{ s: 0, t: 0 }, { s: 1, t: 2 }], [{ s: 0, t: 0 }, { s: 1, t: 2 }], [{ s: 0, t: 0 }, { s: 1, t: 4 }], [{ s: 0, t: 0 }, { s: 1, t: 4 }], [{ s: 0, t: 0 }, { s: 1, t: 2 }], [{ s: 0, t: 0 }, { s: 1, t: 2 }], [{ s: 0, t: 0 }, { s: 1, t: 4 }], [{ s: 0, t: 0 }, { s: 1, t: 4 }], null].map(e => (e ? e.map(n => ({ s: n.s === 0 ? 1 : 2, t: n.t })) : null)), 20) + tip('Corde de La à vide + case 2 puis 4 sur la corde de Ré, en ternaire : « daa-da daa-da ».');
    case 'alt-pick': { const ev = []; for (let s = 0; s < 6; s++) for (let f = 1; f <= 4; f++) ev.push({ s, t: f }); for (let s = 5; s >= 0; s--) for (let f = 4; f >= 1; f--) ev.push({ s, t: f }); return tabBox(ev, 16); }
    case 'legato': return tabBox([{ s: 5, t: '5h' }, { s: 5, t: '7h' }, { s: 5, t: '8p' }, { s: 5, t: '7p' }, { s: 5, t: 5 }, null, { s: 4, t: '5h' }, { s: 4, t: '6h' }, { s: 4, t: '8p' }, { s: 4, t: '6p' }, { s: 4, t: 5 }, null, { s: 3, t: '4h' }, { s: 3, t: '5h' }, { s: 3, t: '7p' }, { s: 3, t: '5p' }, { s: 3, t: 4 }], 18);
    case 'bends': return [tabBox([{ s: 3, t: 8 }, { s: 3, t: '7b8' }]), tabBox([{ s: 3, t: 9 }, { s: 3, t: '7b9' }, { s: 4, t: 10 }, { s: 4, t: '8b10' }]), tabBox([{ s: 3, t: 10 }, { s: 3, t: '7b10' }]), tabBox([{ s: 4, t: '8~~~~' }, { s: 3, t: '7~~~~' }, { s: 5, t: '5~~~~' }])][i] + tip(i < 3 ? 'Joue d\'abord la note entre parenthèses (la note cible), puis atteins-la en poussant la corde avec 3 doigts.' : 'Vibrato régulier : même amplitude et même vitesse, comme une respiration.');
    case 'palm': return tabBox([{ s: 0, t: 0 }, { s: 0, t: 0 }, { s: 0, t: 0 }, { s: 0, t: 0 }, { s: 0, t: 0 }, { s: 0, t: 0 }, { s: 0, t: 3 }, { s: 0, t: 5 }, null], 12) + `<div class="mono text-[12px] text-white/60 mt-1">P.M. ---------------|</div>`;
    case 'wah': return [strumGrid(['↓', '↑', '↓', '↑', '↓', '↑', '↓', '↑'], 2) + tip('Talon sur le « 1 2 3 4 », pointe sur les « et ». Sur un accord de Mi7.'), strumGrid(['↓', 'x↑', 'x↓', '↑', '!↓', 'x↑', 'x↓', '↑', '↓', 'x↑', 'x↓', '↑', '!↓', 'x↑', 'x↓', '↑'], 4) + tip('Un aller-retour de pédale par temps.'), tip('Pentatonique de La en position 1 : ouvre la pédale pendant les notes longues et les bends, comme une voix qui dit « ouah ».')][i];
    case 'intervals': case 'chord-qual': return tip('Ouvre le cours de guitare, partie « Oreille ». Valide le niveau quand tu fais 8 bonnes réponses sur 10.');
    case 'transcribe': return tip('Choisis un morceau dans ton Suivi, mets la vidéo et trouve les notes sur le manche une par une. Note ce que tu trouves dans les notes du morceau.');
    default: return '';
  }
}
async function exoPlay(x, i, key) {
  const ns = exoPlayable(x, i, key); if (!ns) return;
  await initAudio(); const bpm = (x.bpm && x.bpm[i]) || 90, step = 60 / bpm / 2, t0 = A.ctx.currentTime + 0.08;
  ns.forEach((n, k) => strum([n.m], t0 + k * step, 'D', 0.85, step * 1.6));
}
const ST_LBL = [['À travailler', 'border-white/10 text-white/60'], ['En cours', 'border-amber-400/40 text-amber-200 bg-amber-500/10'], ['Validé', 'border-transparent text-white bg-gradient-to-r from-red-600 to-rose-600']];
function renderExo() {
  if (EXO.open) return renderExoDetail();
  $('#exoDetail').classList.add('hidden'); $('#exoListBox').classList.remove('hidden');
  const st = exoState(), all = exoAll();
  const pct = c => { const xs = all.filter(x => x.cat === c); const t = xs.reduce((s, x) => s + x.levels.length, 0), d = xs.reduce((s, x) => s + exoDone(x, st[x.id] || {}), 0); return t ? Math.round(d / t * 100) : 0; };
  $('#exoCats').innerHTML = EXO_CATS.map(([k, l]) => `<button data-exocat="${k}" class="chip-btn sm ${EXO.cat === k ? 'on' : ''}" style="font-family:inherit">${l}${k !== 'custom' ? ` <span class="opacity-60 text-[10px]">${pct(k)}%</span>` : ''}</button>`).join('');
  const xs = all.filter(x => x.cat === EXO.cat);
  $('#exoList').innerHTML = xs.map(x => {
    const r = st[x.id] || { s: {} }, done = exoDone(x, r), n = x.levels.length;
    return `<li><button data-exoopen="${esc(x.id)}" class="card w-full text-left p-3.5 hover:border-red-500/40 transition">
      <div class="flex items-center gap-2"><div class="min-w-0 flex-1 font-bold text-sm">${done === n ? '✅ ' : ''}${esc(x.name)}</div><span class="text-[11px] text-white/45 shrink-0">${done}/${n} validés ›</span></div>
      <div class="flex gap-1 mt-2">${x.levels.map((l, i) => `<span class="h-1.5 flex-1 rounded-full ${r.s[i] === 2 ? 'bg-red-500' : r.s[i] === 1 ? 'bg-amber-400/70' : 'bg-white/10'}" title="${esc(l)}"></span>`).join('')}</div>
    </button></li>`;
  }).join('') || '<li class="text-sm text-white/45 text-center py-6">Aucun exercice perso pour l\'instant.</li>';
  $('#exoAdd').classList.toggle('hidden', EXO.cat !== 'custom');
}
function renderExoDetail() {
  const x = exoAll().find(e => e.id === EXO.open); if (!x) { EXO.open = null; return renderExo(); }
  $('#exoDetail').classList.remove('hidden'); $('#exoListBox').classList.add('hidden');
  const r = exoRec(x.id), key = r.key ?? x.key, n = x.levels.length;
  $('#exoDetail').innerHTML = `<div class="card p-4 sm:p-5">
    <button data-exo="back" class="text-xs font-semibold text-white/55 hover:text-white">← Exercices</button>
    <h3 class="text-xl font-extrabold mt-2">${esc(x.name)}</h3>
    <p class="text-sm text-white/55 mt-1">${esc(x.desc || '')}</p>
    <div class="text-xs text-white/45 mt-1">${exoDone(x, r)}/${n} niveaux validés</div>
    ${x.key != null ? `<div class="mt-3"><div class="text-xs font-semibold text-white/50 uppercase tracking-wider mb-1.5">Tonalité</div><div class="grid grid-cols-6 sm:grid-cols-12 gap-1">${XNAMES.map((nm, k) => `<button data-exokey="${k}" class="chip-btn sm px-0 ${k === key ? 'on' : ''}" style="min-width:0">${nm}</button>`).join('')}</div></div>` : ''}
    ${x.tool ? `<button data-exotool="${x.tool}" class="mt-3 h-10 px-3 rounded-xl border border-white/15 bg-white/5 text-sm font-semibold">Ouvrir le cours de guitare →</button>` : ''}
  </div>
  <div class="space-y-3 mt-3">${x.levels.map((l, i) => {
    const s = r.s[i] || 0, bpm = x.bpm && x.bpm[i], body = x.custom ? '' : exoContent(x, i, key), play = !x.custom && exoPlayable(x, i, key);
    return `<div class="card p-4 ${s === 2 ? 'border-red-500/40' : ''}">
      <div class="flex flex-wrap items-center gap-2 mb-2"><div class="font-bold flex-1 min-w-0">${s === 2 ? '✅ ' : ''}${esc(l)}</div>
        ${play ? `<button data-exoplay="${i}" class="h-8 px-2.5 rounded-lg border border-white/15 bg-white/5 text-[11px] font-semibold">▶ Écouter</button>` : ''}
        ${bpm ? `<button data-exometro="${bpm}" class="h-8 px-2.5 rounded-lg border border-white/15 bg-white/5 text-[11px] font-semibold">Métronome ${bpm}</button>` : ''}</div>
      ${body}
      <div class="grid grid-cols-3 gap-1.5 mt-3">${ST_LBL.map(([lb, cls], v) => `<button data-exost="${i}:${v}" class="h-9 rounded-lg border text-[12px] font-semibold ${v === s ? cls : 'border-white/10 text-white/45 bg-black/30'}">${lb}</button>`).join('')}</div>
    </div>`;
  }).join('')}</div>
  ${x.custom ? `<button data-exodel="${esc(x.id)}" class="mt-3 text-xs text-white/40 hover:text-rose-300">Supprimer cet exercice</button>` : ''}`;
}
function bindExo() {
  $('#lgPaneExo').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.exocat) { EXO.cat = d.exocat; store.set('st_exo_cat', EXO.cat); renderExo(); return; }
    if (d.exoopen) { EXO.open = d.exoopen; renderExo(); window.scrollTo(0, 0); return; }
    if (d.exo === 'back') { EXO.open = null; renderExo(); return; }
    if (d.exometro) { setBpm(+d.exometro); setView('metro'); try { history.replaceState(null, '', '#metronome'); } catch (err) {} return; }
    if (d.exotool) { setView(d.exotool); return; }
    const x = exoAll().find(z => z.id === EXO.open);
    if (x && d.exokey != null) { const r = exoRec(x.id); r.key = +d.exokey; exoSave(x.id, r, false); renderExo(); return; }
    if (x && d.exoplay != null) { const r = exoRec(x.id); exoPlay(x, +d.exoplay, r.key ?? x.key); return; }
    if (x && d.exost) { const [i, v] = d.exost.split(':').map(Number), r = exoRec(x.id); r.s = Object.assign({}, r.s, { [i]: v }); exoSave(x.id, r); if (v === 2) toast(`« ${x.levels[i]} » validé`); renderExo(); return; }
    if (d.exodel) { if (!confirm('Supprimer cet exercice et sa progression ?')) return; store.set('st_exo_custom', JSON.stringify(exoCustom().filter(z => z.id !== d.exodel))); const st = exoState(); delete st[d.exodel]; store.set(stuKey('st_exo'), JSON.stringify(st)); EXO.open = null; renderExo(); return; }
    if (b.id === 'exoAddBtn') {
      const name = $('#exoName').value.trim(); if (!name) { $('#exoName').focus(); return; }
      let levels = $('#exoLevels').value.split(',').map(s => s.trim()).filter(Boolean); if (!levels.length) levels = ['Niveau 1', 'Niveau 2', 'Niveau 3'];
      store.set('st_exo_custom', JSON.stringify([...exoCustom(), { id: 'c' + Date.now().toString(36), cat: 'custom', custom: true, name, desc: '', levels: levels.slice(0, 10) }]));
      $('#exoName').value = ''; $('#exoLevels').value = ''; renderExo();
    }
  });
}


/* =====================================================================
   ÉLÈVES (prof de guitare) : chaque élève a son propre suivi (morceaux, exercices),
   plus un journal des cours et des objectifs. Géré par le prof seul.
   st_students = [{ id, name, since, info, lessons:[{ id, d, seen, hw }], goals:[{ id, t, due, done }] }]
   Morceaux / exercices d'un élève : clés st_learn@<id> et st_exo@<id>
   ===================================================================== */
const PROF = { cur: store.get('st_stu_cur', '') || '' };
const stuKey = k => (PROF.cur ? `${k}@${PROF.cur}` : k);
const stuAll = () => { try { return JSON.parse(store.get('st_students', '[]')) || []; } catch (e) { return []; } };
const stuSaveAll = l => store.set('st_students', JSON.stringify(l));
const stuCur = () => stuAll().find(s => s.id === PROF.cur) || null;
function stuUpdate(fn) { const l = stuAll(), s = l.find(x => x.id === PROF.cur); if (!s) return; fn(s); stuSaveAll(l); }
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const frDate = iso => { if (!iso) return ''; const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }); };
function stuSelect(id) {
  LG.tab = id ? 'lessons' : 'songs';
  PROF.cur = id || ''; store.set('st_stu_cur', PROF.cur);
  LG.open = null; EXO.open = null; LG.play = null;
  renderProgress();
}
function renderStuBar() {
  const l = stuAll(), cur = stuCur();
  if (PROF.cur && !cur) { PROF.cur = ''; store.set('st_stu_cur', ''); }
  if (cur && LG.tab === 'activity') LG.tab = 'lessons';
  if (!cur && (LG.tab === 'lessons' || LG.tab === 'goals')) LG.tab = 'songs';
  $('#lgTitle').textContent = cur ? `Suivi de ${cur.name}` : 'Mon suivi';
  $('#stuBar').innerHTML = [`<button data-stu="" class="chip-btn sm ${!PROF.cur ? 'on' : ''}" style="font-family:inherit">Moi</button>`,
    ...l.map(s => `<button data-stu="${esc(s.id)}" class="chip-btn sm ${s.id === PROF.cur ? 'on' : ''}" style="font-family:inherit">🎓 ${esc(s.name)}</button>`),
    `<button data-stunew class="chip-btn sm" style="font-family:inherit">+ Élève</button>`].join('');
  // Onglets : « Activité » pour moi, « Cours » et « Objectifs » pour un élève
  $$('#lgTabs [data-lgtab]').forEach(b => { const t = b.dataset.lgtab; b.classList.toggle('hidden', cur ? t === 'activity' : (t === 'lessons' || t === 'goals')); });
  $('#lgTabs').style.gridTemplateColumns = `repeat(${cur ? 4 : 3},minmax(0,1fr))`;
  const head = $('#stuHead');
  if (!cur) { head.classList.add('hidden'); return; }
  const last = (cur.lessons || []).slice().sort((a, b) => b.d.localeCompare(a.d))[0], goals = (cur.goals || []).filter(g => !g.done);
  head.classList.remove('hidden');
  head.innerHTML = `<div class="flex items-start gap-3"><div class="w-11 h-11 rounded-full bg-gradient-to-br from-red-600 to-rose-700 grid place-items-center font-extrabold text-lg shrink-0">${esc(cur.name.slice(0, 1).toUpperCase())}</div>
    <div class="min-w-0 flex-1"><div class="font-bold">${esc(cur.name)}</div><div class="text-[12px] text-white/50">${cur.since ? `Élève depuis ${new Date(cur.since).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}` : ''}${cur.info ? ' · ' + esc(cur.info) : ''}</div>
    <div class="text-[12px] text-white/60 mt-1">${last ? `Dernier cours : ${frDate(last.d)}` : 'Pas encore de cours noté'} · ${goals.length} objectif${goals.length > 1 ? 's' : ''} en cours</div>
    ${last && last.hw ? `<div class="mt-2 rounded-xl bg-amber-500/10 border border-amber-400/30 px-3 py-2 text-[13px]"><span class="font-semibold text-amber-200">Devoirs :</span> ${esc(last.hw)}</div>` : ''}</div>
    <button data-stuedit class="text-white/45 hover:text-white text-xs font-semibold shrink-0">Modifier</button></div>`;
}
function renderLessons() {
  const cur = stuCur(); if (!cur) return;
  const ls = (cur.lessons || []).slice().sort((a, b) => b.d.localeCompare(a.d) || b.id.localeCompare(a.id));
  $('#stuLessonDate').value = $('#stuLessonDate').value || today();
  $('#stuLessons').innerHTML = ls.map(l => `<li class="card p-3.5">
    <div class="flex items-center gap-2"><div class="font-bold text-sm flex-1">${esc(frDate(l.d))}</div><button data-lesdel="${esc(l.id)}" class="text-[11px] text-white/35 hover:text-rose-300">Supprimer</button></div>
    ${l.seen ? `<div class="text-[13px] mt-1.5 whitespace-pre-line"><span class="text-white/45">Vu en cours :</span> ${esc(l.seen)}</div>` : ''}
    ${l.hw ? `<div class="text-[13px] mt-1 whitespace-pre-line"><span class="text-amber-200/80">Devoirs :</span> ${esc(l.hw)}</div>` : ''}
  </li>`).join('') || '<li class="text-sm text-white/45 text-center py-6">Aucun cours noté pour l\'instant.</li>';
}
function renderGoals() {
  const cur = stuCur(); if (!cur) return;
  const t = today(), gs = (cur.goals || []).slice().sort((a, b) => (a.done - b.done) || (a.due || '9').localeCompare(b.due || '9'));
  $('#stuGoals').innerHTML = gs.map(g => { const late = !g.done && g.due && g.due < t; return `<li class="card p-3 flex items-center gap-3 ${g.done ? 'opacity-60' : ''}">
    <button data-goal="${esc(g.id)}" class="w-7 h-7 rounded-lg border shrink-0 grid place-items-center ${g.done ? 'bg-red-600 border-transparent' : 'border-white/25'}" aria-label="${g.done ? 'Marquer non atteint' : 'Marquer atteint'}">${g.done ? '✓' : ''}</button>
    <div class="min-w-0 flex-1"><div class="text-sm font-semibold ${g.done ? 'line-through' : ''}">${esc(g.t)}</div>${g.due ? `<div class="text-[12px] ${late ? 'text-rose-300' : 'text-white/45'}">${late ? 'En retard · ' : ''}pour le ${esc(frDate(g.due))}</div>` : ''}</div>
    <button data-goaldel="${esc(g.id)}" class="text-[11px] text-white/35 hover:text-rose-300">Suppr.</button></li>`; }).join('') || '<li class="text-sm text-white/45 text-center py-6">Aucun objectif pour l\'instant.</li>';
}
function bindStudents() {
  $('#view-progress').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if ('stu' in d) { stuSelect(d.stu); return; }
    if ('stunew' in d) {
      const name = (prompt('Prénom de l\'élève :') || '').trim(); if (!name) return;
      const s = { id: 's' + Date.now().toString(36), name: name.slice(0, 40), since: Date.now(), info: '', lessons: [], goals: [] };
      stuSaveAll([...stuAll(), s]); stuSelect(s.id); toast(`${s.name} ajouté à tes élèves`); return;
    }
    if ('stuedit' in d) {
      const cur = stuCur(); if (!cur) return;
      const act = prompt(`Modifier ${cur.name} :\n• tape un nouveau prénom pour le renommer\n• ou « niveau : … » pour une info (ex. niveau : débutant, guitare folk)\n• ou SUPPRIMER pour retirer l'élève et tout son suivi`, cur.name); if (act == null) return;
      const v = act.trim();
      if (v === 'SUPPRIMER') {
        if (!confirm(`Supprimer ${cur.name}, ses cours, objectifs, morceaux et exercices ?`)) return;
        stuSaveAll(stuAll().filter(s => s.id !== cur.id)); localStorage.removeItem('st_learn@' + cur.id); localStorage.removeItem('st_exo@' + cur.id); stuSelect(''); return;
      }
      const m = /^niveau\s*:\s*(.*)$/i.exec(v);
      stuUpdate(s => { if (m) s.info = m[1].slice(0, 80); else if (v) s.name = v.slice(0, 40); }); renderProgress(); return;
    }
    if (b.id === 'stuLessonAdd') {
      const seen = $('#stuSeen').value.trim(), hw = $('#stuHw').value.trim(); if (!seen && !hw) { $('#stuSeen').focus(); return; }
      stuUpdate(s => { s.lessons = [...(s.lessons || []), { id: 'l' + Date.now().toString(36), d: $('#stuLessonDate').value || today(), seen, hw }]; });
      $('#stuSeen').value = ''; $('#stuHw').value = ''; $('#stuLessonDate').value = today(); toast('Cours enregistré'); renderProgress(); return;
    }
    if (d.lesdel) { if (!confirm('Supprimer ce cours du journal ?')) return; stuUpdate(s => { s.lessons = s.lessons.filter(l => l.id !== d.lesdel); }); renderProgress(); return; }
    if (b.id === 'stuGoalAdd') {
      const t = $('#stuGoalT').value.trim(); if (!t) { $('#stuGoalT').focus(); return; }
      stuUpdate(s => { s.goals = [...(s.goals || []), { id: 'g' + Date.now().toString(36), t: t.slice(0, 160), due: $('#stuGoalDue').value || '', done: false }]; });
      $('#stuGoalT').value = ''; $('#stuGoalDue').value = ''; renderProgress(); return;
    }
    if (d.goal) { stuUpdate(s => { const g = s.goals.find(x => x.id === d.goal); if (g) { g.done = !g.done; if (g.done) toast('Objectif atteint 🎉'); } }); renderProgress(); return; }
    if (d.goaldel) { stuUpdate(s => { s.goals = s.goals.filter(x => x.id !== d.goaldel); }); renderProgress(); return; }
  });
}


/* =====================================================================
   RECHERCHE YOUTUBE DANS L'APPLI : choisir une vidéo remplit le lien tout seul
   (API YouTube Data v3, clé publique du projet Firebase, réservée au site)
   ===================================================================== */
const YTS = { k: null, q: '' };
function ytsOpen(kind) {
  const song = lgSong(LG.open); if (!song) return;
  YTS.k = kind; YTS.q = (song.title + ' ' + (song.artist || '') + (kind === 'bt' ? ' backing track' : '')).trim();
  let m = $('#ytsModal');
  if (!m) {
    m = document.createElement('div'); m.id = 'ytsModal';
    m.className = 'fixed inset-0 z-[70] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4';
    m.innerHTML = `<div class="w-full sm:max-w-xl max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-[#111013] border border-white/10 overflow-hidden" role="dialog" aria-modal="true" aria-labelledby="ytsTitle">
      <div class="p-4 border-b border-white/10"><div class="flex items-center gap-2"><h3 id="ytsTitle" class="font-bold flex-1">Choisir une vidéo</h3><button data-yts="close" class="w-9 h-9 rounded-full bg-white/5 text-lg" aria-label="Fermer">×</button></div>
        <form id="ytsForm" class="flex gap-2 mt-3"><input id="ytsQ" type="search" class="inp flex-1 min-w-0" autocomplete="off"><button class="h-[46px] px-4 rounded-xl bg-gradient-to-r from-red-600 to-rose-600 text-white text-sm font-bold">Chercher</button></form></div>
      <div id="ytsRes" class="overflow-y-auto p-3 space-y-2"></div></div>`;
    document.body.appendChild(m);
    m.addEventListener('click', ytsClick);
    $('#ytsForm').addEventListener('submit', e => { e.preventDefault(); YTS.q = $('#ytsQ').value.trim(); ytsSearch(); });
  }
  $('#ytsTitle').textContent = kind === 'bt' ? 'Choisir une backing track' : 'Choisir une vidéo de référence';
  $('#ytsQ').value = YTS.q; m.classList.remove('hidden'); document.body.style.overflow = 'hidden';
  ytsSearch();
}
function ytsClose() { const m = $('#ytsModal'); if (m) { m.classList.add('hidden'); $('#ytsRes').innerHTML = ''; } document.body.style.overflow = ''; }
async function ytsSearch() {
  const box = $('#ytsRes'); if (!YTS.q) return;
  box.innerHTML = '<p class="text-sm text-white/50 text-center py-8">Recherche…</p>';
  try {
    const u = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=10&safeSearch=none&q=${encodeURIComponent(YTS.q)}&key=${FIREBASE_CONFIG.apiKey}`;
    const r = await fetch(u), j = await r.json();
    if (!r.ok) throw new Error((j.error && j.error.message) || r.status);
    const items = (j.items || []).filter(x => x.id && x.id.videoId);
    const dec = s => { const t = document.createElement('textarea'); t.innerHTML = s || ''; return t.value; };
    box.innerHTML = items.map(x => `<div class="rounded-2xl border border-white/10 bg-black/30 overflow-hidden">
      <div data-ytsprev="${x.id.videoId}" class="aspect-video bg-black relative cursor-pointer"><img src="${esc(x.snippet.thumbnails.medium ? x.snippet.thumbnails.medium.url : '')}" alt="" class="w-full h-full object-cover opacity-80" loading="lazy"><span class="absolute inset-0 grid place-items-center"><span class="w-12 h-12 rounded-full bg-red-600/90 grid place-items-center text-xl text-white">▶</span></span></div>
      <div class="p-3 flex items-center gap-2"><div class="min-w-0 flex-1"><div class="text-sm font-semibold line-clamp-2">${esc(dec(x.snippet.title))}</div><div class="text-[12px] text-white/45 truncate">${esc(dec(x.snippet.channelTitle))}</div></div>
      <button data-ytspick="${x.id.videoId}" class="shrink-0 h-10 px-4 rounded-xl bg-gradient-to-r from-red-600 to-rose-600 text-white text-sm font-bold">Choisir</button></div></div>`).join('') || '<p class="text-sm text-white/50 text-center py-8">Aucune vidéo trouvée.</p>';
  } catch (e) {
    // Recherche intégrée indisponible : on ouvre YouTube, puis on colle le lien copié
    box.innerHTML = `<div class="text-sm text-white/65 p-2 space-y-3"><p>La recherche dans l'appli n'est pas disponible pour le moment.</p>
      <a target="_blank" rel="noopener" href="https://www.youtube.com/results?search_query=${encodeURIComponent(YTS.q)}" class="h-11 rounded-xl border border-white/15 bg-white/5 font-semibold grid place-items-center">1. Ouvrir la recherche sur YouTube ↗</a>
      <p class="text-[12px] text-white/45">Sur la vidéo choisie : Partager → Copier le lien, puis reviens ici.</p>
      <button data-yts="paste" class="w-full h-11 rounded-xl bg-gradient-to-r from-red-600 to-rose-600 text-white font-bold">2. Coller le lien copié</button></div>`;
  }
}
function ytsPick(url) {
  if (!ytId(url)) { toast('Ce lien YouTube n\'est pas reconnu'); return; }
  const id = LG.open, r = lgGet(id, lgSong(id)); r[YTS.k] = url; LG.play = null; lgPut(id, r, false);
  ytsClose(); renderProgress(); toast(YTS.k === 'bt' ? 'Backing track ajoutée' : 'Vidéo ajoutée');
}
async function ytsClick(e) {
  if (e.target.id === 'ytsModal') return ytsClose();
  const t = e.target.closest('[data-yts],[data-ytspick],[data-ytsprev]'); if (!t) return; const d = t.dataset;
  if (d.yts === 'close') return ytsClose();
  if (d.ytspick) return ytsPick('https://youtu.be/' + d.ytspick);
  if (d.ytsprev) { t.innerHTML = `<iframe class="w-full h-full" src="https://www.youtube-nocookie.com/embed/${d.ytsprev}?autoplay=1&rel=0" title="Aperçu" allow="autoplay; encrypted-media; fullscreen" allowfullscreen></iframe>`; delete t.dataset.ytsprev; t.classList.remove('cursor-pointer'); return; }
  if (d.yts === 'paste') {
    try { const txt = (await navigator.clipboard.readText()).trim(); const m = /https?:\/\/\S+/.exec(txt); ytsPick(m ? m[0] : txt); }
    catch (err) { toast('Impossible de lire le presse-papiers : colle le lien dans la case à la main'); ytsClose(); }
  }
}
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#ytsModal') && !$('#ytsModal').classList.contains('hidden')) ytsClose(); });
