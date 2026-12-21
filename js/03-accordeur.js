/* =====================================================================
   ACCORDEUR (micro, guitare & basse)
   ===================================================================== */
const TUNINGS = [
  ['standard', 'Standard (E A D G B E)', [40, 45, 50, 55, 59, 64]],
  ['eb', '½ ton plus bas (Eb Ab Db Gb Bb Eb)', [39, 44, 49, 54, 58, 63]],
  ['d', '1 ton plus bas (D G C F A D)', [38, 43, 48, 53, 57, 62]],
  ['cstd', 'C standard (C F Bb Eb G C)', [36, 41, 46, 51, 55, 60]],
  ['dropd', 'Drop D (D A D G B E)', [38, 45, 50, 55, 59, 64]],
  ['dropcs', 'Drop C# (C# G# C# F# A# D#)', [37, 44, 49, 54, 58, 63]],
  ['dropc', 'Drop C (C G C F A D)', [36, 43, 48, 53, 57, 62]],
  ['dropb', 'Drop B (B F# B E G# C#)', [35, 42, 47, 52, 56, 61]],
  ['ddropd', 'Double Drop D (D A D G B D)', [38, 45, 50, 55, 59, 62]],
  ['dadgad', 'DADGAD (D A D G A D)', [38, 45, 50, 55, 57, 62]],
  ['openg', 'Open G (D G D G B D)', [38, 43, 50, 55, 59, 62]],
  ['opend', 'Open D (D A D F# A D)', [38, 45, 50, 54, 57, 62]],
  ['opene', 'Open E (E B E G# B E)', [40, 47, 52, 56, 59, 64]],
  ['openc', 'Open C (C G C G C E)', [36, 43, 48, 55, 60, 64]]
];
const BASS_TUNINGS = [
  ['b-standard', 'Standard (E A D G)', [28, 33, 38, 43]],
  ['b-eb', '½ ton plus bas (Eb Ab Db Gb)', [27, 32, 37, 42]],
  ['b-d', '1 ton plus bas (D G C F)', [26, 31, 36, 41]],
  ['b-dropd', 'Drop D (D A D G)', [26, 33, 38, 43]],
  ['b-dropc', 'Drop C (C G C F)', [24, 31, 36, 41]],
  ['b-5', '5 cordes (B E A D G)', [23, 28, 33, 38, 43]],
  ['b-5c', '5 cordes aiguë (E A D G C)', [28, 33, 38, 43, 48]],
  ['b-6', '6 cordes (B E A D G C)', [23, 28, 33, 38, 43, 48]]
];
const GUITAR7_TUNINGS = [
  ['g7-standard', 'Standard (B E A D G B E)', [35, 40, 45, 50, 55, 59, 64]],
  ['g7-dropa', 'Drop A (A E A D G B E)', [33, 40, 45, 50, 55, 59, 64]],
  ['g7-bb', '½ ton plus bas (Bb Eb Ab Db Gb Bb Eb)', [34, 39, 44, 49, 54, 58, 63]],
  ['g7-astd', 'A standard (A D G C F A D)', [33, 38, 43, 48, 53, 57, 62]],
  ['g7-dropg', 'Drop G (G D G C F A D)', [31, 38, 43, 48, 53, 57, 62]]
];
const UKULELE_TUNINGS = [
  ['u-standard', 'Standard (G C E A, sol aigu)', [67, 60, 64, 69]],
  ['u-lowg', 'Low G (G C E A, sol grave)', [55, 60, 64, 69]],
  ['u-d', 'Ré (A D F# B)', [69, 62, 66, 71]],
  ['u-baritone', 'Baryton (D G B E)', [50, 55, 59, 64]]
];
const MANDOLIN_TUNINGS = [
  ['m-standard', 'Standard (G D A E)', [55, 62, 69, 76]],
  ['m-cross', 'Cross A (A E A E)', [57, 64, 69, 76]],
  ['m-openg', 'Open G (G D G B)', [55, 62, 67, 71]]
];
const INSTRUMENTS = {
  guitar: { tunings: TUNINGS, fmin: 55, dec: 2, fft: 4096, store: 'st_tuning' },
  guitar7: { tunings: GUITAR7_TUNINGS, fmin: 44, dec: 2, fft: 8192, store: 'st_tuning_g7' },
  bass: { tunings: BASS_TUNINGS, fmin: 27, dec: 4, fft: 8192, store: 'st_tuning_bass' },
  ukulele: { tunings: UKULELE_TUNINGS, fmin: 120, dec: 1, fft: 4096, store: 'st_tuning_uke' },
  mandolin: { tunings: MANDOLIN_TUNINGS, fmin: 160, dec: 1, fft: 4096, store: 'st_tuning_mando' }
};
function tuningFromText(txt) {
  const s = String(txt || '').toLowerCase();
  const rules = [[/double\s*drop/, 'ddropd'], [/drop\s*(c#|c♯|db|d♭)/, 'dropcs'], [/drop\s*c\b/, 'dropc'], [/drop\s*b\b/, 'dropb'], [/drop\s*d/, 'dropd'],
    [/dadgad/, 'dadgad'], [/open\s*g/, 'openg'], [/open\s*d/, 'opend'], [/open\s*e/, 'opene'], [/open\s*c/, 'openc'],
    [/c\s*standard|\(c f bb/, 'cstd'], [/1\s*ton|whole\s*step|d\s*standard|\(d g c f a d\)/, 'd'], [/½|1\/2|demi|half|e♭|\beb\b|\(eb/, 'eb']];
  for (const [re, k] of rules) if (re.test(s)) return k;
  return 'standard';
}
const T = {
  inst: INSTRUMENTS[store.get('st_tinst', 'guitar')] ? store.get('st_tinst', 'guitar') : 'guitar',
  keys: Object.fromEntries(Object.entries(INSTRUMENTS).map(([k, v]) => [k, store.get(v.store, v.tunings[0][0])])),
  a4: clamp(Number(store.get('st_a4', '440')) || 440, 430, 450), chrom: store.get('st_chrom', '0') === '1',
  stream: null, an: null, buf: null, timer: null, hist: [], lock: -1, blocked: false
};
const tuning = () => { const list = INSTRUMENTS[T.inst].tunings; return list.find(x => x[0] === T.keys[T.inst]) || list[0]; };
const midiFreq = m => T.a4 * Math.pow(2, (m - 69) / 12);
const midiName = m => noteName(m % 12, false);
const octOf = m => Math.floor(m / 12) - 1;

function renderTuner() {
  $$('.t-inst').forEach(b => {
    const on = b.dataset.tinst === T.inst || (b.dataset.tinst === 'guitar' && T.inst === 'guitar7');
    b.className = 't-inst h-10 px-1 rounded-xl text-[13px] sm:text-sm font-semibold transition whitespace-nowrap ' + (on ? 'bg-gradient-to-r from-red-600 to-rose-600 text-white' : 'text-white/55 hover:text-white');
    b.setAttribute('aria-pressed', String(on));
  });
  const isG = T.inst === 'guitar' || T.inst === 'guitar7';
  $('#tG7Row').classList.toggle('hidden', !isG); $('#tG7Row').classList.toggle('flex', isG);
  $('#tG7').checked = T.inst === 'guitar7';
  const list = INSTRUMENTS[T.inst].tunings, cur = tuning();
  $('#tTuning').innerHTML = list.map(([k, n]) => `<option value="${k}" ${k === cur[0] ? 'selected' : ''}>${esc(n)}</option>`).join('');
  const QUICK = [['standard', 'Standard'], ['eb', '½ ton plus bas'], ['dropd', 'Drop D'], ['d', 'D standard'], ['openg', 'Open G'], ['opend', 'Open D'], ['dadgad', 'DADGAD']];
  $('#tQuick').innerHTML = T.inst === 'guitar' ? QUICK.map(([k, l]) => `<button data-tquick="${k}" class="chip-btn sm ${k === cur[0] ? 'on' : ''}" style="font-family:inherit">${l}</button>`).join('') : '';
  const strs = cur[2];
  $('#tStrings').style.gridTemplateColumns = `repeat(${strs.length}, minmax(0, 1fr))`;
  $('#tStrings').innerHTML = strs.map((m, i) => `
    <button class="t-str ${T.lock === i ? 'locked' : ''}" data-tstr="${i}" aria-label="Corde ${strs.length - i} : ${midiName(m)}${octOf(m)}${T.lock === i ? ' (verrouillée)' : ''}">
      <span class="mono font-bold text-lg">${midiName(m)}</span><span class="mono text-[10px] text-white/40">${octOf(m)}</span>
    </button>`).join('');
  $('#tA4').value = T.a4; $('#tA4L').textContent = T.a4 + ' Hz';
  $('#tChrom').checked = T.chrom;
  $('#tTicks').innerHTML = Array.from({ length: 21 }, (_, i) => `<span class="absolute top-0 ${i % 5 === 0 ? 'h-4 bg-white/40' : 'h-2 bg-white/20'} w-px" style="left:${i * 5}%"></span>`).join('');
}
function hlString(i) { $$('.t-str').forEach((b, k) => b.classList.toggle('on', k === i)); }

/* Détection de hauteur : autocorrélation sur un signal sous-échantillonné (léger pour les téléphones) */
function detectPitch(raw, sr, fmin, D) {
  const n0 = Math.floor(raw.length / D), x = new Float32Array(n0);
  for (let i = 0; i < n0; i++) { let s = 0; for (let k = 0; k < D; k++) s += raw[i * D + k]; x[i] = s / D; }
  const srd = sr / D;
  let rms = 0; for (let i = 0; i < n0; i++) rms += x[i] * x[i];
  if (Math.sqrt(rms / n0) < 0.008) return -1;
  let r1 = 0, r2 = n0 - 1;
  for (let i = 0; i < n0 / 2; i++) if (Math.abs(x[i]) < 0.2) { r1 = i; break; }
  for (let i = 1; i < n0 / 2; i++) if (Math.abs(x[n0 - i]) < 0.2) { r2 = n0 - i; break; }
  const b = x.subarray(r1, r2), n = b.length;
  const maxLag = Math.min(n - 2, Math.floor(srd / fmin));
  if (maxLag < 4) return -1;
  const c = new Float32Array(maxLag + 2);
  for (let lag = 0; lag <= maxLag + 1; lag++) { let s = 0; for (let j = 0; j < n - lag; j++) s += b[j] * b[j + lag]; c[lag] = s; }
  let d = 0; while (d < maxLag && c[d] > c[d + 1]) d++;
  let maxv = -Infinity, pos = -1;
  for (let i = d; i <= maxLag; i++) if (c[i] > maxv) { maxv = c[i]; pos = i; }
  if (pos <= 1 || maxv <= 0) return -1;
  // Évite les erreurs d'octave (pic à 2× ou 3× la période)
  for (const div of [3, 2]) {
    const p = Math.round(pos / div);
    if (p > d) {
      let best = p; for (let q = p - 2; q <= p + 2; q++) if (q > 0 && q <= maxLag && c[q] > c[best]) best = q;
      if (c[best] > 0.86 * maxv) { pos = best; break; }
    }
  }
  const x1 = c[pos - 1], x2 = c[pos], x3 = c[pos + 1], a = (x1 + x3 - 2 * x2) / 2, bb = (x3 - x1) / 2;
  const f = srd / (a ? pos - bb / (2 * a) : pos);
  return f >= fmin * 0.9 && f < 1400 ? f : -1;
}
function tunerTick() {
  T.an.getFloatTimeDomainData(T.buf);
  const ins = INSTRUMENTS[T.inst];
  const f = detectPitch(T.buf, A.ctx.sampleRate, ins.fmin, ins.dec);
  if (f < 0) { T.hist = []; showPitch(null); return; }
  T.hist.push(f); if (T.hist.length > 5) T.hist.shift();
  const sorted = T.hist.slice().sort((p, q) => p - q);
  showPitch(sorted[Math.floor(sorted.length / 2)]);
}
function showPitch(f) {
  const needle = $('#tNeedle');
  if (!f) { needle.style.background = 'rgba(255,255,255,.3)'; return; }
  $('#tFreq').textContent = f.toFixed(1) + ' Hz';
  const exact = 69 + 12 * Math.log2(f / T.a4), strs = tuning()[2];
  let target;
  if (T.chrom) { target = Math.round(exact); hlString(-1); $('#tTarget').textContent = 'Mode chromatique'; }
  else {
    let bi = T.lock;
    if (bi < 0) { bi = 0; strs.forEach((m, i) => { if (Math.abs(m - exact) < Math.abs(strs[bi] - exact)) bi = i; }); }
    target = strs[bi]; hlString(bi);
    $('#tTarget').textContent = `Corde ${strs.length - bi} : ${midiName(target)}${octOf(target)}${T.lock >= 0 ? ' (verrouillée)' : ''}`;
  }
  const c = clamp((exact - target) * 100, -50, 50), ok = Math.abs(c) <= (STROBE.on ? 1.5 : 4);
  STROBE.cents = c; STROBE.at = performance.now();
  const note = $('#tNote'); note.textContent = midiName(target); note.classList.remove('text-white/25'); note.classList.add('text-white');
  $('#tOct').textContent = octOf(target);
  needle.style.left = (50 + c) + '%';
  needle.style.background = ok ? '#10b981' : Math.abs(c) < 15 ? '#f59e0b' : '#ef4444';
  const cents = $('#tCents');
  cents.textContent = ok ? `Accordé ✓${STROBE.on ? ` (${c > 0 ? '+' : ''}${c.toFixed(1)})` : ''}` : `${c > 0 ? '+' : ''}${c.toFixed(STROBE.on ? 1 : 0)} cents · ${c < 0 ? 'resserrez' : 'détendez'}`;
  cents.className = 'text-center mono text-lg font-bold mt-2 ' + (ok ? 'text-emerald-400' : 'text-white/70');
}
function setBlocked() {
  T.blocked = true;
  const b = $('#tMic'); b.disabled = true;
  b.innerHTML = '<i data-lucide="mic-off" class="w-5 h-5"></i><span>Micro bloqué dans Claude</span>';
  const st = $('#tStatus'); st.textContent = 'Micro indisponible'; st.className = 'm-status text-amber-200 border-amber-400/40 bg-amber-500/10';
  $('#tTarget').textContent = "L'accordeur a besoin du micro";
  const box = $('#tBlocked');
  box.innerHTML = "<b>Claude n'autorise pas l'accès au micro dans les apps publiées</b>, et aucun réglage de l'app ne permet de le débloquer. L'accordeur fonctionne dans la version en ligne du Coin d'Alex, ouverte dans un navigateur (Chrome, Safari, Edge).<a href=\"https://naaxel.github.io/le-coin-d-alex/#accordeur\" target=\"_blank\" rel=\"noopener\" class=\"mt-3 flex items-center justify-center gap-2 h-12 rounded-xl bg-gradient-to-r from-red-600 to-rose-600 text-white font-bold\"><i data-lucide=\"external-link\" class=\"w-4 h-4\"></i>Ouvrir l'accordeur avec micro</a>";
  box.classList.remove('hidden');
  icons();
}
async function toggleMic() {
  if (T.stream) { stopMic(); return; }
  if (T.blocked) return;
  await initAudio();
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('nomedia');
    T.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  } catch (e) {
    T.stream = null;
    if (e && e.name === 'NotAllowedError' && micAllowed && !/policy/i.test(e.message || '')) {
      toast("Autorisez le micro pour ce site dans votre navigateur, puis réessayez");
      return;
    }
    setBlocked(); return;
  }
  const src = A.ctx.createMediaStreamSource(T.stream);
  T.an = A.ctx.createAnalyser(); T.an.fftSize = INSTRUMENTS[T.inst].fft; T.buf = new Float32Array(T.an.fftSize);
  src.connect(T.an); // jamais vers la sortie : pas de larsen
  T.timer = setInterval(tunerTick, 60);
  $('#tMic').innerHTML = '<i data-lucide="mic-off" class="w-5 h-5"></i><span>Couper le micro</span>';
  const st = $('#tStatus'); st.textContent = 'Écoute en cours'; st.className = 'm-status text-red-200 border-red-500/40 bg-red-600/10';
  $('#tTarget').textContent = 'Jouez une corde à vide';
  icons();
}
function stopMic() {
  clearInterval(T.timer); T.timer = null;
  if (T.stream) T.stream.getTracks().forEach(t => t.stop());
  T.stream = null; T.hist = [];
  if (T.blocked) return;
  $('#tMic').innerHTML = '<i data-lucide="mic" class="w-5 h-5"></i><span>Activer le micro</span>';
  const st = $('#tStatus'); st.textContent = 'Micro coupé'; st.className = 'm-status text-white/60 border-white/10 bg-white/5';
  $('#tNeedle').style.background = 'rgba(255,255,255,.3)'; $('#tNeedle').style.left = '50%';
  icons();
}
function setTuning(k) { T.keys[T.inst] = k; store.set(INSTRUMENTS[T.inst].store, k); T.lock = -1; renderTuner(); }
function setInstrument(inst) {
  T.inst = INSTRUMENTS[inst] ? inst : 'guitar'; store.set('st_tinst', T.inst); T.lock = -1; T.hist = [];
  if (T.an) { T.an.fftSize = INSTRUMENTS[T.inst].fft; T.buf = new Float32Array(T.an.fftSize); }
  renderTuner();
}
function bindG7() { $('#tG7').addEventListener('change', e => { store.set('st_g7', e.target.checked ? '1' : '0'); setInstrument(e.target.checked ? 'guitar7' : 'guitar'); }); }
function setA4(v) { T.a4 = clamp(Math.round(v), 430, 450); store.set('st_a4', String(T.a4)); $('#tA4').value = T.a4; $('#tA4L').textContent = T.a4 + ' Hz'; }
function toggleTunerSettings(open) {
  const p = $('#tSettings'), btn = $('#tSettingsBtn');
  const show = open ?? p.classList.contains('hidden');
  p.classList.toggle('hidden', !show); btn.setAttribute('aria-expanded', String(show));
}
// Le micro est-il autorisé dans ce cadre ? (Claude le bloque pour les apps publiées)
const micAllowed = (() => {
  try { const fp = document.permissionsPolicy || document.featurePolicy; return fp && fp.allowsFeature ? fp.allowsFeature('microphone') : true; }
  catch (e) { return true; }
})();
function bindTuner() {
  renderTuner();
  if (!micAllowed || !navigator.mediaDevices?.getUserMedia) setBlocked();
  $('#tTuning').addEventListener('change', e => setTuning(e.target.value));
  $('#tA4').addEventListener('input', e => setA4(Number(e.target.value)));
  $('#tA4Reset').onclick = () => setA4(440);
  $('#tChrom').addEventListener('change', e => { T.chrom = e.target.checked; store.set('st_chrom', T.chrom ? '1' : '0'); });
  $('#tMic').onclick = toggleMic;
  $('#tSettingsBtn').onclick = e => { e.stopPropagation(); toggleTunerSettings(); };
  document.addEventListener('click', e => {
    if (!e.target.closest('#tSettings') && !e.target.closest('#tSettingsBtn')) toggleTunerSettings(false);
    const st = e.target.closest('[data-a4-step]'); if (st) { setA4(T.a4 + Number(st.dataset.a4Step)); return; }
    const ins = e.target.closest('[data-tinst]'); if (ins) { setInstrument(ins.dataset.tinst === 'guitar' && store.get('st_g7', '0') === '1' ? 'guitar7' : ins.dataset.tinst); return; }
    const s = e.target.closest('[data-tstr]');
    if (s) { const i = Number(s.dataset.tstr); T.lock = T.lock === i ? -1 : i; renderTuner(); hlString(T.lock); return; }
    if (e.target.closest('[data-edit-bpm]') && song) {
      const v = prompt('Tempo correct du morceau (BPM) :\nAstuce : tape le tempo au métronome (bouton « Tap ») si tu hésites.', song.bpm); if (v == null) return;
      const n = Math.round(parseFloat(String(v).replace(',', '.')));
      if (!(n >= 30 && n <= 300)) { toast('Tempo entre 30 et 300 BPM'); return; }
      song.bpm = n; delete song.bpmGuess; libSave(song);
      // le suivi garde le même tempo cible
      try { const d = lgAll(), id = songId(song); if (d[id]) { if (d[id].meta) d[id].meta.b = n; if (!d[id].tempo || d[id].target) d[id].target = n; lgSave(d); } } catch (err) {}
      renderSong(); setBpm(n); toast(`Tempo corrigé : ${n} BPM`); return;
    }
    const tq = e.target.closest('[data-tquick]'); if (tq) { setTuning(tq.dataset.tquick); return; }
    const ts = e.target.closest('[data-tune-song]'); if (ts && song) { setInstrument('guitar'); setTuning(tuningFromText(song.tuning)); }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') toggleTunerSettings(false); });
}
