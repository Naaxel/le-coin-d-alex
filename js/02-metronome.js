/* =====================================================================
   MÉTRONOME — moteur commun (barre du haut + page Métronome)
   Scheduler par temps sur audioCtx.currentTime, file d'événements à 100 ms
   ===================================================================== */
const SUBDIVS = { '1': [], '2': [1 / 2], '3': [1 / 3, 2 / 3], '4': [1 / 4, 1 / 2, 3 / 4], '5': [0.2, 0.4, 0.6, 0.8], '6': [1 / 6, 2 / 6, 3 / 6, 4 / 6, 5 / 6] };
const SUB_LABELS = [['1', '♩', 'Noires'], ['2', '♫', 'Croches'], ['3', '3', 'Triolets'], ['4', '4', 'Doubles croches'], ['5', '5', 'Quintolets'], ['6', '6', 'Sextolets'], ['swing', 'Swing', 'Croches swing']];
const CLICK_SOUNDS = { woodblock: 'Woodblock', clave: 'Claves', digital: 'Clic numérique', beep: 'Bip', cowbell: 'Cloche (cowbell)', rim: 'Cercle de caisse claire', hat: 'Charleston' };
/* Grilles par mesure de 4 temps — x fort, o moyen, g ghost, O charleston ouvert */
const DRUM_STYLES = {
  basic: { name: 'Rock simple (poum-tchak)', res: 4, crash: false, fill: false, lanes: { kick: 'x.......x.x.....', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.' } },
  rock: { name: 'Rock groove', res: 4, crash: true, fill: true, openEnd: true, lanes: { kick: 'x.......x.o.....', snare: '....x..g....x..g', hat: 'x.o.x.o.x.o.x.o.' } },
  pop: { name: 'Pop', res: 4, crash: true, fill: true, lanes: { kick: 'x.....o.x.......', snare: '....x.......x...', hat: 'xgogxgogxgogxgog' } },
  funk: { name: 'Funk', res: 4, crash: false, fill: false, lanes: { kick: 'x.....o..o.x....', snare: '....x..g.g..x..g', hat: 'xgogxgOgxgogxgog' } },
  shuffle: { name: 'Shuffle / Blues', res: 3, crash: true, fill: true, lanes: { kick: 'x.....x.o...', snare: '...x.g...x.g', hat: 'x.ox.ox.ox.o' } },
  ballad: { name: 'Ballade 12/8', res: 3, crash: true, fill: true, lanes: { kick: 'x.....x.g...', snare: '...x.....x..', hat: 'xggxggxggxgg' } },
  bossa: { name: 'Bossa nova', res: 4, crash: false, fill: false, lanes: { kick: 'x..ox..ox..ox..o', rim: 'x..x..x...x..x..', hat: 'gogogogogogogogo' } },
  reggae: { name: 'Reggae one drop', res: 4, crash: false, fill: false, lanes: { kick: '........x.......', rim: '........x.......', hat: '..o...o...o...o.' } },
  disco: { name: 'Disco', res: 4, crash: true, fill: true, lanes: { kick: 'x...x...x...x...', snare: '....x.......x...', hat: 'g.O.g.O.g.O.g.O.' } },
  blues: { name: 'Blues lent 12/8', res: 3, crash: true, fill: true, lanes: { kick: 'x.....x..x..', snare: '...x.....x..', hat: 'xggxggxggxgg' } },
  metal: { name: 'Métal (double pédale)', res: 4, crash: true, fill: true, lanes: { kick: 'xoxoxoxoxoxoxoxo', snare: '....x.......x...', ride: 'x...x...x...x...' } }
};
const TEMPO_NAMES = [[40, 'Grave'], [60, 'Largo'], [66, 'Larghetto'], [76, 'Adagio'], [108, 'Andante'], [120, 'Moderato'], [156, 'Allegro'], [176, 'Vivace'], [200, 'Presto'], [999, 'Prestissimo']];
const tempoName = b => TEMPO_NAMES.find(([lim]) => b < lim)?.[1] || 'Prestissimo';

function defaultAccents(num, den) {
  const compound = den === 8 && num % 3 === 0 && num > 3;
  return Array.from({ length: num }, (_, i) => (i === 0 ? 3 : compound && i % 3 === 0 ? 3 : 2));
}
const METRO_DEFAULTS = {
  v: 3, mode: 'click', bpm: 113, num: 4, den: 4, accents: [3, 2, 2, 2], sub: '1', swing: 66, sound: 'woodblock', style: 'basic',
  vols: { beat: 1, sub: 0.6, poly: 0.7 }, trainer: { on: false, from: 80, to: 120, step: 2, every: 4 },
  gap: { on: false, play: 2, mute: 2 }, poly: { on: false, n: 3 }, countIn: 0, timerMin: 0, flash: false,
  drum: { style: 'basic', res: 4, lanes: null }
};
// v2 : le style par défaut devient « Rock simple » (migration des réglages déjà enregistrés)
const METRO_STATE = loadMetroState();
// v3 : le Drum Loop du métronome est retiré (la batterie passe par le Backing Track)
if ((METRO_STATE.v || 1) < 3) { METRO_STATE.mode = 'click'; METRO_STATE.v = 3; }
const M = Object.assign(structuredCloneSafe(METRO_DEFAULTS), METRO_STATE, {
  running: false, vol: Number(store.get('st_vol', '100')) / 100,
  timer: null, raf: null, nextTime: 0, beat: 0, playBar: 0, countLeft: 0, pending: [], visual: [], startTime: 0, litAt: 0, taps: []
});
if (!Array.isArray(M.accents) || M.accents.length !== M.num) M.accents = defaultAccents(M.num, M.den);
M.drum = Object.assign({ style: 'basic', res: 4, lanes: null }, M.drum || {});
M.stepVis = [];
M.gap.on = false; M.poly.on = false; // fonctions retirées de l'interface
function structuredCloneSafe(o) { return JSON.parse(JSON.stringify(o)); }
function loadMetroState() {
  try { const s = JSON.parse(store.get('st_metro', '{}')); return s && typeof s === 'object' ? s : {}; } catch (e) { return {}; }
}
const METRO_KEYS = ['v', 'mode', 'bpm', 'num', 'den', 'accents', 'sub', 'swing', 'sound', 'style', 'vols', 'trainer', 'gap', 'poly', 'countIn', 'timerMin', 'flash', 'drum'];
const metroSnapshot = () => structuredCloneSafe(Object.fromEntries(METRO_KEYS.map(k => [k, M[k]])));
let saveTimer;
function saveMetro() { clearTimeout(saveTimer); saveTimer = setTimeout(() => store.set('st_metro', JSON.stringify(metroSnapshot())), 250); }

/* ---------- Sons de clic ---------- */
function blip(t, f, type, dur, gain) {
  const ctx = A.ctx, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  env(g, t, gain, dur, 0.0008); o.connect(g).connect(A.clickBus); o.start(t); o.stop(t + dur + 0.02);
}
function cowbell(t, acc, gain) {
  const ctx = A.ctx, bp = ctx.createBiquadFilter(), g = ctx.createGain(), k = acc ? 1.12 : 1;
  bp.type = 'bandpass'; bp.frequency.value = 2640 * k; bp.Q.value = 1.2;
  [587, 845].forEach(f => osc('square', f * k, t, 0.35).connect(bp));
  env(g, t, 0.55 * gain, 0.3); bp.connect(g).connect(A.clickBus);
}
function clave(t, acc, gain) {
  blip(t, acc ? 2900 : 2500, 'sine', 0.05, 0.9 * gain);
  blip(t, (acc ? 2900 : 2500) * 2.2, 'triangle', 0.02, 0.15 * gain);
}
function clickSound(type, t, level, sub) {
  const gain = sub ? 0.38 * M.vols.sub : [0, 0.42, 0.75, 1][level] * M.vols.beat;
  if (gain <= 0.001) return;
  const acc = level === 3 && !sub;
  switch (type) {
    case 'digital': blip(t, acc ? 1800 : sub ? 1000 : 1300, 'square', 0.022, 0.35 * gain); break;
    case 'beep': blip(t, acc ? 1318 : sub ? 660 : 880, 'sine', 0.07, 0.8 * gain); break;
    case 'cowbell': cowbell(t, acc, gain); break;
    case 'clave': clave(t, acc, gain); break;
    case 'rim': drumHit('rim', t, { vel: Math.min(1.2, gain * (acc ? 1.15 : 0.95)) }); break;
    case 'hat': drumHit('hat', t, { vel: Math.min(1.2, gain), open: acc }); break;
    default: woodblock(t, acc, sub ? gain * 0.8 : gain);
  }
}
function polySound(t) {
  const g = 0.8 * M.vols.poly; if (g <= 0.001) return;
  if (M.sound === 'cowbell') clave(t, true, g); else cowbell(t, true, g * 0.9);
}

/* ---------- Génération d'un temps ---------- */
function add(t, fn) { M.pending.push({ t, fn }); }
window.addEvent = add;
function genBeat(t) {
  const bd = 60 / M.bpm, beat = M.beat, counting = M.countLeft > 0, p = M.playBar;
  const muted = !counting && M.gap.on && (p % (M.gap.play + M.gap.mute)) >= M.gap.play;
  const level = M.accents[beat] ?? 2;
  M.visual.push({ t, beat, level, muted, counting, bar: p, countLeft: M.countLeft, bpm: M.bpm });
  if (counting) { add(t, () => woodblock(t, beat === 0, 1)); return; }
  if (muted) return;
  if (beat === 0 && M.poly.on) {
    const barDur = bd * M.num;
    for (let k = 0; k < M.poly.n; k++) { const tt = t + (k * barDur) / M.poly.n; add(tt, () => polySound(tt)); }
  }
  if (M.mode === 'drum') { drumModeBeat(t, bd, beat, p); return; }
  if (level > 0) add(t, () => clickSound(M.sound, t, level, false));
  const offs = M.sub === 'swing' ? [M.swing / 100] : SUBDIVS[M.sub] || [];
  offs.forEach(o => { const tt = t + o * bd; add(tt, () => clickSound(M.sound, tt, 1, true)); });
}
function drumBeat(t, bd, beat, p, opt = {}) {
  const add = opt.push || window.addEvent, num = opt.num || M.num, dest = opt.dest;
  const st = DRUM_STYLES[opt.style || M.style] || DRUM_STYLES.basic, res = st.res, pb = beat % 4;
  const fill = st.fill && p % 4 === 3 && beat === num - 1;
  for (let s = 0; s < res; s++) {
    const idx = pb * res + s, tt = t + (s * bd) / res;
    if (fill) {
      const seq = res === 4 ? [['snare', 0.95], ['snare', 0.7], ['tomHi', 0.9], ['tomLo', 1]] : [['snare', 0.9], ['tomHi', 0.85], ['tomLo', 1]];
      const [n, v] = seq[s];
      add(tt, () => drumHit(n, human(tt, 4), { vel: hv(v), dest }));
      if (s === 0) add(tt, () => drumHit('kick', human(tt, 3), { vel: hv(0.9), dest }));
      if (res === 4 && s === 2) { const t2 = tt + bd / 8; add(t2, () => drumHit('tomMid', human(t2, 3), { vel: hv(0.85), dest })); }
      continue;
    }
    for (const [lane, pat] of Object.entries(st.lanes)) {
      const c = pat[idx % pat.length];
      if (!c || c === '.') continue;
      const ghost = c === 'g';
      if (ghost && lane === 'snare' && Math.random() < 0.4) continue;
      let name = lane;
      const o = { vel: c === 'x' ? 1 : c === 'o' ? 0.7 : c === 'O' ? 0.85 : 0.22 };
      if (lane === 'hat') {
        if (c === 'O') o.open = true;
        if (st.openEnd && p % 2 === 1 && beat === num - 1 && s === res - 2) o.open = true;
      }
      if ((lane === 'hat' || lane === 'ride') && st.crash && p % 4 === 0 && beat === 0 && s === 0) name = 'crash';
      add(tt, () => drumHit(name, human(tt, ghost ? 6 : 3), { ...o, vel: hv(o.vel), dest }));
    }
  }
}
/* ---------- Mode Batterie du métronome ---------- */
const SEQ_LANES = [['kick', 'Kick'], ['snare', 'Caisse'], ['hat', 'Charley']];
const eighthMeter = () => M.den === 8;
const drumRes = () => eighthMeter() ? 1 : M.drum.style === 'custom' ? M.drum.res : (DRUM_STYLES[M.drum.style] || DRUM_STYLES.basic).res;
// Grille affichée : style préprogrammé (déplié sur la mesure) ou rythme perso
function seqPattern() {
  const res = drumRes(), n = M.num * res, out = {};
  if (M.drum.style === 'custom' && M.drum.lanes && eighthMeter() === !!M.drum.eighth) {
    for (const [k] of SEQ_LANES) { const a = (M.drum.lanes[k] || []).slice(0, n); while (a.length < n) a.push('.'); out[k] = a; }
    return out;
  }
  const st = DRUM_STYLES[M.drum.style] || DRUM_STYLES.basic;
  const src = { kick: st.lanes.kick, snare: st.lanes.snare || st.lanes.rim, hat: st.lanes.hat || st.lanes.ride };
  if (eighthMeter()) {
    // Mesures en /8 : une case par croche ; styles ternaires lus croche par croche, styles binaires une double sur deux
    for (const [k] of SEQ_LANES) out[k] = Array.from({ length: n }, (_, i) => { const pat = src[k]; if (!pat) return '.'; return pat[(st.res === 3 ? i : i * 2) % pat.length] || '.'; });
    return out;
  }
  for (const [k] of SEQ_LANES) out[k] = Array.from({ length: n }, (_, i) => { const pat = src[k]; if (!pat) return '.'; const b = Math.floor(i / res), s = i % res; return pat[((b % 4) * res + s) % pat.length] || '.'; });
  return out;
}
function drumModeBeat(t, bd, beat, p) {
  const res = drumRes();
  for (let s = 0; s < res; s++) { const tt = t + (s * bd) / res; M.stepVis.push({ t: tt, step: beat * res + s }); }
  if (M.drum.style !== 'custom' && !eighthMeter()) { drumBeat(t, bd, beat, p, { style: M.drum.style }); return; }
  const pat = seqPattern();
  for (let s = 0; s < res; s++) {
    const tt = t + (s * bd) / res, i = beat * res + s;
    for (const [lane] of SEQ_LANES) {
      const c = pat[lane][i]; if (!c || c === '.') continue;
      let vel = c === 'x' ? 1 : c === 'o' || c === 'O' ? 0.7 : 0.3;
      if (lane === 'hat' && s > 0 && c === 'x') vel *= 0.72;
      const o = { vel: hv(vel), open: c === 'O' };
      add(tt, () => drumHit(lane, human(tt, 3), o));
    }
  }
}
function renderDrumPanel() {
  const drum = M.mode === 'drum';
  $('#mClickPanel').classList.toggle('hidden', drum);
  $('#mDrumPanel').classList.toggle('hidden', !drum);
  $('#mSubCard').classList.toggle('hidden', drum);
  $('#mSoundCard').classList.toggle('hidden', drum);
  $$('[data-mmode]').forEach(b => b.classList.toggle('on', b.dataset.mmode === M.mode));
  if (!drum) return;
  $('#mStyles').innerHTML = Object.entries(DRUM_STYLES).map(([k, s]) => `<button data-dstyle="${k}" class="chip-btn sm ${M.drum.style === k ? 'on' : ''}">${esc(s.name.replace(/ \(.*\)/, ''))}</button>`).join('')
    + `<button data-dstyle="custom" class="chip-btn sm ${M.drum.style === 'custom' ? 'on' : ''}" ${M.drum.lanes ? '' : 'disabled style="opacity:.35"'}>★ Perso</button>`;
  const res = drumRes();
  $('#mRes').classList.toggle('hidden', eighthMeter());
  $('#mRes').innerHTML = [[2, '♫'], [4, '16e'], [3, '3']].map(([r, l]) => `<button data-dres="${r}" class="chip-btn sm ${r === res ? 'on' : ''}" title="${{ 2: 'Croches', 4: 'Doubles croches', 3: 'Triolets' }[r]}">${l}</button>`).join('');
  const pat = seqPattern(), n = M.num * res;
  const g = $('#mSeq');
  g.style.gridTemplateColumns = `auto ${Array.from({ length: n }, (_, i) => (i && i % res === 0 ? '4px ' : '') + `minmax(${n > 16 ? 16 : 12}px, 1fr)`).join(' ')}`;
  g.innerHTML = SEQ_LANES.map(([k, l]) => `<div class="seq-lab">${l}</div>` + pat[k].map((c, i) =>
    (i && i % res === 0 ? '<span></span>' : '') + `<button data-seq="${k}:${i}" class="seq-cell ${i % res === 0 ? 'beat1' : ''} ${i && i % res === 0 ? 'gap' : ''} ${c === '.' ? '' : c === 'x' || c === 'O' ? 'on' : 'soft'}" aria-label="${l}, temps ${Math.floor(i / res) + 1}, case ${i % res + 1}${c === '.' ? '' : ', actif'}"></button>`).join('')).join('');
}
function seqEdit(lane, i) {
  M.drum.lanes = seqPattern(); M.drum.res = drumRes(); M.drum.eighth = eighthMeter(); M.drum.style = 'custom';
  const a = M.drum.lanes[lane]; a[i] = a[i] === '.' ? 'x' : '.';
  renderDrumPanel(); saveMetro();
  if (!M.running && a[i] !== '.') initAudio().then(() => drumHit(lane, A.ctx.currentTime + 0.01, { vel: 0.9 }));
}
function seqSetRes(r) {
  const old = seqPattern(), oldRes = drumRes(), n = M.num * r, lanes = {};
  for (const [k] of SEQ_LANES) lanes[k] = Array.from({ length: n }, (_, i) => { const b = Math.floor(i / r), s = i % r, pos = s / r * oldRes; return Number.isInteger(pos) ? (old[k][b * oldRes + pos] || '.') : '.'; });
  Object.assign(M.drum, { style: 'custom', res: r, lanes, eighth: false }); renderDrumPanel(); saveMetro();
}
function setMetroMode(m) {
  M.mode = m === 'drum' ? 'drum' : 'click'; renderDrumPanel(); saveMetro();
  if (M.mode === 'drum') initAudio();
}

function advanceBeat() {
  M.beat++;
  if (M.beat >= M.num) {
    M.beat = 0;
    if (M.countLeft > 0) M.countLeft--;
    else {
      M.playBar++;
      const tr = M.trainer;
      if (tr.on && M.playBar % Math.max(1, tr.every) === 0 && M.bpm !== tr.to) {
        const dir = tr.to > M.bpm ? 1 : -1;
        const next = M.bpm + dir * Math.max(1, tr.step);
        setBpm(dir > 0 ? Math.min(next, tr.to) : Math.max(next, tr.to), false, true);
      }
    }
  }
}
function scheduler() {
  const now = A.ctx.currentTime;
  if (M.nextTime < now - 0.25) { M.nextTime = now + 0.06; M.pending = []; M.visual = []; M.stepVis = []; }
  while (M.nextTime < now + 0.15) {
    genBeat(M.nextTime);
    M.nextTime += 60 / M.bpm;
    advanceBeat();
  }
  const lim = now + 0.1;
  if (M.pending.length) M.pending = M.pending.filter(e => { if (e.t < lim) { try { e.fn(); } catch (err) {} return false; } return true; });
}

/* ---------- Affichage ---------- */
function drawLoop() {
  const now = A.ctx.currentTime;
  if (M.stepVis.length) {
    let st = null; while (M.stepVis.length && M.stepVis[0].t <= now) st = M.stepVis.shift();
    if (st && M.mode === 'drum') $$('.seq-cell').forEach(c => c.classList.toggle('play', Number(c.dataset.seq.split(':')[1]) === st.step));
  }
  while (M.visual.length && M.visual[0].t <= now) {
    const v = M.visual.shift();
    if (now - v.t < 0.25) showBeat(v);
  }
  if (M.litAt && now - M.litAt > Math.min(0.12, 30 / M.bpm)) {
    $$('.led').forEach(l => (l.className = 'led'));
    $$('.beat.lit').forEach(b => b.classList.remove('lit', 'lit-first'));
    M.litAt = 0;
  }
  const el = now - M.startTime;
  if (el >= 0) $('#mTimer').textContent = fmtTime(el);
  if (M.timerMin > 0 && el >= M.timerMin * 60) { stopMetro(); toast('Minuteur terminé : bonne séance !'); return; }
  M.raf = requestAnimationFrame(drawLoop);
}
const fmtTime = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function showBeat(v) {
  if (typeof stageBeat === 'function') stageBeat(v);
  if (!v.muted) { const np = $('#nowPlaying'); np.classList.add('np-hit'); clearTimeout(showBeat.t); showBeat.t = setTimeout(() => np.classList.remove('np-hit'), 90); }
  $$('.led').forEach((l, i) => (l.className = 'led' + (i === v.beat && !v.muted ? (v.level === 3 || i === 0 ? ' on-first' : ' on') : '')));
  $$('.beat').forEach((b, i) => {
    b.classList.toggle('lit', i === v.beat);
    b.classList.toggle('lit-first', i === v.beat && v.level === 3);
    b.classList.toggle('ghosted', v.muted);
  });
  M.litAt = A.ctx.currentTime;
  const st = $('#mStatus');
  if (v.counting) { st.textContent = `Décompte · ${v.countLeft}`; st.className = 'm-status text-amber-200 border-amber-400/40 bg-amber-500/10'; }
  else if (v.muted) { st.textContent = 'Mesure muette : tenez le tempo'; st.className = 'm-status text-white/80 border-white/30 bg-white/10'; }
  else { st.textContent = M.trainer.on ? `Accélérateur · ${v.bpm} → ${M.trainer.to}` : 'En lecture'; st.className = 'm-status text-red-200 border-red-500/40 bg-red-600/10'; }
  if (v.beat === 0 && !v.counting) $('#mBarCount').textContent = v.bar + 1;
  if (M.flash && v.beat === 0 && !v.muted) { const f = $('#mFlash'); f.style.opacity = '0.22'; setTimeout(() => (f.style.opacity = '0'), 90); }
}
function renderLeds() {
  $('#leds').innerHTML = Array.from({ length: M.num }, () => '<span class="led"></span>').join('');
}

/* ---------- Écran allumé pendant la lecture (si l'appareil le permet) ---------- */
let wakeLock = null;
async function keepAwake(on) {
  try {
    const fp = document.permissionsPolicy || document.featurePolicy;
    if (fp && fp.allowsFeature && !fp.allowsFeature('screen-wake-lock')) return;
    if (on && !wakeLock && navigator.wakeLock) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } // l'écran reste allumé tant que l'app est ouverte (le navigateur relâche seul quand elle passe en arrière-plan)
  } catch (e) { wakeLock = null; }
}

/* ---------- Transport ---------- */
async function startMetro() {
  if (BT.running) btStop();
  await initAudio();
  const needsDrums = M.sound === 'rim' || M.sound === 'hat' || M.mode === 'drum';
  if (needsDrums && !A.drums && A.drumsReady && !A.drumsFailed && settings.drumEngine !== 'synth') {
    setPlayButtons('loading'); toast('Chargement du kit de batterie acoustique…');
    await Promise.race([A.drumsReady, new Promise(r => setTimeout(r, 12000))]);
    if (!A.drums) toast('Kit acoustique indisponible : synthèse de secours');
  }
  if (M.trainer.on) setBpm(M.trainer.from);
  Object.assign(M, { running: true, beat: 0, playBar: 0, countLeft: Number(M.countIn) || 0, pending: [], visual: [] });
  M.nextTime = A.ctx.currentTime + 0.08; M.startTime = M.nextTime;
  $('#mBarCount').textContent = '0';
  clearInterval(M.timer); M.timer = setInterval(scheduler, 25); scheduler();
  cancelAnimationFrame(M.raf); M.raf = requestAnimationFrame(drawLoop);
  setPlayButtons();
  keepAwake(true);
}
function stopMetro() {
  M.running = false; clearInterval(M.timer); cancelAnimationFrame(M.raf);
  M.pending = []; M.visual = []; M.stepVis = []; $$('.seq-cell.play').forEach(c => c.classList.remove('play'));
  $$('.led').forEach(l => (l.className = 'led'));
  $$('.beat').forEach(b => b.classList.remove('lit', 'lit-first', 'ghosted'));
  const st = $('#mStatus'); st.textContent = 'Prêt'; st.className = 'm-status text-white/60 border-white/10 bg-white/5';
  setPlayButtons();
  keepAwake(false);
}
const toggleMetro = () => (M.running ? stopMetro() : startMetro());
function setPlayButtons(state) {
  const loading = state === 'loading';
  const icon = loading ? 'loader-circle' : M.running ? 'square' : 'play';
  $('#metroPlay').innerHTML = `<i data-lucide="${icon}" class="w-5 h-5 text-white ${loading ? 'animate-spin' : ''} ${M.running ? 'fill-white' : ''}"></i>`;
  $('#metroPlay').setAttribute('aria-label', M.running ? 'Arrêter le métronome' : 'Lancer le métronome');
  updateNowPlaying();
  $('#mPlay').innerHTML = `<i data-lucide="${icon}" class="w-5 h-5 ${loading ? 'animate-spin' : ''} ${M.running ? 'fill-white' : ''}"></i>${loading ? 'Chargement' : M.running ? 'Stop' : 'Lancer'}`;
  icons();
}
const updateMetroBtn = () => setPlayButtons();
/* Indicateur « son en cours » dans la barre du haut + pastille dans le menu, avec arrêt en un clic */
function updateNowPlaying() {
  const np = $('#nowPlaying'); if (!np) return;
  const metro = M.running, back = typeof BT !== 'undefined' && BT.running, on = metro || back;
  np.classList.toggle('hidden', !on); np.classList.toggle('flex', on);
  document.body.dataset.playing = metro ? 'metro' : back ? 'backing' : '';
  if (!on) return;
  const bpm = M.bpm;
  $('#npLabel').textContent = metro ? `${M.mode === 'drum' ? 'Batterie' : 'Métronome'} · ${bpm}` : `Backing · ${bpm}`;
  document.documentElement.style.setProperty('--np', (30 / bpm).toFixed(3) + 's');
}

/* ---------- Réglages ---------- */
function setBpm(v, fromInput = false, quiet = false) {
  const n = clamp(Math.round(Number(v) || M.bpm), 40, 240);
  M.bpm = n;
  const hi = $('#bpmInput'), mi = $('#mBpm');
  if (document.activeElement !== hi || !fromInput) hi.value = n;
  if (document.activeElement !== mi || !fromInput) mi.value = n;
  if (!BPMD.active && !BPMD.raf) drawRuler(n);
  $('#mDrag').setAttribute('aria-valuenow', n);
  $('#mTempoName').textContent = tempoName(n);
  $$('[data-bt-bpm]').forEach(el => (el.textContent = n));
  if (M.running || (typeof BT !== 'undefined' && BT.running)) updateNowPlaying();
  saveMetro();
}
function setMode() { renderDrumPanel(); }
function setSignature(num, den, keepAccents = false) {
  M.num = clamp(Math.round(num) || 4, 1, 12);
  if (den) M.den = [2, 4, 8, 16].includes(Number(den)) ? Number(den) : 4;
  if (den && !keepAccents) M.accents = defaultAccents(M.num, M.den);
  else if (M.accents.length !== M.num) { const d = defaultAccents(M.num, M.den); M.accents = d.map((x, i) => M.accents[i] ?? x); }
  if (M.beat >= M.num) M.beat = 0;
  renderLeds(); renderMetroUI(); saveMetro();
}
function cycleAccent(i) {
  const order = [3, 2, 1, 0];
  M.accents[i] = order[(order.indexOf(M.accents[i] ?? 2) + 1) % order.length];
  renderBeats(); saveMetro();
}
function tap() {
  const now = performance.now();
  if (M.taps.length && now - M.taps[M.taps.length - 1] > 2000) M.taps = [];
  M.taps.push(now); if (M.taps.length > 6) M.taps.shift();
  if (M.taps.length >= 2) {
    const iv = (M.taps[M.taps.length - 1] - M.taps[0]) / (M.taps.length - 1);
    setBpm(60000 / iv);
  }
  const b = $('#mTap'); b.classList.add('hit'); clearTimeout(tap.t); tap.t = setTimeout(() => b.classList.remove('hit'), 110);
  try { navigator.vibrate && navigator.vibrate(8); } catch (e) {}
}

function renderBeats() {
  $('#mBeats').innerHTML = M.accents.map((lv, i) => `
    <button class="beat ${lv === 0 ? 'muted' : ''}" data-beat="${i}" aria-label="Temps ${i + 1}, ${['muet', 'faible', 'normal', 'accent'][lv]}">
      ${[3, 2, 1].map(s => `<span class="seg ${lv >= s ? 'f' : ''}"></span>`).join('')}
      <span class="mono text-[11px] text-white/50 mt-1">${i + 1}</span>
    </button>`).join('');
}
function renderMetroUI() {
  setBpm(M.bpm);
  $('#mNum').textContent = M.num;
  $('#mDens').innerHTML = [2, 4, 8, 16].map(d => `<button data-den="${d}" class="chip-btn ${M.den === d ? 'on' : ''}">${d}</button>`).join('');
  $('#mSigPresets').innerHTML = ['2/4', '3/4', '4/4', '5/4', '6/8', '7/8', '9/8', '12/8'].map(s => `<button data-sig="${s}" class="chip-btn sm ${s === M.num + '/' + M.den ? 'on' : ''}">${s}</button>`).join('');
  $('#mSubs').innerHTML = SUB_LABELS.map(([k, l, title]) => `<button data-sub="${k}" title="${title}" class="chip-btn h-11 ${M.sub === k ? 'on' : ''}">${l}</button>`).join('');
  $('#mSwingRow').classList.toggle('hidden', M.sub !== 'swing');
  $('#mSwing').value = M.swing; $('#mSwingLabel').textContent = M.swing + ' %';
  $('#mSound').innerHTML = Object.entries(CLICK_SOUNDS).map(([k, n]) => `<option value="${k}" ${k === M.sound ? 'selected' : ''}>${n}</option>`).join('');
  [['mVolBeat', 'beat'], ['mVolSub', 'sub'], ['mVolPoly', 'poly']].forEach(([id, k]) => { $('#' + id).value = Math.round(M.vols[k] * 100); $('#' + id + 'L').textContent = Math.round(M.vols[k] * 100) + '%'; });
  $('#mTrainOn').checked = M.trainer.on; $('#mTrainFrom').value = M.trainer.from; $('#mTrainTo').value = M.trainer.to; $('#mTrainStep').value = M.trainer.step; $('#mTrainEvery').value = M.trainer.every;
  $('#mCountIn').value = String(M.countIn); $('#mTimerMin').value = M.timerMin || ''; $('#mFlashOn').checked = !!M.flash;
  renderBeats(); setMode(M.mode); renderPresets(); icons();
}

/* ---------- Préréglages ---------- */
function getPresets() { try { return JSON.parse(store.get('st_presets', '[]')) || []; } catch (e) { return []; } }
function setPresets(p) { store.set('st_presets', JSON.stringify(p)); renderPresets(); }
function renderPresets() {
  const p = getPresets();
  $('#mPresets').innerHTML = p.length ? p.map((x, i) => `
    <div class="flex items-center gap-2 rounded-xl border border-white/10 bg-black/30 pl-3 pr-1 py-1">
      <button data-preset-load="${i}" class="flex-1 min-w-0 text-left py-1.5"><span class="block text-sm font-semibold truncate">${esc(x.name)}</span>
        <span class="mono text-[11px] text-white/45">${x.state.bpm} BPM · ${x.state.num}/${x.state.den} · ${CLICK_SOUNDS[x.state.sound] || 'Clic'}</span></button>
      <button data-preset-del="${i}" class="w-9 h-9 grid place-items-center rounded-lg text-white/40 hover:text-rose-300 hover:bg-white/5" aria-label="Supprimer"><i data-lucide="trash-2" class="w-4 h-4"></i></button>
    </div>`).join('') : '<p class="text-[12px] text-white/40">Aucun préréglage. Réglez le métronome puis enregistrez-le ici.</p>';
  icons();
}
function applyMetroState(s) {
  const wasRunning = M.running; if (wasRunning) stopMetro();
  Object.assign(M, structuredCloneSafe({ ...METRO_DEFAULTS, ...s }));
  M.drum = Object.assign({ style: 'basic', res: 4, lanes: null }, M.drum || {});
  if (!Array.isArray(M.accents) || M.accents.length !== M.num) M.accents = defaultAccents(M.num, M.den);
  renderLeds(); renderMetroUI(); saveMetro();
  if (wasRunning) startMetro();
}

/* ---------- Événements de la page Métronome ---------- */
/* ---------- Tempo au doigt : règle glissable + chiffre, avec inertie ---------- */
const BPMD = { active: false, raf: 0, f: 113, v: 0, px: 9, last: 0 };
function drawRuler(f) {
  const cv = $('#mRuler'); if (!cv || !cv.clientWidth) return;
  const dpr = window.devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
  const px = BPMD.px, span = Math.ceil(w / 2 / px) + 1;
  c.font = '600 11px "JetBrains Mono", monospace'; c.textAlign = 'center';
  for (let b = Math.floor(f) - span; b <= Math.ceil(f) + span; b++) {
    if (b < 40 || b > 240) continue;
    const x = w / 2 + (b - f) * px, big = b % 10 === 0, mid = b % 5 === 0;
    c.fillStyle = big ? 'rgba(255,255,255,.75)' : mid ? 'rgba(255,255,255,.4)' : 'rgba(255,255,255,.18)';
    const th = big ? 22 : mid ? 15 : 9; c.fillRect(Math.round(x) - .5, 0, big ? 2 : 1, th);
    if (big) { c.fillStyle = 'rgba(255,255,255,.6)'; c.fillText(String(b), x, h - 12); }
  }
}
function bpmDragTo(f) {
  BPMD.f = clamp(f, 40, 240);
  const n = Math.round(BPMD.f);
  if (n !== M.bpm) { setBpm(n); if (n % 5 === 0) { try { navigator.vibrate && navigator.vibrate(4); } catch (e) {} } }
  drawRuler(BPMD.f);
}
function bindBpmDrag() {
  const startDrag = (e, el, mode) => {
    cancelAnimationFrame(BPMD.raf); BPMD.raf = 0;
    Object.assign(BPMD, { active: true, mode, f: M.bpm, v: 0, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), moved: false, id: e.pointerId });
    try { el.setPointerCapture(e.pointerId); } catch (err) {}
  };
  const moveDrag = e => {
    if (!BPMD.active || e.pointerId !== BPMD.id) return;
    const dx = e.clientX - BPMD.x, dy = BPMD.y - e.clientY, now = performance.now(), dt = Math.max(1, now - BPMD.t);
    if (!BPMD.moved && Math.hypot(e.clientX - BPMD.x0, e.clientY - BPMD.y0) < 6) return;
    BPMD.moved = true;
    // Règle : 1 BPM par graduation ; chiffre : un peu plus fin à la verticale
    const d = BPMD.mode === 'ruler' ? (dx + dy * 0.6) / BPMD.px : (dy + dx * 0.5) / 7;
    const inst = d / dt; BPMD.v = BPMD.v * 0.6 + inst * 0.4;
    BPMD.x = e.clientX; BPMD.y = e.clientY; BPMD.t = now;
    bpmDragTo(BPMD.f + d);
  };
  const endDrag = (e, el) => {
    if (!BPMD.active || e.pointerId !== BPMD.id) return;
    BPMD.active = false;
    if (!BPMD.moved) { if (BPMD.mode === 'num') { const mb = $('#mBpm'); mb.focus(); mb.select(); } return; }
    if (performance.now() - BPMD.t > 80) BPMD.v = 0;
    let v = clamp(BPMD.v * 16, -6, 6);
    const step = () => {
      v *= 0.92; if (Math.abs(v) < 0.04) { BPMD.raf = 0; drawRuler(M.bpm); saveMetro(); return; }
      bpmDragTo(BPMD.f + v); if (BPMD.f <= 40 || BPMD.f >= 240) { BPMD.raf = 0; return; }
      BPMD.raf = requestAnimationFrame(step);
    };
    BPMD.raf = requestAnimationFrame(step);
  };
  const ruler = $('#mDrag'), num = $('#mBpmWrap');
  ruler.addEventListener('pointerdown', e => { if (e.button > 0) return; e.preventDefault(); startDrag(e, ruler, 'ruler'); });
  num.addEventListener('pointerdown', e => { if (e.button > 0 || document.activeElement === $('#mBpm')) return; e.preventDefault(); startDrag(e, num, 'num'); });
  [ruler, num].forEach(el => {
    el.addEventListener('pointermove', moveDrag);
    el.addEventListener('pointerup', e => endDrag(e, el));
    el.addEventListener('pointercancel', e => endDrag(e, el));
  });
  ruler.addEventListener('wheel', e => { e.preventDefault(); bpmDragTo(M.bpm + (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : -e.deltaY) / 25); }, { passive: false });
  ruler.addEventListener('keydown', e => { if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); setBpm(M.bpm + 1); } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); setBpm(M.bpm - 1); } });
  new ResizeObserver(() => drawRuler(BPMD.raf || BPMD.active ? BPMD.f : M.bpm)).observe(ruler);
}
function bindMetro() {
  const num = (id, min, max, fn) => $('#' + id).addEventListener('change', e => { const v = clamp(parseInt(e.target.value) || min, min, max); e.target.value = v; fn(v); saveMetro(); });
  $('#mPlay').onclick = toggleMetro;
  // Tap tempo dès l'appui (plus précis au doigt), clavier conservé
  $('#mTap').addEventListener('pointerdown', e => { if (e.button > 0) return; tap(); });
  $('#mTap').addEventListener('click', e => { if (e.detail === 0) tap(); });
  // ± : appui = 1 pas, appui maintenu = défilement rapide
  let hold = null;
  const stopHold = () => { clearTimeout(hold); clearInterval(hold); hold = null; };
  document.addEventListener('pointerdown', e => {
    const st = e.target.closest('[data-bpm-step]'); if (!st || e.button > 0) return;
    const step = Number(st.dataset.bpmStep);
    setBpm(M.bpm + step); stopHold();
    hold = setTimeout(() => { hold = setInterval(() => setBpm(M.bpm + step), 80); }, 420);
  });
  ['pointerup', 'pointercancel', 'blur'].forEach(ev => window.addEventListener(ev, stopHold));
  $('#mNumMinus').onclick = () => setSignature(M.num - 1);
  $('#mNumPlus').onclick = () => setSignature(M.num + 1);
  const mb = $('#mBpm');
  mb.addEventListener('input', () => { const n = parseInt(mb.value); if (n >= 40 && n <= 240) setBpm(n, true); });
  mb.addEventListener('change', () => setBpm(mb.value));
  mb.addEventListener('keydown', e => { if (e.key === 'Enter') { setBpm(mb.value); mb.blur(); } });
  bindBpmDrag();
  $('#mSwing').addEventListener('input', e => { M.swing = Number(e.target.value); $('#mSwingLabel').textContent = M.swing + ' %'; saveMetro(); });
  $('#mSound').addEventListener('change', e => { M.sound = e.target.value; saveMetro(); if (!M.running) previewClick(); });
  [['mVolBeat', 'beat'], ['mVolSub', 'sub'], ['mVolPoly', 'poly']].forEach(([id, k]) => $('#' + id).addEventListener('input', e => {
    M.vols[k] = e.target.value / 100; $('#' + id + 'L').textContent = e.target.value + '%'; saveMetro();
  }));
  $('#mTrainOn').addEventListener('change', e => { M.trainer.on = e.target.checked; saveMetro(); });
  num('mTrainFrom', 40, 240, v => (M.trainer.from = v));
  num('mTrainTo', 40, 240, v => (M.trainer.to = v));
  num('mTrainStep', 1, 20, v => (M.trainer.step = v));
  num('mTrainEvery', 1, 64, v => (M.trainer.every = v));
  $('#mCountIn').addEventListener('change', e => { M.countIn = Number(e.target.value); saveMetro(); });
  num('mTimerMin', 0, 180, v => (M.timerMin = v));
  $('#mFlashOn').addEventListener('change', e => { M.flash = e.target.checked; saveMetro(); });
  $('#mPresetForm').addEventListener('submit', e => {
    e.preventDefault();
    const name = $('#mPresetName').value.trim() || `${M.bpm} BPM · ${M.num}/${M.den}`;
    const p = getPresets(); p.unshift({ name, state: metroSnapshot() }); setPresets(p.slice(0, 30));
    $('#mPresetName').value = ''; toast('Préréglage enregistré');
  });
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-beat]'); if (b) { cycleAccent(Number(b.dataset.beat)); return; }
    const st = e.target.closest('[data-bpm-step]'); if (st) { if (e.detail === 0) setBpm(M.bpm + Number(st.dataset.bpmStep)); return; }
    const d = e.target.closest('[data-den]'); if (d) { setSignature(M.num, Number(d.dataset.den)); return; }
    const sg = e.target.closest('[data-sig]'); if (sg) { const [n, dd] = sg.dataset.sig.split('/').map(Number); setSignature(n, dd); return; }
    const sb = e.target.closest('[data-sub]'); if (sb) { M.sub = sb.dataset.sub; renderMetroUI(); saveMetro(); return; }
    const mm = e.target.closest('[data-mmode]'); if (mm) { setMetroMode(mm.dataset.mmode); return; }
    const ds = e.target.closest('[data-dstyle]'); if (ds && !ds.disabled) { M.drum.style = ds.dataset.dstyle; renderDrumPanel(); saveMetro(); return; }
    const dr = e.target.closest('[data-dres]'); if (dr) { seqSetRes(Number(dr.dataset.dres)); return; }
    const sq = e.target.closest('[data-seq]'); if (sq) { const [l, i] = sq.dataset.seq.split(':'); seqEdit(l, Number(i)); return; }
    if (e.target.closest('#mSeqClear')) { const n = M.num * drumRes(), lanes = {}; SEQ_LANES.forEach(([k]) => (lanes[k] = Array(n).fill('.'))); Object.assign(M.drum, { style: 'custom', res: drumRes(), lanes, eighth: eighthMeter() }); renderDrumPanel(); saveMetro(); return; }
    const pl = e.target.closest('[data-preset-load]'); if (pl) { const p = getPresets()[Number(pl.dataset.presetLoad)]; if (p) { applyMetroState(p.state); toast(`Préréglage « ${p.name} » chargé`); } return; }
    const pd = e.target.closest('[data-preset-del]'); if (pd) { const p = getPresets(); p.splice(Number(pd.dataset.presetDel), 1); setPresets(p); return; }
  });
}
async function previewClick() {
  await initAudio();
  const t = A.ctx.currentTime + 0.03;
  clickSound(M.sound, t, 3, false); clickSound(M.sound, t + 0.35, 2, false);
}
