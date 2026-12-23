/* =====================================================================
   TRANSPOSITION, CAPO, BIBLIOTHÈQUE, PARTAGE
   ===================================================================== */
const QIV = { maj: [0, 4, 7], m: [0, 3, 7], '7': [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], sus4: [0, 5, 7], sus2: [0, 2, 7], add9: [0, 2, 4, 7], '6': [0, 4, 7, 9], m6: [0, 3, 7, 9], '9': [0, 2, 4, 7, 10], m9: [0, 2, 3, 7, 10], dim: [0, 3, 6], dim7: [0, 3, 6, 9], m7b5: [0, 3, 6, 10], aug: [0, 4, 8], '7sus4': [0, 5, 7, 10], '5': [0, 7] };
const XNAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
function xpose(sym, n) {
  n = ((n % 12) + 12) % 12;
  if (!n || sym === '—') return sym;
  const m = /^([A-G][#b♯♭]?)(.*)$/.exec(String(sym).trim()); if (!m) return sym;
  let rest = m[2], bass = '';
  const sl = rest.lastIndexOf('/');
  if (sl >= 0 && /^[A-G][#b♯♭]?$/.test(rest.slice(sl + 1))) { bass = rest.slice(sl + 1); rest = rest.slice(0, sl); }
  const nm = r => { const p = parsePc(r); return p ? XNAMES[(p.pc + n) % 12] : r; };
  return nm(m[1]) + rest + (bass ? '/' + nm(bass) : '');
}
const sv = () => (song && song.view) || { t: 0, capo: 0 };
const soundOf = c => xpose(c, sv().t);                 // ce qui sonne (backing, lecture)
const shapeOf = c => xpose(c, sv().t - sv().capo);     // ce que l'on joue avec le capo
const capoShape = c => xpose(c, -sv().capo);           // accord sonnant → forme au capo
function keyOf(k, t) { const p = parsePc(k || ''); return p ? XNAMES[(p.pc + t + 120) % 12] + String(k).slice(p.len) : k; }

const LIB_KEY = 'st_library';
const songId = s => `${s.title}|${s.artist}`.toLowerCase().replace(/\s+/g, ' ').trim();
function libAll() { try { return JSON.parse(store.get(LIB_KEY, '[]')) || []; } catch (e) { return []; } }
function libWrite(a) { try { localStorage.setItem(LIB_KEY, JSON.stringify(a)); return true; } catch (e) { toast('Mémoire pleine : supprime quelques morceaux dans Setlist'); return false; } }
function libSave(s) {
  if (!s || !s.title) return;
  const a = libAll(), id = songId(s), i = a.findIndex(x => x.id === id), e = { id, at: Date.now(), song: s };
  if (i >= 0) a.splice(i, 1);
  a.unshift(e); libWrite(a.slice(0, 80)); store.set('st_last_song', id);
}
function libGet(id) { const e = libAll().find(x => x.id === id); return e ? e.song : null; }
function revive(raw) { const s = normalizeSong(raw); if (raw && raw.view) s.view = { t: raw.view.t || 0, capo: raw.view.capo || 0 }; if (raw && raw.checked) s.checked = true; if (raw && raw.bpm && !raw.bpmGuess) delete s.bpmGuess; return s; }
function openSong(id) {
  const raw = libGet(id); if (!raw) { toast('Morceau introuvable'); return; }
  if (BT.running) btStop(); stopGrid();
  loadSong(revive(raw)); store.set('st_last_song', id);
  setView('analyzer'); try { history.replaceState(null, '', '#analyseur'); } catch (e) {}
}
function setSongView(t, capo) {
  song.view = { t: clamp(t, -11, 11), capo: clamp(capo, 0, 11) };
  libSave(song);
  const wasBt = BT.running; if (wasBt) btStop(); stopGrid();
  renderSong(); btMountAll();
}

/* Barre d'outils du morceau : ton, capo, partage, setlist, scène */
function songToolsHTML() {
  const v = sv(), step = (k, val, label) => `<div class="flex items-center rounded-xl bg-black/40 border border-white/10 h-10 shrink-0">
      <span class="text-[11px] text-white/45 pl-2.5 pr-1">${label}</span>
      <button data-${k}="-1" class="w-8 h-full grid place-items-center text-white/70 hover:text-white text-lg font-bold" aria-label="${label} moins">−</button>
      <span class="mono text-sm font-bold w-7 text-center">${k === 'xp' && val > 0 ? '+' + val : val}</span>
      <button data-${k}="1" class="w-8 h-full grid place-items-center text-white/70 hover:text-white text-lg font-bold" aria-label="${label} plus">+</button></div>`;
  const act = (a, icon, label) => `<button data-song-act="${a}" class="h-10 px-3 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-semibold flex items-center gap-1.5 shrink-0"><i data-lucide="${icon}" class="w-4 h-4"></i>${label}</button>`;
  return `<div class="flex flex-wrap items-center gap-2 mt-3">
    ${step('xp', v.t, 'Ton')}${step('capo', v.capo, 'Capo')}
    ${act('share', 'share-2', 'Partager')}${act('setlist', 'list-plus', 'Setlist')}${act('stage', 'presentation', 'Scène')}
  </div>${v.t || v.capo ? `<p class="text-[11px] text-white/45 mt-1.5">${v.t ? `Transposé de ${v.t > 0 ? '+' : ''}${v.t} demi-ton${Math.abs(v.t) > 1 ? 's' : ''} (${esc(keyOf(song.key, v.t))}). ` : ''}${v.capo ? `Capo en case ${v.capo} : les accords affichés sont les formes à jouer.` : ''}</p>` : ''}`;
}

/* Édition de la grille */
function editSection(i, btn) {
  const sec = song.sections[i], card = btn.closest('.card'), grid = card.querySelector('.grid');
  const inp = (val, b) => `<input data-edit-bar="${b}" value="${esc(val)}" class="inp mono text-center !px-1 !py-2 text-sm" aria-label="Mesure ${b + 1}" autocomplete="off" autocapitalize="characters" spellcheck="false">`;
  grid.innerHTML = sec.bars.map((bar, b) => inp(barChords(bar).map(shapeOf).join(' '), b)).join('');
  btn.classList.add('hidden');
  const tools = document.createElement('div');
  tools.className = 'flex flex-wrap items-center gap-2 mt-2';
  tools.innerHTML = `<button data-ed="add" class="chip-btn sm">+ mesure</button><button data-ed="del" class="chip-btn sm">− mesure</button>
    <span class="text-[11px] text-white/40 flex-1 min-w-[140px]">Plusieurs accords par mesure : séparez-les par un espace.</span>
    <button data-ed="cancel" class="chip-btn sm">Annuler</button><button data-ed="save" class="h-9 px-4 rounded-lg bg-gradient-to-r from-red-600 to-rose-600 text-white text-xs font-bold">Enregistrer</button>`;
  grid.after(tools);
  tools.addEventListener('click', e => {
    const a = e.target.closest('[data-ed]'); if (!a) return;
    const n = grid.querySelectorAll('[data-edit-bar]').length;
    if (a.dataset.ed === 'add') grid.insertAdjacentHTML('beforeend', inp('', n));
    else if (a.dataset.ed === 'del' && n > 1) grid.lastElementChild.remove();
    else if (a.dataset.ed === 'cancel') { renderSong(); btMountAll(); }
    else if (a.dataset.ed === 'save') {
      const back = -(sv().t - sv().capo);
      sec.bars = $$('[data-edit-bar]', grid).map(x => x.value.trim().split(/\s+/).filter(Boolean).map(c => parseChord(c) ? xpose(c, back) : c).join(' '));
      libSave(song); renderSong(); btMountAll(); toast('Grille enregistrée');
    }
  });
  grid.querySelector('input')?.focus();
}

/* Lien de partage : la fiche compressée dans l'adresse */
const SITE_URL = 'https://naaxel.github.io/le-coin-d-alex/';
const b64u = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
async function packSong(s) {
  const json = JSON.stringify(s);
  if (window.CompressionStream) {
    const st = new Blob([json]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    return 'z' + b64u(new Uint8Array(await new Response(st).arrayBuffer()));
  }
  return 'j' + b64u(new TextEncoder().encode(json));
}
async function unpackSong(str) {
  let b = str.slice(1).replace(/-/g, '+').replace(/_/g, '/'); while (b.length % 4) b += '=';
  const u8 = Uint8Array.from(atob(b), c => c.charCodeAt(0));
  if (str[0] === 'z') return JSON.parse(await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text());
  return JSON.parse(new TextDecoder().decode(u8));
}
async function shareSong() {
  const base = /github\.io$|localhost$/.test(location.hostname) ? location.origin + location.pathname : SITE_URL;
  const url = base + '#morceau=' + await packSong(song);
  const title = `${song.title} — ${song.artist}`;
  try { if (navigator.share) { await navigator.share({ title, text: `Grille de « ${song.title} » sur Le coin d'Alex`, url }); return; } }
  catch (e) { if (e && e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(url); toast('Lien copié : envoie-le à ton groupe'); }
  catch (e) { window.prompt('Copie ce lien :', url); }
}
async function importFromHash() {
  const m = /^#morceau=(.+)$/.exec(location.hash); if (!m) return false;
  try { const s = revive(await unpackSong(m[1])); loadSong(s); libSave(s); toast(`Morceau reçu : ${s.title}`); }
  catch (e) { toast('Ce lien de morceau est illisible'); }
  try { history.replaceState(null, '', '#analyseur'); } catch (e) {}
  setView('analyzer');
  return true;
}

/* =====================================================================
   SETLIST + MODE SCÈNE
   ===================================================================== */
const SL = (() => { try { const d = JSON.parse(store.get('st_setlists', 'null')); if (d && d.lists && d.lists.length) return d; } catch (e) {} return { cur: 's1', lists: [{ id: 's1', name: 'Ma setlist', items: [] }] }; })();
const slSave = () => store.set('st_setlists', JSON.stringify(SL));
const slCur = () => SL.lists.find(l => l.id === SL.cur) || SL.lists[0];
function songMeta(s) { const v = s.view || { t: 0, capo: 0 }; return [`${s.bpm} BPM`, keyOf(s.key, v.t), s.tuning, v.capo ? `capo ${v.capo}` : ''].filter(Boolean).join(' · '); }
function armConfirm(btn, label, fn) {
  if (btn.dataset.armed) { delete btn.dataset.armed; fn(); return; }
  const old = btn.textContent; btn.dataset.armed = '1'; btn.textContent = label;
  setTimeout(() => { if (btn.dataset.armed) { delete btn.dataset.armed; btn.textContent = old; } }, 3000);
}
function renderSetlist() {
  const cur = slCur(), lib = libAll(), byId = Object.fromEntries(lib.map(e => [e.id, e.song]));
  $('#slSelect').innerHTML = SL.lists.map(l => `<option value="${l.id}" ${l.id === cur.id ? 'selected' : ''}>${esc(l.name)} (${l.items.length})</option>`).join('');
  $('#slName').value = cur.name;
  $('#slCount').textContent = cur.items.length ? `${cur.items.length} morceau${cur.items.length > 1 ? 'x' : ''}` : '';
  $('#slItems').innerHTML = cur.items.length ? cur.items.map((id, i) => {
    const s = byId[id];
    return `<li class="flex items-center gap-1.5 rounded-xl bg-black/30 border border-white/10 p-2">
      <span class="mono w-6 text-center text-red-300 text-sm shrink-0">${i + 1}</span>
      <button data-sl-open="${esc(id)}" class="min-w-0 flex-1 text-left" ${s ? '' : 'disabled'}>
        <div class="font-semibold text-sm truncate">${s ? esc(s.title) : 'Morceau supprimé'}</div>
        <div class="text-[11px] text-white/45 truncate">${s ? esc(s.artist + ' · ' + songMeta(s)) : ''}</div></button>
      <button data-sl-stage="${i}" class="w-8 h-8 rounded-lg bg-white/5 text-xs shrink-0" title="Scène à partir d'ici">▶</button>
      <button data-sl-up="${i}" class="w-8 h-8 rounded-lg bg-white/5 shrink-0" aria-label="Monter" ${i ? '' : 'disabled style="opacity:.3"'}>↑</button>
      <button data-sl-down="${i}" class="w-8 h-8 rounded-lg bg-white/5 shrink-0" aria-label="Descendre" ${i < cur.items.length - 1 ? '' : 'disabled style="opacity:.3"'}>↓</button>
      <button data-sl-rm="${i}" class="w-8 h-8 rounded-lg bg-white/5 text-white/60 shrink-0" aria-label="Retirer">✕</button></li>`;
  }).join('') : '<li class="text-sm text-white/45 py-6 text-center">Setlist vide : ajoute des morceaux depuis « Mes morceaux », ou depuis l\'Analyseur avec le bouton Setlist.</li>';
  const f = ($('#slFilter').value || '').toLowerCase();
  const shown = lib.filter(e => !f || (e.song.title + ' ' + e.song.artist).toLowerCase().includes(f));
  $('#slLibrary').innerHTML = shown.length ? shown.map(e => {
    const inSl = cur.items.includes(e.id);
    return `<li class="flex items-center gap-1.5 rounded-xl bg-black/30 border border-white/10 p-2">
      <button data-sl-add="${esc(e.id)}" class="w-9 h-9 rounded-lg ${inSl ? 'bg-emerald-500/15 text-emerald-300' : 'bg-red-600/20 text-red-200'} font-bold shrink-0" aria-label="Ajouter à la setlist" ${inSl ? 'disabled' : ''}>${inSl ? '✓' : '+'}</button>
      <button data-sl-open="${esc(e.id)}" class="min-w-0 flex-1 text-left"><div class="font-semibold text-sm truncate">${esc(e.song.title)}</div><div class="text-[11px] text-white/45 truncate">${esc(e.song.artist + ' · ' + songMeta(e.song))}</div></button>
      <button data-lib-del="${esc(e.id)}" class="h-8 px-2 rounded-lg bg-white/5 text-[11px] text-white/50 shrink-0">Suppr.</button></li>`;
  }).join('') : `<li class="text-sm text-white/45 py-6 text-center">${lib.length ? 'Aucun résultat' : 'Aucun morceau pour l\'instant : analyse un morceau dans l\'Analyseur, il apparaîtra ici.'}</li>`;
}
function bindSetlist() {
  $('#slSelect').addEventListener('change', e => { SL.cur = e.target.value; slSave(); renderSetlist(); });
  $('#slName').addEventListener('change', e => { slCur().name = e.target.value.trim() || 'Setlist'; slSave(); renderSetlist(); });
  $('#slNew').addEventListener('click', () => { const id = 's' + Date.now(); SL.lists.push({ id, name: `Setlist ${SL.lists.length + 1}`, items: [] }); SL.cur = id; slSave(); renderSetlist(); $('#slName').focus(); $('#slName').select(); });
  $('#slDelete').addEventListener('click', e => armConfirm(e.currentTarget, 'Confirmer ?', () => {
    SL.lists = SL.lists.filter(l => l.id !== slCur().id);
    if (!SL.lists.length) SL.lists.push({ id: 's1', name: 'Ma setlist', items: [] });
    SL.cur = SL.lists[0].id; slSave(); renderSetlist();
  }));
  $('#slFilter').addEventListener('input', renderSetlist);
  $('#slStage').addEventListener('click', () => openStage(slCur().items, 0));
  $('#view-setlist').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    const cur = slCur(), d = b.dataset;
    if (d.slOpen) openSong(d.slOpen);
    else if (d.slAdd) { cur.items.push(d.slAdd); slSave(); renderSetlist(); }
    else if (d.slRm !== undefined) { cur.items.splice(+d.slRm, 1); slSave(); renderSetlist(); }
    else if (d.slUp !== undefined) { const i = +d.slUp; [cur.items[i - 1], cur.items[i]] = [cur.items[i], cur.items[i - 1]]; slSave(); renderSetlist(); }
    else if (d.slDown !== undefined) { const i = +d.slDown; [cur.items[i + 1], cur.items[i]] = [cur.items[i], cur.items[i + 1]]; slSave(); renderSetlist(); }
    else if (d.slStage !== undefined) openStage(cur.items, +d.slStage);
    else if (d.libDel) armConfirm(b, 'Sûr ?', () => {
      libWrite(libAll().filter(x => x.id !== d.libDel));
      SL.lists.forEach(l => (l.items = l.items.filter(x => x !== d.libDel))); slSave(); renderSetlist();
    });
  });
}

const ST = { on: false, list: [], i: 0, size: Number(store.get('st_stage_size', '1')) || 1, n: 0, pos: -1 };
function openStage(ids, start) {
  ST.list = ids.filter(id => libGet(id));
  if (!ST.list.length) { toast('Ajoute d\'abord des morceaux à la setlist'); return; }
  ST.i = clamp(start || 0, 0, ST.list.length - 1); ST.on = true;
  const el = $('#stage'); el.classList.remove('hidden'); el.classList.add('flex');
  try { const r = document.documentElement.requestFullscreen; if (r) r.call(document.documentElement).catch(() => {}); } catch (e) {}
  keepAwake(true); renderStage();
}
function closeStage() {
  ST.on = false; const el = $('#stage'); el.classList.add('hidden'); el.classList.remove('flex');
  if (M.running) stopMetro();
  try { if (document.fullscreenElement) document.exitFullscreen(); } catch (e) {}
}
function stageGo(d) { const n = ST.i + d; if (n < 0 || n >= ST.list.length) return; if (M.running) stopMetro(); ST.i = n; renderStage(); }
function renderStage() {
  const s = libGet(ST.list[ST.i]); if (!s) return;
  const v = s.view || { t: 0, capo: 0 }, shape = c => xpose(c, v.t - v.capo), z = ST.size;
  $('#stPos').textContent = `${ST.i + 1}/${ST.list.length}`;
  $('#stTitle').textContent = `${s.title} — ${s.artist}`;
  $('#stMeta').textContent = `${s.timeSignature || '4/4'} · ${songMeta(s)}`;
  let k = 0;
  $('#stBody').innerHTML = (s.sections || []).map(sec => `<div class="mb-5">
      <div class="text-red-300 uppercase tracking-wider font-bold" style="font-size:calc(${z} * clamp(.75rem, 2.6vw, 1.1rem))">${esc(sec.name)}</div>
      <div class="grid grid-cols-4 gap-1.5 sm:gap-2 mt-1.5">${sec.bars.map(bar => `<div class="st-bar" data-stb="${k++}" style="font-size:calc(${z} * clamp(.95rem, 4.1vw, 2.3rem))">${barChords(bar).map(c => `<span>${esc(parseChord(c) ? shape(c) : c)}</span>`).join('') || '—'}</div>`).join('')}</div></div>`).join('')
    + (ST.i < ST.list.length - 1 ? `<button id="stNextBig" class="w-full py-4 rounded-2xl border border-white/15 bg-white/5 text-white/70 font-semibold">Suivant : ${esc(libGet(ST.list[ST.i + 1]).title)} ›</button>` : '<div class="text-center text-white/40 py-4">Fin de la setlist</div>');
  ST.n = k; ST.pos = -1;
  stClickLabel();
  $('#stBody').scrollTo(0, 0);
}
function stClickLabel() { $('#stClick').innerHTML = M.running ? '■<span class="hidden sm:inline"> Stop</span>' : '▶<span class="hidden sm:inline"> Clic</span>'; }
function stageBeat(v) {
  if (!ST.on || v.counting || v.beat !== 0 || !ST.n) return;
  ST.pos = (ST.pos + 1) % ST.n;
  $$('#stBody .st-bar.on').forEach(x => x.classList.remove('on'));
  const el = $(`#stBody [data-stb="${ST.pos}"]`);
  if (el) { el.classList.add('on'); el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
}
function bindStage() {
  $('#stClose').addEventListener('click', closeStage);
  $('#stPrev').addEventListener('click', () => stageGo(-1));
  $('#stNext').addEventListener('click', () => stageGo(1));
  $('#stBody').addEventListener('click', e => { if (e.target.closest('#stNextBig')) stageGo(1); });
  $('#stBigger').addEventListener('click', () => { ST.size = Math.min(2, +(ST.size + 0.15).toFixed(2)); store.set('st_stage_size', ST.size); renderStage(); });
  $('#stSmaller').addEventListener('click', () => { ST.size = Math.max(0.6, +(ST.size - 0.15).toFixed(2)); store.set('st_stage_size', ST.size); renderStage(); });
  $('#stClick').addEventListener('click', async () => {
    if (M.running) { stopMetro(); stClickLabel(); $$('#stBody .st-bar.on').forEach(x => x.classList.remove('on')); return; }
    const s = libGet(ST.list[ST.i]); const sig = /^(\d+)\s*\/\s*(\d+)/.exec(s.timeSignature || '');
    if (sig) setSignature(+sig[1], +sig[2], +sig[1] === M.num && +sig[2] === M.den);
    setBpm(s.bpm); ST.pos = -1; await startMetro(); stClickLabel();
  });
  // Pédalier Bluetooth / clavier : flèches et Page suivante
  document.addEventListener('keydown', e => {
    if (!ST.on) return;
    const k = e.key;
    if (['ArrowRight', 'PageDown', 'ArrowDown'].includes(k)) stageGo(1);
    else if (['ArrowLeft', 'PageUp', 'ArrowUp'].includes(k)) stageGo(-1);
    else if (k === 'Escape') closeStage();
    else if (k === ' ') $('#stClick').click();
    else return;
    e.preventDefault(); e.stopPropagation();
  }, true);
  let sx = 0, sy = 0;
  $('#stBody').addEventListener('touchstart', e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  $('#stBody').addEventListener('touchend', e => { const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; if (Math.abs(dx) > 90 && Math.abs(dy) < 60) stageGo(dx < 0 ? 1 : -1); }, { passive: true });
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && ST.on && window.innerWidth > 900) {} });
}

/* =====================================================================
   BACKING : boucle qui accélère + jeu au clavier MIDI
   ===================================================================== */
BT.acc = Object.assign({ on: false, step: 2, to: 0 }, (() => { try { return JSON.parse(store.get('st_bt_acc', '{}')); } catch (e) { return {}; } })());
function btLoopDone() {
  if (!BT.acc.on || !song) return;
  const to = BT.acc.to || song.bpm + 20;
  if (M.bpm < to) { setBpm(Math.min(to, M.bpm + (BT.acc.step || 2))); toast(`Tempo : ${M.bpm} BPM`); }
}
const BTK = { hits: 0, total: 0, cur: null, ok: false, played: false, last: null };
function btChordPcs(sym) { const ch = parseChord(sym); if (!ch) return null; const s = new Set((QIV[ch.quality] || QIV.maj).map(x => (ch.root + x) % 12)); if (ch.bass != null) s.add(ch.bass); return s; }
function btKeyCheck() {
  if (!BT.running || !BTK.cur || typeof heldMidis !== 'function') return;
  const hm = heldMidis();
  if (hm.length) {
    const set = new Set(hm.map(m => m % 12)), t = btChordPcs(BTK.cur);
    const ok = !!t && set.size >= Math.min(3, t.size) && [...set].every(p => t.has(p));
    BTK.played = true; if (ok) BTK.ok = true; BTK.last = { ok, hm };
  } else BTK.last = null;
  renderBtKeys();
}
function btKeysChord(sym) {
  if (BTK.cur && BTK.played) { BTK.total++; if (BTK.ok) BTK.hits++; }
  Object.assign(BTK, { cur: sym, ok: false, played: false }); btKeyCheck(); renderBtKeys();
}
function renderBtKeys() {
  const connected = typeof P !== 'undefined' && P.midi && midiInputs().length;
  let html;
  if (!connected && !BTK.total && !(BTK.last)) html = `<span>🎹 Avec un clavier MIDI, joue les accords en même temps : l'app vérifie chaque accord.</span> <button data-bt="midi" class="text-red-300 hover:text-red-200 font-semibold underline underline-offset-2">Connecter</button>`;
  else {
    const L = BTK.last, d = L && detectChord(L.hm);
    const now = !BT.running ? 'Lance le backing et joue les accords' : L ? (L.ok ? `<b class="text-emerald-400">✓ ${esc(BTK.cur)}</b>` : `<b class="text-rose-300">✗ ${d ? esc(chordSym(d.pc, d.type)) : 'notes fausses'}</b> → ${esc(BTK.cur)}`) : `🎹 Joue ${esc(BTK.cur || '…')}`;
    html = `${now}${BTK.total ? ` <span class="mono text-white/45">· justesse ${BTK.hits}/${BTK.total}</span>` : ''}`;
  }
  $$('[data-bt-keys]').forEach(el => (el.innerHTML = html));
}

/* =====================================================================
   GUITARE : dictionnaire, oreille, changements chronométrés
   ===================================================================== */
const G_QUALS = [['maj', 'Majeur', ''], ['m', 'Mineur', 'm'], ['7', '7', '7'], ['maj7', 'maj7', 'maj7'], ['m7', 'm7', 'm7'], ['sus2', 'sus2', 'sus2'], ['sus4', 'sus4', 'sus4'], ['add9', 'add9', 'add9'], ['6', '6', '6'], ['m6', 'm6', 'm6'], ['9', '9', '9'], ['dim', 'dim', 'dim'], ['dim7', 'dim7', 'dim7'], ['m7b5', 'm7♭5', 'm7b5'], ['aug', 'aug', 'aug']];
const GQ = Object.fromEntries(G_QUALS.map(q => [q[0], q]));
const GV = { mode: store.get('st_g_mode', 'chords'), root: +store.get('st_g_root', '0'), q: store.get('st_g_q', 'maj'), pos: [] };
if (!GQ[GV.q]) GV.q = 'maj';
function genVoicings(root, q, O = OPEN_MIDI) {
  const iv = QIV[q]; if (!iv) return [];
  const pcs = new Set(iv.map(x => (root + x) % 12)), need = new Set(pcs);
  if (iv.length >= 4 && iv.includes(7)) need.delete((root + 7) % 12);
  const out = [], seen = new Set();
  const add = (fr, mn) => { const k = fr.join(); if (seen.has(k)) return; seen.add(k); out.push({ frets: fr, mn }); };
  const v0 = getVoicing(parseChord(XNAMES[root] + GQ[q][2]));
  if (v0 && O === OPEN_MIDI) { const f = v0.frets.filter(x => x !== null && x > 0); add(v0.frets.slice(), f.length ? Math.min(...f) : 0); }
  for (let base = 0; base <= 12; base++) {
    const opts = O.map(o => { const a = [null]; if (base <= 3 && pcs.has(o % 12)) a.push(0); for (let f = Math.max(base, 1); f <= base + 3; f++) if (pcs.has((o + f) % 12)) a.push(f); return a; });
    let best = null; const cur = new Array(6);
    const evalv = () => {
      const first = cur.findIndex(f => f !== null); if (first < 0 || first > 2) return;
      for (let i = first; i < 6; i++) if (cur[i] === null) return;
      if ((O[first] + cur[first]) % 12 !== root) return;
      const have = new Set(); for (let i = first; i < 6; i++) have.add((O[i] + cur[i]) % 12);
      for (const p of need) if (!have.has(p)) return;
      const fretted = cur.filter(f => f !== null && f > 0); if (!fretted.length) return;
      const mn = Math.min(...fretted), mx = Math.max(...fretted); if (mx - mn > 3) return;
      if (cur.includes(0) && mx > 4) return; // cordes à vide seulement près du sillet
      let fingers = fretted.length;
      if (fingers > 4) {
        const idx = cur.map((f, i) => (f === mn ? i : -1)).filter(i => i >= 0), from = idx[0], to = idx[idx.length - 1];
        if (!cur.slice(from, to + 1).every(f => f !== null && f >= mn)) return;
        fingers = fretted.length - idx.length + 1; if (fingers > 4) return;
      }
      const score = -3 * (6 - first) + 0.35 * mn + 0.6 * (mx - mn) - (cur.includes(0) ? 0.8 : 0);
      if (!best || score < best.score) best = { fr: cur.slice(), score, mn };
    };
    const rec = si => { if (si === 6) { evalv(); return; } for (const f of opts[si]) { cur[si] = f; rec(si + 1); } };
    rec(0);
    if (best) add(best.fr, best.mn);
  }
  const res = [], mns = new Set();
  out.forEach((v, i) => { if (i === 0 || !mns.has(v.mn)) { mns.add(v.mn); res.push(v); } });
  return [res[0], ...res.slice(1).sort((a, b) => a.mn - b.mn)].filter(Boolean).slice(0, 6);
}
function renderGuitarChords() {
  $('#gRoots').innerHTML = XNAMES.map((n, i) => `<button data-groot="${i}" style="min-width:0" class="chip-btn sm px-0 ${i === GV.root ? 'on' : ''}">${n}</button>`).join('');
  $('#gQuals').innerHTML = G_QUALS.map(([k, l]) => `<button data-gq="${k}" class="chip-btn sm ${k === GV.q ? 'on' : ''}">${l}</button>`).join('');
  const sym = XNAMES[GV.root] + GQ[GV.q][2];
  $('#gSym').textContent = sym;
  $('#gNotes').textContent = QIV[GV.q].map(x => XNAMES[(GV.root + x) % 12]).join(' · ');
  $('#gFeed').textContent = '';
  renderGuitarPick();
  if (GV.step !== 'chord') { GV.pos = []; return; }
  GV.pos = genVoicings(GV.root, GV.q);
  $('#gPositions').innerHTML = GV.pos.map((v, i) => `<div class="card p-2">
      <div class="text-[11px] text-white/50 mono text-center">${i === 0 ? 'Position conseillée' : v.frets.includes(0) && v.mn <= 3 ? 'Position ouverte' : 'Case ' + v.mn}</div>
      ${chordSVG(Object.assign({ frets: v.frets }, fingering(v.frets)))}
      <button data-gplay="${i}" class="w-full h-8 mt-1 rounded-lg bg-white/5 border border-white/10 text-xs font-semibold hover:bg-white/10">▶ Écouter</button></div>`).join('') || '<p class="text-sm text-white/45">Aucune position trouvée.</p>';
}
function chromaVerdict(chroma, target) {
  const max = Math.max(...chroma), st = chroma.map(v => v / max);
  const inT = [...target].every(pc => st[pc] >= 0.3);
  const outE = st.reduce((s, v, pc) => s + (target.has(pc) ? 0 : v), 0), inE = [...target].reduce((s, pc) => s + st[pc], 0);
  const top = st.map((v, pc) => [v, pc]).sort((a, b) => b[0] - a[0]).slice(0, target.size).map(x => x[1]);
  return { ok: inT && outE < inE * 0.8, top };
}
async function guitarMic() {
  const fp = document.permissionsPolicy || document.featurePolicy, fb = $('#gFeed');
  if (fp && fp.allowsFeature && !fp.allowsFeature('microphone')) { fb.innerHTML = '<span class="text-amber-300">Le micro est bloqué : autorise-le dans le navigateur (icône à gauche de l\'adresse).</span>'; return; }
  const btn = $('#gMic'); btn.disabled = true; btn.textContent = 'Gratte et laisse sonner…';
  try {
    const ch = await listenChroma(2000);
    if (!ch) { fb.innerHTML = '<span class="text-amber-300">Je n\'entends rien : gratte plus fort ou rapproche le téléphone.</span>'; return; }
    const r = chromaVerdict(ch, new Set(QIV[GV.q].map(x => (GV.root + x) % 12)));
    fb.innerHTML = r.ok ? `<span class="text-emerald-400">✓ C'est bien ${esc($('#gSym').textContent)} !</span>` : `<span class="text-rose-300">✗ J'entends plutôt ${esc(r.top.map(p => XNAMES[p]).join(' · '))}. Vérifie l'accordage et que chaque corde sonne.</span>`;
  } catch (e) { fb.innerHTML = '<span class="text-amber-300">Micro indisponible : autorise-le dans le navigateur.</span>'; }
  finally { btn.disabled = false; btn.innerHTML = '<i data-lucide="mic" class="w-4 h-4"></i>Vérifier au micro'; icons(); }
}

const EAR_IV = [[1, '2de mineure'], [2, '2de majeure'], [3, '3ce mineure'], [4, '3ce majeure'], [5, '4te juste'], [6, 'Triton'], [7, '5te juste'], [8, '6te mineure'], [9, '6te majeure'], [10, '7e mineure'], [11, '7e majeure'], [12, 'Octave']];
const EAR_CH = [['maj', 'Majeur'], ['m', 'Mineur'], ['7', 'Septième'], ['maj7', 'Septième majeure'], ['m7', 'Mineur 7'], ['dim', 'Diminué'], ['aug', 'Augmenté'], ['sus4', 'sus4']];
const EAR = { mode: store.get('st_ear_mode', 'iv'), level: store.get('st_ear_level', '1'), q: null, ok: 0, n: 0, done: false };
const earChoices = () => EAR.mode === 'iv'
  ? EAR_IV.filter(x => EAR.level === '2' || [3, 4, 5, 7, 12].includes(x[0]))
  : EAR_CH.filter(x => EAR.level === '2' || ['maj', 'm', '7', 'dim'].includes(x[0]));
function renderEar() {
  $$('[data-emode]').forEach(b => b.classList.toggle('on', b.dataset.emode === EAR.mode));
  $$('[data-elevel]').forEach(b => b.classList.toggle('on', b.dataset.elevel === EAR.level));
  $('#eScore').textContent = EAR.n ? `${EAR.ok}/${EAR.n}` : '';
  $('#eAnswers').innerHTML = earChoices().map(([v, l]) => `<button data-ear="${v}" class="h-12 rounded-xl border border-white/15 bg-white/5 text-sm font-semibold hover:bg-white/10">${l}</button>`).join('');
  $('#eQ').textContent = EAR.mode === 'iv' ? 'Quel intervalle entends-tu ?' : 'Quel type d\'accord entends-tu ?';
}
function earNew() {
  const c = earChoices(), pick = c[Math.floor(Math.random() * c.length)];
  EAR.q = { v: String(pick[0]), label: pick[1], root: 52 + Math.floor(Math.random() * 12) }; EAR.done = false;
  $('#eFeed').textContent = ''; $('#eNext').classList.add('hidden');
  $$('[data-ear]').forEach(b => { b.disabled = false; b.style.borderColor = ''; b.style.background = ''; });
  earPlay();
}
async function earPlay() {
  if (!EAR.q) return earNew();
  await pianoReady(); const t = A.ctx.currentTime + 0.05, r = EAR.q.root;
  if (EAR.mode === 'iv') { const s = +EAR.q.v; pPlayNote(r, t, 0.8, 0.8); pPlayNote(r + s, t + 0.7, 0.9, 0.8); pPlayNote(r, t + 1.6, 1.6, 0.6); pPlayNote(r + s, t + 1.6, 1.6, 0.6); }
  else playChord(QIV[EAR.q.v].map(x => r + x), true);
}
function earAnswer(b) {
  if (!EAR.q || EAR.done) return;
  EAR.done = true; EAR.n++;
  const ok = b.dataset.ear === EAR.q.v; if (ok) EAR.ok++;
  $$('[data-ear]').forEach(x => { x.disabled = true; if (x.dataset.ear === EAR.q.v) { x.style.borderColor = 'rgba(52,211,153,.7)'; x.style.background = 'rgba(16,185,129,.15)'; } });
  if (!ok) { b.style.borderColor = 'rgba(244,63,94,.7)'; b.style.background = 'rgba(244,63,94,.12)'; }
  $('#eFeed').innerHTML = ok ? '<span class="text-emerald-400">✓ Bravo !</span>' : `<span class="text-rose-300">✗ C'était : ${esc(EAR.q.label)}</span>`;
  $('#eScore').textContent = `${EAR.ok}/${EAR.n}`;
  if (ok) setTimeout(() => { if (GV.mode === 'ear' && EAR.done) earNew(); }, 1100); else $('#eNext').classList.remove('hidden');
}

const CH_LIST = ['C', 'G', 'D', 'A', 'E', 'Am', 'Em', 'Dm', 'F', 'Bm', 'Bb', 'F#m', 'C7', 'G7', 'D7', 'A7', 'E7', 'B7', 'Cmaj7', 'Fmaj7', 'Am7', 'Em7', 'Dm7'];
const CHG = { a: store.get('st_chg_a', 'C'), b: store.get('st_chg_b', 'G'), state: 'idle', n: 0, end: 0, timer: 0 };
function chgHist() { try { return JSON.parse(store.get('st_changes', '{}')) || {}; } catch (e) { return {}; } }
function renderChanges() {
  const opts = v => CH_LIST.map(c => `<option ${c === v ? 'selected' : ''}>${c}</option>`).join('');
  $('#cA').innerHTML = opts(CHG.a); $('#cB').innerHTML = opts(CHG.b);
  $('#cDiags').innerHTML = [CHG.a, CHG.b].map(c => `<div class="card p-2"><div class="mono font-bold text-center">${c}</div>${chordSVG(getVoicing(parseChord(c)))}</div>`).join('');
  const key = CHG.a + '→' + CHG.b, h = chgHist()[key] || [];
  $('#cBest').textContent = h.length ? `Record : ${Math.max(...h.map(x => x.n))} / min` : '';
  const last = h.slice(-12), mx = Math.max(1, ...last.map(x => x.n));
  $('#cHist').innerHTML = last.length ? `<div class="flex items-end gap-1.5 h-24">${last.map(x => `<div class="flex-1 flex flex-col items-center justify-end gap-1 h-full"><span class="mono text-[10px] text-white/60">${x.n}</span><div class="w-full rounded-t-md bg-gradient-to-t from-red-700 to-rose-500" style="height:${Math.max(6, x.n / mx * 70)}%"></div></div>`).join('')}</div><div class="flex justify-between text-[10px] text-white/35 mt-1"><span>${new Date(last[0].d).toLocaleDateString('fr-FR')}</span><span>${new Date(last[last.length - 1].d).toLocaleDateString('fr-FR')}</span></div>`
    : '<p class="text-xs text-white/40">Fais un premier essai : tes résultats s\'afficheront ici, jour après jour.</p>';
}
function chgTick() {
  const left = Math.max(0, CHG.end - performance.now());
  $('#cTime').textContent = `0:${String(Math.ceil(left / 1000)).padStart(2, '0')}`;
  if (left <= 0) {
    clearInterval(CHG.timer); CHG.state = 'idle';
    const all = chgHist(), key = CHG.a + '→' + CHG.b; (all[key] = all[key] || []).push({ d: Date.now(), n: CHG.n }); all[key] = all[key].slice(-60);
    store.set('st_changes', JSON.stringify(all));
    $('#cBtn').textContent = 'Recommencer'; $('#cTime').textContent = '0:00';
    toast(`${CHG.n} changements en 1 minute`); renderChanges();
    try { navigator.vibrate && navigator.vibrate([60, 40, 60]); } catch (e) {}
  }
}
function chgPress() {
  if (CHG.state === 'run') { CHG.n++; $('#cCount').textContent = `${CHG.n} changement${CHG.n > 1 ? 's' : ''}`; try { navigator.vibrate && navigator.vibrate(10); } catch (e) {} return; }
  if (CHG.state === 'count') return;
  CHG.state = 'count'; CHG.n = 0; $('#cCount').textContent = '0 changement';
  let c = 3; $('#cBtn').textContent = c;
  const cd = setInterval(() => {
    c--;
    if (c > 0) { $('#cBtn').textContent = c; return; }
    clearInterval(cd); CHG.state = 'run'; CHG.end = performance.now() + 60000;
    $('#cBtn').textContent = '+1 changement'; CHG.timer = setInterval(chgTick, 100); chgTick();
  }, 800);
}
function setGuitarMode(m) {
  GV.mode = m; store.set('st_g_mode', m);
  $$('[data-gmode]').forEach(b => b.setAttribute('aria-selected', b.dataset.gmode === m ? 'true' : 'false'));
  $('#gChords').classList.toggle('hidden', m !== 'chords');
  $('#gEar').classList.toggle('hidden', m !== 'ear');
  $('#gNeck').classList.toggle('hidden', m !== 'neck');
  if (m !== 'neck') neckGameStop();
  if (m === 'neck') renderNeck();
  $('#gChanges').classList.toggle('hidden', m !== 'changes');
  if (m === 'chords') renderGuitarChords();
  if (m === 'ear') renderEar();
  if (m === 'changes') renderChanges();
}
let guitarBound = false;
function enterGuitar() {
  if (!guitarBound) {
    guitarBound = true;
    $('#view-guitar').addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b || b.disabled) return;
      const d = b.dataset;
      if (d.gmode) setGuitarMode(d.gmode);
      else if (d.groot) { GV.root = +d.groot; store.set('st_g_root', GV.root); renderGuitarChords(); }
      else if (d.gq) { GV.q = d.gq; store.set('st_g_q', GV.q); renderGuitarChords(); }
      else if (d.gplay) { const v = GV.pos[+d.gplay]; initAudio().then(() => strum(voicingMidis({ frets: v.frets }), A.ctx.currentTime + 0.03, 'D', 1, 2.2)); }
      else if (d.emode) { EAR.mode = d.emode; store.set('st_ear_mode', EAR.mode); EAR.q = null; renderEar(); }
      else if (d.elevel) { EAR.level = d.elevel; store.set('st_ear_level', EAR.level); EAR.q = null; renderEar(); }
      else if (d.ear) earAnswer(b);
    });
    $('#gMic').addEventListener('click', guitarMic);
    bindNeck();
    $('#ePlay').addEventListener('click', () => (EAR.q && !EAR.done ? earPlay() : earNew()));
    $('#eNext').addEventListener('click', earNew);
    $('#cA').addEventListener('change', e => { CHG.a = e.target.value; store.set('st_chg_a', CHG.a); renderChanges(); });
    $('#cB').addEventListener('change', e => { CHG.b = e.target.value; store.set('st_chg_b', CHG.b); renderChanges(); });
    $('#cBtn').addEventListener('pointerdown', e => { e.preventDefault(); chgPress(); });
    document.addEventListener('keydown', e => {
      if (!(document.body.dataset.view === 'cours' && COURS.inst === 'guitar') || GV.mode !== 'changes' || e.code !== 'Space' || e.repeat) return;
      if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
      e.preventDefault(); e.stopPropagation(); chgPress();
    }, true);
  }
  setGuitarMode(GV.mode);
}

/* =====================================================================
   PIANO : main gauche et rythmes d'accompagnement
   ===================================================================== */
LESSONS.push(
  { id: 'maingauche', title: 'La main gauche : la basse',
    text: "<p>Au piano, la <b>main gauche</b> joue souvent juste la <b>fondamentale</b>, une octave plus bas, pendant que la main droite plaque l'accord. Le son devient tout de suite plein.</p><p>Sur ton MPK Mini Play, joue la basse avec la main gauche sur la partie grave (bouton Octave − si besoin). On peut aussi mettre une autre note de l'accord à la basse : Do avec Mi à la basse s'écrit <b>C/E</b>.</p>",
    demos: [{ k: 'pattern', id: 'ballade', cap: 'Basse à gauche, accord à droite' }],
    tasks: [{ k: 'chord', pc: 0, type: 'maj', inv: 0 }, { k: 'chord', pc: 7, type: 'maj', inv: 0 }, { k: 'chord', pc: 9, type: 'min', inv: 0 }, { k: 'chord', pc: 5, type: 'maj', inv: 0 }, { k: 'chord', pc: 0, type: 'maj', inv: 1 }] },
  { id: 'rythmes', title: "Rythmes d'accompagnement",
    text: "<p>Avec les mêmes accords, le <b>rythme</b> change tout. Écoute les trois exemples sur la grille Do – Sol – La m – Fa :</p><p><b>Ballade</b> : basse tenue, accord plaqué sur les temps 1 et 3. <b>Pop</b> : accords en croches régulières, basse sur 1 et 3. <b>Blues</b> : la main gauche fait le « boogie » (fondamentale, quinte, sixte, quinte) et la droite pique les accords sur 2 et 4.</p><p>Commence par la ballade, très lentement, puis essaie la pop.</p>",
    demos: [{ k: 'pattern', id: 'ballade', cap: 'Ballade' }, { k: 'pattern', id: 'pop', cap: 'Pop' }, { k: 'pattern', id: 'blues', cap: 'Blues' }],
    tasks: [{ k: 'chord', pc: 0, type: 'maj' }, { k: 'chord', pc: 7, type: 'maj' }, { k: 'chord', pc: 9, type: 'min' }, { k: 'chord', pc: 5, type: 'maj' }] }
);
async function playPattern(id) {
  await pianoReady();
  const bd = 60 / 84, t0 = A.ctx.currentTime + 0.1;
  const prog = [[48, [60, 64, 67]], [43, [59, 62, 67]], [45, [60, 64, 69]], [41, [60, 65, 69]]];
  if (id === 'blues') {
    [[36, [64, 67, 70]], [41, [63, 65, 69]], [36, [64, 67, 70]], [43, [65, 67, 71]]].forEach(([r, rh], k) => {
      const t = t0 + k * 4 * bd, sw = bd * 2 / 3;
      [0, 7, 9, 7].forEach((iv, x) => { pPlayNote(r + iv, t + x * bd, sw * 0.95, 0.7); pPlayNote(r + iv, t + x * bd + sw, bd / 3, 0.5); });
      [1, 3].forEach(x => rh.forEach(n => pPlayNote(n, t + x * bd, bd * 0.4, 0.5)));
    });
    return;
  }
  prog.forEach(([b, rh], k) => {
    const t = t0 + k * 4 * bd;
    if (id === 'ballade') { pPlayNote(b, t, 4 * bd, 0.75); rh.forEach(n => { pPlayNote(n, t, 2 * bd, 0.55); pPlayNote(n, t + 2 * bd, 2 * bd, 0.45); }); }
    else { [0, 2].forEach(x => pPlayNote(b, t + x * bd, 2 * bd, 0.7)); for (let e = 0; e < 8; e++) rh.forEach(n => pPlayNote(n, t + e * bd / 2, bd * 0.42, e % 2 ? 0.32 : 0.5)); }
  });
}

/* =====================================================================
   SAUVEGARDE + HORS LIGNE
   ===================================================================== */
function bkExport() {
  const out = { app: 'le-coin-d-alex', v: 1, at: new Date().toISOString(), data: {} };
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('st_') && !k.startsWith('st_key_') && k !== 'st_gemini_key') out.data[k] = localStorage.getItem(k); }
  const filename = `coin-alex-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`;
  if (window.AndroidBridge && window.AndroidBridge.saveFile) {
    // Dans l'appli Android : enregistré dans Téléchargements
    window.AndroidBridge.saveFile(filename, btoa(unescape(encodeURIComponent(JSON.stringify(out)))), 'application/json');
    return;
  }
  if (window.claude && window.claude.use) {
    // Dans l'app Claude, les téléchargements passent par le service dédié
    window.claude.use('downloads').then(dl => dl ? dl.save({ filename, data: JSON.stringify(out) }) : Promise.reject())
      .then(() => toast('Sauvegarde exportée')).catch(() => toast("Export refusé ou indisponible ici : utilise la version en ligne"));
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(out)], { type: 'application/json' }));
  a.download = filename;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  toast('Sauvegarde exportée');
}
async function bkImport(file) {
  try {
    const d = JSON.parse(await file.text());
    if (!d || d.app !== 'le-coin-d-alex' || !d.data) throw new Error();
    Object.entries(d.data).forEach(([k, v]) => { if (k.startsWith('st_') && !k.startsWith('st_key_')) localStorage.setItem(k, v); });
    toast('Sauvegarde importée : rechargement…'); setTimeout(() => location.reload(), 900);
  } catch (e) { toast('Ce fichier n\'est pas une sauvegarde du Coin d\'Alex'); }
}
async function offlineAll() {
  const urls = ['./', 'sounds/acoustic-kit.json', 'sounds/percussion-mp3.js', 'sounds/acoustic_guitar_steel-mp3.js', 'sounds/electric_bass_finger-mp3.js', 'sounds/acoustic_grand_piano-mp3.js', 'tuto-ia.html', 'manifest.webmanifest',
    ...$$('script[src]').map(s => s.src), ...$$('link[rel=stylesheet]').map(l => l.href)];
  const st = $('#offlineStatus'), btn = $('#offlineBtn'); btn.disabled = true; let ok = 0;
  for (let i = 0; i < urls.length; i++) {
    st.textContent = `Téléchargement ${i + 1}/${urls.length}…`;
    try { const r = await fetch(urls[i], { cache: 'reload', mode: /^https?:/.test(urls[i]) && !urls[i].startsWith(location.origin) ? 'no-cors' : 'same-origin' }); if (r.ok || r.type === 'opaque') ok++; } catch (e) {}
  }
  st.textContent = ok === urls.length ? '✓ Tout est prêt : métronome, accordeur, backing et piano marchent sans réseau.' : `${ok}/${urls.length} fichiers prêts (réessaie avec une meilleure connexion).`;
  btn.disabled = false;
}
function bindExtras() {
  $('#bkExport').addEventListener('click', bkExport);
  $('#bkImport').addEventListener('change', e => { const f = e.target.files[0]; if (f) bkImport(f); e.target.value = ''; });
  if ('serviceWorker' in navigator && /github\.io$|localhost$/.test(location.hostname)) $('#offlineRow').classList.remove('hidden');
  $('#offlineBtn').addEventListener('click', offlineAll);
  document.addEventListener('click', e => { if (e.target.closest('[data-close-settings]')) closeSettings(); });
  $('#hdrSettings').addEventListener('click', () => openSettings());
  // Analyseur : ton, capo, partage, setlist, scène, édition
  document.addEventListener('click', e => {
    const x = e.target.closest('[data-xp],[data-capo],[data-song-act],[data-edit-section],[data-cpattern],[data-bt="midi"]'); if (!x || !song) return;
    const d = x.dataset;
    if (d.xp) setSongView(sv().t + +d.xp, sv().capo);
    else if (d.capo) setSongView(sv().t, sv().capo + +d.capo);
    else if (d.editSection !== undefined) editSection(+d.editSection, x);
    else if (d.cpattern) playPattern(d.cpattern);
    else if (d.bt === 'midi') { connectMidi(false).then(renderBtKeys); }
    else if (d.songAct === 'share') shareSong();
    else if (d.songAct === 'setlist') { libSave(song); const c = slCur(), id = songId(song); if (!c.items.includes(id)) { c.items.push(id); slSave(); } toast(`Ajouté à « ${c.name} »`); }
    else if (d.songAct === 'stage') { libSave(song); const c = slCur(), id = songId(song), i = c.items.indexOf(id); i >= 0 ? openStage(c.items, i) : openStage([id], 0); }
  });
  document.addEventListener('change', e => {
    const el = e.target.closest('[data-bt="acc"],[data-bt="accstep"],[data-bt="accto"]'); if (!el) return;
    if (el.dataset.bt === 'acc') BT.acc.on = el.checked;
    if (el.dataset.bt === 'accstep') BT.acc.step = clamp(+el.value || 2, 1, 20);
    if (el.dataset.bt === 'accto') BT.acc.to = clamp(+el.value || 0, 40, 240);
    store.set('st_bt_acc', JSON.stringify(BT.acc)); btSync();
  });
}


/* =====================================================================
   COURS (Piano / Guitare) + choix d'accord en étapes : note → type → accord
   ===================================================================== */
const COURS = { inst: store.get('st_cours_inst', 'piano') === 'guitar' ? 'guitar' : 'piano' };
P.lstep = 'root'; GV.step = 'root';
const G_FR = { maj: 'majeur', m: 'mineur', '7': 'septième', maj7: 'septième majeure', m7: 'mineur 7', sus2: 'sus2', sus4: 'sus4', add9: 'add9', '6': 'sixte', m6: 'mineur 6', '9': 'neuvième', dim: 'diminué', dim7: 'diminué 7', m7b5: 'demi-diminué', aug: 'augmenté' };
const G_GROUPS = [['Les plus courants', ['maj', 'm', '7', 'm7', 'maj7']], ['Suspendus et couleurs', ['sus2', 'sus4', 'add9', '6', 'm6', '9']], ['Tendus', ['dim', 'dim7', 'm7b5', 'aug']]];
const pickBack = (to, label) => `<button data-${to} class="h-9 px-3 rounded-lg border border-white/15 bg-white/5 text-xs font-semibold text-white/75 hover:bg-white/10">← ${label}</button>`;
const bigBtn = (attr, big, small, on) => `<button ${attr} class="rounded-2xl border ${on ? 'border-red-500/60 bg-red-600/15' : 'border-white/10 bg-black/30 hover:border-red-500/40'} p-3 text-left transition min-w-0"><div class="font-extrabold text-base sm:text-lg leading-tight" style="overflow-wrap:anywhere">${big}</div><div class="mono text-xs text-white/45 mt-0.5 truncate">${small}</div></button>`;

/* ---- Piano ---- */
function renderLearnPick() {
  const pick = $('#pLPick'), chord = $('#pLChord'); if (!pick) return;
  pick.classList.toggle('hidden', P.lstep === 'chord'); chord.classList.toggle('hidden', P.lstep !== 'chord');
  const rootPc = ((PN.letterPc[P.rootL] + P.rootA) % 12 + 12) % 12, r = { L: P.rootL, a: P.rootA };
  if (P.lstep === 'root') {
    pick.innerHTML = `<div class="card p-4 sm:p-5"><h3 class="font-bold mb-3">Choisis une note</h3>
      <div class="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2">${Array.from({ length: 12 }, (_, pc) => {
        const s = spellRoot(pc);
        return bigBtn(`data-lroot="${pc}"`, esc(noteLabel(s.L, s.a, 'fr')), esc(noteLabel(s.L, s.a, 'en')), pc === rootPc);
      }).join('')}</div></div>`;
  } else if (P.lstep === 'type') {
    const groups = [...new Set(CHORD_TYPES.map(t => t.grp))];
    pick.innerHTML = `<div class="card p-4 sm:p-5"><div class="flex items-center gap-3 mb-3">${pickBack('lback="root"', 'Notes')}<h3 class="font-bold text-lg">${esc(noteLabel(r.L, r.a, 'fr'))} : quel accord ?</h3></div>
      ${groups.map(g => `<div class="text-[11px] text-white/40 uppercase tracking-wider mt-3 mb-1.5">${g === 'Triades' ? 'Accords de 3 notes' : g}</div>
        <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">${CHORD_TYPES.filter(t => t.grp === g).map(t =>
          bigBtn(`data-ltype="${t.id}"`, esc(chordName(rootPc, t.id, r)), esc(chordSym(rootPc, t.id, r)), t.id === P.type)).join('')}</div>`).join('')}</div>`;
  } else pick.innerHTML = '';
}
function bindLearnPick() {
  $('#pLearn').addEventListener('click', e => {
    const b = e.target.closest('[data-lroot],[data-ltype],[data-lback]'); if (!b) return;
    if (b.dataset.lroot !== undefined) { const [L, a] = PN.roots[+b.dataset.lroot]; P.rootL = L; P.rootA = a; P.lstep = 'type'; }
    else if (b.dataset.ltype) { P.type = b.dataset.ltype; P.inv = 0; P.lstep = 'chord'; }
    else P.lstep = b.dataset.lback;
    renderLearn(); window.scrollTo(0, $('#pLearn').getBoundingClientRect().top + window.scrollY - 90);
  });
}

/* ---- Guitare ---- */
function renderGuitarPick() {
  const pick = $('#gPick'), chord = $('#gChord'); if (!pick) return;
  pick.classList.toggle('hidden', GV.step === 'chord'); chord.classList.toggle('hidden', GV.step !== 'chord');
  if (GV.step === 'root') {
    pick.innerHTML = `<div class="card p-4 sm:p-5"><h3 class="font-bold mb-3">Choisis une note</h3>
      <div class="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2">${XNAMES.map((n, i) => bigBtn(`data-gr="${i}"`, n, esc(rootLabel(i, 'fr')), i === GV.root)).join('')}</div></div>`;
  } else if (GV.step === 'type') {
    const n = XNAMES[GV.root];
    pick.innerHTML = `<div class="card p-4 sm:p-5"><div class="flex items-center gap-3 mb-3">${pickBack('gback="root"', 'Notes')}<h3 class="font-bold text-lg">${n} : quel accord ?</h3></div>
      ${G_GROUPS.map(([g, ids]) => `<div class="text-[11px] text-white/40 uppercase tracking-wider mt-3 mb-1.5">${g}</div>
        <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">${ids.map(q => bigBtn(`data-gt="${q}"`, n + GQ[q][2], esc(n + ' ' + G_FR[q]), q === GV.q)).join('')}</div>`).join('')}</div>`;
  } else pick.innerHTML = '';
}
function bindGuitarPick() {
  $('#gChords').addEventListener('click', e => {
    const b = e.target.closest('[data-gr],[data-gt],[data-gback]'); if (!b) return;
    if (b.dataset.gr !== undefined) { GV.root = +b.dataset.gr; store.set('st_g_root', GV.root); GV.step = 'type'; }
    else if (b.dataset.gt) { GV.q = b.dataset.gt; store.set('st_g_q', GV.q); GV.step = 'chord'; }
    else GV.step = b.dataset.gback;
    renderGuitarChords(); window.scrollTo(0, $('#gChords').getBoundingClientRect().top + window.scrollY - 90);
  });
}


/* =====================================================================
   MANCHE INTERACTIF : gammes, arpèges, positions, CAGED + jeu au micro
   ===================================================================== */
const NECK_TYPES = [
  ['pm', 'Penta mineure', [0, 3, 5, 7, 10], 'minor_pentatonic'], ['pM', 'Penta majeure', [0, 2, 4, 7, 9], 'major_pentatonic'],
  ['bl', 'Blues', [0, 3, 5, 6, 7, 10], 'blues'], ['maj', 'Majeure', [0, 2, 4, 5, 7, 9, 11]], ['min', 'Mineure', [0, 2, 3, 5, 7, 8, 10]],
  ['aM', 'Arpège majeur', [0, 4, 7]], ['am', 'Arpège mineur', [0, 3, 7]], ['a7', 'Arpège 7', [0, 4, 7, 10]], ['am7', 'Arpège m7', [0, 3, 7, 10]], ['aM7', 'Arpège maj7', [0, 4, 7, 11]]
];
const NT = Object.fromEntries(NECK_TYPES.map(t => [t[0], t]));
const IVL = ['1', '♭2', '2', '♭3', '3', '4', '♭5', '5', '♭6', '6', '♭7', '7'];
const NK = { root: +store.get('st_n_root', '9'), type: store.get('st_n_type', 'pm'), pos: store.get('st_n_pos', 'all'), lab: store.get('st_n_lab', 'note'), FR: 15, game: null };
if (!NT[NK.type]) NK.type = 'pm';
const isBox = () => ['pm', 'pM', 'bl'].includes(NK.type);
function neckWindows() {
  const r = NK.root, rE = ((r - 4) % 12 + 12) % 12, rA = ((r - 9) % 12 + 12) % 12, rD = ((r - 2) % 12 + 12) % 12;
  const fix = (a, b) => (a < 0 ? [a + 12, b + 12] : [a, b]);
  if (isBox()) {
    const iv = NK.type === 'bl' ? [0, 3, 5, 7, 10] : NT[NK.type][2];
    return iv.map((x, k) => { let f0 = rE + x; if (f0 > 13) f0 -= 12; return { id: String(k + 1), w: f0 === 0 ? [0, 3] : [f0 - 1, f0 + 3] }; });
  }
  return [['C', fix(rA - 3, rA + 1)], ['A', fix(rA - 1, rA + 3)], ['G', fix(rE - 3, rE + 1)], ['E', fix(rE - 1, rE + 3)], ['D', fix(rD - 1, rD + 3)]].map(([id, w]) => ({ id, w }));
}
function neckNotes() {
  const iv = NT[NK.type][2], set = new Set(iv.map(x => (NK.root + x) % 12)), out = [];
  const win = NK.pos === 'all' ? null : (neckWindows().find(w => w.id === NK.pos) || {}).w;
  OPEN_MIDI.forEach((o, s) => { for (let f = 0; f <= NK.FR; f++) { const m = o + f, pc = m % 12; if (set.has(pc)) out.push({ s, f, m, pc, iv: (pc - NK.root + 12) % 12, on: !win || (f >= win[0] && f <= win[1]) }); } });
  return out;
}
function neckSVG(notes) {
  const W = 680, H = 190, x0 = 34, fw = (W - x0 - 8) / NK.FR, sy = s => 22 + (5 - s) * 28, fx = f => (f === 0 ? x0 - 14 : x0 + (f - 0.5) * fw);
  let g = `<rect x="${x0}" y="14" width="${W - x0 - 8}" height="156" rx="4" fill="#1a130e"/>`;
  for (let f = 1; f <= NK.FR; f++) { const x = x0 + f * fw; g += `<line x1="${x}" y1="14" x2="${x}" y2="170" stroke="#6b6359" stroke-width="${f === 12 ? 2.4 : 1.2}"/>`; }
  g += `<line x1="${x0}" y1="14" x2="${x0}" y2="170" stroke="#e8e2d6" stroke-width="4"/>`;
  [3, 5, 7, 9, 15].forEach(f => (g += `<circle cx="${x0 + (f - 0.5) * fw}" cy="92" r="4" fill="#3a332c"/>`));
  g += `<circle cx="${x0 + 11.5 * fw}" cy="64" r="4" fill="#3a332c"/><circle cx="${x0 + 11.5 * fw}" cy="120" r="4" fill="#3a332c"/>`;
  for (let s = 0; s < 6; s++) g += `<line x1="${x0}" y1="${sy(s)}" x2="${W - 8}" y2="${sy(s)}" stroke="#bdb5a8" stroke-width="${1 + (5 - s) * 0.3}"/><text x="8" y="${sy(s) + 4}" font-size="11" fill="#77746c" font-family="JetBrains Mono">${'EADGBe'[s]}</text>`;
  for (let f = 1; f <= NK.FR; f++) if ([3, 5, 7, 9, 12, 15].includes(f)) g += `<text x="${x0 + (f - 0.5) * fw}" y="186" text-anchor="middle" font-size="10" fill="#77746c" font-family="JetBrains Mono">${f}</text>`;
  const tgt = NK.game && NK.game.t;
  notes.forEach(n => {
    const root = n.iv === 0, isT = tgt && tgt.s === n.s && tgt.f === n.f;
    const fill = isT ? '#f59e0b' : root ? '#dc2626' : '#e5e7eb', tc = isT || root ? '#fff' : '#111';
    const lab = NK.lab === 'iv' ? IVL[n.iv] : rootLabel(n.pc);
    g += `<g data-nn="${n.s}:${n.f}" style="cursor:pointer;opacity:${n.on ? 1 : 0.22}"><circle cx="${fx(n.f)}" cy="${sy(n.s)}" r="${isT ? 13 : 11}" fill="${fill}" ${isT ? 'stroke="#fde68a" stroke-width="3"' : ''}/><text x="${fx(n.f)}" y="${sy(n.s) + 4}" text-anchor="middle" font-size="${lab.length > 2 ? 8.5 : 10}" font-weight="700" fill="${tc}" font-family="JetBrains Mono" pointer-events="none">${esc(lab)}</text></g>`;
  });
  return `<svg viewBox="0 0 ${W} ${H}" class="w-full h-auto select-none" role="img" aria-label="Manche de guitare">${g}</svg>`;
}
function renderNeck() {
  $('#nRoots').innerHTML = XNAMES.map((n, i) => `<button data-nroot="${i}" style="min-width:0" class="chip-btn sm px-0 ${i === NK.root ? 'on' : ''}">${n}</button>`).join('');
  $('#nTypes').innerHTML = NECK_TYPES.map(t => `<button data-ntype="${t[0]}" class="chip-btn sm ${t[0] === NK.type ? 'on' : ''}">${t[1]}</button>`).join('');
  const wins = neckWindows(); if (NK.pos !== 'all' && !wins.find(w => w.id === NK.pos)) NK.pos = 'all';
  $('#nPos').innerHTML = [{ id: 'all' }, ...wins].map(w => `<button data-npos="${w.id}" class="chip-btn sm ${w.id === NK.pos ? 'on' : ''}">${w.id === 'all' ? 'Tout' : w.id}</button>`).join('');
  $$('[data-nlab]').forEach(b => b.classList.toggle('on', b.dataset.nlab === NK.lab));
  const t = NT[NK.type];
  $('#nTitle').textContent = `${XNAMES[NK.root]} · ${t[1]}`;
  $('#nHint').textContent = isBox() ? 'Les 5 positions se chevauchent : la fin de l\'une est le début de la suivante. Touchez une note pour l\'entendre.'
    : 'CAGED : les 5 formes d\'accord (C, A, G, E, D) découpent le manche en positions reliées. Touchez une note pour l\'entendre.';
  NK.notes = neckNotes();
  $('#nBoard').innerHTML = neckSVG(NK.notes);
}
function neckPlayNote(m, t = 0, d = 0.9) { return initAudio().then(() => strum([m], t || A.ctx.currentTime + 0.02, 'D', 0.9, d)); }
async function neckPlayAll() {
  await initAudio(); const ns = [...new Map(NK.notes.filter(n => n.on).sort((a, b) => a.m - b.m).map(n => [n.m, n])).values()].slice(0, 24);
  const t0 = A.ctx.currentTime + 0.05; [...ns, ...ns.slice(0, -1).reverse()].forEach((n, i) => strum([n.m], t0 + i * 0.22, 'D', 0.85, 0.5));
}
/* Jeu : une note s'allume, l'app écoute au micro */
async function neckGameStart() {
  const fp = document.permissionsPolicy || document.featurePolicy;
  if (fp && fp.allowsFeature && !fp.allowsFeature('microphone')) { toast('Micro bloqué ici'); return; }
  try {
    await initAudio();
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    const src = A.ctx.createMediaStreamSource(stream), an = A.ctx.createAnalyser(); an.fftSize = 4096; src.connect(an);
    NK.game = { stream, src, an, buf: new Float32Array(4096), ok: 0, n: 0, hits: 0, t: null, raf: 0, cool: 0 };
    $('#nGameBox').classList.remove('hidden'); neckGameNext(); neckGameLoop();
  } catch (e) { toast('Micro indisponible : autorise-le dans le navigateur'); }
}
function neckGameNext() {
  const G2 = NK.game, pool = NK.notes.filter(n => n.on && !(G2.t && n.s === G2.t.s && n.f === G2.t.f));
  G2.t = pool[Math.floor(Math.random() * pool.length)]; G2.hits = 0; G2.t0 = performance.now();
  const strName = ['Mi grave', 'La', 'Ré', 'Sol', 'Si', 'Mi aigu'][G2.t.s];
  $('#nTarget').textContent = `${rootLabel(G2.t.pc)} · corde de ${strName}, case ${G2.t.f}`;
  $('#nScore').textContent = `${G2.ok} réussie${G2.ok > 1 ? 's' : ''}`;
  $('#nBoard').innerHTML = neckSVG(NK.notes);
}
function neckGameLoop() {
  const G2 = NK.game; if (!G2) return;
  G2.an.getFloatTimeDomainData(G2.buf);
  const f = detectPitch(G2.buf, A.ctx.sampleRate, 70, 2);
  if (f > 0) {
    const m = Math.round(69 + 12 * Math.log2(f / (T.a4 || 440)));
    $('#nHeard').textContent = `J'entends : ${rootLabel(((m % 12) + 12) % 12)}${Math.floor(m / 12) - 1}`;
    if (m === G2.t.m && performance.now() > G2.cool) {
      if (++G2.hits >= 3) {
        G2.ok++; G2.cool = performance.now() + 500; $('#nHeard').innerHTML = '<span class="text-emerald-400 font-bold">✓ Bravo !</span>';
        try { navigator.vibrate && navigator.vibrate(15); } catch (e) {}
        setTimeout(() => NK.game && neckGameNext(), 450);
      }
    } else G2.hits = 0;
  }
  G2.raf = requestAnimationFrame(neckGameLoop);
}
function neckGameStop() {
  const G2 = NK.game; if (!G2) return;
  cancelAnimationFrame(G2.raf); try { G2.src.disconnect(); } catch (e) {} G2.stream.getTracks().forEach(t => t.stop());
  NK.game = null; $('#nGameBox').classList.add('hidden'); if ($('#nBoard')) $('#nBoard').innerHTML = neckSVG(NK.notes || []);
}
function bindNeck() {
  $('#gNeck').addEventListener('click', e => {
    const n = e.target.closest('[data-nn]');
    if (n) { const [s, f] = n.dataset.nn.split(':').map(Number); neckPlayNote(OPEN_MIDI[s] + f); return; }
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.nroot) { NK.root = +d.nroot; store.set('st_n_root', NK.root); }
    else if (d.ntype) { NK.type = d.ntype; store.set('st_n_type', NK.type); NK.pos = 'all'; }
    else if (d.npos) { NK.pos = d.npos; store.set('st_n_pos', NK.pos); }
    else if (d.nlab) { NK.lab = d.nlab; store.set('st_n_lab', NK.lab); }
    else return;
    renderNeck(); if (NK.game) neckGameNext();
  });
  $('#nPlay').addEventListener('click', neckPlayAll);
  $('#nGame').addEventListener('click', () => (NK.game ? neckGameStop() : neckGameStart()));
  $('#nStop').addEventListener('click', neckGameStop);
}

/* =====================================================================
   ACCORDEUR : mode stroboscope
   ===================================================================== */
const STROBE = { on: store.get('st_tview', 'needle') === 'strobe', cents: 0, at: 0, phase: 0, last: 0, raf: 0 };
function setTunerView(v) {
  STROBE.on = v === 'strobe'; store.set('st_tview', v);
  $$('[data-tview]').forEach(b => b.classList.toggle('on', b.dataset.tview === v));
  $('#tBar').classList.toggle('hidden', STROBE.on); $('#tScale').classList.toggle('hidden', STROBE.on);
  $('#tStrobeBox').classList.toggle('hidden', !STROBE.on);
  cancelAnimationFrame(STROBE.raf); if (STROBE.on) { STROBE.last = performance.now(); STROBE.raf = requestAnimationFrame(strobeDraw); }
}
function strobeDraw(now) {
  const cv = $('#tStrobe'); if (!cv || !STROBE.on || document.body.dataset.view !== 'tuner') { STROBE.raf = 0; return; }
  const dt = Math.min(0.05, (now - STROBE.last) / 1000); STROBE.last = now;
  const live = performance.now() - STROBE.at < 350;
  if (live) STROBE.phase += STROBE.cents * dt * 2.2;
  const dpr = devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
  if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
  const ok = live && Math.abs(STROBE.cents) <= 1.5, col = !live ? 'rgba(255,255,255,.12)' : ok ? '#10b981' : Math.abs(STROBE.cents) < 8 ? '#f59e0b' : '#ef4444';
  const rows = 3, rh = h / rows;
  for (let r = 0; r < rows; r++) {
    const period = 48 / (r + 1), off = ((STROBE.phase * (r + 1) * period) % period + period) % period;
    c.fillStyle = col;
    for (let x = -period + off; x < w; x += period) c.fillRect(x, r * rh + 3, period / 2, rh - 6);
  }
  STROBE.raf = requestAnimationFrame(strobeDraw);
}
