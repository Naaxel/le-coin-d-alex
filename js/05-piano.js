/* =====================================================================
   PIANO : dictionnaire d'accords, détection (MIDI / écran / clavier d'ordi), défi
   ===================================================================== */
const PN = {
  letters: ['C', 'D', 'E', 'F', 'G', 'A', 'B'],
  letterPc: [0, 2, 4, 5, 7, 9, 11],
  fr: { C: 'Do', D: 'Ré', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' },
  acc: { '-2': '𝄫', '-1': '♭', '0': '', '1': '♯', '2': '𝄪' },
  // Orthographe des 12 fondamentales : [lettre (index), altération]
  roots: [[0, 0], [0, 1], [1, 0], [2, -1], [2, 0], [3, 0], [3, 1], [4, 0], [5, -1], [5, 0], [6, -1], [6, 0]]
};
// s = demi-tons, d = degré (1 = fondamentale, 3 = tierce…), f = libellé de formule
const IV = (s, d, f) => ({ s, d, f });
const CHORD_TYPES = [
  { id: 'maj', sym: '', fr: 'majeur', grp: 'Triades', iv: [IV(0, 1, '1'), IV(4, 3, '3'), IV(7, 5, '5')],
    tip: "La base : fondamentale, puis +4 demi-tons (tierce majeure), puis +3 (quinte). Son lumineux, stable." },
  { id: 'min', sym: 'm', fr: 'mineur', grp: 'Triades', iv: [IV(0, 1, '1'), IV(3, 3, '♭3'), IV(7, 5, '5')],
    tip: "Comme le majeur, mais la tierce descend d'un demi-ton : +3 puis +4. Son plus sombre, mélancolique." },
  { id: 'dim', sym: 'dim', fr: 'diminué', grp: 'Triades', iv: [IV(0, 1, '1'), IV(3, 3, '♭3'), IV(6, 5, '♭5')],
    tip: "Deux tierces mineures empilées (+3 +3). Son tendu qui demande à se résoudre." },
  { id: 'aug', sym: 'aug', fr: 'augmenté', grp: 'Triades', iv: [IV(0, 1, '1'), IV(4, 3, '3'), IV(8, 5, '♯5')],
    tip: "Deux tierces majeures (+4 +4). Son flottant, mystérieux. Symétrique : C, E et G♯ aug ont les mêmes notes." },
  { id: 'sus2', sym: 'sus2', fr: 'sus2', grp: 'Triades', iv: [IV(0, 1, '1'), IV(2, 2, '2'), IV(7, 5, '5')],
    tip: "Pas de tierce : elle est remplacée par la seconde (+2). Ni majeur ni mineur, son ouvert." },
  { id: 'sus4', sym: 'sus4', fr: 'sus4', grp: 'Triades', iv: [IV(0, 1, '1'), IV(5, 4, '4'), IV(7, 5, '5')],
    tip: "Pas de tierce : elle est remplacée par la quarte (+5). Crée une attente, souvent résolue vers le majeur." },
  { id: '7', sym: '7', fr: 'septième', grp: 'Accords de 4 sons', iv: [IV(0, 1, '1'), IV(4, 3, '3'), IV(7, 5, '5'), IV(10, 7, '♭7')],
    tip: "Majeur + septième mineure (+3 au-dessus de la quinte). Le son du blues ; il appelle l'accord une quinte plus bas." },
  { id: 'maj7', sym: 'maj7', fr: 'septième majeure', grp: 'Accords de 4 sons', iv: [IV(0, 1, '1'), IV(4, 3, '3'), IV(7, 5, '5'), IV(11, 7, '7')],
    tip: "Majeur + septième majeure, un demi-ton sous l'octave. Son doux, jazzy." },
  { id: 'm7', sym: 'm7', fr: 'mineur septième', grp: 'Accords de 4 sons', iv: [IV(0, 1, '1'), IV(3, 3, '♭3'), IV(7, 5, '5'), IV(10, 7, '♭7')],
    tip: "Mineur + septième mineure. Son soul, détendu ; très courant en pop et en funk." },
  { id: 'm7b5', sym: 'm7♭5', fr: 'demi-diminué', grp: 'Accords de 4 sons', iv: [IV(0, 1, '1'), IV(3, 3, '♭3'), IV(6, 5, '♭5'), IV(10, 7, '♭7')],
    tip: "Diminué + septième mineure. Typique du jazz, juste avant un accord de septième." },
  { id: 'dim7', sym: 'dim7', fr: 'diminué septième', grp: 'Accords de 4 sons', iv: [IV(0, 1, '1'), IV(3, 3, '♭3'), IV(6, 5, '♭5'), IV(9, 7, '𝄫7')],
    tip: "Que des tierces mineures (+3 +3 +3). Symétrique : le même accord revient tous les 3 demi-tons." },
  { id: '6', sym: '6', fr: 'sixte', grp: 'Accords de 4 sons', iv: [IV(0, 1, '1'), IV(4, 3, '3'), IV(7, 5, '5'), IV(9, 6, '6')],
    tip: "Majeur + sixte. Mêmes notes que le mineur septième relatif (C6 = Am7) : c'est la basse qui décide." },
  { id: 'm6', sym: 'm6', fr: 'mineur sixte', grp: 'Accords de 4 sons', iv: [IV(0, 1, '1'), IV(3, 3, '♭3'), IV(7, 5, '5'), IV(9, 6, '6')],
    tip: "Mineur + sixte majeure. Couleur jazz manouche, film noir." },
  { id: 'add9', sym: 'add9', fr: 'add9', grp: 'Couleurs', iv: [IV(0, 1, '1'), IV(4, 3, '3'), IV(7, 5, '5'), IV(14, 9, '9')], noInv: true,
    tip: "Majeur + la neuvième (la seconde, une octave plus haut). Son ouvert, très pop." },
  { id: '9', sym: '9', fr: 'neuvième', grp: 'Couleurs', iv: [IV(0, 1, '1'), IV(4, 3, '3'), IV(7, 5, '5'), IV(10, 7, '♭7'), IV(14, 9, '9')], noInv: true,
    tip: "Accord de septième + neuvième. Funk et soul. Astuce : fondamentale à la main gauche, le reste à la main droite." }
];
const CT = Object.fromEntries(CHORD_TYPES.map(t => [t.id, t]));
const INV_NAMES = ['Fondamental', '1er renv.', '2e renv.', '3e renv.'];
const INV_TEXT = ['la fondamentale est à la basse', 'la tierce est à la basse', 'la quinte est à la basse', 'la septième est à la basse'];
const PKB_CODES = ['KeyA', 'KeyW', 'KeyS', 'KeyE', 'KeyD', 'KeyF', 'KeyT', 'KeyG', 'KeyY', 'KeyH', 'KeyU', 'KeyJ', 'KeyK', 'KeyO', 'KeyL', 'KeyP', 'Semicolon'];
const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };

const P = {
  not: lsGet('st_piano_not', 'fr'), mode: lsGet('st_piano_mode', 'cours'), root: 0, rootL: 0, rootA: 0, type: 'maj', inv: 0, needRelease: false,
  held: new Map(),             // midi → Set de sources (midi / ecran / kbd)
  voices: new Map(),           // midi → note de piano en cours
  midi: null, midiSound: lsGet('st_piano_midisnd', '0') === '1',
  oct: 60, latch: matchMedia('(pointer:coarse)').matches,
  piano: null, pianoLoading: null, bus: null,
  g: { level: lsGet('st_piano_level', 'blanches'), on: false }
};

/* ---------- Théorie ---------- */
const spellRoot = pc => ({ L: PN.roots[pc][0], a: PN.roots[pc][1] });
function noteLabel(L, a, not = P.not) { return (not === 'fr' ? PN.fr[PN.letters[L]] : PN.letters[L]) + PN.acc[a]; }
function rootLabel(pc, not = P.not) { const r = spellRoot(pc); return noteLabel(r.L, r.a, not); }
// Orthographe correcte des notes de l'accord (E♭m = Mi♭ Sol♭ Si♭)
function spellChord(pc, typeId, r = spellRoot(pc)) {
  return CT[typeId].iv.map(iv => {
    const L = (r.L + iv.d - 1) % 7;
    const natural = PN.letterPc[L];
    let a = ((pc + iv.s - natural) % 12 + 12) % 12; if (a > 6) a -= 12;
    return { L, a, pc: (pc + iv.s) % 12, f: iv.f, s: iv.s };
  });
}
const chordSym = (pc, typeId, r = spellRoot(pc)) => noteLabel(r.L, r.a, 'en') + CT[typeId].sym;
function chordName(pc, typeId, r = spellRoot(pc)) { return noteLabel(r.L, r.a, 'fr') + ' ' + CT[typeId].fr; }
// Disposition (voicing) : fondamentale vers Do4, renversement appliqué
function voicing(pc, typeId, inv = 0) {
  let s = CT[typeId].iv.map(i => i.s);
  if (inv) s = s.slice(inv).concat(s.slice(0, inv).map(x => x + 12));
  for (let i = 1; i < s.length; i++) while (s[i] <= s[i - 1]) s[i] += 12;
  let notes = s.map(x => 60 + pc + x);
  while (notes[0] > 71) notes = notes.map(n => n - 12);
  return notes;
}
function pFingering(n, inv) {
  if (n === 3) return inv === 1 ? [1, 2, 5] : [1, 3, 5];
  if (n === 4) return [1, 2, 3, 5];
  return [1, 2, 3, 4, 5];
}
const pcsOf = (pc, typeId) => new Set(CT[typeId].iv.map(i => (pc + i.s) % 12));
const sameSet = (a, b) => a.size === b.size && [...a].every(x => b.has(x));
// Reconnaissance : notes tenues → accord (tous renversements, doublures acceptées)
const DETECT_ORDER = ['maj', 'min', '7', 'm7', 'maj7', 'dim', 'aug', 'sus4', 'sus2', 'm7b5', 'dim7', '6', 'm6', 'add9', '9'];
function detectChord(midis) {
  if (midis.length < 3) return null;
  const sorted = [...midis].sort((a, b) => a - b);
  const set = new Set(sorted.map(m => m % 12));
  if (set.size < 3) return null;
  const bass = sorted[0] % 12, hits = [];
  for (const id of DETECT_ORDER) for (const pc of set) {
    if (sameSet(pcsOf(pc, id), set)) {
      const tones = CT[id].iv.map(i => (pc + i.s) % 12);
      hits.push({ pc, type: id, inv: tones.indexOf(bass), score: (pc === bass ? 0 : 10) + DETECT_ORDER.indexOf(id) });
    }
  }
  if (!hits.length) return null;
  hits.sort((a, b) => a.score - b.score);
  return hits[0];
}
const heldMidis = () => [...P.held.keys()].sort((a, b) => a - b);
const midiLabel = m => { const r = spellRoot(m % 12); return noteLabel(r.L, r.a); };

/* ---------- Clavier SVG ---------- */
const isBlack = m => [1, 3, 6, 8, 10].includes(m % 12);
// opts : from, to (midi), marks : Map midi → {label, finger, root}, held : Set, play : bool
function kbSVG(o) {
  const W = 40, H = o.h || 150, BW = 24, BH = Math.round(H * .62);
  const whites = []; for (let m = o.from; m <= o.to; m++) if (!isBlack(m)) whites.push(m);
  const xOf = new Map(); whites.forEach((m, i) => xOf.set(m, i * W));
  const width = whites.length * W;
  let w = '', b = '', lab = '';
  const fillFor = (m, black) => {
    const mk = o.marks && o.marks.get(m), h = o.held && o.held.has(m);
    if (mk && h) return '#10b981';
    if (h) return o.marks && o.marks.size ? '#f59e0b' : '#dc2626';
    if (mk) return mk.root ? '#be123c' : '#dc2626';
    return black ? '#16161c' : '#ece9e2';
  };
  for (const m of whites) {
    const x = xOf.get(m);
    w += `<rect data-midi="${m}" x="${x + .5}" y="0" width="${W - 1}" height="${H}" rx="5" fill="${fillFor(m, false)}" stroke="#0a0a0d" stroke-width="1"/>`;
    if (m % 12 === 0 && !(o.marks && o.marks.get(m))) lab += `<text x="${x + W / 2}" y="${H - 8}" text-anchor="middle" font-size="10" fill="#77746c" font-family="JetBrains Mono" pointer-events="none">${midiLabel(m)}${Math.floor(m / 12) - 1}</text>`;
  }
  for (let m = o.from; m <= o.to; m++) if (isBlack(m) && xOf.has(m - 1)) {
    const x = xOf.get(m - 1) + W - BW / 2;
    b += `<rect data-midi="${m}" x="${x}" y="0" width="${BW}" height="${BH}" rx="4" fill="${fillFor(m, true)}" stroke="#0a0a0d" stroke-width="1"/>`;
  }
  if (o.marks) for (const [m, mk] of o.marks) {
    if (m < o.from || m > o.to) continue;
    const black = isBlack(m), cx = black ? xOf.get(m - 1) + W : xOf.get(m) + W / 2;
    const yb = black ? BH : H;
    lab += `<text x="${cx}" y="${yb - (black ? 10 : 12)}" text-anchor="middle" font-size="${black ? 10 : 12}" font-weight="700" fill="#fff" font-family="JetBrains Mono" pointer-events="none">${esc(mk.label || '')}</text>`;
    if (mk.finger) lab += `<circle cx="${cx}" cy="${H + 16}" r="11" fill="rgba(220,38,38,.18)" stroke="rgba(239,68,68,.6)"/><text x="${cx}" y="${H + 20}" text-anchor="middle" font-size="12" font-weight="700" fill="#fca5a5" font-family="JetBrains Mono">${mk.finger}</text>`;
  }
  const fullH = H + (o.fingers ? 32 : 2);
  return `<svg viewBox="-1 -1 ${width + 2} ${fullH}" class="w-full h-auto select-none" style="touch-action:none" role="img" aria-label="${esc(o.aria || 'Clavier')}">${w}${b}${lab}</svg>`;
}
function chordDiagram(pc, typeId, inv, withFingers = true, r) {
  const notes = voicing(pc, typeId, inv), spelled = spellChord(pc, typeId, r);
  const fing = pFingering(notes.length, inv), marks = new Map();
  notes.forEach((m, i) => {
    const sp = spelled.find(x => x.pc === m % 12);
    marks.set(m, { label: noteLabel(sp.L, sp.a), finger: withFingers ? fing[i] : 0, root: m % 12 === pc });
  });
  const to = Math.max(83, Math.ceil((notes[notes.length - 1] + 1) / 12) * 12 - 1);
  return kbSVG({ from: 60, to, marks, fingers: withFingers, aria: chordName(pc, typeId, r) });
}

/* ---------- Son ---------- */
async function pianoReady() {
  await initAudio();
  if (!P.bus) {
    P.bus = A.ctx.createGain(); P.bus.gain.value = 0.9; P.bus.connect(A.master);
    const send = A.ctx.createGain(); send.gain.value = 0.22; P.bus.connect(send).connect(A.reverb);
  }
  if (!P.pianoLoading) P.pianoLoading = loadFirst(['sounds/acoustic_grand_piano-mp3.js', 'https://gleitz.github.io/midi-js-soundfonts/FluidR3_GM/acoustic_grand_piano-mp3.js'], P.bus)
    .then(i => (P.piano = i)).catch(() => null);
  return P.pianoLoading;
}
function synthNote(m, t, dur, vel) {
  const c = A.ctx, o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain();
  o.type = 'triangle'; o2.type = 'sine'; o.frequency.value = o2.frequency.value = 440 * Math.pow(2, (m - 69) / 12); o2.detune.value = 1200;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.25 * vel, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + (dur || 2.5));
  o.connect(g); o2.connect(g); g.connect(P.bus); o.start(t); o2.start(t); o.stop(t + (dur || 2.5) + .05); o2.stop(t + (dur || 2.5) + .05);
  return { stop: w => { try { g.gain.cancelScheduledValues(w); g.gain.setTargetAtTime(0, w, 0.08); } catch (e) {} } };
}
async function pPlayNote(m, t = 0, dur = 0, vel = 0.8) {
  await pianoReady();
  const when = t || A.ctx.currentTime;
  if (P.piano) return P.piano.play(m, when, { gain: 0.4 + vel * 1.4, duration: dur || 6 });
  return synthNote(m, when, dur, vel);
}
async function noteOn(m, vel) { noteOff(m); const v = await pPlayNote(m, 0, 0, vel); P.voices.set(m, v); }
function noteOff(m) { const v = P.voices.get(m); if (v && A.ctx) { try { v.stop(A.ctx.currentTime + 0.05); } catch (e) {} } P.voices.delete(m); }
async function playChord(notes, arp) {
  await pianoReady(); const t0 = A.ctx.currentTime + 0.05;
  notes.forEach((m, i) => pPlayNote(m, t0 + (arp ? i * 0.28 : i * 0.012), arp ? 1.2 : 2.2, 0.7));
  if (arp) notes.forEach((m, i) => pPlayNote(m, t0 + notes.length * 0.28 + 0.15 + i * 0.012, 2.2, 0.7));
}

/* ---------- Notes tenues (toutes sources) ---------- */
function press(m, src, vel = 0.8, sound = true) {
  if (!P.held.has(m)) P.held.set(m, new Set());
  P.held.get(m).add(src);
  if (sound) noteOn(m, vel);
  onHeldChange();
}
function release(m, src) {
  const s = P.held.get(m); if (!s) return;
  s.delete(src); if (s.size) return;
  P.held.delete(m); noteOff(m); onHeldChange();
}
function releaseAll(src) { for (const m of [...P.held.keys()]) release(m, src); }

/* ---------- MIDI ---------- */
function setMidiUI(state, sub) {
  const t = { off: 'Clavier MIDI non connecté', on: 'Clavier connecté', none: 'Aucun clavier détecté', blocked: 'MIDI indisponible ici', denied: 'Accès MIDI refusé' }[state];
  $('#pMidiTitle').textContent = state === 'on' && sub ? sub : t;
  $('#pMidiDot').className = 'w-2.5 h-2.5 rounded-full shrink-0 ' + (state === 'on' ? 'bg-emerald-400' : state === 'off' ? 'bg-white/20' : 'bg-amber-400');
  const msgs = {
    on: "Joue : l'app reconnaît tes accords. Le son vient de ton clavier (active « Son de l'app » si tu veux l'entendre ici).",
    none: "Branche le clavier en USB avec un câble qui transmet les données, puis réessaie. Il doit apparaître tout seul.",
    blocked: "", denied: "Autorise les appareils MIDI pour ce site : icône à gauche de l'adresse, puis Appareils MIDI → Autoriser, et recharge la page."
  };
  const subEl = $('#pMidiSub');
  if (state === 'blocked') {
    subEl.innerHTML = window.claude
      ? "L'app Claude ne laisse pas les apps publiées accéder au MIDI. Ouvre le Coin d'Alex dans Chrome, Edge ou Brave : <a class=\"cr-link\" href=\"https://naaxel.github.io/le-coin-d-alex/#piano\" target=\"_blank\" rel=\"noopener\">version en ligne</a>. Le piano à l'écran marche ici."
      : "Ce navigateur ne gère pas le MIDI : utilise Chrome, Edge ou Brave (Safari et Firefox ne le permettent pas). Le piano à l'écran marche partout.";
  } else if (state !== 'off') subEl.textContent = msgs[state];
  $('#pMidiBtn').classList.toggle('hidden', state === 'on' || state === 'blocked');
}
function midiInputs() { return P.midi ? [...P.midi.inputs.values()] : []; }
function onMidiMsg(e) {
  const [st, d1, d2] = e.data; const cmd = st & 0xf0, ch = st & 0x0f;
  if (ch === 9) return; // pads de batterie (canal 10) ignorés
  if (cmd === 0x90 && d2 > 0) press(d1, 'midi', d2 / 127, P.midiSound);
  else if (cmd === 0x80 || (cmd === 0x90 && d2 === 0)) release(d1, 'midi');
  else if (cmd === 0xb0 && (d1 === 123 || d1 === 120)) releaseAll('midi');
}
function refreshMidi() {
  const ins = midiInputs();
  ins.forEach(i => { i.onmidimessage = onMidiMsg; });
  if (ins.length) setMidiUI('on', ins.map(i => i.name).join(', ') + ' connecté');
  else { releaseAll('midi'); setMidiUI('none'); }
}
async function connectMidi(auto) {
  if (!navigator.requestMIDIAccess) { setMidiUI('blocked'); return; }
  try { const fp = document.permissionsPolicy || document.featurePolicy; if (fp && fp.allowsFeature && !fp.allowsFeature('midi')) { setMidiUI('blocked'); return; } } catch (e) {}
  try {
    P.midi = await navigator.requestMIDIAccess({ sysex: false });
    P.midi.onstatechange = refreshMidi; refreshMidi();
  } catch (e) {
    if (auto) return;
    const n = (e && e.name) || '';
    setMidiUI(window.claude || (n === 'SecurityError' && !/github\.io$|localhost/.test(location.hostname)) ? 'blocked' : 'denied');
  }
}

/* ---------- Clavier jouable (écran + clavier d'ordi) ---------- */
let pkbEl = null;
function buildPlayKb() {
  pkbEl = document.createElement('div');
  pkbEl.innerHTML = `<div class="flex flex-wrap items-center gap-2 mb-2">
      <div class="flex items-center rounded-xl bg-black/40 border border-white/10">
        <button data-poct="-12" class="w-10 h-9 grid place-items-center text-white/70 hover:text-white" aria-label="Octave plus grave"><i data-lucide="chevron-left" class="w-4 h-4"></i></button>
        <span id="pOctL" class="mono text-xs text-white/70 w-24 text-center whitespace-nowrap"></span>
        <button data-poct="12" class="w-10 h-9 grid place-items-center text-white/70 hover:text-white" aria-label="Octave plus aiguë"><i data-lucide="chevron-right" class="w-4 h-4"></i></button>
      </div>
      <label class="flex items-center gap-2 text-xs text-white/60"><input id="pLatch" type="checkbox" class="sw"> Touches qui restent enfoncées</label>
      <button id="pClear" class="ml-auto h-9 px-3 rounded-lg border border-white/15 bg-white/5 text-xs font-semibold text-white/75 hover:bg-white/10">Tout relâcher</button>
    </div>
    <div id="pKb" class="rounded-xl overflow-hidden"></div>
    <div class="kbd-card text-[11px] text-white/40 mt-2">Clavier d'ordinateur : <span class="kbd">Q</span> <span class="kbd">S</span> <span class="kbd">D</span> <span class="kbd">F</span> <span class="kbd">G</span> <span class="kbd">H</span> <span class="kbd">J</span> <span class="kbd">K</span> touches blanches, <span class="kbd">Z</span> <span class="kbd">E</span> <span class="kbd">T</span> <span class="kbd">Y</span> <span class="kbd">U</span> noires (AZERTY).</div>`;
  $('#pLatch', pkbEl).checked = P.latch;
  $('#pLatch', pkbEl).addEventListener('change', e => { P.latch = e.target.checked; releaseAll('ecran'); });
  $('#pClear', pkbEl).addEventListener('click', () => { releaseAll('ecran'); releaseAll('kbd'); });
  pkbEl.addEventListener('click', e => {
    const b = e.target.closest('[data-poct]'); if (!b) return;
    P.oct = Math.min(84, Math.max(36, P.oct + +b.dataset.poct)); releaseAll('ecran'); releaseAll('kbd'); renderPlayKb();
  });
  const kb = $('#pKb', pkbEl), down = new Map();
  kb.addEventListener('pointerdown', e => {
    const r = e.target.closest('[data-midi]'); if (!r) return; e.preventDefault();
    const m = +r.dataset.midi;
    if (P.latch) { if (P.held.get(m)?.has('ecran')) release(m, 'ecran'); else press(m, 'ecran'); return; }
    down.set(e.pointerId, m); press(m, 'ecran');
    try { kb.setPointerCapture(e.pointerId); } catch (err) {}
  });
  const up = e => { const m = down.get(e.pointerId); if (m === undefined) return; down.delete(e.pointerId); release(m, 'ecran'); };
  kb.addEventListener('pointerup', up); kb.addEventListener('pointercancel', up);
  return pkbEl;
}
function renderPlayKb() {
  if (!pkbEl) return;
  // Suit les notes jouées au clavier MIDI hors de la plage affichée
  const hm = heldMidis().filter(m => P.held.get(m).has('midi'));
  if (hm.length && (hm[0] < P.oct || hm[hm.length - 1] > P.oct + 23)) P.oct = Math.max(36, Math.min(84, Math.floor(hm[0] / 12) * 12));
  $('#pOctL', pkbEl).textContent = `${midiLabel(P.oct)}${octOf(P.oct)} – ${midiLabel(P.oct + 24)}${octOf(P.oct + 24)}`;
  $('#pKb', pkbEl).innerHTML = kbSVG({ from: P.oct, to: P.oct + 24, held: new Set(P.held.keys()), h: 170, aria: 'Piano à jouer' });
}
function placePlayKb() {
  const host = { free: '#pFree .pkb-wrap', game: '#pGamePlay .pkb-wrap', cours: '#pCLesson .pkb-wrap', train: '#pTPlay .pkb-wrap' }[P.mode];
  if (!host) return;
  if (!pkbEl) buildPlayKb();
  $(host).appendChild(pkbEl); renderPlayKb(); icons();
}

/* ---------- Vue Apprendre ---------- */
function renderLearn() {
  const r = { L: P.rootL, a: P.rootA };
  P.root = ((PN.letterPc[P.rootL] + P.rootA) % 12 + 12) % 12;
  const bad = L => (P.rootA === 1 && (L === 2 || L === 6)) || (P.rootA === -1 && (L === 0 || L === 3));
  $('#pRoots').innerHTML = PN.letters.map((_, L) =>
    `<button data-proot="${L}" style="min-width:0" class="chip-btn px-0 text-[13px] ${L === P.rootL ? 'on' : ''}" ${bad(L) ? 'disabled style="opacity:.25"' : ''}>${esc(noteLabel(L, 0))}</button>`).join('');
  $('#pAccs').innerHTML = [[-1, '♭ bémol'], [0, '♮ naturel'], [1, '♯ dièse']].map(([a, l]) =>
    `<button data-pacc="${a}" class="chip-btn sm ${a === P.rootA ? 'on' : ''}">${l}</button>`).join('');
  $('#pTypes').innerHTML = CHORD_TYPES.map(t => `<button data-ptype="${t.id}" class="chip-btn sm shrink-0 ${t.id === P.type ? 'on' : ''}" title="${esc(t.fr)}">${esc(typeShort(t.id))}</button>`).join('');
  const t = CT[P.type], maxInv = t.noInv ? 0 : t.iv.length - 1;
  if (P.inv > maxInv) P.inv = 0;
  $('#pInvs').innerHTML = INV_NAMES.map((n, i) => `<button data-pinv="${i}" class="chip-btn sm px-1 ${i === P.inv ? 'on' : ''}" ${i > maxInv ? 'disabled style="opacity:.3"' : ''}>${['Fondamental', '1er', '2e', '3e'][i]}</button>`).join('');
  const sp = spellChord(P.root, P.type, r);
  $('#pSym').textContent = chordSym(P.root, P.type, r);
  $('#pName').textContent = chordName(P.root, P.type, r) + (P.inv ? ' · ' + invLong(P.inv) : '');
  $('#pDiagram').innerHTML = chordDiagram(P.root, P.type, P.inv, true, r);
  $('#pNotes').textContent = sp.map(n => noteLabel(n.L, n.a)).join(' · ');
  $('#pFormula').textContent = t.iv.map(i => i.f).join(' – ');
  const steps = t.iv.slice(1).map((iv, i) => iv.s - t.iv[i].s);
  $('#pSteps').textContent = steps.map(s => '+' + s).join(' ') + ' demi-tons';
  $('#pTip').textContent = t.tip + (P.inv ? ` Ici, ${INV_TEXT[P.inv]}.` : '');
  const f = pFingering(t.iv.length, P.inv);
  renderLearnPick();
  $('#pFinger').textContent = `Doigté main droite : ${f.join('-')} (1 = pouce, 5 = auriculaire). Main gauche : ${t.iv.length === 3 ? (P.inv === 2 ? '5-2-1' : '5-3-1') : '5-3-2-1'}.`;
  checkLearnMatch();
}
function checkLearnMatch() {
  const set = new Set(heldMidis().map(m => m % 12));
  const ok = set.size >= 3 && sameSet(set, pcsOf(P.root, P.type)) && (!P.inv || heldMidis()[0] % 12 === voicing(P.root, P.type, P.inv)[0] % 12);
  $('#pMatch').classList.toggle('hidden', !ok);
}

/* ---------- Vue Jouer libre ---------- */
function renderDetect() {
  const hm = heldMidis(), d = detectChord(hm);
  const names = [...new Set(hm.map(midiLabel))].join(' · ');
  if (d) {
    $('#pDetSym').textContent = chordSym(d.pc, d.type);
    $('#pDetSym').className = 'mono text-5xl sm:text-6xl font-extrabold text-white';
    $('#pDetName').textContent = chordName(d.pc, d.type) + (d.inv > 0 ? ' · ' + INV_NAMES[d.inv].replace('renv.', 'renversement') : '');
  } else {
    $('#pDetSym').textContent = hm.length ? '?' : '—';
    $('#pDetSym').className = 'mono text-5xl sm:text-6xl font-extrabold text-white/25';
    $('#pDetName').textContent = hm.length >= 3 ? 'Accord non reconnu' : hm.length ? 'Ajoute des notes (3 minimum)' : "Joue un accord sur ton clavier ou à l'écran";
  }
  $('#pDetNotes').textContent = names;
}

/* ---------- Défi ---------- */
const WHITE_ROOTS = [0, 2, 4, 5, 7, 9, 11];
const LEVELS = [
  { id: 'blanches', name: 'Débutant', desc: 'C, F, G, Am, Dm, Em : que des touches blanches', pool: () => [[0, 'maj'], [5, 'maj'], [7, 'maj'], [9, 'min'], [2, 'min'], [4, 'min']] },
  { id: 'majeurs', name: 'Tous les majeurs', desc: 'Les 12 accords majeurs', pool: () => Array.from({ length: 12 }, (_, pc) => [pc, 'maj']) },
  { id: 'majmin', name: 'Majeurs et mineurs', desc: 'Les 24 accords de base', pool: () => Array.from({ length: 24 }, (_, i) => [i % 12, i < 12 ? 'maj' : 'min']) },
  { id: 'renv', name: 'Renversements', desc: 'Majeurs et mineurs, avec la basse imposée', inv: true, pool: () => Array.from({ length: 24 }, (_, i) => [i % 12, i < 12 ? 'maj' : 'min']) },
  { id: 'sept', name: 'Septièmes', desc: '7, maj7 et m7 sur les touches blanches', pool: () => WHITE_ROOTS.flatMap(pc => ['7', 'maj7', 'm7'].map(t => [pc, t])) },
  { id: 'expert', name: 'Expert', desc: 'Toutes les fondamentales, tous les types', pool: () => Array.from({ length: 12 }, (_, pc) => CHORD_TYPES.filter(t => !t.noInv).map(t => [pc, t.id])).flat() }
];
const PG = P.g;
function renderLevels() {
  $('#pLevels').innerHTML = LEVELS.map(l => {
    const best = lsGet('st_piano_best_' + l.id, '');
    return `<button data-plevel="${l.id}" class="text-left rounded-xl border p-3 transition ${l.id === PG.level ? 'border-red-500/60 bg-red-600/15' : 'border-white/10 bg-black/30 hover:border-white/20'}">
      <div class="font-bold text-sm text-white">${l.name}</div><div class="text-xs text-white/50 mt-0.5">${l.desc}</div>
      ${best ? `<div class="text-[11px] text-amber-300 mt-1">Record : ${esc(best)}</div>` : ''}</button>`;
  }).join('');
}
function gameScreen(s) { ['Setup', 'Play', 'End'].forEach(n => $('#pGame' + n).classList.toggle('hidden', n !== s)); }
function startGame() {
  const lvl = LEVELS.find(l => l.id === PG.level);
  Object.assign(PG, { on: true, lvl, i: 0, n: 10, first: 0, streak: 0, times: [], last: null, wrongNow: false });
  pianoReady();
  gameScreen('Play'); placePlayKb(); nextTarget();
}
function nextTarget() {
  const pool = PG.lvl.pool(); let c;
  do { c = pool[Math.floor(Math.random() * pool.length)]; } while (pool.length > 1 && PG.last && c[0] === PG.last[0] && c[1] === PG.last[1]);
  const inv = PG.lvl.inv ? Math.floor(Math.random() * 3) : 0;
  PG.last = c; PG.target = { pc: c[0], type: c[1], inv }; PG.t0 = performance.now(); PG.missed = false; PG.hinted = false; PG.peak = 0; PG.done = false; PG.lastSet = null;
  $('#pGSym').textContent = chordSym(c[0], c[1]);
  $('#pGName').textContent = chordName(c[0], c[1]) + (PG.lvl.inv ? ' · ' + (inv ? INV_NAMES[inv].replace('renv.', 'renversement') : 'position fondamentale') : '');
  $('#pGFeed').textContent = ''; $('#pGCard').style.borderColor = ''; $('#pGCard').style.background = '';
  $('#pGHintBox').classList.add('hidden');
  $('#pGProg').textContent = `${PG.i + 1} / ${PG.n}`;
  $('#pGBar').style.width = (PG.i / PG.n * 100) + '%';
  $('#pGStreak').textContent = PG.streak >= 2 ? `🔥 ${PG.streak} d'affilée` : '';
}
function gameCheck() {
  if (!PG.on || PG.done || $('#pGamePlay').classList.contains('hidden')) return;
  const hm = heldMidis(), set = new Set(hm.map(m => m % 12)), T = PG.target;
  PG.peak = Math.max(PG.peak, set.size);
  const ok = set.size >= 3 && sameSet(set, pcsOf(T.pc, T.type)) && (!PG.lvl.inv || hm[0] % 12 === voicing(T.pc, T.type, T.inv)[0] % 12);
  if (ok) {
    PG.done = true;
    const dt = (performance.now() - PG.t0) / 1000; PG.times.push(dt);
    const clean = !PG.missed && !PG.hinted;
    if (clean) { PG.first++; PG.streak++; } else PG.streak = 0;
    $('#pGFeed').innerHTML = `<span class="text-emerald-400">✓ Bravo ! ${dt.toFixed(1).replace('.', ',')} s</span>`;
    $('#pGCard').style.borderColor = 'rgba(52,211,153,.6)'; $('#pGCard').style.background = 'rgba(16,185,129,.12)';
    setTimeout(() => { PG.i++; if (PG.i >= PG.n) endGame(); else nextTarget(); }, 900);
    return;
  }
  // Raté : l'utilisateur relâche tout après avoir plaqué un accord faux
  if (!hm.length && PG.peak >= 3 && PG.lastSet) {
    const d = detectChord(PG.lastSet);
    PG.missed = true; PG.streak = 0; $('#pGStreak').textContent = '';
    $('#pGFeed').innerHTML = `<span class="text-rose-300">✗ ${d ? 'Tu as joué ' + esc(chordSym(d.pc, d.type)) : 'Ce ne sont pas les bonnes notes'}. Réessaie !</span>`;
    $('#pGCard').style.borderColor = 'rgba(244,63,94,.5)';
    PG.peak = 0;
  }
  if (hm.length >= 3) PG.lastSet = hm; else if (!hm.length) PG.lastSet = null;
}
function endGame() {
  PG.on = false; gameScreen('End');
  const avg = PG.times.reduce((a, b) => a + b, 0) / PG.times.length;
  $('#pEScore').textContent = `${PG.first}/${PG.n}`;
  $('#pEDetail').textContent = `réussis du premier coup · temps moyen ${avg.toFixed(1).replace('.', ',')} s par accord`;
  const key = 'st_piano_best_' + PG.lvl.id, prev = lsGet(key, '');
  const pm = prev.match(/^(\d+)\/10 · ([\d,]+) s$/);
  const better = !pm || PG.first > +pm[1] || (PG.first === +pm[1] && avg < parseFloat(pm[2].replace(',', '.')));
  const label = `${PG.first}/10 · ${avg.toFixed(1).replace('.', ',')} s`;
  if (better) { lsSet(key, label); $('#pEBest').textContent = prev ? '🏆 Nouveau record !' : '🏆 Premier record enregistré'; }
  else $('#pEBest').textContent = 'Record : ' + prev;
  releaseAll('ecran'); releaseAll('kbd');
}

/* ---------- Mise à jour générale ---------- */
function onHeldChange() {
  if (!P.held.size) P.needRelease = false;
  if (typeof btKeyCheck === 'function') btKeyCheck();
  renderPlayKb();
  if (P.mode === 'cours') lessonCheck();
  if (P.mode === 'train') trainCheck();
  if (P.mode === 'learn') checkLearnMatch();
  if (P.mode === 'free') renderDetect();
  if (P.mode === 'game') gameCheck();
}
function setPianoMode(m) {
  P.mode = m; lsSet('st_piano_mode', m);
  $$('[data-pmode]').forEach(b => b.setAttribute('aria-selected', b.dataset.pmode === m ? 'true' : 'false'));
  $('#pCours').classList.toggle('hidden', m !== 'cours');
  $('#pTrain').classList.toggle('hidden', m !== 'train');
  if (m === 'cours' && PCO.open < 0) renderLessonList();
  if (m === 'train' && !PT.on) renderTrainSetup();
  $('#pLearn').classList.toggle('hidden', m !== 'learn');
  $('#pFree').classList.toggle('hidden', m !== 'free');
  $('#pGame').classList.toggle('hidden', m !== 'game');
  if (m === 'game' && !PG.on) { renderLevels(); gameScreen('Setup'); }
  if (m === 'learn') renderLearn();
  if (m === 'free') renderDetect();
  placePlayKb();
}
function renderPianoAll() {
  $$('[data-pnot]').forEach(b => b.classList.toggle('on', b.dataset.pnot === P.not));
  renderLearn(); renderDetect(); renderPlayKb();
  if (PCO.open >= 0 && !$('#pCLesson').classList.contains('hidden')) { $('#pCDemos').innerHTML = LESSONS[PCO.open].demos.map(demoHTML).join(''); renderLessonTask(); }
  else if (P.mode === 'cours') renderLessonList();
  if (PT.on) renderTrain(); else if (P.mode === 'train') renderTrainSetup();
}
let pianoBound = false;
function enterPiano() {
  if (!pianoBound) bindPiano();
  renderPianoAll(); setPianoMode(P.mode);
}
function bindPiano() {
  pianoBound = true;
  $('#pMidiSound').checked = P.midiSound;
  $('#pMidiSound').addEventListener('change', e => { P.midiSound = e.target.checked; lsSet('st_piano_midisnd', P.midiSound ? '1' : '0'); if (P.midiSound) pianoReady(); });
  $('#pMidiBtn').addEventListener('click', () => connectMidi(false));
  if (!navigator.requestMIDIAccess) setMidiUI('blocked');
  else if (navigator.permissions) navigator.permissions.query({ name: 'midi' }).then(s => { if (s.state === 'granted') connectMidi(true); }).catch(() => {});
  $('#view-piano').addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.pnot) { P.not = t.dataset.pnot; lsSet('st_piano_not', P.not); renderPianoAll(); }
    else if (t.dataset.pmode) setPianoMode(t.dataset.pmode);
    else if (t.dataset.proot && !t.disabled) { P.rootL = +t.dataset.proot; renderLearn(); }
    else if (t.dataset.pacc) {
      P.rootA = +t.dataset.pacc;
      if (P.rootA === 1 && (P.rootL === 2 || P.rootL === 6)) P.rootL = (P.rootL + 1) % 7;
      if (P.rootA === -1 && (P.rootL === 0 || P.rootL === 3)) P.rootL = (P.rootL + 6) % 7;
      renderLearn();
    }
    else if (t.dataset.clesson) openLesson(+t.dataset.clesson);
    else if (t.dataset.cdemo) { const d = LESSONS[PCO.open].demos[+t.dataset.cdemo]; playChord(voicing(d.pc, d.type, d.inv), false); }
    else if (t.dataset.ttype) { const id = t.dataset.ttype; if (PT.types.has(id)) { if (PT.types.size > 1) PT.types.delete(id); } else PT.types.add(id); lsSet('st_piano_ttypes', [...PT.types].join(',')); renderTrainSetup(); }
    else if (t.dataset.troots) { PT.roots = t.dataset.troots; lsSet('st_piano_troots', PT.roots); renderTrainSetup(); }
    else if (t.dataset.tprog) startTrain(+t.dataset.tprog);
    else if (t.dataset.ptype) { P.type = t.dataset.ptype; renderLearn(); }
    else if (t.dataset.pinv && !t.disabled) { P.inv = +t.dataset.pinv; renderLearn(); }
    else if (t.dataset.plevel) { PG.level = t.dataset.plevel; lsSet('st_piano_level', PG.level); renderLevels(); }
  });
  $('#pPlay').addEventListener('click', () => playChord(voicing(P.root, P.type, P.inv), false));
  $('#pArp').addEventListener('click', () => playChord(voicing(P.root, P.type, P.inv), true));
  $('#pStart').addEventListener('click', startGame);
  $('#pCBack').addEventListener('click', () => { PCO.open = -1; releaseAll('ecran'); renderLessonList(); });
  $('#pCNext').addEventListener('click', () => openLesson(PCO.open + 1));
  $('#pTStart').addEventListener('click', () => startTrain());
  $('#pTSkip').addEventListener('click', () => nextTrain());
  $('#pTStop').addEventListener('click', () => { PT.on = false; releaseAll('ecran'); releaseAll('kbd'); renderTrainSetup(); });
  $('#pTShow').addEventListener('change', e => { PT.show = e.target.checked; lsSet('st_piano_tshow2', PT.show ? '1' : '0'); });
  $('#pTCheck').addEventListener('click', trainVerify);
  $('#pTSol').addEventListener('click', () => { PT.peek = true; renderTrain(); });
  $('#pTYes').addEventListener('click', () => trainSuccess('✓ Noté, bravo !'));
  $('#pTNo').addEventListener('click', () => nextTrain());
  $('#pEAgain').addEventListener('click', startGame);
  $('#pELevels').addEventListener('click', () => { renderLevels(); gameScreen('Setup'); });
  $('#pGQuit').addEventListener('click', () => { PG.on = false; releaseAll('ecran'); releaseAll('kbd'); renderLevels(); gameScreen('Setup'); });
  $('#pGHint').addEventListener('click', () => {
    const T = PG.target; PG.hinted = true;
    $('#pGHintBox').innerHTML = `<div class="rounded-xl bg-black/30 border border-white/10 p-3">${chordDiagram(T.pc, T.type, T.inv)}<div class="text-xs text-white/55 mt-2">${esc(CT[T.type].tip)}</div></div>`;
    $('#pGHintBox').classList.remove('hidden');
  });
  // Clavier d'ordinateur (positions physiques : marche en AZERTY comme en QWERTY)
  document.addEventListener('keydown', e => {
    if (!(document.body.dataset.view === 'cours' && COURS.inst === 'piano') || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && document.activeElement.type !== 'checkbox') return;
    const i = PKB_CODES.indexOf(e.code); if (i < 0) return;
    e.preventDefault(); press(P.oct + i, 'kbd');
  });
  document.addEventListener('keyup', e => {
    const i = PKB_CODES.indexOf(e.code); if (i < 0 || !P.held.has(P.oct + i)) return;
    release(P.oct + i, 'kbd');
  });
  window.addEventListener('blur', () => releaseAll('kbd'));
}


/* ---------- Cours (leçons guidées) ---------- */
const LESSONS = [
  { id: 'clavier', title: 'Se repérer sur le clavier',
    text: "<p>Les touches noires vont par groupes de <b>2</b> et de <b>3</b>. Le <b>Do</b> est la touche blanche juste à gauche du groupe de 2 noires : c'est ton point de repère.</p><p>Les blanches suivent ensuite l'ordre <b>Do, Ré, Mi, Fa, Sol, La, Si</b>, puis ça recommence. Ton MPK Mini Play a 25 touches : deux octaves, d'un Do au Do deux octaves plus haut.</p>",
    demos: [{ k: 'whites', cap: 'Les notes blanches, à partir de Do' }],
    tasks: [{ k: 'note', pc: 0 }, { k: 'note', pc: 5 }, { k: 'note', pc: 9 }, { k: 'note', pc: 4 }, { k: 'note', pc: 7 }] },
  { id: 'demitons', title: 'Tons et demi-tons',
    text: "<p>Un <b>demi-ton</b> est l'écart entre deux touches voisines, noires comprises. Do → Do♯ : 1 demi-ton. Do → Ré : 2 demi-tons (un ton).</p><p>Entre <b>Mi et Fa</b>, et entre <b>Si et Do</b>, il n'y a pas de noire : ce sont déjà des demi-tons. Tous les accords se construisent en comptant les demi-tons depuis la note de départ.</p>",
    demos: [{ k: 'steps', cap: 'On compte les touches depuis Do' }],
    tasks: [{ k: 'iv', pc: 0, s: 4 }, { k: 'iv', pc: 0, s: 7 }, { k: 'iv', pc: 9, s: 3 }, { k: 'iv', pc: 2, s: 5 }] },
  { id: 'majeur', title: "L'accord majeur",
    text: "<p>Un accord, c'est au moins <b>3 notes jouées ensemble</b>. La recette du majeur : la note de départ (la <b>fondamentale</b>), puis <b>+4 demi-tons</b> (la tierce), puis <b>+3 demi-tons</b> (la quinte).</p><p>Do majeur = Do, Mi, Sol : une touche blanche sur deux. Doigté main droite <b>1-3-5</b> : pouce, majeur, auriculaire. Garde les doigts arrondis et appuie les trois touches en même temps.</p>",
    demos: [{ k: 'chord', pc: 0, type: 'maj', inv: 0 }, { k: 'chord', pc: 5, type: 'maj', inv: 0 }, { k: 'chord', pc: 7, type: 'maj', inv: 0 }],
    tasks: [{ k: 'chord', pc: 0, type: 'maj' }, { k: 'chord', pc: 5, type: 'maj' }, { k: 'chord', pc: 7, type: 'maj' }] },
  { id: 'mineur', title: "L'accord mineur",
    text: "<p>Prends un accord majeur et <b>descends la note du milieu d'un demi-ton</b> : tu obtiens le mineur. Recette : <b>+3</b> puis <b>+4</b> demi-tons.</p><p>Do mineur = Do, Mi♭, Sol. Sur les touches blanches, trois mineurs tombent tout seuls : <b>Ré m, Mi m et La m</b>. Écoute la différence : le majeur sonne joyeux, le mineur plus sombre.</p>",
    demos: [{ k: 'chord', pc: 0, type: 'maj', inv: 0 }, { k: 'chord', pc: 0, type: 'min', inv: 0 }, { k: 'chord', pc: 9, type: 'min', inv: 0 }],
    tasks: [{ k: 'chord', pc: 0, type: 'min' }, { k: 'chord', pc: 9, type: 'min' }, { k: 'chord', pc: 2, type: 'min' }, { k: 'chord', pc: 4, type: 'min' }] },
  { id: 'noires', title: 'Dièses, bémols et touches noires',
    text: "<p>La recette marche depuis n'importe quelle note, même quand elle tombe sur une touche noire. <b>Ré majeur</b> = Ré, Fa♯, La. <b>La majeur</b> = La, Do♯, Mi.</p><p>Un <b>♯ (dièse)</b> monte d'un demi-ton, un <b>♭ (bémol)</b> descend d'un demi-ton. Ne devine pas : compte +4 puis +3, et la bonne touche apparaît.</p>",
    demos: [{ k: 'chord', pc: 2, type: 'maj', inv: 0 }, { k: 'chord', pc: 9, type: 'maj', inv: 0 }],
    tasks: [{ k: 'chord', pc: 2, type: 'maj' }, { k: 'chord', pc: 9, type: 'maj' }, { k: 'chord', pc: 4, type: 'maj' }, { k: 'chord', pc: 10, type: 'maj' }] },
  { id: 'renversements', title: 'Les renversements',
    text: "<p>Un accord garde son nom même si on change l'ordre des notes. <b>Fondamental</b> : Do Mi Sol. <b>1er renversement</b> : Mi Sol Do (la tierce en bas). <b>2e renversement</b> : Sol Do Mi (la quinte en bas).</p><p>Ça sert à passer d'un accord à l'autre en bougeant à peine la main. Doigté : <b>1-2-5</b> au 1er renversement, <b>1-3-5</b> au 2e. Ici, la note la plus grave compte.</p>",
    demos: [{ k: 'chord', pc: 0, type: 'maj', inv: 0 }, { k: 'chord', pc: 0, type: 'maj', inv: 1 }, { k: 'chord', pc: 0, type: 'maj', inv: 2 }],
    tasks: [{ k: 'chord', pc: 0, type: 'maj', inv: 1 }, { k: 'chord', pc: 0, type: 'maj', inv: 2 }, { k: 'chord', pc: 5, type: 'maj', inv: 2 }, { k: 'chord', pc: 7, type: 'maj', inv: 1 }] },
  { id: 'septiemes', title: 'Les accords de septième',
    text: "<p>On ajoute une 4e note : la <b>septième</b>.</p><p><b>7</b> = majeur + la note 10 demi-tons au-dessus de la fondamentale : le son du blues. <b>maj7</b> = majeur + 11 demi-tons : doux, jazzy. <b>m7</b> = mineur + 10 demi-tons : soul. Doigté <b>1-2-3-5</b>.</p>",
    demos: [{ k: 'chord', pc: 7, type: '7', inv: 0 }, { k: 'chord', pc: 0, type: 'maj7', inv: 0 }, { k: 'chord', pc: 9, type: 'm7', inv: 0 }],
    tasks: [{ k: 'chord', pc: 7, type: '7' }, { k: 'chord', pc: 0, type: 'maj7' }, { k: 'chord', pc: 9, type: 'm7' }, { k: 'chord', pc: 2, type: 'm7' }] },
  { id: 'enchainer', title: 'Enchaîner des accords',
    text: "<p>La grille <b>Do – Sol – La m – Fa</b> est dans des centaines de chansons. L'astuce : <b>garde les notes communes</b> et bouge le moins possible.</p><p>Do (Do Mi Sol) → Sol en 1er renversement (Si Ré Sol) → La m en 1er renversement (Do Mi La) → Fa en 2e renversement (Do Fa La). Ta main reste presque au même endroit. Ensuite, entraîne-toi en boucle dans « Entraîner ».</p>",
    demos: [{ k: 'chord', pc: 0, type: 'maj', inv: 0 }, { k: 'chord', pc: 7, type: 'maj', inv: 1 }, { k: 'chord', pc: 9, type: 'min', inv: 1 }, { k: 'chord', pc: 5, type: 'maj', inv: 2 }],
    tasks: [{ k: 'chord', pc: 0, type: 'maj', inv: 0 }, { k: 'chord', pc: 7, type: 'maj', inv: 1 }, { k: 'chord', pc: 9, type: 'min', inv: 1 }, { k: 'chord', pc: 5, type: 'maj', inv: 2 }] }
];
const invLong = i => INV_NAMES[i].replace('renv.', 'renversement');
function taskInfo(t) {
  if (t.k === 'note') return { label: `Joue un ${rootLabel(t.pc)}`, pcs: new Set([t.pc]) };
  if (t.k === 'iv') return { label: `Joue ${rootLabel(t.pc)} et la note ${t.s} demi-tons au-dessus`, pcs: new Set([t.pc, (t.pc + t.s) % 12]) };
  const inv = t.inv;
  return { label: `Joue ${chordName(t.pc, t.type)} (${chordSym(t.pc, t.type)})${inv !== undefined && inv > 0 ? ' en ' + invLong(inv) : inv === 0 ? ', position fondamentale' : ''}`,
    pcs: pcsOf(t.pc, t.type), bass: inv !== undefined ? voicing(t.pc, t.type, inv)[0] % 12 : undefined };
}
function heldMatches(info) {
  const hm = heldMidis(), set = new Set(hm.map(m => m % 12));
  return hm.length > 0 && sameSet(set, info.pcs) && (info.bass === undefined || hm[0] % 12 === info.bass);
}
const PCO = { open: -1, task: 0, done: new Set(JSON.parse(lsGet('st_piano_lessons', '[]') || '[]')) };
function renderLessonList() {
  $('#pCList').classList.remove('hidden'); $('#pCLesson').classList.add('hidden');
  $('#pCList').innerHTML = LESSONS.map((l, i) => {
    const done = PCO.done.has(l.id);
    return `<button data-clesson="${i}" class="card text-left p-4 flex items-center gap-3 hover:border-red-500/40 transition">
      <span class="w-10 h-10 shrink-0 rounded-xl grid place-items-center mono font-bold ${done ? 'bg-emerald-500/15 text-emerald-400' : 'bg-red-600/15 text-red-300'}">${done ? '✓' : i + 1}</span>
      <span class="min-w-0"><span class="block font-bold text-white">${esc(l.title)}</span><span class="block text-xs text-white/45 mt-0.5">${l.tasks.length} exercices${done ? ' · terminé' : ''}</span></span></button>`;
  }).join('');
}
function demoHTML(d, i) {
  let svg, cap = d.cap;
  if (d.k === 'chord') {
    svg = chordDiagram(d.pc, d.type, d.inv, true);
    cap = `${chordSym(d.pc, d.type)} · ${chordName(d.pc, d.type)}${d.inv ? ' · ' + invLong(d.inv) : ''}`;
  } else if (d.k === 'pattern') {
    return `<div class="rounded-xl bg-black/30 border border-white/10 p-3 flex items-center justify-between gap-3"><div><div class="font-bold text-sm">${esc(d.cap)}</div><div class="text-[11px] text-white/45">Do – Sol – La m – Fa</div></div><button data-cpattern="${d.id}" class="h-9 px-3 rounded-lg bg-gradient-to-r from-red-600 to-rose-600 text-xs font-bold shrink-0">▶ Écouter</button></div>`;
  } else if (d.k === 'whites') {
    const marks = new Map(); [60, 62, 64, 65, 67, 69, 71, 72].forEach(m => marks.set(m, { label: midiLabel(m), root: m % 12 === 0 }));
    svg = kbSVG({ from: 60, to: 83, marks, aria: cap });
  } else {
    const marks = new Map(); [[60, rootLabel(0)], [61, '+1'], [62, '+2'], [63, '+3'], [64, '+4'], [65, '+5']].forEach(([m, l], j) => marks.set(m, { label: l, root: j === 0 }));
    svg = kbSVG({ from: 60, to: 76, marks, aria: cap });
  }
  return `<div class="rounded-xl bg-black/30 border border-white/10 p-3">${svg}<div class="flex items-center justify-between gap-2 mt-2"><span class="text-xs text-white/60">${esc(cap)}</span>${d.k === 'chord' ? `<button data-cdemo="${i}" class="h-8 px-3 rounded-lg bg-white/5 border border-white/15 text-xs font-semibold text-white/80 hover:bg-white/10 shrink-0">▶ Écouter</button>` : ''}</div></div>`;
}
function openLesson(i) {
  PCO.open = i; PCO.task = 0; PCO.finished = false;
  const l = LESSONS[i];
  $('#pCList').classList.add('hidden'); $('#pCLesson').classList.remove('hidden');
  $('#pCNum').textContent = `Leçon ${i + 1} / ${LESSONS.length}`;
  $('#pCTitle').textContent = l.title;
  $('#pCText').innerHTML = l.text;
  $('#pCDemos').innerHTML = l.demos.map(demoHTML).join('');
  $('#pCNext').classList.add('hidden');
  renderLessonTask(); placePlayKb(); window.scrollTo(0, $('#view-piano').offsetTop);
}
function renderLessonTask() {
  const l = LESSONS[PCO.open];
  $('#pCDots').innerHTML = l.tasks.map((_, j) => `<span class="w-2.5 h-2.5 rounded-full ${j < PCO.task ? 'bg-emerald-400' : j === PCO.task && !PCO.finished ? 'bg-red-500' : 'bg-white/15'}"></span>`).join('');
  if (PCO.finished) {
    $('#pCTask').textContent = '🎉 Leçon terminée !';
    $('#pCFeed').innerHTML = `<span class="text-white/60">${PCO.open < LESSONS.length - 1 ? 'Passe à la suite quand tu veux.' : 'Bravo, tu as fini le cours. Continue avec « Entraîner » et « Défi ».'}</span>`;
    $('#pCNext').classList.toggle('hidden', PCO.open >= LESSONS.length - 1);
    return;
  }
  $('#pCTask').textContent = taskInfo(l.tasks[PCO.task]).label;
  $('#pCFeed').textContent = '';
}
function lessonCheck() {
  if (PCO.open < 0 || PCO.finished || P.needRelease || $('#pCLesson').classList.contains('hidden')) return;
  const l = LESSONS[PCO.open];
  if (!heldMatches(taskInfo(l.tasks[PCO.task]))) return;
  P.needRelease = true; PCO.task++;
  if (PCO.task >= l.tasks.length) {
    PCO.finished = true; PCO.done.add(l.id); lsSet('st_piano_lessons', JSON.stringify([...PCO.done]));
    renderLessonTask();
  } else {
    renderLessonTask();
    $('#pCFeed').innerHTML = '<span class="text-emerald-400">✓ Bien joué ! Relâche, puis la suite :</span>';
  }
}

/* ---------- Entraînement ---------- */
const PROGS = [
  { name: 'Pop', ch: [[0, 'maj', 0], [7, 'maj', 1], [9, 'min', 1], [5, 'maj', 2]] },
  { name: 'Années 50', ch: [[0, 'maj', 0], [9, 'min', 1], [5, 'maj', 2], [7, 'maj', 1]] },
  { name: 'Mélancolique', ch: [[9, 'min', 0], [5, 'maj', 1], [0, 'maj', 2], [7, 'maj', 0]] },
  { name: 'Jazz II – V – I', ch: [[2, 'm7', 0], [7, '7', 2], [0, 'maj7', 0]] },
  { name: 'Blues', ch: [[0, '7', 0], [5, '7', 0], [0, '7', 0], [7, '7', 0], [5, '7', 0], [0, '7', 0]] }
];
const TRAIN_TYPES = ['maj', 'min', '7', 'maj7', 'm7', 'dim', 'aug', 'sus2', 'sus4', 'm7b5', 'dim7', '6', 'm6'];
const PT = {
  types: new Set((lsGet('st_piano_ttypes', 'maj,min') || 'maj,min').split(',').filter(t => CT[t])),
  roots: lsGet('st_piano_troots', 'white'), show: lsGet('st_piano_tshow2', '0') === '1', on: false
};
if (!PT.types.size) PT.types.add('maj');
const typeShort = id => ({ maj: 'Majeur', min: 'Mineur' })[id] || CT[id].sym;
function renderTrainSetup() {
  $('#pTSetup').classList.remove('hidden'); $('#pTPlay').classList.add('hidden');
  $('#pTTypes').innerHTML = TRAIN_TYPES.map(id => `<button data-ttype="${id}" class="chip-btn sm ${PT.types.has(id) ? 'on' : ''}" title="${esc(CT[id].fr)}">${esc(typeShort(id))}</button>`).join('');
  $$('[data-troots]').forEach(b => b.classList.toggle('on', b.dataset.troots === PT.roots));
  $('#pTProgs').innerHTML = PROGS.map((p, i) => `<button data-tprog="${i}" class="w-full text-left rounded-xl border border-white/10 bg-black/30 hover:border-red-500/40 p-3 transition">
    <div class="font-bold text-sm text-white">${esc(p.name)}</div><div class="mono text-xs text-white/55 mt-0.5">${p.ch.map(c => esc(chordSym(c[0], c[1]))).join(' – ')}</div></button>`).join('');
  $('#pTShow').checked = PT.show;
}
function startTrain(prog) {
  Object.assign(PT, { on: true, prog: prog === undefined ? null : PROGS[prog], idx: 0, count: 0, last: null });
  $('#pTSetup').classList.add('hidden'); $('#pTPlay').classList.remove('hidden');
  pianoReady(); placePlayKb(); nextTrain(true);
}
function nextTrain(first) {
  if (PT.prog) {
    if (!first) PT.idx = (PT.idx + 1) % PT.prog.ch.length;
    const c = PT.prog.ch[PT.idx]; PT.target = { pc: c[0], type: c[1], inv: c[2] };
  } else {
    const roots = PT.roots === 'white' ? WHITE_ROOTS : Array.from({ length: 12 }, (_, i) => i);
    const pool = roots.flatMap(pc => [...PT.types].map(t => [pc, t]));
    let c; do { c = pool[Math.floor(Math.random() * pool.length)]; } while (pool.length > 1 && PT.last && c[0] === PT.last[0] && c[1] === PT.last[1]);
    PT.last = c; PT.target = { pc: c[0], type: c[1], inv: 0 };
  }
  PT.peek = false; PT.locked = false; renderTrain();
}
function renderTrain() {
  const T = PT.target;
  $('#pTSym').textContent = chordSym(T.pc, T.type);
  $('#pTName').textContent = chordName(T.pc, T.type);
  $('#pTCount').textContent = `Réussis : ${PT.count}`;
  $('#pTFeed').textContent = ''; $('#pTCard').style.borderColor = ''; $('#pTCard').style.background = '';
  $('#pTSeq').innerHTML = PT.prog ? PT.prog.ch.map((c, i) => `<span class="mono text-sm font-bold px-2.5 py-1 rounded-lg ${i === PT.idx ? 'bg-red-600 text-white' : 'bg-white/5 text-white/50'}">${esc(chordSym(c[0], c[1]))}</span>`).join('') : '';
  const show = PT.show || PT.peek;
  $('#pTDiag').innerHTML = show
    ? `<div class="rounded-xl bg-black/30 border border-white/10 p-3">${chordDiagram(T.pc, T.type, T.inv)}<div class="text-xs text-white/55 mt-1">${esc(spellChord(T.pc, T.type).map(n => noteLabel(n.L, n.a)).join(' · '))}${PT.prog && T.inv ? ` · conseil : ${invLong(T.inv)}` : ''}</div></div>`
    : '';
  $('#pTSol').classList.toggle('hidden', show);
  $('#pTSol').parentElement.classList.toggle('grid-cols-2', !show);
  $('#pTSelf').classList.toggle('hidden', !PT.peek); $('#pTSelf').classList.toggle('grid', PT.peek);
}
function trainCheck() {
  if (!PT.on || P.needRelease || $('#pTPlay').classList.contains('hidden')) return;
  const T = PT.target;
  if (!heldMatches({ pcs: pcsOf(T.pc, T.type) })) return;
  P.needRelease = true; trainSuccess('✓ Bien !');
}
function trainSuccess(msg) {
  if (PT.locked) return; PT.locked = true;
  PT.count++;
  $('#pTCount').textContent = `Réussis : ${PT.count}`;
  $('#pTFeed').innerHTML = `<span class="text-emerald-400">${msg}</span>`;
  $('#pTCard').style.borderColor = 'rgba(52,211,153,.6)'; $('#pTCard').style.background = 'rgba(16,185,129,.12)';
  setTimeout(() => { PT.locked = false; if (PT.on) nextTrain(); }, 650);
}
function trainFail(html) {
  $('#pTFeed').innerHTML = `<span class="text-rose-300">${html}</span>`;
  $('#pTCard').style.borderColor = 'rgba(244,63,94,.5)';
}
/* Vérification : notes tenues (MIDI / écran) ou écoute au micro (chromagramme) */
async function trainVerify() {
  const T = PT.target, target = pcsOf(T.pc, T.type), hm = heldMidis();
  if (hm.length) {
    if (heldMatches({ pcs: target })) { trainSuccess("✓ C'est le bon accord !"); return; }
    const d = detectChord(hm);
    trainFail(d ? `✗ Tu joues ${esc(chordSym(d.pc, d.type))}. Réessaie !` : `✗ Ce ne sont pas les bonnes notes (${esc([...new Set(hm.map(midiLabel))].join(' · '))}).`);
    return;
  }
  try { const fp = document.permissionsPolicy || document.featurePolicy; if (fp && fp.allowsFeature && !fp.allowsFeature('microphone')) { trainFail("Le micro est bloqué : autorise-le dans le navigateur, ou joue sur ton clavier MIDI ou à l'écran, ou affiche la solution."); return; } } catch (e) {}
  const btn = $('#pTCheck');
  btn.disabled = true; btn.innerHTML = '<span class="w-2.5 h-2.5 rounded-full bg-white animate-pulse"></span>Joue et laisse sonner…';
  try {
    const chroma = await listenChroma(1800);
    if (!chroma) { trainFail("Je n'entends rien : joue plus fort ou rapproche le micro, ou affiche la solution."); return; }
    const max = Math.max(...chroma), strong = chroma.map(v => v / max);
    const inT = [...target].every(pc => strong[pc] >= 0.3);
    const outE = strong.reduce((s, v, pc) => s + (target.has(pc) ? 0 : v), 0), inE = [...target].reduce((s, pc) => s + strong[pc], 0);
    const top = strong.map((v, pc) => [v, pc]).sort((a, b) => b[0] - a[0]).slice(0, target.size).map(x => x[1]);
    if (inT && outE < inE * 0.75) trainSuccess("✓ J'entends le bon accord !");
    else trainFail(`✗ J'entends plutôt ${esc(top.map(pc => rootLabel(pc)).join(' · '))}. Réessaie ou affiche la solution.`);
  } catch (e) {
    trainFail(window.claude ? "Le micro est bloqué : autorise-le dans le navigateur, ou joue sur ton clavier MIDI ou à l'écran, ou affiche la solution." : "Micro indisponible : autorise-le, ou affiche la solution pour valider toi-même.");
  } finally {
    btn.disabled = false; btn.innerHTML = '<i data-lucide="check-circle" class="w-4 h-4"></i>Vérifier'; icons();
  }
}
async function listenChroma(ms) {
  await initAudio();
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('nomedia');
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  try {
    const src = A.ctx.createMediaStreamSource(stream), an = A.ctx.createAnalyser();
    an.fftSize = 16384; an.smoothingTimeConstant = 0; src.connect(an);
    const bins = an.frequencyBinCount, hz = A.ctx.sampleRate / an.fftSize, db = new Float32Array(bins), chroma = new Array(12).fill(0);
    let loud = 0;
    const t0 = performance.now();
    await new Promise(res => {
      const tick = () => {
        an.getFloatFrequencyData(db);
        let fr = 0;
        for (let i = Math.ceil(60 / hz); i < Math.min(bins - 1, 2100 / hz); i++) {
          if (db[i] < -75 || db[i] < db[i - 1] || db[i] < db[i + 1]) continue; // pics uniquement
          const mag = Math.pow(10, db[i] / 20), f = i * hz, pc = ((Math.round(12 * Math.log2(f / 440) + 69) % 12) + 12) % 12;
          chroma[pc] += mag * (f < 1000 ? 1 : 0.6); fr += mag;
        }
        if (fr > 0.002) loud++;
        if (performance.now() - t0 < ms) setTimeout(tick, 40); else res();
      };
      setTimeout(tick, 150);
    });
    src.disconnect();
    return loud >= 3 && Math.max(...chroma) > 0 ? chroma : null;
  } finally { stream.getTracks().forEach(t => t.stop()); }
}

document.getElementById('nowPlaying').addEventListener('click', () => { if (M.running) stopMetro(); if (BT.running) btStop(); updateNowPlaying(); });
