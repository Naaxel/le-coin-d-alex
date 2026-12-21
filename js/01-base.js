/* =====================================================================
   Le coin d'Alex — logique applicative
   ===================================================================== */
'use strict';

/* ---------- Utilitaires ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const icons = () => { try { window.lucide && lucide.createIcons(); } catch (e) {} };
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
};
let toastTimer;
function toast(msg) {
  $('#toastText').textContent = msg;
  const t = $('#toast');
  t.style.opacity = '1'; t.style.transform = 'translate(-50%,0)';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.style.opacity = '0'; t.style.transform = 'translate(-50%,16px)'; }, 2400);
}
function paragraphs(text) {
  return String(text || '').split(/\n\s*\n|\n/).map(p => p.trim()).filter(Boolean).map(p => `<p>${esc(p)}</p>`).join('');
}
function asList(v) {
  if (Array.isArray(v)) return v.map(x => String(x).trim()).filter(Boolean);
  if (!v) return [];
  return String(v).split(/\n+/).map(x => x.replace(/^[-•*]\s*/, '').trim()).filter(Boolean);
}

/* ---------- Théorie : notes & accords ---------- */
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLATS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const OPEN_MIDI = [40, 45, 50, 55, 59, 64]; // E A D G B e (grave → aigu)

function parsePc(s) {
  const m = /^([A-G])([#b♯♭]?)/.exec(String(s || '').trim());
  if (!m) return null;
  let pc = PC[m[1]];
  if (m[2] === '#' || m[2] === '♯') pc++;
  if (m[2] === 'b' || m[2] === '♭') pc--;
  return { pc: (pc + 12) % 12, len: m[0].length };
}
function useFlats(keyStr) {
  const k = String(keyStr || '');
  const r = parsePc(k);
  if (!r) return false;
  if (/^[A-G](b|♭)/.test(k)) return true;
  if (/^[A-G](#|♯)/.test(k)) return false;
  const minor = /min|m(?!aj)/i.test(k.slice(r.len));
  return minor ? [2, 7, 0, 5].includes(r.pc) : r.pc === 5;
}
const noteName = (pc, flats) => (flats ? FLATS : SHARPS)[((pc % 12) + 12) % 12];

function normQuality(raw) {
  let s = String(raw || '').replace(/[()\s]/g, '').replace(/Δ/g, 'maj').replace(/°/g, 'dim').replace(/ø/g, 'm7b5').replace(/♭/g, 'b').replace(/♯/g, '#');
  const map = {
    '': 'maj', M: 'maj', maj: 'maj', major: 'maj', add11: 'maj',
    m: 'm', min: 'm', '-': 'm', mmaj7: 'm', madd9: 'm', madd2: 'm', madd11: 'm',
    '7': '7', dom7: '7', '13': '7', '7#9': '7', '7b9': '7', '7add13': '7',
    m7: 'm7', min7: 'm7', '-7': 'm7', m11: 'm7', m7add11: 'm7',
    maj7: 'maj7', M7: 'maj7', ma7: 'maj7', maj9: 'maj7', M9: 'maj7', 'maj7#11': 'maj7', maj13: 'maj7',
    sus4: 'sus4', sus: 'sus4', sus2: 'sus2', sus2sus4: 'sus2',
    add9: 'add9', add2: 'add9', '2': 'add9',
    '6': '6', '69': '6', '6/9': '6', m6: 'm6',
    '9': '9', m9: 'm9',
    dim: 'dim', o: 'dim', dim7: 'dim7', o7: 'dim7',
    m7b5: 'm7b5', min7b5: 'm7b5', '-7b5': 'm7b5',
    aug: 'aug', '+': 'aug', '7#5': 'aug', '+7': 'aug',
    '7sus4': '7sus4', '7sus': '7sus4', '9sus4': '7sus4', '11': '7sus4',
    '5': '5'
  };
  if (s in map) return map[s];
  if (/^(maj|M)/.test(s)) return 'maj7';
  if (/^m(?!aj)/.test(s)) return /7|9|11/.test(s) ? 'm7' : 'm';
  if (/sus2/.test(s)) return 'sus2';
  if (/sus/.test(s)) return 'sus4';
  if (/^(7|9|13)/.test(s)) return '7';
  if (/add9|add2/.test(s)) return 'add9';
  return 'maj';
}
function parseChord(sym) {
  sym = String(sym || '').trim();
  const r = parsePc(sym);
  if (!r) return null;
  let rest = sym.slice(r.len), bass = null;
  const sl = rest.lastIndexOf('/');
  if (sl >= 0) {
    const b = parsePc(rest.slice(sl + 1));
    if (b) { bass = b.pc; rest = rest.slice(0, sl); }
  }
  return { root: r.pc, quality: normQuality(rest), bass, symbol: sym };
}

/* Formes mobiles (décalage de case par rapport à la fondamentale, null = étouffée) */
const E_SHAPES = {
  maj: [0, 2, 2, 1, 0, 0], m: [0, 2, 2, 0, 0, 0], '7': [0, 2, 0, 1, 0, 0], m7: [0, 2, 0, 0, 0, 0],
  maj7: [0, null, 1, 1, 0, null], sus4: [0, 2, 2, 2, 0, 0], '6': [0, 2, 2, 1, 2, 0], m6: [0, 2, 2, 0, 2, 0],
  '9': [0, 2, 0, 1, 0, 2], m9: [0, 2, 0, 0, 0, 2], add9: [0, 2, 4, 1, 0, 0], dim: [0, 1, 2, 0, null, null],
  dim7: [0, 1, 2, 0, 2, 0], m7b5: [0, null, 0, 0, -1, null], aug: [0, null, 2, 1, 1, 0], '7sus4': [0, 2, 0, 2, 0, 0],
  '5': [0, 2, 2, null, null, null]
};
const A_SHAPES = {
  maj: [null, 0, 2, 2, 2, 0], m: [null, 0, 2, 2, 1, 0], '7': [null, 0, 2, 0, 2, 0], m7: [null, 0, 2, 0, 1, 0],
  maj7: [null, 0, 2, 1, 2, 0], sus4: [null, 0, 2, 2, 3, 0], sus2: [null, 0, 2, 2, 0, 0], add9: [null, 0, 2, 4, 2, 0],
  '6': [null, 0, 2, 2, 2, 2], m6: [null, 0, 2, 2, 1, 2], '9': [null, 0, -1, 0, 0, 0], m9: [null, 0, -2, 0, 0, null],
  dim: [null, 0, 1, 2, 1, null], dim7: [null, 0, 1, 2, 1, 2], m7b5: [null, 0, 1, 0, 1, null], aug: [null, 0, 3, 2, 2, 1],
  '7sus4': [null, 0, 2, 0, 3, 0], '5': [null, 0, 2, 2, null, null]
};
/* Accords ouverts courants (clé = classe de hauteur-qualité) */
const _N = null;
const OPEN_CHORDS = {
  '0-maj': [_N, 3, 2, 0, 1, 0], '0-7': [_N, 3, 2, 3, 1, 0], '0-maj7': [_N, 3, 2, 0, 0, 0], '0-add9': [_N, 3, 2, 0, 3, 0], '0-sus2': [_N, 3, 0, 0, 1, 3],
  '2-maj': [_N, _N, 0, 2, 3, 2], '2-m': [_N, _N, 0, 2, 3, 1], '2-7': [_N, _N, 0, 2, 1, 2], '2-m7': [_N, _N, 0, 2, 1, 1], '2-maj7': [_N, _N, 0, 2, 2, 2],
  '2-sus4': [_N, _N, 0, 2, 3, 3], '2-sus2': [_N, _N, 0, 2, 3, 0], '2-add9': [_N, 5, 4, 2, 3, 0], '2-6': [_N, _N, 0, 2, 0, 2],
  '4-maj': [0, 2, 2, 1, 0, 0], '4-m': [0, 2, 2, 0, 0, 0], '4-7': [0, 2, 0, 1, 0, 0], '4-m7': [0, 2, 2, 0, 3, 0], '4-sus4': [0, 2, 2, 2, 0, 0],
  '4-maj7': [0, 2, 1, 1, 0, 0], '4-add9': [0, 2, 4, 1, 0, 0], '4-5': [0, 2, 2, _N, _N, _N],
  '5-maj7': [_N, _N, 3, 2, 1, 0],
  '7-maj': [3, 2, 0, 0, 0, 3], '7-7': [3, 2, 0, 0, 0, 1], '7-maj7': [3, 2, 0, 0, 0, 2], '7-6': [3, 2, 0, 0, 0, 0], '7-add9': [3, 0, 0, 2, 0, 3], '7-sus4': [3, 3, 0, 0, 1, 3],
  '9-maj': [_N, 0, 2, 2, 2, 0], '9-m': [_N, 0, 2, 2, 1, 0], '9-7': [_N, 0, 2, 0, 2, 0], '9-m7': [_N, 0, 2, 0, 1, 0], '9-maj7': [_N, 0, 2, 1, 2, 0],
  '9-sus4': [_N, 0, 2, 2, 3, 0], '9-sus2': [_N, 0, 2, 2, 0, 0], '9-7sus4': [_N, 0, 2, 0, 3, 0], '9-5': [_N, 0, 2, 2, _N, _N],
  '11-7': [_N, 2, 1, 2, 0, 2]
};

function getVoicing(ch) {
  if (!ch) return null;
  const cands = [];
  const key = ch.root + '-' + ch.quality;
  if (OPEN_CHORDS[key]) cands.push({ frets: OPEN_CHORDS[key].slice(), score: -1 });
  for (const [shapes, openPc] of [[E_SHAPES, 4], [A_SHAPES, 9]]) {
    const t = shapes[ch.quality] || shapes[ch.quality.startsWith('m') && ch.quality !== 'maj7' ? 'm' : 'maj'];
    if (!t) continue;
    let r = (ch.root - openPc + 12) % 12;
    if (t.some(o => o !== null && r + o < 0)) r += 12;
    const frets = t.map(o => (o === null ? null : r + o));
    const mx = Math.max(...frets.filter(f => f !== null));
    if (mx > 17) continue;
    const span = mx - Math.min(...frets.filter(f => f !== null && f > 0).concat([mx]));
    cands.push({ frets, score: mx + (span > 4 ? 2 : 0) });
  }
  if (!cands.length) return null;
  cands.sort((a, b) => a.score - b.score);
  const v = { frets: cands[0].frets.slice() };

  // Basse (accords slash)
  if (ch.bass !== null && ch.bass !== ch.root) {
    const fr = v.frets.slice();
    const played = fr.slice(2).filter(f => f !== null && f > 0);
    const lo = played.length ? Math.min(...played) : 0, hi = played.length ? Math.max(...played) : 3;
    const ok = f => f === 0 || (f >= hi - 3 && f <= lo + 3);
    const f6 = (ch.bass - 4 + 12) % 12, f5 = (ch.bass - 9 + 12) % 12;
    if (ok(f6)) fr[0] = f6;
    else if (ok(f5)) { fr[0] = null; fr[1] = f5; }
    else if (ok(f6 + 12)) fr[0] = f6 + 12;
    else if (ok(f5 + 12)) { fr[0] = null; fr[1] = f5 + 12; }
    v.frets = fr;
  }
  Object.assign(v, fingering(v.frets));
  return v;
}
function fingering(frets) {
  const fingers = frets.map(() => null);
  const fretted = frets.map((f, i) => ({ f, i })).filter(x => x.f !== null && x.f > 0);
  if (!fretted.length) return { fingers, barre: null };
  const min = Math.min(...fretted.map(x => x.f));
  const atMin = fretted.filter(x => x.f === min);
  let barre = null, next = 1;
  if (atMin.length >= 2) {
    const from = atMin[0].i, to = atMin[atMin.length - 1].i;
    if ((to === 5 || to - from >= 3) && frets.slice(from, to + 1).every(f => f !== null && f >= min)) {
      barre = { fret: min, from, to };
      atMin.forEach(x => (fingers[x.i] = 1));
      next = 2;
    }
  }
  fretted.filter(x => fingers[x.i] === null).sort((a, b) => a.f - b.f || a.i - b.i).forEach(x => { fingers[x.i] = Math.min(4, next++); });
  return { fingers, barre };
}
const voicingMidis = v => v.frets.map((f, i) => (f === null ? null : OPEN_MIDI[i] + f)).filter(n => n !== null);

function chordSVG(v) {
  if (!v) return '<div class="text-xs text-white/50 py-6 text-center">Diagramme indisponible</div>';
  const W = 136, left = 30, top = 26, sw = 16, fh = 22, nF = 5;
  const played = v.frets.filter(f => f !== null && f > 0);
  const max = played.length ? Math.max(...played) : 0, min = played.length ? Math.min(...played) : 1;
  const start = max <= 5 ? 1 : min;
  const xs = i => left + i * sw;
  let s = `<svg viewBox="0 0 ${W} ${top + nF * fh + 12}" class="w-full" role="img" aria-label="Diagramme d'accord">`;
  if (start === 1) s += `<rect x="${left - 1}" y="${top - 4}" width="${sw * 5 + 2}" height="5" rx="1.5" fill="#e8e4da"/>`;
  else s += `<text x="${left - 9}" y="${top + fh * 0.65}" fill="#fda4af" font-size="10" font-family="JetBrains Mono" text-anchor="end" font-weight="700">${start}fr</text>`;
  for (let f = 0; f <= nF; f++) s += `<line x1="${left}" x2="${left + sw * 5}" y1="${top + f * fh}" y2="${top + f * fh}" stroke="#4b4b56" stroke-width="1.2"/>`;
  for (let i = 0; i < 6; i++) s += `<line x1="${xs(i)}" x2="${xs(i)}" y1="${top}" y2="${top + nF * fh}" stroke="#a8a49a" stroke-width="${1.6 - i * 0.15}"/>`;
  v.frets.forEach((f, i) => {
    const x = xs(i), y = top - 12;
    if (f === null) s += `<text x="${x}" y="${y + 4}" fill="#9ca3af" font-size="11" text-anchor="middle" font-family="JetBrains Mono" font-weight="700">×</text>`;
    else if (f === 0) s += `<circle cx="${x}" cy="${y}" r="4" fill="none" stroke="#e5e7eb" stroke-width="1.4"/>`;
  });
  if (v.barre) {
    const y = top + (v.barre.fret - start + 0.5) * fh;
    s += `<rect x="${xs(v.barre.from) - 8}" y="${y - 8}" width="${xs(v.barre.to) - xs(v.barre.from) + 16}" height="16" rx="8" fill="#dc2626"/>`;
  }
  v.frets.forEach((f, i) => {
    if (f === null || f === 0) return;
    const y = top + (f - start + 0.5) * fh;
    const inBarre = v.barre && f === v.barre.fret && i >= v.barre.from && i <= v.barre.to;
    if (!inBarre) s += `<circle cx="${xs(i)}" cy="${y}" r="7.5" fill="#dc2626"/>`;
    if (v.fingers[i] && (!inBarre || i === v.barre.from)) s += `<text x="${xs(i)}" y="${y + 3.6}" fill="#fff" font-size="10" text-anchor="middle" font-family="JetBrains Mono" font-weight="700">${v.fingers[i]}</text>`;
  });
  ['E', 'A', 'D', 'G', 'B', 'E'].forEach((n, i) => { s += `<text x="${xs(i)}" y="${top + nF * fh + 11}" fill="#6b7280" font-size="8" text-anchor="middle" font-family="JetBrains Mono">${n}</text>`; });
  return s + '</svg>';
}

/* ---------- Gammes ---------- */
const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11], natural_minor: [0, 2, 3, 5, 7, 8, 10], minor_pentatonic: [0, 3, 5, 7, 10],
  major_pentatonic: [0, 2, 4, 7, 9], blues: [0, 3, 5, 6, 7, 10], major_blues: [0, 2, 3, 4, 7, 9],
  dorian: [0, 2, 3, 5, 7, 9, 10], mixolydian: [0, 2, 4, 5, 7, 9, 10], lydian: [0, 2, 4, 6, 7, 9, 11],
  phrygian: [0, 1, 3, 5, 7, 8, 10], locrian: [0, 1, 3, 5, 6, 8, 10], harmonic_minor: [0, 2, 3, 5, 7, 8, 11],
  melodic_minor: [0, 2, 3, 5, 7, 9, 11], phrygian_dominant: [0, 1, 4, 5, 7, 8, 10]
};
const SCALE_ALIASES = { minor: 'natural_minor', aeolian: 'natural_minor', ionian: 'major', minor_blues: 'blues', pentatonic_minor: 'minor_pentatonic', pentatonic_major: 'major_pentatonic' };
function resolveScaleType(type, name) {
  let t = String(type || '').toLowerCase().trim().replace(/[\s-]+/g, '_');
  if (SCALE_ALIASES[t]) t = SCALE_ALIASES[t];
  if (SCALES[t]) return t;
  const n = String(name || '').toLowerCase();
  const minor = /minor|mineur|\bm\b/.test(n);
  if (/penta/.test(n)) return minor ? 'minor_pentatonic' : 'major_pentatonic';
  if (/blues/.test(n)) return /major|majeur/.test(n) ? 'major_blues' : 'blues';
  for (const k of ['dorian', 'mixolydian', 'lydian', 'phrygian', 'locrian']) if (n.includes(k.slice(0, 5))) return k;
  if (/harmon/.test(n)) return 'harmonic_minor';
  if (/m[ée]lodi/.test(n)) return 'melodic_minor';
  return minor ? 'natural_minor' : 'major';
}
function degreeLabel(semi, type) {
  if (semi === 6) return type === 'lydian' ? '#4' : 'b5';
  return ['1', 'b2', '2', 'b3', '3', '4', 'b5', '5', 'b6', '6', 'b7', '7'][semi];
}
function boxRange(rootPc, type) {
  let f = (rootPc - 4 + 12) % 12;
  const penta = /pentatonic|blues/.test(type);
  const majorish = type === 'major_pentatonic' || type === 'major_blues';
  let lo = penta ? (majorish ? f - 1 : f) : f - 1;
  let hi = penta ? (majorish ? f + 2 : f + 3) : f + 3;
  if (lo < 0) { lo += 12; hi += 12; }
  return [lo, hi];
}

/* =====================================================================
   AUDIO
   ===================================================================== */
const A = { ctx: null, guitar: null, drums: null, ks: new Map(), noise: null, active: [], status: 'Sons non initialisés' };

function roomImpulse(ctx) {
  const sr = ctx.sampleRate, len = Math.floor(sr * 0.75), buf = ctx.createBuffer(2, len, sr);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 5) * 0.55;
    [0.007, 0.011, 0.017, 0.023, 0.031, 0.041].forEach((t, k) => { const i = Math.floor((t + c * 0.0013) * sr); d[i] += (k % 2 ? -1 : 1) * (0.9 - k * 0.12); });
  }
  return buf;
}
function impulse(ctx, dur, decay) {
  const len = Math.floor(ctx.sampleRate * dur), buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
  }
  return buf;
}
async function initAudio() {
  if (A.ctx) { if (A.ctx.state !== 'running') { try { await A.ctx.resume(); } catch (e) {} } return A.ctx; }
  // iPhone / iPad : jouer même quand le bouton silencieux est activé
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  A.ctx = ctx;
  // Bus maître + limiteur
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -3; limiter.knee.value = 0; limiter.ratio.value = 20; limiter.attack.value = 0.002; limiter.release.value = 0.12;
  A.master = ctx.createGain(); A.master.gain.value = 0.9;
  A.master.connect(limiter).connect(ctx.destination);
  // Réverbération de salle partagée
  A.reverb = ctx.createConvolver(); A.reverb.buffer = impulse(ctx, 1.8, 3.2);
  const revOut = ctx.createGain(); revOut.gain.value = 0.9;
  A.reverb.connect(revOut).connect(A.master);
  // Guitare
  A.guitarBus = ctx.createGain(); A.guitarBus.gain.value = 1;
  A.guitarBus.connect(A.master);
  const gSend = ctx.createGain(); gSend.gain.value = 0.18; A.guitarBus.connect(gSend).connect(A.reverb);
  // Métronome / batterie : volume dédié
  A.metroGain = ctx.createGain(); A.metroGain.gain.value = M.vol;
  // Backing track : batterie et basse sur leurs propres volumes
  A.backBus = ctx.createDynamicsCompressor(); A.backBus.threshold.value = -16; A.backBus.ratio.value = 3; A.backBus.attack.value = 0.006; A.backBus.release.value = 0.2;
  A.backBus.connect(A.master);
  A.btDrums = ctx.createGain(); A.btDrums.gain.value = BT.vols.drums;
  const btLow = ctx.createBiquadFilter(); btLow.type = 'lowshelf'; btLow.frequency.value = 85; btLow.gain.value = 3;
  A.btDrums.connect(btLow).connect(A.backBus);
  A.bassBus = ctx.createGain(); A.bassBus.gain.value = BT.vols.bass; A.bassBus.connect(A.backBus);
  A.metroGain.connect(A.master);
  A.clickBus = ctx.createGain(); A.clickBus.gain.value = 0.8; A.clickBus.connect(A.metroGain);
  // Chaîne batterie : EQ grave 85 Hz / 140 Hz → saturation douce (bande) → compression studio → sec + room
  A.drumIn = ctx.createGain(); A.drumIn.gain.value = 1;
  const low = ctx.createBiquadFilter(); low.type = 'lowshelf'; low.frequency.value = 85; low.gain.value = 3;
  const punch = ctx.createBiquadFilter(); punch.type = 'peaking'; punch.frequency.value = 140; punch.Q.value = 1.1; punch.gain.value = 3;
  const boxy = ctx.createBiquadFilter(); boxy.type = 'peaking'; boxy.frequency.value = 420; boxy.Q.value = 1.4; boxy.gain.value = -3;
  const air = ctx.createBiquadFilter(); air.type = 'highshelf'; air.frequency.value = 9000; air.gain.value = 2;
  const sat = ctx.createWaveShaper(); const curve = new Float32Array(1024);
  for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; curve[i] = Math.tanh(1.1 * x) / Math.tanh(1.1); }
  sat.curve = curve; sat.oversample = '2x';
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -20; comp.knee.value = 8; comp.ratio.value = 3.5; comp.attack.value = 0.008; comp.release.value = 0.18;
  const makeup = ctx.createGain(); makeup.gain.value = 1.35;
  A.drumIn.connect(low).connect(punch).connect(boxy).connect(air).connect(sat).connect(comp).connect(makeup);
  makeup.connect(A.metroGain);
  // Room : réflexions précoces + queue courte, comme des micros d'ambiance
  A.room = ctx.createConvolver(); A.room.buffer = roomImpulse(ctx);
  const roomSend = ctx.createGain(); roomSend.gain.value = 0.1;
  const roomHp = ctx.createBiquadFilter(); roomHp.type = 'highpass'; roomHp.frequency.value = 180;
  makeup.connect(roomSend).connect(roomHp).connect(A.room).connect(A.metroGain);
  // Positions stéréo (vue batteur)
  A.pan = {};
  for (const [k, p] of Object.entries({ kick: 0, snare: -0.05, hat: -0.32, ride: 0.3, crash: 0.38, tomHi: -0.22, tomMid: 0.12, tomLo: 0.4 })) {
    const n = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain();
    if (n.pan) n.pan.value = p; n.connect(A.drumIn); A.pan[k] = n;
  }
  // Bruit blanc réutilisable
  A.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const nd = A.noise.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  loadInstruments();
  return ctx;
}
/* Échantillons embarqués avec l'app (dossier sounds/), CDN en secours si ouvert en local */
const SOUND_SOURCES = {
  guitar: ['sounds/acoustic_guitar_steel-mp3.js', 'https://gleitz.github.io/midi-js-soundfonts/FluidR3_GM/acoustic_guitar_steel-mp3.js'],
  bass: ['sounds/electric_bass_finger-mp3.js', 'https://gleitz.github.io/midi-js-soundfonts/FluidR3_GM/electric_bass_finger-mp3.js'],
  drums: ['sounds/percussion-mp3.js', 'https://paulrosen.github.io/midi-js-soundfonts/FluidR3_GM/percussion-mp3.js']
};
async function loadFirst(urls, dest) {
  if (!window.Soundfont) throw new Error('SoundFont indisponible');
  for (const u of urls) {
    try { return await Soundfont.instrument(A.ctx, u, { destination: dest }); } catch (e) {}
  }
  throw new Error('indisponible');
}
function loadInstruments() {
  A.status = 'Chargement des échantillons…'; updateSoundStatus();
  (window.Soundfont ? loadFirst(SOUND_SOURCES.guitar, A.guitarBus) : Promise.reject())
    .then(i => { A.guitar = i; A.status = 'Échantillons chargés'; updateSoundStatus(); })
    .catch(() => { A.status = 'Guitare : moteur interne (Karplus-Strong)'; updateSoundStatus(); });
  A.bassReady = loadFirst(SOUND_SOURCES.bass, A.bassBus).then(i => (A.bass = i)).catch(() => null);
  // Batterie : vrai kit acoustique (Virtuosity Drums, CC0), puis FluidR3_GM, puis synthèse
  A.drumsReady = loadAcousticKit()
    .then(k => { A.kit = k; A.drums = true; updateSoundStatus(); return k; })
    .catch(() => loadFirst(SOUND_SOURCES.drums, A.drumIn).then(i => { A.sfDrums = i; A.drums = true; updateSoundStatus(); return i; }))
    .catch(() => { A.drumsFailed = true; updateSoundStatus(); return null; });
}
function b64ToBuffer(dataUri) {
  const bin = atob(dataUri.slice(dataUri.indexOf(',') + 1)), u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u.buffer;
}
async function loadAcousticKit() {
  const r = await fetch('sounds/acoustic-kit.json');
  if (!r.ok) throw new Error('kit absent');
  const j = await r.json(), kit = {};
  for (const [name, layers] of Object.entries(j.kit)) {
    kit[name] = await Promise.all(layers.map(async l => ({ v: l.v, rr: await Promise.all(l.rr.map(d => A.ctx.decodeAudioData(b64ToBuffer(d)))) })));
  }
  return kit;
}
/* Lecture d'un échantillon du kit : couche de vélocité la plus proche + round-robin */
const KIT_MIX = { kick: 1.0, snare: 0.85, rim: 0.75, hat: 0.5, open: 0.42, ride: 0.42, crash: 0.5, tomHi: 0.75, tomLo: 0.8 };
function playKit(name, t, vel, rate = 1, dest = A.drumIn) {
  const layers = A.kit[name]; if (!layers) return false;
  const target = Math.max(0.02, Math.pow(Math.min(vel, 1.25), 1.6));
  let best = layers[0];
  for (const l of layers) if (Math.abs(Math.log(l.v / target)) < Math.abs(Math.log(best.v / target))) best = l;
  const buf = best.rr[Math.floor(Math.random() * best.rr.length)];
  const src = A.ctx.createBufferSource(), g = A.ctx.createGain();
  src.buffer = buf; src.playbackRate.value = rate * (0.995 + Math.random() * 0.01);
  g.gain.value = clamp(target / best.v, 0.3, 1.8) * (KIT_MIX[name] ?? 0.8);
  src.connect(g).connect(dest || A.drumIn); src.start(Math.max(t, A.ctx.currentTime));
  // Le charleston fermé étouffe le charleston ouvert, comme sur une vraie batterie
  if (name === 'open') A.openHat = { src, g };
  if (name === 'hat' && A.openHat) {
    const o = A.openHat; A.openHat = null;
    try { o.g.gain.setTargetAtTime(0, Math.max(t, A.ctx.currentTime), 0.015); o.src.stop(Math.max(t, A.ctx.currentTime) + 0.12); } catch (e) {}
  }
  return true;
}
function updateSoundStatus() {
  const el = $('#soundStatus'); if (!el) return;
  el.innerHTML = `Guitare : ${A.guitar ? 'échantillons FluidR3_GM' : A.ctx ? 'moteur interne' : '—'}<br>Batterie : ${A.kit ? 'kit acoustique Virtuosity Drums' : A.sfDrums ? 'kit FluidR3_GM' : A.drumsFailed ? 'synthèse interne (kit indisponible)' : A.ctx ? 'chargement du kit…' : '—'}<br>${esc(A.status)}`;
}

/* --- Guitare de secours : Karplus-Strong --- */
function ksBuffer(midi) {
  if (A.ks.has(midi)) return A.ks.get(midi);
  const ctx = A.ctx, sr = ctx.sampleRate, f = 440 * Math.pow(2, (midi - 69) / 12);
  const N = Math.max(2, Math.round(sr / f)), len = Math.floor(sr * 2.6);
  const buf = ctx.createBuffer(1, len, sr), d = buf.getChannelData(0), ring = new Float32Array(N);
  for (let i = 0; i < N; i++) ring[i] = Math.random() * 2 - 1;
  let idx = 0; const damp = midi > 60 ? 0.994 : 0.997;
  for (let i = 0; i < len; i++) {
    const a = ring[idx], b = ring[(idx + 1) % N];
    d[i] = a * 0.5; ring[idx] = (a + b) * 0.5 * damp; idx = (idx + 1) % N;
  }
  A.ks.set(midi, buf); return buf;
}
function playNote(midi, when, dur = 1.5, vel = 1) {
  const ctx = A.ctx; when = Math.max(when, ctx.currentTime);
  if (A.guitar) {
    try {
      const n = A.guitar.play(midi, when, { gain: 1.6 * vel, duration: dur });
      if (n) A.active.push(n);
      return;
    } catch (e) {}
  }
  const src = ctx.createBufferSource(); src.buffer = ksBuffer(midi);
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3800;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, when);
  g.gain.exponentialRampToValueAtTime(0.9 * vel, when + 0.004);
  g.gain.setValueAtTime(0.9 * vel, when + dur);
  g.gain.exponentialRampToValueAtTime(0.0001, when + dur + 0.12);
  src.connect(lp).connect(g).connect(A.guitarBus);
  src.start(when); src.stop(when + dur + 0.15);
  A.active.push({ stop: () => { try { g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.02); src.stop(ctx.currentTime + 0.1); } catch (e) {} } });
}
function strum(midis, when, dir = 'D', vel = 1, dur = 1.2) {
  let notes = midis.slice();
  if (dir === 'U') notes = notes.slice(-4).reverse();
  const gap = dir === 'U' ? 0.009 : 0.013;
  notes.forEach((m, i) => playNote(m, when + i * gap, dur, (dir === 'U' ? 0.62 : 0.85) * vel * (1 - i * 0.025)));
}
function stopAllGuitar() {
  A.active.forEach(n => { try { n.stop(); } catch (e) {} });
  A.active = [];
  try { A.guitar && A.guitar.stop(); } catch (e) {}
}

/* --- Batterie acoustique (synthèse) --- */
function noiseSrc(t, dur) { const s = A.ctx.createBufferSource(); s.buffer = A.noise; s.start(t, Math.random() * 1.2); s.stop(t + dur + 0.05); return s; }
function env(g, t, peak, decay, attack = 0.0015) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
}
function osc(type, f, t, dur) { const o = A.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.start(t); o.stop(t + dur + 0.05); return o; }
/* Banc métallique (6 carrés inharmoniques) pour charleston et cymbales */
function metal(t, dur, base, vel, out, hpF, bpF) {
  const ctx = A.ctx, g = ctx.createGain(), bp = ctx.createBiquadFilter(), hp = ctx.createBiquadFilter();
  bp.type = 'bandpass'; bp.frequency.value = bpF; bp.Q.value = 0.6;
  hp.type = 'highpass'; hp.frequency.value = hpF;
  [2, 3, 4.16, 5.43, 6.79, 8.21].forEach(r => osc('square', base * r * (0.995 + Math.random() * 0.01), t, dur).connect(bp));
  const n = noiseSrc(t, dur), ng = ctx.createGain(); ng.gain.value = 0.9; n.connect(ng).connect(bp);
  bp.connect(hp).connect(g).connect(out);
  env(g, t, vel, dur);
}
const DRUM = {
  kick(t, v = 1) {
    // Grosse caisse : balayage de hauteur rapide 150 → 50 Hz, attaque nette, déclin court + clic de batte
    const ctx = A.ctx, out = A.pan.kick;
    const sh = ctx.createWaveShaper(), cv = new Float32Array(512);
    for (let i = 0; i < 512; i++) { const x = i / 255.5 - 1; cv[i] = Math.tanh(1.8 * x) / Math.tanh(1.8); }
    sh.curve = cv; sh.connect(out);
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(50, t + 0.055);
    o.frequency.exponentialRampToValueAtTime(44, t + 0.3);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(1.25 * v, t + 0.002);
    g.gain.setValueAtTime(1.25 * v, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.32);
    o.connect(g).connect(sh); o.start(t); o.stop(t + 0.34);
    // Clic de batte (attaque) : bruit filtré très court + petit « tok »
    const n = noiseSrc(t, 0.012), hp = ctx.createBiquadFilter(), ng = ctx.createGain();
    hp.type = 'highpass'; hp.frequency.value = 2500;
    ng.gain.setValueAtTime(0.0001, t); ng.gain.exponentialRampToValueAtTime(0.55 * v, t + 0.0008); ng.gain.exponentialRampToValueAtTime(0.0005, t + 0.01);
    n.connect(hp).connect(ng).connect(out);
    const k = ctx.createOscillator(), kg = ctx.createGain();
    k.type = 'triangle'; k.frequency.setValueAtTime(1400, t); k.frequency.exponentialRampToValueAtTime(350, t + 0.012);
    kg.gain.setValueAtTime(0.0001, t); kg.gain.exponentialRampToValueAtTime(0.4 * v, t + 0.0008); kg.gain.exponentialRampToValueAtTime(0.0005, t + 0.016);
    k.connect(kg).connect(out); k.start(t); k.stop(t + 0.02);
  },
  snare(t, v = 1) {
    const ctx = A.ctx, out = A.pan.snare, ghost = v < 0.4;
    [[182, 0.75, 0.13], [329, 0.35, 0.07]].forEach(([f, a, d]) => {
      const o = osc('triangle', f, t, d + 0.02), g = ctx.createGain();
      o.frequency.exponentialRampToValueAtTime(f * 0.86, t + d); env(g, t, a * v, d); o.connect(g).connect(out);
    });
    const n = noiseSrc(t, 0.35), bp = ctx.createBiquadFilter(), hp = ctx.createBiquadFilter(), g = ctx.createGain();
    bp.type = 'bandpass'; bp.frequency.value = 5200; bp.Q.value = 0.45; hp.type = 'highpass'; hp.frequency.value = 1700;
    env(g, t, 0.95 * v, ghost ? 0.09 : 0.21 + 0.06 * v); n.connect(hp).connect(bp).connect(g).connect(out);
    const n2 = noiseSrc(t, 0.05), lp2 = ctx.createBiquadFilter(), g2 = ctx.createGain();
    lp2.type = 'lowpass'; lp2.frequency.value = 2600; env(g2, t, 0.5 * v, 0.03, 0.0008); n2.connect(lp2).connect(g2).connect(out);
  },
  hat(t, v = 1, open = false) { metal(t, open ? 0.42 : 0.055 + 0.02 * v, 40, (open ? 0.22 : 0.2) * v, A.pan.hat, 7000, 10500); },
  crash(t, v = 1) { metal(t, 2.2, 52, 0.26 * v, A.pan.crash, 4500, 8000); },
  ride(t, v = 1) { metal(t, 1.4, 66, 0.16 * v, A.pan.ride, 5000, 7000); },
  rim(t, v = 1) {
    const ctx = A.ctx, out = A.pan.snare, o = osc('triangle', 820, t, 0.05), g = ctx.createGain();
    env(g, t, 0.6 * v, 0.04, 0.0006); o.connect(g).connect(out);
    const n = noiseSrc(t, 0.03), bp = ctx.createBiquadFilter(), ng = ctx.createGain();
    bp.type = 'bandpass'; bp.frequency.value = 2200; bp.Q.value = 2; env(ng, t, 0.5 * v, 0.025, 0.0006); n.connect(bp).connect(ng).connect(out);
  },
  tom(t, v = 1, which = 'tomMid') {
    const ctx = A.ctx, f = { tomHi: 200, tomMid: 150, tomLo: 102 }[which], out = A.pan[which];
    const o = osc('sine', f * 1.35, t, 0.7), g = ctx.createGain();
    o.frequency.exponentialRampToValueAtTime(f, t + 0.03); o.frequency.exponentialRampToValueAtTime(f * 0.82, t + 0.5);
    env(g, t, 1.0 * v, 0.55); o.connect(g).connect(out);
    const n = noiseSrc(t, 0.06), bp = ctx.createBiquadFilter(), ng = ctx.createGain();
    bp.type = 'bandpass'; bp.frequency.value = f * 6; bp.Q.value = 1; env(ng, t, 0.3 * v, 0.05); n.connect(bp).connect(ng).connect(out);
  }
};
const GM_DRUM = { kick: 36, snare: 38, hat: 42, open: 46, crash: 49, ride: 51, rim: 37, tomHi: 50, tomMid: 47, tomLo: 43 };
function drumHit(name, t, o = {}) {
  const vel = o.vel ?? 1;
  // Le kick enregistré du kit résonne comme un tom : grosse caisse de synthèse percutante à la place
  if (name === 'kick') { DRUM.kick(t, vel); return; }
  if (settings.drumEngine !== 'synth') {
    if (A.kit) {
      const map = { tomMid: ['tomHi', 0.86], hat: [o.open ? 'open' : 'hat', 1] };
      const [k, rate] = map[name] || [name, 1];
      if (playKit(k, t, vel, rate, o.dest)) return;
    }
    if (A.sfDrums) {
      try {
        const midi = name === 'hat' && o.open ? GM_DRUM.open : GM_DRUM[name];
        const mul = { kick: 2.6, snare: 2.1, crash: 1.1, ride: 1.3, rim: 1.6, hat: 0.95, tomHi: 1.9, tomMid: 1.9, tomLo: 2 }[name] || 1;
        A.sfDrums.play(midi, t, { gain: mul * Math.pow(vel, 1.6), duration: name === 'crash' || name === 'ride' ? 2.6 : name === 'rim' ? 0.4 : name === 'hat' && !o.open ? 0.3 : name.startsWith('tom') ? 1.2 : 0.9 });
        return;
      } catch (e) {}
    }
  }
  if (name === 'hat') DRUM.hat(t, vel, !!o.open);
  else if (name.startsWith('tom')) DRUM.tom(t, vel, name);
  else DRUM[name](t, vel);
}
/* Humanisation : micro-décalages et dynamique variable, comme un batteur réel */
const human = (t, ms = 4) => Math.max(A.ctx.currentTime + 0.001, t + (Math.random() - 0.5) * ms / 1000);
const hv = v => v * (0.9 + Math.random() * 0.14);

/* --- Woodblock (mode Clic) --- */
function woodblock(t, accent, gain = 1) {
  const ctx = A.ctx, g = ctx.createGain(), bp = ctx.createBiquadFilter();
  bp.type = 'bandpass'; bp.frequency.value = accent ? 1900 : 1350; bp.Q.value = 4;
  const f = accent ? 1750 : 1250;
  [[1, 'sine', 1], [2.71, 'triangle', 0.35]].forEach(([mul, type, amp]) => {
    const o = ctx.createOscillator(), og = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f * mul, t); o.frequency.exponentialRampToValueAtTime(f * mul * 0.82, t + 0.04);
    og.gain.value = amp; o.connect(og).connect(g); o.start(t); o.stop(t + 0.08);
  });
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, (accent ? 1.4 : 0.95) * gain), t + 0.001);
  g.gain.exponentialRampToValueAtTime(0.0001, t + (accent ? 0.065 : 0.05));
  g.connect(bp).connect(A.clickBus);
}
