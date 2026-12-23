/* =====================================================================
   BACKING TRACK
   ===================================================================== */
const BT = Object.assign({ running: false, timer: null, raf: null, bars: [], barIdx: 0, beat: 0, count: 0, next: 0, pending: [], visual: [], ending: false, hl: null,
  section: 'all', style: 'basic', loop: true, vols: { drums: 1, bass: 1, gtr: 0.7 } }, (() => { try { const s = JSON.parse(store.get('st_bt', '{}')); return { style: DRUM_STYLES[s.style] ? s.style : 'basic', loop: s.loop !== false, vols: Object.assign({ drums: 1, bass: 1, gtr: 0.7 }, s.vols) }; } catch (e) { return {}; } })());
function btPush(t, fn) { BT.pending.push({ t, fn }); }
function playBass(m, t, dur, vel) {
  if (A.bass) { try { A.bass.play(m, t, { gain: 2.2 * vel, duration: dur }); return; } catch (e) {} }
  const ctx = A.ctx, o = osc('triangle', 440 * Math.pow(2, (m - 69) / 12), t, dur + 0.1), o2 = osc('sine', 440 * Math.pow(2, (m - 69) / 12), t, dur + 0.1);
  const lp = ctx.createBiquadFilter(), g = ctx.createGain(); lp.type = 'lowpass'; lp.frequency.value = 700;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.7 * vel, t + 0.008); g.gain.setValueAtTime(0.7 * vel, t + dur * 0.8); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.08);
  o.connect(lp); o2.connect(lp); lp.connect(g).connect(A.bassBus);
}
function btChordAt(bar, beat, num) {
  const ch = bar.chords; if (!ch.length) return null;
  return ch[Math.min(ch.length - 1, Math.floor(beat / (num / ch.length)))];
}
function btGenBeat(t) {
  const num = beatsPerBar(), bd = 60 / M.bpm, beat = BT.beat, dest = A.btDrums;
  if (BT.count > 0) {
    btPush(t, () => drumHit('hat', t, { vel: beat === 0 ? 1 : 0.8, dest }));
    BT.visual.push({ t, count: BT.count, beat });
    return;
  }
  const bar = BT.bars[BT.barIdx]; if (!bar) return;
  const sym = btChordAt(bar, beat, num);
  const nextBar = BT.bars[BT.barIdx + 1] || (BT.loop ? BT.bars[0] : null);
  const nxt = (() => { for (let b = beat + 1; b < num; b++) { const c = btChordAt(bar, b, num); if (c !== sym) return c; } return nextBar ? nextBar.chords[0] : '—'; })();
  const ci = bar.chords.length ? Math.min(bar.chords.length - 1, Math.floor(beat / (num / bar.chords.length))) : -1;
  BT.visual.push({ t, sym: capoShape(sym), nxt: capoShape(nxt), bar, barIdx: BT.barIdx, ci });
  if (BT.vols.drums > 0) drumBeat(t, bd, beat, BT.barIdx, { push: btPush, style: BT.style, num, dest });
  const ch = parseChord(sym); if (!ch) return;
  const res = (DRUM_STYLES[BT.style] || {}).res || 4;
  if (BT.vols.bass > 0) {
    const pc = ch.bass ?? ch.root, m = 28 + ((pc - 4 + 12) % 12);
    if (res === 3) btPush(t, () => playBass(m, t, bd * 0.9, beat === 0 ? 1 : 0.8));
    else [0, 0.5].forEach((o, k) => { const tt = t + o * bd; btPush(tt, () => playBass(m, tt, bd * 0.46, (beat === 0 && !k ? 1 : 0.78) * (0.95 + Math.random() * 0.08))); });
  }
  if (BT.vols.gtr > 0) {
    const v = getVoicing(ch); if (!v) return;
    const notes = voicingMidis(v), pat = strumPattern(num);
    [0, 1].forEach(k => {
      const dir = pat[beat * 2 + k] || (beat === 0 && !k ? 'D' : null); if (!dir) return;
      const tt = t + k * bd / 2;
      btPush(tt, () => strum(notes, tt, dir, 0.75 * BT.vols.gtr, bd * 1.1));
    });
  }
}
function btAdvance() {
  BT.beat++;
  if (BT.beat >= beatsPerBar()) {
    BT.beat = 0;
    if (BT.count > 0) BT.count--;
    else { BT.barIdx++; if (BT.barIdx >= BT.bars.length) { if (BT.loop) { BT.barIdx = 0; btLoopDone(); } else BT.ending = true; } }
  }
}
function btSched() {
  const now = A.ctx.currentTime;
  if (!BT.ending && BT.next < now - 0.25) { BT.next = now + 0.06; BT.pending = []; BT.visual = []; }
  while (!BT.ending && BT.next < now + 0.15) { btGenBeat(BT.next); BT.next += 60 / M.bpm; btAdvance(); }
  const lim = now + 0.1;
  if (BT.pending.length) BT.pending = BT.pending.filter(e => { if (e.t < lim) { try { e.fn(); } catch (err) {} return false; } return true; });
  if (BT.ending && !BT.pending.length && now > BT.next + 0.5) btStop();
}
/* ---------- Backing Track : affichage (plusieurs lecteurs synchronisés) ---------- */
function setAllText(sel, txt) { $$(sel).forEach(el => (el.textContent = txt)); }
function btShow(v) {
  if (v.count) {
    setAllText('[data-bt-now]', `Décompte ${v.beat + 1}`);
    setAllText('[data-bt-next]', BT.bars[0]?.chords[0] || '—');
    setAllText('[data-bt-pos]', '');
    btHighlight(-1, -1);
    return;
  }
  setAllText('[data-bt-now]', v.sym || '—');
  setAllText('[data-bt-next]', v.nxt || '—');
  setAllText('[data-bt-pos]', `${v.bar.sec} · mesure ${v.bar.n}/${v.bar.len}`);
  btHighlight(v.barIdx, v.ci);
}
/* Met en évidence la mesure et l'accord en cours dans toutes les grilles, et garde la mesure visible */
function btHighlight(bi, ci) {
  if (BT.hl && BT.hl[0] === bi && BT.hl[1] === ci) return;
  const barChanged = !BT.hl || BT.hl[0] !== bi;
  BT.hl = bi < 0 ? null : [bi, ci];
  if (bi >= 0 && BT.bars[bi]) { const c = BT.bars[bi].chords[ci]; if (c && c !== BTK.cur) btKeysChord(c); }
  $$('.bt-bar.on').forEach(el => el.classList.remove('on'));
  $$('.bt-ch.on').forEach(el => el.classList.remove('on'));
  if (bi < 0) return;
  $$(`.bt-bar[data-bt-bar="${bi}"]`).forEach(el => {
    el.classList.add('on');
    const c = el.querySelector(`.bt-ch[data-ci="${ci}"]`); if (c) c.classList.add('on');
    const box = el.closest('[data-bt-grid]');
    if (barChanged && box && box.offsetParent) {
      const top = el.offsetTop - box.clientHeight / 2 + el.offsetHeight / 2;
      box.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
    }
  });
}
function btDraw() {
  const now = A.ctx.currentTime;
  while (BT.visual.length && BT.visual[0].t <= now) btShow(BT.visual.shift());
  BT.raf = requestAnimationFrame(btDraw);
}
function btBars() {
  if (!song) return [];
  const idxs = BT.section === 'all' ? song.sections.map((_, i) => i) : [Number(BT.section)].filter(i => song.sections[i]);
  return idxs.flatMap(si => {
    const s = song.sections[si];
    return s.bars.map((b, i) => ({ chords: barChords(b).filter(c => parseChord(c)).map(soundOf), sec: s.name, secKey: si, n: i + 1, len: s.bars.length }));
  });
}
async function btStart() {
  if (!song || !song.sections.length) return;
  stopGrid(); if (M.running) stopMetro();
  await initAudio();
  BT.bars = btBars(); if (!BT.bars.length) { toast('Aucune grille à jouer'); return; }
  setBtButton('loading');
  const waits = [A.drumsReady, A.bassReady].filter(Boolean);
  await Promise.race([Promise.all(waits), new Promise(r => setTimeout(r, 12000))]);
  Object.assign(BT, { running: true, barIdx: 0, beat: 0, count: 1, pending: [], visual: [], ending: false, hl: null });
  Object.assign(BTK, { hits: 0, total: 0, cur: null, ok: false, played: false, last: null });
  BT.next = A.ctx.currentTime + 0.1;
  clearInterval(BT.timer); BT.timer = setInterval(btSched, 25); btSched();
  cancelAnimationFrame(BT.raf); BT.raf = requestAnimationFrame(btDraw);
  setBtButton();
  keepAwake(true);
}
function btStop() {
  BT.running = false; clearInterval(BT.timer); cancelAnimationFrame(BT.raf);
  BT.pending = []; BT.visual = [];
  if (A.ctx) stopAllGuitar();
  setAllText('[data-bt-now]', '—'); setAllText('[data-bt-next]', '—'); setAllText('[data-bt-pos]', '');
  btHighlight(-1, -1);
  setBtButton();
  keepAwake(false);
}
function setBtButton(state) {
  const icon = state === 'loading' ? 'loader-circle' : BT.running ? 'square' : 'play';
  const label = state === 'loading' ? 'Chargement' : BT.running ? 'Stop' : 'Lancer';
  $$('[data-bt="play"]').forEach(b => {
    b.innerHTML = `<i data-lucide="${icon}" class="w-4 h-4 ${state === 'loading' ? 'animate-spin' : ''} ${BT.running ? 'fill-white' : ''}"></i>${label}`;
    b.setAttribute('aria-label', BT.running ? 'Arrêter le backing track' : 'Lancer le backing track');
  });
  updateNowPlaying();
  icons();
}
function saveBt() { store.set('st_bt', JSON.stringify({ style: BT.style, loop: BT.loop, vols: BT.vols })); }
function btCardHTML(variant) {
  const full = variant === 'view';
  return `<div class="card p-4 sm:p-5 bt-card">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="min-w-0 flex-1">
        ${full
          ? '<p class="text-sm text-white/60">Batterie acoustique, basse et guitare rythmique jouent la grille en boucle : improvisez par-dessus.</p>'
          : `<h3 class="font-bold flex items-center gap-2"><i data-lucide="drum" class="w-4 h-4 text-red-500"></i>Backing track</h3>
             <p class="text-xs text-white/45 mt-0.5">Batterie, basse et guitare rythmique sur la grille, en boucle, pour improviser avec les gammes ci-dessous.</p>`}
      </div>
      <button data-bt="play" class="h-11 px-6 w-full sm:w-auto justify-center rounded-xl bg-gradient-to-r from-red-600 to-rose-600 text-white font-bold text-sm flex items-center gap-2 shadow-lg shadow-red-900/40 active:scale-[.97] transition"></button>
    </div>
    <div class="mt-4 rounded-2xl bg-black/40 border border-white/10 p-4">
      <div class="flex items-end justify-between gap-3">
        <div class="min-w-0">
          <div class="text-[11px] uppercase tracking-wider text-white/40">En cours</div>
          <div data-bt-now class="mono font-bold text-[34px] sm:text-4xl text-white leading-tight whitespace-nowrap">—</div>
        </div>
        <div class="text-right min-w-0 shrink-0">
          <div class="text-[11px] uppercase tracking-wider text-white/40">Suivant</div>
          <div data-bt-next class="mono font-bold text-xl text-white/50 whitespace-nowrap">—</div>
        </div>
      </div>
      <div data-bt-pos class="mono text-[11px] text-white/35 mt-1.5 truncate"></div>
    </div>
    <div data-bt-keys class="mt-2 text-xs text-white/55 leading-relaxed"></div>
    <div class="mt-4">
      <div class="flex items-center justify-between gap-2 mb-2"><span class="text-xs font-semibold text-white/70">Grille jouée</span><span class="text-[11px] text-white/35">l'accord joué s'allume en rouge</span></div>
      <div data-bt-grid class="relative overflow-y-auto pr-1 ${full ? 'max-h-[52vh]' : 'max-h-72'}"></div>
    </div>
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-5 pt-4 border-t border-white/10">
      <label class="col-span-2 sm:col-span-1 text-xs text-white/50">Partie<select data-bt="section" class="inp mt-1"></select></label>
      <label class="col-span-2 sm:col-span-1 text-xs text-white/50">Style de batterie<select data-bt="style" class="inp mt-1"></select></label>
      <div class="text-xs text-white/50">
        <div class="flex items-center justify-between gap-2">Tempo<button data-bt="songtempo" class="text-[11px] text-red-300/80 hover:text-red-200" title="Revenir au tempo du morceau">↺ <span data-bt-songbpm></span></button></div>
        <div class="mt-1 flex items-center rounded-xl bg-black/40 border border-white/10 h-[46px]">
          <button data-bpm-step="-1" class="w-10 h-full grid place-items-center text-white/70 hover:text-white" aria-label="Tempo -1"><i data-lucide="minus" class="w-4 h-4"></i></button>
          <span class="flex-1 text-center mono text-base font-bold text-white"><span data-bt-bpm></span> <span class="text-[10px] font-normal text-white/40">BPM</span></span>
          <button data-bpm-step="1" class="w-10 h-full grid place-items-center text-white/70 hover:text-white" aria-label="Tempo +1"><i data-lucide="plus" class="w-4 h-4"></i></button>
        </div>
      </div>
      <label class="flex items-center justify-between gap-3 text-xs text-white/50 self-end h-[46px]">Lecture en boucle<input data-bt="loop" type="checkbox" class="sw"></label>
      <div class="col-span-2 lg:col-span-4 flex flex-wrap items-center gap-2 text-xs text-white/55">
        <label class="flex items-center gap-2"><input data-bt="acc" type="checkbox" class="sw">Accélérer à chaque tour :</label>
        <span class="flex items-center gap-1">+<input data-bt="accstep" type="number" min="1" max="20" class="inp !w-16 !py-1.5 text-center">BPM</span>
        <span class="flex items-center gap-1">jusqu'à<input data-bt="accto" type="number" min="40" max="240" class="inp !w-20 !py-1.5 text-center">BPM</span>
      </div>
    </div>
    <div class="grid sm:grid-cols-3 gap-x-5 gap-y-2 mt-4">
      ${[['drums', 'Batterie'], ['bass', 'Basse'], ['gtr', 'Guitare']].map(([k, l]) => `<div class="vol-row !grid-cols-[70px_minmax(0,1fr)_40px]"><span>${l}</span><input data-bt-vol="${k}" type="range" min="0" max="150" aria-label="Volume ${l}"><b data-bt-vol-l="${k}"></b></div>`).join('')}
    </div>
  </div>`;
}
function btGridHTML() {
  const bars = btBars();
  if (!bars.length) return '<p class="text-sm text-white/40">Aucune grille.</p>';
  let html = '', cur = null;
  bars.forEach((b, i) => {
    if (b.secKey !== cur) {
      if (cur !== null) html += '</div>';
      html += `<div class="text-[11px] uppercase tracking-wider text-white/40 ${cur === null ? '' : 'mt-3'} mb-1.5">${esc(b.sec)}</div><div class="grid grid-cols-4 gap-1.5">`;
      cur = b.secKey;
    }
    const chords = b.chords.length ? b.chords.map((c, ci) => `<span class="bt-ch" data-ci="${ci}">${esc(capoShape(c))}</span>`).join('') : '<span class="bt-ch text-white/30">—</span>';
    html += `<div class="bt-bar" data-bt-bar="${i}"><span class="bt-n">${b.n}</span>${chords}</div>`;
  });
  return html + '</div>';
}
function btRenderGrids() { const html = btGridHTML(); $$('[data-bt-grid]').forEach(g => (g.innerHTML = html)); BT.hl = null; }
function btSync() {
  if (!song) return;
  const secOpts = '<option value="all">Tout le morceau</option>' + song.sections.map((s, i) => `<option value="${i}">${esc(s.name)}</option>`).join('');
  const styleOpts = Object.entries(DRUM_STYLES).map(([k, s]) => `<option value="${k}">${esc(s.name)}</option>`).join('');
  $$('.bt-card').forEach(card => {
    const sec = card.querySelector('[data-bt="section"]'); sec.innerHTML = secOpts; sec.value = String(BT.section);
    const st = card.querySelector('[data-bt="style"]'); st.innerHTML = styleOpts; st.value = BT.style;
    card.querySelector('[data-bt="loop"]').checked = BT.loop;
    card.querySelector('[data-bt="acc"]').checked = BT.acc.on; card.querySelector('[data-bt="accstep"]').value = BT.acc.step || 2; card.querySelector('[data-bt="accto"]').value = BT.acc.to || song.bpm + 20;
    card.querySelectorAll('[data-bt-vol]').forEach(r => {
      const k = r.dataset.btVol, v = Math.round(BT.vols[k] * 100);
      r.value = v; const l = card.querySelector(`[data-bt-vol-l="${k}"]`); if (l) l.textContent = v + '%';
    });
  });
  setAllText('[data-bt-bpm]', M.bpm);
  setAllText('[data-bt-songbpm]', song.bpm);
  setBtButton(); renderBtKeys();
}
function btMountAll() {
  if (!song) return;
  if (BT.section !== 'all' && !song.sections[Number(BT.section)]) BT.section = 'all';
  $$('[data-bt-mount]').forEach(m => { m.innerHTML = btCardHTML(m.dataset.btMount); });
  btSync(); btRenderGrids();
  const lab = $('#btSongLabel'); if (lab) lab.textContent = [song.title, song.artist, song.key].filter(Boolean).join(' · ');
  const chips = $('#btScaleChips');
  if (chips) chips.innerHTML = song.scales.length
    ? '<span class="text-xs text-white/40 mr-1">Pour improviser :</span>' + song.scales.map((sc, i) => `<button data-goto-scale="${i}" class="h-8 px-3 rounded-full text-xs border border-red-500/30 bg-red-600/10 text-red-200 hover:bg-red-600/20 transition">${esc(sc.name)}</button>`).join('')
    : '';
  icons();
}
function bindBacking() {
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-bt]');
    if (b && b.dataset.bt === 'play') { BT.running ? btStop() : btStart(); return; }
    if (b && b.dataset.bt === 'songtempo') { if (song) setBpm(song.bpm); return; }
    const g = e.target.closest('[data-goto-scale]');
    if (g) {
      UI.scaleIdx = Number(g.dataset.gotoScale);
      setView('analyzer'); try { location.hash = '#analyseur'; } catch (err) {}
      setTab('scales'); renderScales();
      setTimeout(() => { const f = $('#fretboard'); if (f) f.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 80);
    }
  });
  document.addEventListener('change', e => {
    const el = e.target.closest('[data-bt]'); if (!el) return;
    const k = el.dataset.bt;
    if (k === 'section') { BT.section = el.value; btSync(); btRenderGrids(); if (BT.running) { btStop(); btStart(); } }
    else if (k === 'style') { BT.style = el.value; btSync(); saveBt(); }
    else if (k === 'loop') { BT.loop = el.checked; btSync(); saveBt(); }
  });
  document.addEventListener('input', e => {
    const r = e.target.closest('[data-bt-vol]'); if (!r) return;
    const k = r.dataset.btVol; BT.vols[k] = r.value / 100;
    $$(`[data-bt-vol="${k}"]`).forEach(x => { if (x !== r) x.value = r.value; });
    setAllText(`[data-bt-vol-l="${k}"]`, r.value + '%');
    if (k === 'drums' && A.btDrums) A.btDrums.gain.setTargetAtTime(BT.vols.drums, A.ctx.currentTime, 0.02);
    if (k === 'bass' && A.bassBus) A.bassBus.gain.setTargetAtTime(BT.vols.bass, A.ctx.currentTime, 0.02);
    saveBt();
  });
}


/* ---------- Navigation Analyseur / Métronome / Accordeur ---------- */
function setView(v) {
  if (v === 'backing') { v = 'analyzer'; setTimeout(() => setTab('backing'), 0); }
  if (v === 'tools') v = 'metro';
  if (v === 'piano' || v === 'guitar') { COURS.inst = v; store.set('st_cours_inst', v); v = 'cours'; }
  v = rpGate(v);
  if (!['login', 'songs', 'groupe', 'analyzer', 'setlist', 'progress', 'metro', 'tuner', 'jams', 'cours', 'credits'].includes(v)) v = 'analyzer';
  const pianoOn = v === 'cours' && COURS.inst === 'piano', guitarOn = v === 'cours' && COURS.inst === 'guitar';
  const changed = document.body.dataset.view && document.body.dataset.view !== v;
  document.body.dataset.view = v;
  const navOn = b => b.dataset.view === v || (b.dataset.view === 'tools' && (v === 'metro' || v === 'tuner' || v === 'jams'));
  $$('.tools-tabs [data-view]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.view === v)));
  $$('.bnav').forEach(b => { const on = navOn(b); b.classList.toggle('on', on); b.setAttribute('aria-current', on ? 'page' : 'false'); });
  if (changed) window.scrollTo(0, 0);
  const metro = v === 'metro';
  $('#view-analyzer').classList.toggle('hidden', v !== 'analyzer');
  $('#view-metro').classList.toggle('hidden', v !== 'metro');
  $('#view-tuner').classList.toggle('hidden', v !== 'tuner');
  ['login', 'songs', 'setlist', 'groupe'].forEach(k => $('#view-' + k).classList.toggle('hidden', v !== k));
  if (v === 'songs') renderSongs();
  if (v === 'analyzer') renderLib();
  $('#view-cours').classList.toggle('hidden', v !== 'cours');
  $('#view-progress').classList.toggle('hidden', v !== 'progress');
  $('#view-jams').classList.toggle('hidden', v !== 'jams');
  if (v === 'jams') renderJams();
  if (v === 'progress') renderProgress();
  $$('[data-cinst]').forEach(b => b.setAttribute('aria-selected', b.dataset.cinst === COURS.inst ? 'true' : 'false'));
  $('#view-guitar').classList.toggle('hidden', !guitarOn);
  if (v === 'setlist') renderSetlist();
  if (guitarOn) enterGuitar(); else if (typeof NK !== 'undefined' && NK.game) neckGameStop();
  if (v === 'tuner' && typeof STROBE !== 'undefined' && STROBE.on) setTunerView('strobe');
  $('#view-credits').classList.toggle('hidden', v !== 'credits');
  $('#view-piano').classList.toggle('hidden', !pianoOn);
  if (pianoOn) enterPiano(); else if (typeof P !== 'undefined' && P.held.size) { releaseAll('ecran'); releaseAll('kbd'); }
  if (v !== 'tuner') { if (T.stream) stopMic(); toggleTunerSettings(false); }
  $$('.view-btn').forEach(b => {
    const on = navOn(b);
    b.setAttribute('aria-current', on ? 'page' : 'false');
    b.className = 'view-btn h-9 px-3.5 rounded-lg text-sm font-semibold flex items-center gap-2 transition ' + (on ? 'bg-white/10 text-white' : 'text-white/50 hover:text-white');
  });
  $('#brandSub').textContent = { login: 'Connexion', songs: 'Répertoire', groupe: 'Groupe', analyzer: 'Analyseur musical', setlist: 'Setlists', progress: 'Mon suivi', metro: 'Métronome', tuner: 'Accordeur', jams: 'Backing tracks', cours: 'Cours', credits: 'Crédits' }[v];
  $('#rack').classList.toggle('hidden', v !== 'analyzer');
  if (v !== 'analyzer') hideTooltip();
}
const routeFromHash = () => { if (location.hash.startsWith('#morceau=')) { importFromHash(); return; } if (!location.hash) { setView(store.get('v2_skip', '') && !(AC.ready && acctOk()) ? 'metro' : 'songs'); return; } setView({ '#morceaux': 'songs', '#groupe': 'groupe', '#connexion': 'login', '#backing': 'backing', '#setlist': 'setlist', '#suivi': 'progress', '#jams': 'jams', '#outils': 'metro', '#metronome': 'metro', '#accordeur': 'tuner', '#cours': 'cours', '#guitare': 'guitar', '#piano': 'piano', '#credits': 'credits' }[location.hash] || (location.hash === '#analyseur' ? 'analyzer' : 'metro')); };
const VIEW_HASH = { tools: '#outils', analyzer: '#analyseur', songs: '#morceaux', groupe: '#groupe', login: '#connexion', setlist: '#setlist', progress: '#suivi', jams: '#jams', metro: '#metronome', tuner: '#accordeur', cours: '#cours', credits: '#credits' };
// Navigation immédiate au toucher (l'adresse suit, pour garder les liens)
document.addEventListener('click', e => {
  const vb = e.target.closest('a[data-view]'); if (!vb) return;
  e.preventDefault();
  setView(vb.dataset.view);
  if (location.hash !== VIEW_HASH[vb.dataset.view]) { try { location.hash = VIEW_HASH[vb.dataset.view]; } catch (err) {} }
});

const beatsPerBar = () => clamp(parseInt(String(song?.timeSignature || '4/4')) || 4, 2, 7);

/* =====================================================================
   LECTEUR DE GRILLE
   ===================================================================== */
const G = { playing: null, timeline: [], raf: null, endAt: 0 };
const STRUM_4 = ['D', null, 'D', 'U', null, 'U', 'D', 'U']; // D - D U - U D U
function strumPattern(bpb) {
  if (bpb === 4) return STRUM_4;
  return Array.from({ length: bpb * 2 }, (_, i) => (i === 0 ? 'D' : i % 2 === 0 ? 'D' : 'U'));
}
function barChords(bar) { return String(bar).split(/\s+/).filter(Boolean); }

async function playSection(idx) {
  if (BT.running) btStop();
  if (G.playing === idx) { stopGrid(); return; }
  stopGrid();
  await initAudio();
  const sec = song.sections[idx]; if (!sec) return;
  const bpb = beatsPerBar(), eighth = 60 / M.bpm / 2, steps = bpb * 2, barDur = eighth * steps;
  const pat = strumPattern(bpb), t0 = A.ctx.currentTime + 0.15;
  G.timeline = [];
  sec.bars.forEach((bar, b) => {
    const barStart = t0 + b * barDur;
    G.timeline.push({ t: barStart, bar: b });
    const chords = barChords(bar).map(c => parseChord(c) ? soundOf(c) : c);
    const voic = chords.map(c => { const v = getVoicing(parseChord(c)); return v ? voicingMidis(v) : null; });
    const per = steps / Math.max(1, chords.length);
    for (let s = 0; s < steps; s++) {
      const ci = Math.min(chords.length - 1, Math.floor(s / per));
      const notes = voic[ci]; if (!notes) continue;
      const chordStart = Math.round(ci * per) === s;
      const dir = pat[s] || (chordStart ? 'D' : null);
      if (!dir) continue;
      const accent = s === 0 ? 1.1 : s % 2 === 0 ? 1 : 0.85;
      strum(notes, barStart + s * eighth, dir, accent, eighth * 2.4);
    }
  });
  G.endAt = t0 + sec.bars.length * barDur + 0.3;
  G.playing = idx;
  updateGridButtons();
  const tick = () => {
    const now = A.ctx.currentTime;
    if (now >= G.endAt) { stopGrid(); return; }
    let cur = -1;
    for (const e of G.timeline) if (e.t <= now) cur = e.bar;
    $$(`.bar-cell[data-sec="${idx}"]`).forEach(el => el.classList.toggle('active', Number(el.dataset.bar) === cur));
    G.raf = requestAnimationFrame(tick);
  };
  G.raf = requestAnimationFrame(tick);
}
function stopGrid() {
  cancelAnimationFrame(G.raf);
  if (A.ctx) stopAllGuitar();
  G.playing = null; G.timeline = [];
  $$('.bar-cell.active').forEach(el => el.classList.remove('active'));
  updateGridButtons();
}
function updateGridButtons() {
  $$('[data-play-section]').forEach(b => {
    const on = Number(b.dataset.playSection) === G.playing;
    b.innerHTML = `<i data-lucide="${on ? 'square' : 'play'}" class="w-3.5 h-3.5"></i><span>${on ? 'Arrêter' : 'Écouter'}</span><span class="hidden sm:inline">${on ? '' : ' la grille'}</span>`;
    b.classList.toggle('bg-red-600', on); b.classList.toggle('text-white', on);
  });
  icons();
}
async function playChordAlone(sym) {
  await initAudio();
  const ti = song && typeof songTuningInfo === 'function' ? songTuningInfo(song) : null, v = ti && ti.shapes ? sheetVoicing(sym) : getVoicing(parseChord(sym)); if (!v) return;
  const O = ti && ti.shapes ? ti.open : OPEN_MIDI;
  strum(v.frets.map((f, i) => (f === null ? null : O[i] + f)).filter(n => n !== null), A.ctx.currentTime + 0.03, 'D', 1.1, 2.6);
}

/* =====================================================================
   DONNÉES : morceau par défaut
   ===================================================================== */
const PURPLE_RAIN = {
  title: 'Purple Rain', artist: 'Prince & The Revolution', album: 'Purple Rain', year: '1984',
  key: 'Bb Major', relative: 'Gm', bpm: 113, timeSignature: '4/4',
  groove: 'Ballade rock-gospel ample, croches lourdes et posées',
  tuning: 'Standard (E A D G B E)',
  sections: [
    { name: 'Intro & Couplet', bars: ['Bb(add9)', 'Gm7', 'F', 'Eb(add9)', 'Bb(add9)', 'Gm7', 'F', 'Eb(add9)'], note: 'Arpèges clairs, cordes à vide qui sonnent' },
    { name: 'Refrain', bars: ['Bb(add9)', 'Gm7', 'F', 'Eb(add9)', 'Bb(add9)', 'Gm7', 'F', 'Eb(add9)'], note: '« Purple rain, purple rain » — strumming plus ouvert' },
    { name: 'Pont', bars: ['Eb(add9)', 'Eb(add9)', 'Gm7', 'Gm7', 'F', 'F', 'Bb(add9)', 'Bb(add9)'], note: 'Montée de tension avant la reprise' },
    { name: 'Solo & Outro', bars: ['Bb(add9)', 'Gm7', 'F', 'Eb(add9)', 'Bb(add9)', 'Gm7', 'F', 'Eb(add9)'], note: 'Boucle du solo et du final choral' }
  ],
  harmony: "Progression I – vi – V – IV en Bb majeur (Bb – Gm – F – Eb), une boucle simple mais portée par des couleurs suspendues. Les ajouts de neuvième sur Bb et Eb laissent sonner des notes communes d'un accord à l'autre, ce qui crée ce halo planant et presque gospel. Le Gm7 joue le rôle de la relative mineure et apporte la mélancolie du texte.",
  voicings: ["Bb(add9) en barré A-shape, en laissant résonner la 9e (C) sur les cordes aiguës", "Gm7 barré E-shape à la 3e case pour garder la même zone du manche", "Eb(add9) : laisser la corde de Bb sonner comme note pivot", "Jouer en arpèges légers sur les couplets, plus large sur les refrains"],
  effects: ["Guitare rythmique claire avec chorus prononcé et grande réverbération", "Lead : overdrive/distorsion chantante, sustain long, delay audible sur les phrases du solo", "Guitare souvent associée à une Hohner « Mad Cat » (copie de Telecaster) chez Prince", "Réglages : micro manche ou position intermédiaire pour le clair, micro chevalet pour le solo"],
  toneMasterPro: [
    { name: 'Clair', usage: 'Intro et couplets : arpèges qui scintillent', amp: "Fender '65 Twin Reverb", ampSettings: 'Volume 4 · Treble 6 · Middle 5 · Bass 4 · Reverb 3', cab: 'Baffle 2x12 du Twin Reverb (IR par défaut du modèle)', effects: ['Compresseur léger (attaque lente) pour égaliser les arpèges', 'Chorus type Boss CE-2 : Rate 3 · Depth 6', 'Delay numérique ~350 ms · Feedback 20 % · Mix 15 %', 'Reverb Hall ou Plate longue · Mix 30 %'], tip: 'Micro manche ou position intermédiaire, attaque douce au médiator.' },
    { name: 'Crunch', usage: 'Refrains : rythmique plus large et ouverte', amp: 'British Plexi (Marshall 1959 Super Lead)', ampSettings: 'Gain 4 · Bass 5 · Middle 6 · Treble 6 · Presence 5', cab: '4x12 Marshall 1960TV Greenback', effects: ['Chorus léger : Rate 2 · Depth 3', 'Reverb Plate · Mix 20 %'], tip: 'Baissez le volume de la guitare pour retrouver un son presque clair sur les couplets.' },
    { name: 'Lead / Solo', usage: 'Solo final : son chantant, long sustain', amp: 'Marshall JCM800 2204', ampSettings: 'Gain 7 · Bass 5 · Middle 7 · Treble 6 · Presence 6', cab: '4x12 Marshall 1960TV Greenback', effects: ['Overdrive type Tube Screamer en boost : Drive 2 · Tone 5 · Level 8', 'Delay ~420 ms · Feedback 30 % · Mix 25 %', 'Reverb Hall · Mix 25 %'], tip: 'Micro chevalet. Le Mesa/Boogie Dual Rectifier (4x12 associé) est une alternative plus saturée.' }
  ],
  scales: [
    { name: 'Bb Major Pentatonic', root: 'Bb', type: 'major_pentatonic', usage: "La couleur la plus chantante pour le solo : elle évite les frottements et colle à la mélodie du refrain." },
    { name: 'G Minor Pentatonic', root: 'G', type: 'minor_pentatonic', usage: "Mêmes notes que la penta majeure de Bb, mais pensée depuis la relative : idéale pour les bends expressifs et le côté blues." },
    { name: 'Bb Major', root: 'Bb', type: 'major', usage: "La gamme complète pour enrichir les phrases avec le 4e degré (Eb) et la 7e majeure (A) sur les passages plus mélodiques." }
  ],
  history: {
    genesis: "Le titre a été capté en concert le 3 août 1983 au First Avenue de Minneapolis, lors d'un concert de bienfaisance au profit du Minnesota Dance Theatre. C'était aussi l'un des tout premiers concerts de Wendy Melvoin à la guitare au sein de The Revolution.\n\nPrince a gardé l'essentiel de cette prise live, puis a retravaillé le morceau en studio : overdubs, coupes et ajout d'un arrangement de cordes. À l'origine, il aurait envisagé une ballade aux accents country et aurait même proposé à Stevie Nicks d'en écrire les paroles, ce qu'elle a décliné.",
    reception: "Sorti en single en 1984 comme titre phare de la bande originale du film Purple Rain, le morceau atteint la 2e place du Billboard Hot 100. La musique du film vaut à Prince l'Oscar de la meilleure musique originale.\n\nDevenu son hymne absolu, il est régulièrement cité parmi les plus grandes chansons de tous les temps. Sa version sous la pluie lors de la mi-temps du Super Bowl XLI en 2007 est restée légendaire, et le titre est massivement revenu dans les classements après la mort de Prince en avril 2016."
  }
};

let song = null;
const UI = { tab: 'theory', scaleIdx: 0, display: 'notes' };
const GEMINI_DEFAULT = 'gemini-3.5-flash-lite';
/* Fournisseurs d'IA utilisables depuis le navigateur (version en ligne) */
const AI_PROVIDERS = {
  gemini: { name: 'Google Gemini', short: 'Gemini', model: GEMINI_DEFAULT, free: true, keyUrl: 'https://aistudio.google.com/apikey', ph: 'AIza…' },
  mistral: { name: 'Mistral AI', short: 'Mistral', model: 'mistral-small-latest', free: true, keyUrl: 'https://console.mistral.ai/api-keys', url: 'https://api.mistral.ai/v1/chat/completions', json: true },
  groq: { name: 'Groq (Llama)', short: 'Groq', model: 'llama-3.3-70b-versatile', free: true, keyUrl: 'https://console.groq.com/keys', url: 'https://api.groq.com/openai/v1/chat/completions', ph: 'gsk_…' },
  openrouter: { name: 'OpenRouter (modèles gratuits)', short: 'OpenRouter', model: 'openrouter/free', free: true, keyUrl: 'https://openrouter.ai/settings/keys', url: 'https://openrouter.ai/api/v1/chat/completions', ph: 'sk-or-…' },
  openai: { name: 'OpenAI (ChatGPT)', short: 'OpenAI', model: 'gpt-5.4-mini', free: false, keyUrl: 'https://platform.openai.com/api-keys', url: 'https://api.openai.com/v1/chat/completions', json: true, noTemp: true, ph: 'sk-…' },
  anthropic: { name: 'Anthropic (Claude)', short: 'Claude API', model: 'claude-haiku-5-5', free: false, keyUrl: 'https://console.anthropic.com/settings/keys', ph: 'sk-ant-…' },
  deepseek: { name: 'DeepSeek', short: 'DeepSeek', model: 'deepseek-chat', free: false, keyUrl: 'https://platform.deepseek.com/api_keys', url: 'https://api.deepseek.com/chat/completions', json: true, ph: 'sk-…' }
};
// Reprise des anciens réglages Gemini
if (!store.get('st_key_gemini', '') && store.get('st_gemini_key', '')) store.set('st_key_gemini', store.get('st_gemini_key', ''));
if (!store.get('st_model_gemini', '') && store.get('st_gemini_model', '')) store.set('st_model_gemini', store.get('st_gemini_model', ''));
const settings = {
  provider: AI_PROVIDERS[store.get('st_ai_provider', '')] ? store.get('st_ai_provider', '') : 'gemini',
  keys: Object.fromEntries(Object.keys(AI_PROVIDERS).map(k => [k, store.get('st_key_' + k, '')])),
  // Les anciens modèles Gemini (1.x, 2.x) ne sont plus servis : on revient au modèle conseillé
  models: Object.fromEntries(Object.keys(AI_PROVIDERS).map(k => { const m = store.get('st_model_' + k, ''); return [k, k === 'gemini' && /^gemini-[12]\./.test(m) ? '' : m]; })),
  drumEngine: store.get('st_drum_engine', 'auto')
};
const aiKey = () => settings.keys[settings.provider] || '';
const aiModel = () => settings.models[settings.provider] || AI_PROVIDERS[settings.provider].model;

function str(v) { return v === undefined || v === null ? '' : String(v).trim(); }
function normalizeSong(d) {
  d = d || {};
  const sections = (Array.isArray(d.sections) ? d.sections : []).map(s => {
    let bars = Array.isArray(s.bars) ? s.bars : String(s.bars || s.chords || '').split('|');
    bars = bars.flatMap(b => String(b).split('|')).map(b => b.replace(/\s+/g, ' ').trim()).filter(Boolean);
    return { name: str(s.name) || 'Section', bars, note: str(s.note) };
  }).filter(s => s.bars.length);
  const scales = (Array.isArray(d.scales) ? d.scales : []).map(s => {
    const name = str(s.name);
    const rp = parsePc(str(s.root) || name);
    return rp ? { name: name || str(s.root), root: rp.pc, type: resolveScaleType(s.type, name), usage: str(s.usage) } : null;
  }).filter(Boolean);
  return {
    title: str(d.title) || 'Titre inconnu', artist: str(d.artist), album: str(d.album), year: str(d.year),
    key: str(d.key) || '—', relative: str(d.relative), bpm: clamp(parseInt(d.bpm) || 100, 40, 240), ...(parseInt(d.bpm) ? {} : { bpmGuess: true }),
    timeSignature: str(d.timeSignature) || '4/4', groove: str(d.groove), tuning: str(d.tuning) || 'Standard (E A D G B E)',
    sections, harmony: str(d.harmony), voicings: asList(d.voicings), effects: asList(d.effects), scales,
    toneMasterPro: (Array.isArray(d.toneMasterPro) ? d.toneMasterPro : []).slice(0, 5).map(x => ({
      name: str(x.name) || 'Son', usage: str(x.usage), amp: str(x.amp), ampSettings: str(x.ampSettings), cab: str(x.cab), effects: asList(x.effects), tip: str(x.tip)
    })).filter(x => x.amp),
    history: { genesis: str(d.history?.genesis), reception: str(d.history?.reception) }
  };
}

/* =====================================================================
   RENDU
   ===================================================================== */
function q(s) { return encodeURIComponent(s); }

function renderSong() {
  const s = song, flats = useFlats(s.key);
  const query = `${s.title} ${s.artist}`;
  const yt = `https://music.youtube.com/search?q=${q(query)}`;
  const tuto = `https://www.youtube.com/results?search_query=${q(query + ' guitar lesson tutorial')}`;
  const ug = `https://www.ultimate-guitar.com/search.php?search_type=title&value=${q(query)}`;
  $('#songView').innerHTML = `
    <div class="card p-4 sm:p-7 relative overflow-hidden">
      <div class="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-red-600/15 blur-3xl pointer-events-none"></div>
      <div class="relative flex items-center gap-3 sm:gap-4">
        <a href="${yt}" target="_blank" rel="noopener" class="group flex items-center gap-3 sm:gap-4 min-w-0 flex-1" title="Écouter sur YouTube Music">
          <span class="w-11 h-11 sm:w-14 sm:h-14 rounded-full bg-red-600 group-hover:bg-red-500 grid place-items-center shrink-0 shadow-lg shadow-red-900/50 transition group-hover:scale-105">
            <i data-lucide="play" class="w-5 h-5 sm:w-6 sm:h-6 text-white fill-white ml-0.5"></i>
          </span>
          <div class="min-w-0">
            <h1 class="text-2xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight leading-tight group-hover:text-red-300 transition">${esc(s.title)}</h1>
            <p class="mt-0.5 sm:mt-1 text-sm sm:text-lg text-white/55 flex flex-wrap items-center gap-x-2">
              <span class="font-semibold">${esc(s.artist)}</span>
              ${s.year ? `<span class="mono text-[11px] sm:text-xs px-2 py-0.5 rounded-md bg-red-600/15 text-red-300 border border-red-500/30">${esc(s.year)}</span>` : ''}
              ${s.album && s.album.trim().toLowerCase() !== s.title.trim().toLowerCase() ? `<span class="text-white/40 text-xs sm:text-sm">· album ${esc(s.album)}</span>` : ''}
            </p>
          </div>
        </a>
        <button id="copyBtn" class="shrink-0 self-start inline-flex items-center gap-2 h-9 px-3 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-medium transition" aria-label="Copier la fiche">
          <i data-lucide="clipboard-copy" class="w-4 h-4"></i><span class="hidden sm:inline">Copier la fiche</span>
        </button>
      </div>
    </div>

    ${songToolsHTML()}
    ${checkBanner(s)}
    ${(() => { const ti = songTuningInfo(s); return ti ? `<div class="mt-3 rounded-2xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 flex flex-wrap items-center gap-x-3 gap-y-2">
      <div class="min-w-0 flex-1"><div class="font-bold text-amber-200">🎸 Accordage : ${esc(ti.label)}</div>
      <div class="text-[12px] text-white/60">${ti.shapes ? 'Les diagrammes d\'accords de cette fiche sont donnés pour cet accordage.' : 'Les formes d\'accords restent les mêmes qu\'en standard, tout sonne plus grave.'}</div></div>
      <a href="#accordeur" data-tune-song class="shrink-0 h-10 px-4 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-100 text-sm font-semibold grid place-items-center">Accorder ma guitare →</a></div>` : ''; })()}
    <div class="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-3 mt-3">
      ${infoCard('key-round', 'Tonalité & Relative', esc(keyOf(s.key, sv().t)), s.relative ? `Rel. : ${esc(s.relative)}` : '')}
      ${infoCard('gauge', 'Tempo & Signature', `${s.bpm} BPM <button data-edit-bpm class="align-middle ml-0.5 w-7 h-7 rounded-lg text-sm text-white/50 hover:text-white hover:bg-white/10" aria-label="Corriger le tempo" title="Corriger le tempo">✎</button> <span class="text-white/30">•</span> ${esc(s.timeSignature)}`, esc(s.groove))}
      ${infoCard('guitar', 'Accordage', esc(s.tuning), `<a href="#accordeur" data-tune-song class="inline-flex items-center gap-1 text-red-300 hover:text-red-200 font-semibold">Ouvrir l'accordeur →</a>`)}
    </div>

    <div class="mt-6 p-1 rounded-2xl bg-[#0d0d11] border border-white/10 grid grid-cols-5 gap-1" role="tablist">
      ${tabBtn('theory', 'list-music', 'Théorie & Accords', 'Accords')}
      ${tabBtn('backing', 'drum', 'Backing Track', 'Backing')}
      ${tabBtn('scales', 'sliders-horizontal', 'Gammes & Impro', 'Gammes')}
      ${tabBtn('tone', 'cable', 'Son de guitare', 'Son')}
      ${tabBtn('history', 'book-open', 'Histoire & Coulisses', 'Histoire')}
    </div>

    <div id="panel-theory" class="tab-panel mt-4 space-y-4">
      ${s.sections.length ? s.sections.map((sec, i) => sectionCard(sec, i)).join('') : '<div class="card p-6 text-white/50">Aucune grille disponible.</div>'}
      <p class="text-[11px] text-white/35 px-1 flex items-center gap-1.5"><i data-lucide="info" class="w-3.5 h-3.5"></i>Survolez (ou touchez) un accord pour son diagramme. Grilles générées par IA : à confronter aux tablatures.</p>
      <div class="grid gap-4">
        <div class="card p-5 sm:p-6">
          <h3 class="font-bold flex items-center gap-2 mb-3"><i data-lucide="palette" class="w-4 h-4 text-red-500"></i>Couleurs Harmoniques & Voicings</h3>
          <div class="prose-studio text-sm">${paragraphs(s.harmony)}</div>
          ${s.voicings.length ? `<ul class="mt-3 space-y-2">${s.voicings.map(v => `<li class="flex gap-2 text-sm text-white/75"><span class="mt-2 w-1.5 h-1.5 rounded-full bg-red-500 shrink-0"></span><span>${esc(v)}</span></li>`).join('')}</ul>` : ''}
        </div>
      </div>
      <div class="grid sm:grid-cols-2 gap-4">
        ${resourceCard(tuto, 'circle-play', 'Tutoriel Guitare YouTube', 'Leçons vidéo pour apprendre le morceau')}
        ${resourceCard(ug, 'file-music', 'Tabs & Grilles Ultimate Guitar', 'Tablatures et grilles de la communauté')}
      </div>
    </div>

    <div id="panel-backing" class="tab-panel mt-4 hidden"><div data-bt-mount="view"></div></div>

    <div id="panel-tone" class="tab-panel mt-4 space-y-4 hidden">
        <div class="card p-5 sm:p-6">
          <h3 class="font-bold flex items-center gap-2 mb-3"><i data-lucide="cable" class="w-4 h-4 text-red-500"></i>Chaîne d'Effets & Son Guitare</h3>
          <ol class="space-y-2.5">${s.effects.map((e, i) => `<li class="flex gap-3 text-sm text-white/75"><span class="mono text-[11px] w-6 h-6 rounded-md bg-red-600/15 text-red-300 border border-red-500/25 grid place-items-center shrink-0">${i + 1}</span><span class="pt-0.5">${esc(e)}</span></li>`).join('') || '<li class="text-white/50 text-sm">—</li>'}</ol>
        </div>
      ${tmpCard(s) || '<div class="card p-5 text-sm text-white/50">Pas de preset Tone Master Pro pour ce morceau : relancez l\'analyse pour en obtenir.</div>'}
    </div>

    <div id="panel-scales" class="tab-panel mt-4 space-y-4 hidden">
      <div data-bt-mount="scales"></div>
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3" id="scaleCards"></div>
      <div class="card p-4 sm:p-5">
        <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 class="font-bold" id="fbTitle"></h3>
            <p class="text-xs text-white/45 mt-0.5"><span class="inline-block w-2.5 h-2.5 rounded-full bg-red-600 align-middle mr-1"></span>Position principale (Box 1)
              <span class="inline-block w-2.5 h-2.5 rounded-full bg-white/15 border border-white/30 align-middle ml-3 mr-1"></span>Extensions
              <span class="inline-block w-2.5 h-2.5 rounded-full border-2 border-rose-500 align-middle ml-3 mr-1"></span>Tonique</p>
          </div>
          <div class="flex p-0.5 rounded-lg bg-black/50 border border-white/10">
            <button data-display="notes" class="disp-btn px-3 py-2 rounded-md text-xs font-semibold">Notes</button>
            <button data-display="degrees" class="disp-btn px-3 py-2 rounded-md text-xs font-semibold">Intervalles</button>
          </div>
        </div>
        <div class="scroll-x pb-2" id="fretboard"></div>
      </div>
    </div>

    <div id="panel-history" class="tab-panel mt-4 grid md:grid-cols-2 gap-4 hidden">
      <div class="card p-5 sm:p-7">
        <div class="w-10 h-10 rounded-xl bg-red-600/15 border border-red-500/25 grid place-items-center mb-4"><i data-lucide="mic-vocal" class="w-5 h-5 text-red-400"></i></div>
        <h3 class="font-bold text-lg mb-3">Genèse & Coulisses de Production</h3>
        <div class="prose-studio text-[15px]">${paragraphs(s.history.genesis) || '<p>—</p>'}</div>
      </div>
      <div class="card p-5 sm:p-7">
        <div class="w-10 h-10 rounded-xl bg-red-600/15 border border-red-500/25 grid place-items-center mb-4"><i data-lucide="trophy" class="w-5 h-5 text-red-400"></i></div>
        <h3 class="font-bold text-lg mb-3">Accueil Critique & Héritage</h3>
        <div class="prose-studio text-[15px]">${paragraphs(s.history.reception) || '<p>—</p>'}</div>
      </div>
    </div>`;
  UI.scaleIdx = 0;
  setTab(UI.tab);
  renderScales();
  btMountAll();
  icons();
}
function infoCard(icon, label, main, sub) {
  return `<div class="info-card card p-3.5 sm:p-5 flex gap-4 items-start">
    <div class="hidden lg:grid w-10 h-10 rounded-xl bg-gradient-to-br from-red-600/25 to-rose-700/10 border border-red-500/25 place-items-center shrink-0"><i data-lucide="${icon}" class="w-5 h-5 text-red-400"></i></div>
    <div class="min-w-0"><div class="text-[11px] uppercase tracking-wider text-white/40">${label}</div>
    <div class="mono font-bold text-base sm:text-lg mt-0.5 leading-tight">${main}</div>
    ${sub ? `<div class="text-xs text-white/50 mt-1">${sub}</div>` : ''}</div></div>`;
}
function tabBtn(id, icon, label, short) {
  return `<button class="tab-btn h-11 rounded-xl text-sm font-semibold text-white/60 hover:text-white flex items-center justify-center gap-2 transition" role="tab" data-tab="${id}" aria-selected="false">
    <i data-lucide="${icon}" class="w-4 h-4 hidden lg:block"></i><span class="hidden sm:inline">${label}</span><span class="sm:hidden text-[13px]">${short}</span></button>`;
}
function sectionCard(sec, i) {
  return `<div class="card p-3 sm:p-5">
    <div class="flex items-start justify-between gap-2 mb-2">
      <div class="flex items-center gap-2.5 sm:gap-3 min-w-0">
        <span class="mono text-[11px] w-7 h-7 rounded-lg bg-red-600/15 text-red-300 border border-red-500/25 grid place-items-center shrink-0">${String(i + 1).padStart(2, '0')}</span>
        <div class="min-w-0"><h3 class="font-bold">${esc(sec.name)}</h3>${sec.note ? `<p class="text-xs text-white/45">${esc(sec.note)}</p>` : ''}</div>
      </div>
      <div class="flex items-center gap-1.5 shrink-0"><button data-edit-section="${i}" class="h-9 px-2.5 rounded-lg border border-white/15 text-white/60 hover:text-white hover:bg-white/5 text-xs font-semibold" aria-label="Modifier la grille">✎</button>
      <button data-play-section="${i}" class="shrink-0 inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-red-500/40 text-red-200 hover:bg-red-600/20 text-xs font-semibold transition"></button></div>
    </div>
    <div class="grid grid-cols-4 lg:grid-cols-8 gap-1.5">
      ${sec.bars.map((bar, b) => `<div class="bar-cell rounded-lg border border-white/10 bg-black/30 px-0.5 pt-3.5 pb-1 flex flex-wrap items-center justify-center gap-x-0.5" data-sec="${i}" data-bar="${b}">
          <span class="absolute top-0.5 left-1.5 mono text-[9px] text-white/30">${b + 1}</span>
          ${barChords(bar).map(c => parseChord(c) ? shapeOf(c) : c).map(c => parseChord(c) ? `<button class="chord-chip text-white/90" data-chord="${esc(c)}">${esc(c)}</button>` : `<span class="mono text-sm text-white/40">${esc(c)}</span>`).join('')}
        </div>`).join('')}
    </div></div>`;
}
function tmpCard(s) {
  if (!s.toneMasterPro || !s.toneMasterPro.length) return '';
  const row = (label, val) => val ? `<div><div class="text-[10px] uppercase tracking-wider text-white/40">${label}</div><div class="text-sm text-white/85 mt-0.5">${esc(val)}</div></div>` : '';
  return `<div class="card p-5 sm:p-6">
    <div class="flex flex-wrap items-center justify-between gap-2 mb-4">
      <h3 class="font-bold flex items-center gap-2"><i data-lucide="sliders-horizontal" class="w-4 h-4 text-red-500"></i>Presets Fender Tone Master Pro</h3>
      <span class="text-[11px] text-white/40">Réglages de départ, à affiner à l'oreille</span>
    </div>
    <div class="grid ${['', '', 'md:grid-cols-2', 'md:grid-cols-3', 'md:grid-cols-2 xl:grid-cols-4', 'md:grid-cols-3'][s.toneMasterPro.length] || 'md:grid-cols-3'} gap-3">
      ${s.toneMasterPro.map(p => `<div class="rounded-2xl bg-black/30 border border-white/10 p-4 space-y-3">
        <div><span class="mono text-[11px] font-bold px-2 py-1 rounded-md bg-red-600/15 text-red-300 border border-red-500/30">${esc(p.name)}</span>
          ${p.usage ? `<p class="text-xs text-white/50 mt-2">${esc(p.usage)}</p>` : ''}</div>
        ${row('Ampli', p.amp)}${row('Réglages', p.ampSettings)}${row('Baffle', p.cab)}
        ${p.effects.length ? `<div><div class="text-[10px] uppercase tracking-wider text-white/40">Effets (dans l'ordre)</div><ol class="mt-1 space-y-1">${p.effects.map((e, i) => `<li class="flex gap-2 text-sm text-white/80"><span class="mono text-[10px] text-red-300 pt-0.5">${i + 1}</span><span>${esc(e)}</span></li>`).join('')}</ol></div>` : ''}
        ${p.tip ? `<p class="text-xs text-white/55 border-t border-white/10 pt-2">💡 ${esc(p.tip)}</p>` : ''}
      </div>`).join('')}
    </div>
    <p class="text-[11px] text-white/35 mt-3">Les amplis non Fender portent sur le Tone Master Pro un nom « inspiré » (ex. British Plexi pour le Marshall Plexi, UK 30 pour le Vox AC30) : vérifiez l'intitulé exact dans votre firmware.</p>
  </div>`;
}
function resourceCard(href, icon, title, sub) {
  return `<a href="${href}" target="_blank" rel="noopener" class="card p-5 flex items-center gap-4 group hover:border-red-500/40 transition">
    <div class="w-12 h-12 rounded-xl bg-red-600 grid place-items-center shadow-lg shadow-red-900/40 shrink-0"><i data-lucide="${icon}" class="w-6 h-6 text-white"></i></div>
    <div class="flex-1 min-w-0"><div class="font-bold">${title}</div><div class="text-xs text-white/50 mt-0.5">${sub}</div></div>
    <i data-lucide="external-link" class="w-4 h-4 text-white/40 group-hover:text-red-400 transition"></i></a>`;
}
function setTab(t) {
  UI.tab = t;
  $$('.tab-btn').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === t)));
  $$('.tab-panel').forEach(p => p.classList.toggle('hidden', p.id !== 'panel-' + t));
}

/* ---------- Gammes & manche ---------- */
function renderScales() {
  const s = song;
  const flats = useFlats(s.key);
  $('#scaleCards').innerHTML = s.scales.map((sc, i) => `
    <div class="card p-4 cursor-pointer transition ${i === UI.scaleIdx ? 'border-red-500/60 bg-red-950/20' : 'hover:border-white/20'}" data-scale="${i}">
      <div class="flex items-start justify-between gap-2">
        <div><div class="font-bold">${esc(sc.name)}</div>
        <div class="mono text-[11px] text-red-300/80 mt-1">${SCALES[sc.type].map(iv => noteName(sc.root + iv, flats)).join(' · ')}</div></div>
        ${i === UI.scaleIdx ? '<span class="text-[10px] mono px-2 py-0.5 rounded bg-red-600 text-white shrink-0">SUR LE MANCHE</span>' : ''}
      </div>
      <p class="text-sm text-white/60 mt-2 leading-relaxed">${esc(sc.usage)}</p>
      <button data-play-scale="${i}" class="mt-3 inline-flex items-center gap-2 h-9 px-3.5 rounded-lg border border-red-500/40 text-red-200 hover:bg-red-600/20 text-xs font-semibold transition"><i data-lucide="play" class="w-3.5 h-3.5"></i>Écouter la gamme</button>
    </div>`).join('') || '<div class="card p-6 text-white/50">Aucune gamme proposée.</div>';
  $$('.disp-btn').forEach(b => {
    const on = b.dataset.display === UI.display;
    b.className = 'disp-btn px-3 py-2 rounded-md text-xs font-semibold transition ' + (on ? 'bg-gradient-to-r from-red-600 to-rose-600 text-white' : 'text-white/55 hover:text-white');
  });
  renderFretboard();
  icons();
}
function renderFretboard() {
  const sc = song.scales[UI.scaleIdx];
  const fb = $('#fretboard');
  if (!sc) { fb.innerHTML = ''; $('#fbTitle').textContent = ''; return; }
  const flats = useFlats(sc.name) || useFlats(song.key);
  const ivs = SCALES[sc.type];
  const [lo, hi] = boxRange(sc.root, sc.type);
  $('#fbTitle').innerHTML = `${esc(sc.name)} <span class="mono text-xs text-white/40 font-normal ml-2">Box 1 : cases ${lo}–${hi}</span>`;
  const strings = [5, 4, 3, 2, 1, 0]; // aigu en haut
  const names = ['E', 'A', 'D', 'G', 'B', 'E'];
  const widths = [3, 2.6, 2.2, 1.7, 1.3, 1];
  let h = '<div class="fb-grid">';
  // Numéros de cases
  h += '<div class="fb-cell nolabel"></div>';
  for (let f = 0; f <= 22; f++) h += `<div class="fb-cell nolabel mono text-[11px] ${f >= lo && f <= hi ? 'text-red-400 font-bold' : 'text-white/35'}">${f}</div>`;
  strings.forEach(si => {
    h += `<div class="fb-cell nolabel mono text-xs font-bold text-white/50">${names[si]}</div>`;
    for (let f = 0; f <= 22; f++) {
      const midi = OPEN_MIDI[si] + f, semi = ((midi - sc.root) % 12 + 12) % 12;
      const inScale = ivs.includes(semi);
      const cls = f === 0 ? 'fb-open' : 'fb-fret';
      let dot = '';
      if (inScale) {
        const box = f >= lo && f <= hi;
        const label = UI.display === 'notes' ? noteName(midi % 12, flats) : degreeLabel(semi, sc.type);
        dot = `<button class="fb-dot ${box ? 'box' : 'ext'} ${semi === 0 ? 'root' : ''}" data-midi="${midi}" aria-label="${noteName(midi % 12, flats)}">${label}</button>`;
      }
      h += `<div class="fb-cell ${cls} ${f >= lo && f <= hi ? 'bg-red-500/[.05]' : ''}" style="--sw:${widths[si]}px">${dot}</div>`;
    }
  });
  // Repères (inlays)
  h += '<div class="fb-cell nolabel h-6"></div><div class="fb-cell nolabel h-6"></div>';
  for (let f = 1; f <= 22; f++) {
    const m = [3, 5, 7, 9, 15, 17, 19, 21].includes(f) ? '<span class="w-2 h-2 rounded-full bg-white/25"></span>' : f === 12 ? '<span class="flex gap-1.5"><span class="w-2 h-2 rounded-full bg-white/25"></span><span class="w-2 h-2 rounded-full bg-white/25"></span></span>' : '';
    h += `<div class="fb-cell nolabel" style="height:22px">${m}</div>`;
  }
  fb.innerHTML = h + '</div>';
  // Faire défiler pour montrer la box
  const target = Math.max(0, (lo - 1) * 52);
  fb.scrollLeft = target;
}
async function playScale(i) {
  stopGrid();
  await initAudio();
  const sc = song.scales[i]; if (!sc) return;
  const [lo, hi] = boxRange(sc.root, sc.type);
  const ivs = SCALES[sc.type];
  const set = new Set();
  for (let si = 0; si < 6; si++) for (let f = lo; f <= hi; f++) {
    const m = OPEN_MIDI[si] + f;
    if (ivs.includes(((m - sc.root) % 12 + 12) % 12)) set.add(m);
  }
  let notes = [...set].sort((a, b) => a - b);
  const firstRoot = notes.findIndex(m => ((m - sc.root) % 12 + 12) % 12 === 0);
  if (firstRoot > 0) notes = notes.slice(firstRoot);
  const seq = notes.concat(notes.slice(0, -1).reverse());
  const step = 60 / M.bpm / 2, t0 = A.ctx.currentTime + 0.08;
  seq.forEach((m, k) => playNote(m, t0 + k * step, step * 1.6, 0.95));
}


/* ---------- Vérification d'une fiche (cohérence tempo / tonalité / accords) ---------- */
// Renvoie la liste des points douteux, avec une correction proposée quand c'est possible
function keyScore(chs, root, minor) {
  const tonic = minor ? (root + 3) % 12 : root, MAJ_DEG = [0, 2, 4, 5, 7, 9, 11], QUAL = ['maj', 'm', 'm', 'maj', 'maj', 'm', 'dim'];
  let ok = 0;
  chs.forEach(c => {
    const deg = MAJ_DEG.indexOf((c.root - tonic + 12) % 12);
    if (deg < 0) { if (minor && (c.root - root + 12) % 12 === 7 && !/^m(?!aj)/.test(c.quality)) ok += 0.8; return; } // V7 en mineur
    const minorQ = /^m(?!aj)|dim/.test(c.quality), want = QUAL[deg];
    ok += (want === 'm') === minorQ || want === 'dim' || /sus|5$/.test(c.quality) ? 1 : 0.4;
  });
  // la tonique compte un peu plus si elle ouvre ou ferme le morceau
  if (chs.length && (chs[0].root === root || chs[chs.length - 1].root === root)) ok += 0.6;
  return chs.length ? ok / chs.length : 1;
}
function parseKey(k) { const p = parsePc(k || ''); if (!p) return null; const rest = String(k).slice(p.len).trim().toLowerCase(); return { root: p.pc, minor: /^(m(?!aj)|min|mineur)/.test(rest) }; }
const keyName = (r, m) => XNAMES[r] + (m ? 'm' : '');
function checkSong(s) {
  const out = [];
  if (!s || s.checked) return out;
  const all = (s.sections || []).flatMap(x => x.bars.flatMap(barChords)).filter(c => c !== '%' && c !== '-' && c !== '/');
  const bad = [...new Set(all.filter(c => !parseChord(c)))];
  const chs = all.map(parseChord).filter(Boolean);
  // Tempo
  const g = `${s.groove || ''} ${s.timeSignature || ''}`.toLowerCase();
  if (s.bpmGuess) out.push({ k: 'bpm', t: `Le tempo n'a pas été trouvé (${s.bpm} BPM par défaut).` });
  else if (/(slow|lent|ballad|ballade|calme)/.test(g) && s.bpm > 125) out.push({ k: 'bpm', t: `${s.bpm} BPM paraît rapide pour un morceau lent : le vrai tempo est peut-être ${Math.round(s.bpm / 2)}.`, fix: Math.round(s.bpm / 2) });
  else if (/(punk|metal|métal|rapide|fast|speed|thrash|énergique)/.test(g) && s.bpm < 85) out.push({ k: 'bpm', t: `${s.bpm} BPM paraît lent pour ce style : le vrai tempo est peut-être ${s.bpm * 2}.`, fix: s.bpm * 2 });
  else if (s.bpm < 50 || s.bpm > 210) out.push({ k: 'bpm', t: `${s.bpm} BPM est inhabituel : vérifie s'il ne faut pas le doubler ou le diviser par deux.`, fix: s.bpm < 50 ? s.bpm * 2 : Math.round(s.bpm / 2) });
  // Tonalité
  const k = parseKey(s.key);
  if (!k) out.push({ k: 'key', t: 'La tonalité n\'est pas indiquée.' });
  else if (chs.length >= 3) {
    const mine = keyScore(chs, k.root, k.minor);
    let best = null; for (let r = 0; r < 12; r++) for (const m of [false, true]) { const sc = keyScore(chs, r, m); if (!best || sc > best.sc) best = { r, m, sc }; }
    const rel = (k.minor ? (k.root + 3) % 12 : (k.root + 9) % 12);
    const sameSet = best.r === rel && best.m !== k.minor;
    if (mine < 0.6 && best.sc - mine > 0.15 && !sameSet) out.push({ k: 'key', t: `La tonalité ${s.key} colle mal aux accords : ils font plutôt penser à ${keyName(best.r, best.m)}.`, fix: keyName(best.r, best.m) });
  }
  // Accords et grille
  if (bad.length) out.push({ k: 'chords', t: `Accord${bad.length > 1 ? 's' : ''} non reconnu${bad.length > 1 ? 's' : ''} : ${bad.slice(0, 6).join(', ')}. Corrige la grille avec ✎.` });
  if (!(s.sections || []).length) out.push({ k: 'chords', t: 'Aucune grille d\'accords dans cette fiche.' });
  if (!/^\d+\/\d+$/.test(s.timeSignature || '')) out.push({ k: 'ts', t: `Signature « ${s.timeSignature} » inhabituelle.` });
  return out;
}
function checkBanner(s) {
  const w = checkSong(s); if (!w.length) return '';
  return `<div class="mt-3 rounded-2xl border border-amber-400/40 bg-amber-500/10 p-4">
    <div class="flex items-center gap-2"><div class="font-bold text-amber-200 flex-1">⚠️ À vérifier</div><button data-chk="ok" class="text-[12px] text-white/50 hover:text-white">C'est bon, masquer</button></div>
    <ul class="mt-2 space-y-2 text-[13px] text-white/75">${w.map(x => `<li class="flex flex-wrap items-center gap-2"><span class="flex-1 min-w-[200px]">${esc(x.t)}</span>${x.fix != null ? `<button data-chk="${x.k}" data-fix="${esc(String(x.fix))}" class="h-8 px-3 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-100 text-[12px] font-semibold">Mettre ${esc(String(x.fix))}${x.k === 'bpm' ? ' BPM' : ''}</button>` : ''}${x.k === 'bpm' && x.fix == null ? '<button data-edit-bpm class="h-8 px-3 rounded-lg border border-white/15 bg-white/5 text-[12px] font-semibold">Corriger</button>' : ''}</li>`).join('')}</ul>
    <div class="text-[11px] text-white/40 mt-2">Vérification automatique : elle peut se tromper. Fie-toi à ton oreille.</div></div>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-chk]'); if (!b || !song) return;
  const k = b.dataset.chk, f = b.dataset.fix;
  if (k === 'ok') song.checked = true;
  else if (k === 'bpm') { song.bpm = +f; delete song.bpmGuess; setBpm(song.bpm); }
  else if (k === 'key') { song.key = f; const p = parseKey(f); if (p) song.relative = p.minor ? XNAMES[(p.root + 3) % 12] : XNAMES[(p.root + 9) % 12] + 'm'; }
  libSave(song); renderSong(); toast(k === 'ok' ? 'Avertissement masqué' : 'Fiche corrigée');
});

/* ---------- Accordage du morceau ---------- */
// Accordages qui changent les formes d'accords (drop, open, DADGAD). Les accordages « tout plus bas » gardent les formes standard.
const SHAPE_SAME = new Set(['standard', 'eb', 'd', 'cstd']);
function songTuningInfo(s) {
  if (!s || !s.tuning) return null;
  const k = tuningFromText(s.tuning), t = TUNINGS.find(x => x[0] === k);
  if (!t || k === 'standard') return null;
  return { k, label: t[1], open: t[2], shapes: !SHAPE_SAME.has(k) };
}
// Diagramme d'un accord dans l'accordage du morceau
function sheetVoicing(sym) {
  const ch = parseChord(sym), ti = songTuningInfo(song);
  if (!ch) return null;
  if (ti && ti.shapes && QIV[ch.quality]) { const v = genVoicings(ch.root, ch.quality, ti.open)[0]; if (v) return { frets: v.frets, ...fingering(v.frets) }; }
  return getVoicing(ch);
}

/* ---------- Infobulle accords ---------- */
const TT = { el: null, hideTimer: null, sym: null, sheet: false };
const isTouchUI = () => window.matchMedia('(hover: none)').matches || window.innerWidth < 640;
function showTooltip(chip, asSheet) {
  clearTimeout(TT.hideTimer);
  const sym = chip.dataset.chord; TT.sym = sym; TT.sheet = asSheet;
  const v = sheetVoicing(sym), tti = songTuningInfo(song);
  const el = $('#tooltip');
  el.innerHTML = `
    <div class="flex items-center justify-between mb-1">
      <div><div class="mono font-bold text-lg text-white">${esc(sym)}</div>
      <div class="mono text-[10px] text-white/40">${v ? v.frets.map(f => (f === null ? 'x' : f)).join(' ') : ''}${tti && tti.shapes ? ' · ' + esc(tti.label.split(' (')[0]) : ''}</div></div>
      <button data-tt-close class="${asSheet ? '' : 'hidden'} w-9 h-9 rounded-lg bg-white/5 grid place-items-center text-xl leading-none" aria-label="Fermer">×</button>
    </div>
    <div class="${asSheet ? 'max-w-[200px] mx-auto' : ''}">${chordSVG(v)}</div>
    <button data-tt-play class="mt-2 w-full h-10 rounded-lg bg-gradient-to-r from-red-600 to-rose-600 text-white text-sm font-semibold flex items-center justify-center gap-2"><i data-lucide="volume-2" class="w-4 h-4"></i>Écouter l'accord</button>`;
  el.classList.toggle('sheet', asSheet);
  el.style.display = 'block';
  if (!asSheet) {
    el.style.width = '220px';
    const r = chip.getBoundingClientRect(), w = 220, hgt = el.offsetHeight;
    let left = clamp(r.left + r.width / 2 - w / 2, 8, window.innerWidth - w - 8);
    let top = r.top - hgt - 10;
    if (top < 76) top = r.bottom + 10;
    el.style.left = left + 'px'; el.style.top = top + 'px'; el.style.bottom = 'auto';
  } else {
    el.style.width = ''; el.style.bottom = '0';
  }
  icons();
}
function hideTooltip(delay = 0) {
  clearTimeout(TT.hideTimer);
  TT.hideTimer = setTimeout(() => { $('#tooltip').style.display = 'none'; TT.sym = null; }, delay);
}

/* ---------- Copier la fiche ---------- */
function summaryText() {
  const s = song;
  const lines = [
    `${s.title} — ${s.artist}`, [s.album, s.year].filter(Boolean).join(' • '), '',
    `Tonalité : ${s.key}${s.relative ? ' (relative : ' + s.relative + ')' : ''}`,
    `Tempo : ${s.bpm} BPM • ${s.timeSignature}${s.groove ? ' — ' + s.groove : ''}`,
    `Accordage : ${s.tuning}`, '', '== GRILLES =='
  ];
  s.sections.forEach(sec => {
    lines.push(`[${sec.name}]`);
    for (let i = 0; i < sec.bars.length; i += 4) lines.push('| ' + sec.bars.slice(i, i + 4).join(' | ') + ' |');
  });
  lines.push('', '== HARMONIE ==', s.harmony, ...s.voicings.map(v => '- ' + v));
  lines.push('', '== SON GUITARE ==', ...s.effects.map(e => '- ' + e));
  if (s.toneMasterPro.length) {
    lines.push('', '== PRESETS FENDER TONE MASTER PRO ==');
    s.toneMasterPro.forEach(p => lines.push(`[${p.name}]${p.usage ? ' ' + p.usage : ''}`, `Ampli : ${p.amp}${p.ampSettings ? ' — ' + p.ampSettings : ''}`, ...(p.cab ? [`Baffle : ${p.cab}`] : []), ...p.effects.map((e, i) => `${i + 1}. ${e}`), ...(p.tip ? ['Astuce : ' + p.tip] : [])));
  }
  lines.push('', '== GAMMES ==', ...s.scales.map(sc => `- ${sc.name} : ${sc.usage}`));
  lines.push('', '== HISTOIRE ==', s.history.genesis, '', s.history.reception, '', "— Le coin d'Alex");
  return lines.join('\n');
}
async function copySummary() {
  const text = summaryText();
  try { await navigator.clipboard.writeText(text); }
  catch (e) {
    const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (_) {} ta.remove();
  }
  toast('Fiche copiée dans le presse-papiers');
}

/* =====================================================================
   GEMINI
   ===================================================================== */
function buildPrompt(query) {
  return `Tu es un musicologue et guitariste de studio expert. Analyse le morceau : "${query}".
Réponds UNIQUEMENT avec un objet JSON valide, sans aucun texte autour, respectant exactement ce schéma :
{
  "title": "titre officiel", "artist": "artiste", "album": "album d'origine", "year": "année de sortie",
  "key": "tonalité en notation américaine, ex: Bb Major ou E Minor",
  "relative": "relative en notation courte, ex: Gm ou G",
  "bpm": 113,
  "timeSignature": "4/4",
  "groove": "description très courte du groove en français (max 10 mots)",
  "tuning": "ex: Standard (E A D G B E) ou Drop D (D A D G B E) ; préciser un capodastre éventuel",
  "sections": [
    { "name": "ex: Intro & Couplet", "bars": ["Bb(add9)", "Gm7", "F Eb", "Eb"], "note": "remarque de jeu courte en français" }
  ],
  "harmony": "un paragraphe en français sur les couleurs harmoniques et la fonction des accords",
  "voicings": ["3 à 5 conseils de voicings en français"],
  "effects": ["3 à 5 éléments de la chaîne d'effets et du son de guitare : guitare, micro, ampli, effets"],
  "toneMasterPro": [
    { "name": "nom court du son tel qu'il sert dans CE morceau (ex. Crunch couplets, Fuzz solo, Clair trémolo intro)", "usage": "où ce son est utilisé dans le morceau", "amp": "modèle d'ampli du Fender Tone Master Pro", "ampSettings": "Gain 3 · Bass 5 · Middle 6 · Treble 6 …", "cab": "baffle / IR du Tone Master Pro", "effects": ["effet 1 avec réglages", "effet 2 avec réglages"], "tip": "conseil de jeu (micro de la guitare, attaque…)" },
    { "name": "…", "...": "même structure, un objet par son réellement entendu" }
  ],
  "scales": [ { "name": "G Minor Pentatonic", "root": "G", "type": "minor_pentatonic", "usage": "usage musical en français, 1 à 2 phrases" } ],
  "history": { "genesis": "genèse et coulisses de production, 2 paragraphes en français", "reception": "accueil critique et héritage, 2 paragraphes en français" }
}
Règles strictes :
- Accords EXCLUSIVEMENT en notation américaine (C, Dm7, Bb(add9), F#m7b5, Fsus4, G/B…), jamais Do/Ré/Mi.
- Chaque élément de "bars" représente UNE mesure. Si une mesure contient deux accords, sépare-les par un espace ("F Eb").
- 3 à 6 sections, 4 à 16 mesures chacune, dans l'ordre du morceau. Ne répète pas les reprises identiques inutilement.
- "type" de gamme parmi : major, natural_minor, major_pentatonic, minor_pentatonic, blues, major_blues, dorian, mixolydian, lydian, phrygian, harmonic_minor, melodic_minor, phrygian_dominant.
- 2 à 4 gammes. "bpm" est un entier entre 40 et 240.
- "toneMasterPro" : UNIQUEMENT les sons de guitare réellement utilisés dans le morceau, de 1 à 5, dans l'ordre où ils apparaissent. Pas de modèle imposé : s'il n'y a pas de son clair, n'en mets pas ; s'il n'y a pas de solo, pas de son lead ; si le morceau a un son particulier (fuzz, wah, trémolo, slide, octaver, acoustique simulée, guitare 12 cordes…), crée un son dédié. Un morceau joué d'un bout à l'autre avec un seul son n'a qu'un preset. Le tout pour reproduire le son du titre sur un Fender Tone Master Pro. N'utilise QUE des modèles présents sur le Tone Master Pro, par exemple :
  Amplis Fender : '59 Bassman, '65 Princeton Reverb, '65 Deluxe Reverb, '65 Twin Reverb, '65 Super Reverb, Vibro-King, Blues Junior, Bassbreaker, EVH 5150 III Stealth.
  Amplis inspirés (nom Tone Master Pro puis original entre parenthèses) : UK 30 Normal / Brilliant (Vox AC30), British Plexi (Marshall 1959 Super Lead), Marshall JCM800 2204, Marshall Silver Jubilee 2553, Mesa/Boogie Mark I, Mesa/Boogie Dual Rectifier, Roland JC-120 Jazz Chorus.
  Baffles : 1x12 '65 Deluxe Reverb, 4x10 '59 Bassman Jensen P10R, 4x10 '65 Super Reverb Jensen P10R, 2x12 Vox AC30 Alnico Blue ou Greenback, 2x12 Roland JC-120, 2x12 Marshall Jubilee G12-75, 4x12 Marshall 1960TV Greenback.
  Effets : désigne-les par type et pédale de référence (ex. « Overdrive type Tube Screamer », « Chorus type Boss CE-2 », « Delay analogique », « Reverb Spring/Plate/Hall », « Wah », « Fuzz type Fuzz Face », « Trémolo optique Fender »), avec des réglages chiffrés.
  Si le son original utilise un ampli absent, choisis le modèle le plus proche et dis-le dans "tip".
- Donne la version la plus communément admise ; reste factuel, sans inventer d'anecdotes incertaines.`;
}
/* Claude (capacité « sample » de l'app Claude) — aucune clé requise */
let claudeAI = null;
const claudeReady = (window.claude && typeof window.claude.use === 'function')
  ? window.claude.use('sample').then(s => { claudeAI = s; refreshAiBadge(); return s; }).catch(() => null)
  : Promise.resolve(null);
function refreshAiBadge() {
  const b = $('#aiBadge'); if (!b) return;
  b.textContent = claudeAI ? 'IA : Claude' : aiKey() ? 'IA : ' + AI_PROVIDERS[settings.provider].short : 'IA : non connectée';
  b.className = 'hidden sm:inline-flex items-center h-7 px-2.5 rounded-full text-[11px] font-semibold border ' + (claudeAI || aiKey() ? 'border-red-500/40 text-red-200 bg-red-600/10' : 'border-white/10 text-white/40');
}
function parseJsonLoose(v) {
  if (v && typeof v === 'object') return v;
  const t = String(v || '').replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
  return JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));
}
async function fetchSongClaude(query, ai) {
  const prompt = buildPrompt(query);
  try {
    if (typeof ai.json === 'function') return parseJsonLoose(await ai.json(prompt, { modelTier: 'default' }));
    const r = await ai(prompt, { modelTier: 'default' });
    return parseJsonLoose(r.text);
  } catch (e) {
    if (e && e.code === 'not_granted') throw new Error("L'accès à Claude n'a pas été autorisé pour cette app.");
    if (e && e.code === 'rate_limited') throw new Error('Trop de demandes rapprochées : réessayez dans un instant.');
    if (e instanceof SyntaxError) throw new Error('Réponse illisible, relancez la recherche.');
    throw new Error((e && e.message) || 'Erreur pendant l\'analyse par Claude.');
  }
}
async function readApiError(res) {
  try { const j = await res.json(); return j.error?.message || j.message || (typeof j.error === 'string' ? j.error : '') || ''; } catch (e) { return ''; }
}
function apiFail(status, msg) {
  const name = AI_PROVIDERS[settings.provider].name;
  if (status === 401 || status === 403) return new Error(`Clé refusée par ${name} : vérifiez-la dans ⚙️.${msg ? ' (' + msg + ')' : ''}`);
  if (status === 429) return new Error(`Limite de ${name} atteinte : patientez un peu ou changez d'IA dans ⚙️.${msg ? ' (' + msg + ')' : ''}`);
  if (status === 402) return new Error(`Crédit épuisé chez ${name} : rechargez votre compte ou choisissez une IA gratuite dans ⚙️.`);
  return new Error(`Erreur ${name} (${status})${msg ? ' : ' + msg : ''}`);
}
async function fetchGemini(prompt, retried = false) {
  const model = aiModel();
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': aiKey() },
    body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { temperature: 0.4, responseMimeType: 'application/json' } })
  });
  if (!res.ok) {
    const msg = await readApiError(res);
    // Modèle retiré : Google indique son remplaçant (« use models/xxx ») → on le prend et on réessaie une fois
    const next = (/use\s+models\/([\w.-]+)/i.exec(msg) || [])[1] || (res.status === 404 && model !== GEMINI_DEFAULT ? GEMINI_DEFAULT : '');
    if (!retried && next && next !== model) {
      settings.models.gemini = next; store.set('st_model_gemini', next);
      toast(`Modèle Gemini mis à jour : ${next}`);
      return fetchGemini(prompt, true);
    }
    throw apiFail(res.status, msg);
  }
  const data = await res.json();
  return (data.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('');
}
async function fetchAnthropic(prompt) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': aiKey(), 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
    body: JSON.stringify({ model: aiModel(), max_tokens: 8000, messages: [{ role: 'user', content: prompt }] })
  });
  if (!res.ok) throw apiFail(res.status, await readApiError(res));
  const data = await res.json();
  return (data.content || []).map(c => c.text || '').join('');
}
async function fetchOpenAICompatible(prompt) {
  const P = AI_PROVIDERS[settings.provider];
  const headers = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + aiKey() };
  if (settings.provider === 'openrouter') { headers['HTTP-Referer'] = location.origin; headers['_N-Title'] = "Le coin d'Alex"; }
  const body = { model: aiModel(), messages: [{ role: 'system', content: 'Tu réponds uniquement avec un objet JSON valide, sans texte autour.' }, { role: 'user', content: prompt }] };
  if (P.json) body.response_format = { type: 'json_object' };
  if (!P.noTemp) body.temperature = 0.4;
  const res = await fetch(P.url, { method: 'POST', headers, body: JSON.stringify(body) });
  if (!res.ok) throw apiFail(res.status, await readApiError(res));
  const data = await res.json();
  return data.choices?.[0]?.message?.content || '';
}
async function fetchSong(query) {
  const prompt = buildPrompt(query);
  const text = settings.provider === 'gemini' ? await fetchGemini(prompt)
    : settings.provider === 'anthropic' ? await fetchAnthropic(prompt)
    : await fetchOpenAICompatible(prompt);
  if (!text) throw new Error('Réponse vide du modèle.');
  try { return parseJsonLoose(text); }
  catch (e) { throw new Error("La réponse de l'IA n'est pas exploitable : relancez la recherche ou essayez un autre modèle dans ⚙️."); }
}
function showSkeleton() {
  $('#songView').innerHTML = `<div class="space-y-3">
    <div class="skeleton h-40 rounded-2xl"></div>
    <div class="grid sm:grid-cols-3 gap-3"><div class="skeleton h-24 rounded-2xl"></div><div class="skeleton h-24 rounded-2xl"></div><div class="skeleton h-24 rounded-2xl"></div></div>
    <div class="skeleton h-72 rounded-2xl"></div></div>`;
}
async function search(query) {
  if (!navigator.onLine && query && query.trim()) { const ws = query.trim().toLowerCase().split(/\s+/), hit = libAll().find(e => ws.every(w => songId(e.song).includes(w))); toast(hit ? 'Hors ligne : ouverture de ta fiche enregistrée' : 'Hors ligne : l\'analyse IA a besoin du réseau. Tes fiches enregistrées restent dans Setlist.'); if (hit) openSong(hit.id); return; }
  query = String(query || '').trim();
  if (!query) return;
  $('#searchError').classList.add('hidden');
  const ai = claudeAI || (window.claude ? await claudeReady : null);
  if (!ai && !aiKey()) { openSettings("Pour analyser un morceau, choisissez une IA et collez sa clé (gratuite chez Gemini, Mistral, Groq ou OpenRouter)."); return; }
  const btn = $('#searchBtn'), prev = song;
  btn.disabled = true; btn.innerHTML = '<i data-lucide="loader-circle" class="w-4 h-4 animate-spin"></i><span class="hidden sm:inline">Analyse…</span>'; icons();
  stopGrid(); hideTooltip(); if (BT.running) btStop();
  showSkeleton();
  try {
    const d = normalizeSong(ai ? await fetchSongClaude(query, ai) : await fetchSong(query));
    if (!d.sections.length) throw new Error("Le modèle n'a renvoyé aucune grille exploitable.");
    loadSong(d); libSave(d);
    toast(`Fiche générée : ${d.title}`);
  } catch (e) {
    const el = $('#searchError'); el.textContent = e.message || String(e); el.classList.remove('hidden');
    song = prev; if (song) renderSong();
  } finally {
    btn.disabled = false; btn.innerHTML = '<i data-lucide="search" class="w-4 h-4"></i><span class="hidden sm:inline">Analyser</span>'; icons();
  }
}
function loadSong(d) {
  song = d;
  setBpm(song.bpm);
  const sig = /^(\d+)\s*\/\s*(\d+)/.exec(song.timeSignature || '');
  if (sig) setSignature(Number(sig[1]), Number(sig[2]), Number(sig[1]) === M.num && Number(sig[2]) === M.den);
  renderLeds();
  renderSong();
  updateGridButtons();
}

/* ---------- Réglages ---------- */
const SDRAFT = { provider: 'gemini', keys: {}, models: {} };
function fillProviderFields() {
  const k = SDRAFT.provider, P = AI_PROVIDERS[k];
  $('#aiProviderInput').value = k;
  $('#aiProviderInfo').textContent = P.free ? 'Offre gratuite disponible (avec limites)' : 'Service payant (quelques centimes par analyse)';
  $('#aiKeyLink').href = P.keyUrl;
  const key = $('#apiKeyInput'); key.value = SDRAFT.keys[k] || ''; key.placeholder = P.ph || 'Collez votre clé ici';
  const mod = $('#modelInput'); mod.value = SDRAFT.models[k] || ''; mod.placeholder = P.model;
}
function openSettings(msg) {
  Object.assign(SDRAFT, { provider: settings.provider, keys: { ...settings.keys }, models: { ...settings.models } });
  const opt = ([k, P]) => `<option value="${k}">${esc(P.name)}</option>`;
  const all = Object.entries(AI_PROVIDERS);
  $('#aiProviderInput').innerHTML = `<optgroup label="Offre gratuite">${all.filter(([, P]) => P.free).map(opt).join('')}</optgroup><optgroup label="Payant">${all.filter(([, P]) => !P.free).map(opt).join('')}</optgroup>`;
  fillProviderFields();
  $('#claudeNote').classList.toggle('hidden', !claudeAI);
  $('#drumEngineInput').value = settings.drumEngine;
  const m = $('#settingsMsg'); m.textContent = msg || ''; m.classList.toggle('hidden', !msg);
  updateSoundStatus();
  const mod = $('#settingsModal'); mod.classList.remove('hidden'); mod.classList.add('flex');
  icons();
  setTimeout(() => $('#apiKeyInput').focus(), 50);
}
function closeSettings() { const mod = $('#settingsModal'); mod.classList.add('hidden'); mod.classList.remove('flex'); }

/* =====================================================================
   ÉVÉNEMENTS
   ===================================================================== */
function bind() {
  $('#metroPlay').onclick = toggleMetro;
  const bi = $('#bpmInput');
  bi.addEventListener('input', () => { const n = parseInt(bi.value); if (n >= 40 && n <= 240) M.bpm = n; });
  bi.addEventListener('change', () => setBpm(bi.value));
  bi.addEventListener('blur', () => setBpm(bi.value));
  bi.addEventListener('keydown', e => {
    if (e.key === 'Enter') { setBpm(bi.value); bi.blur(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setBpm(M.bpm + (e.shiftKey ? 5 : 1)); }
    if (e.key === 'ArrowDown') { e.preventDefault(); setBpm(M.bpm - (e.shiftKey ? 5 : 1)); }
  });
  const setMasterVol = v => {
    M.vol = v / 100; store.set('st_vol', String(v));
    $('#volSlider').value = v; $('#volLabel').textContent = v + '%';
    $('#mVolMaster').value = v; $('#mVolMasterL').textContent = v + '%';
    if (A.metroGain) A.metroGain.gain.setTargetAtTime(M.vol, A.ctx.currentTime, 0.02);
  };
  setMasterVol(Math.round(M.vol * 100));
  $('#mVolMaster').addEventListener('input', e => setMasterVol(Number(e.target.value)));
  const vs = $('#volSlider');
  vs.value = Math.round(M.vol * 100); $('#volLabel').textContent = vs.value + '%';
  vs.addEventListener('input', () => setMasterVol(Number(vs.value)));

  $('#searchForm').addEventListener('submit', e => { e.preventDefault(); search($('#searchInput').value); });
  if ($('#settingsBtn')) $('#settingsBtn').onclick = () => openSettings();
  $('#settingsClose').onclick = closeSettings;
  $('#settingsModal').addEventListener('click', e => { if (e.target.id === 'settingsModal') closeSettings(); });
  const keepDraft = () => { SDRAFT.keys[SDRAFT.provider] = $('#apiKeyInput').value.trim(); SDRAFT.models[SDRAFT.provider] = $('#modelInput').value.trim(); };
  $('#aiProviderInput').addEventListener('change', e => { keepDraft(); SDRAFT.provider = e.target.value; fillProviderFields(); });
  $('#apiKeyToggle').onclick = () => { const k = $('#apiKeyInput'); k.type = k.type === 'password' ? 'text' : 'password'; };
  $('#settingsSave').onclick = () => {
    keepDraft();
    settings.provider = SDRAFT.provider; store.set('st_ai_provider', settings.provider);
    Object.keys(AI_PROVIDERS).forEach(k => {
      settings.keys[k] = SDRAFT.keys[k] || ''; store.set('st_key_' + k, settings.keys[k]);
      settings.models[k] = SDRAFT.models[k] || ''; store.set('st_model_' + k, settings.models[k]);
    });
    settings.drumEngine = $('#drumEngineInput').value; store.set('st_drum_engine', settings.drumEngine);
    closeSettings(); refreshAiBadge(); toast(`Réglages enregistrés : ${AI_PROVIDERS[settings.provider].name}`);
  };

  // Prépare l'audio et précharge les échantillons dès le premier geste (aucun son joué)
  document.addEventListener('pointerdown', () => { initAudio(); }, { once: true });
  // Mobile : réveiller l'audio au toucher et au retour dans l'app
  const unlockAudio = () => { if (A.ctx && A.ctx.state !== 'running') A.ctx.resume().catch(() => {}); };
  document.addEventListener('touchend', unlockAudio, { capture: true, passive: true });
  document.addEventListener('click', unlockAudio, true);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    unlockAudio();
    keepAwake(true);
  });
  document.addEventListener('pointerdown', () => { if (!wakeLock) keepAwake(true); }, true);
  keepAwake(true);
  let lastPointer = 'mouse';
  document.addEventListener('pointerdown', e => { lastPointer = e.pointerType; }, true);

  document.addEventListener('click', e => {
    const tab = e.target.closest('[data-tab]'); if (tab) { setTab(tab.dataset.tab); return; }
    const ps = e.target.closest('[data-play-section]'); if (ps) { playSection(Number(ps.dataset.playSection)); return; }
    if (e.target.closest('#copyBtn')) { copySummary(); return; }
    const chip = e.target.closest('.chord-chip');
    if (chip) {
      if (lastPointer !== 'mouse' || isTouchUI()) showTooltip(chip, true);
      else playChordAlone(chip.dataset.chord);
      return;
    }
    if (e.target.closest('[data-tt-play]')) { if (TT.sym) playChordAlone(TT.sym); return; }
    if (e.target.closest('[data-tt-close]')) { hideTooltip(); return; }
    const pl = e.target.closest('[data-play-scale]'); if (pl) { e.stopPropagation(); playScale(Number(pl.dataset.playScale)); return; }
    const sc = e.target.closest('[data-scale]');
    if (sc) { UI.scaleIdx = Number(sc.dataset.scale); renderScales(); return; }
    const disp = e.target.closest('[data-display]'); if (disp) { UI.display = disp.dataset.display; renderScales(); return; }
    const dot = e.target.closest('.fb-dot');
    if (dot) {
      initAudio().then(() => playNote(Number(dot.dataset.midi), A.ctx.currentTime + 0.01, 1.6, 1));
      dot.classList.add('flash'); setTimeout(() => dot.classList.remove('flash'), 140); return;
    }
    if (TT.sheet && !e.target.closest('#tooltip')) hideTooltip();
  });

  // Survol desktop
  document.addEventListener('pointerover', e => {
    if (e.pointerType !== 'mouse' || isTouchUI()) return;
    const chip = e.target.closest('.chord-chip');
    if (chip) showTooltip(chip, false);
    else if (e.target.closest('#tooltip')) clearTimeout(TT.hideTimer);
  });
  document.addEventListener('pointerout', e => {
    if (e.pointerType !== 'mouse' || TT.sheet) return;
    if (e.target.closest('.chord-chip') || e.target.closest('#tooltip')) {
      const to = e.relatedTarget;
      if (to && (to.closest?.('#tooltip') || to.closest?.('.chord-chip'))) return;
      hideTooltip(180);
    }
  });
  window.addEventListener('scroll', () => { if (!TT.sheet) hideTooltip(); }, { passive: true });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { hideTooltip(); closeSettings(); }
    const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && document.activeElement.type !== 'range' && document.activeElement.type !== 'checkbox';
    if (typing || e.metaKey || e.ctrlKey || e.altKey || (document.body.dataset.view === 'cours' && COURS.inst === 'piano')) return;
    if (e.code === 'Space' && document.activeElement.tagName !== 'BUTTON') { e.preventDefault(); toggleMetro(); }
    else if (e.key === 't' || e.key === 'T') tap();
    else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); setBpm(M.bpm + (e.key === 'ArrowRight' ? 1 : -1)); }
    else if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && !$('#view-metro').classList.contains('hidden')) { e.preventDefault(); setBpm(M.bpm + (e.key === 'ArrowUp' ? 5 : -5)); }
  });
}
