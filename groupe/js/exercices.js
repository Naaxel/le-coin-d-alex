/* =====================================================================
   EXERCICES DE GUITARE proposés aux élèves : niveaux, tablatures, diagrammes et écoute
   EXO.list : [{ id, cat, name, desc, levels[], bpm[]?, key? }] ; les identifiants servent de clés dans le suivi, ne pas les changer
   EXO.body(x, niveau, tonalité) : schéma à afficher ; EXO.notes(…) : notes à faire écouter, ou null
   ===================================================================== */
const EXO = (() => {
  const OPEN = [40, 45, 50, 55, 59, 64], NOTES = ['Do', 'Do♯', 'Ré', 'Mi♭', 'Mi', 'Fa', 'Fa♯', 'Sol', 'La♭', 'La', 'Si♭', 'Si'], X = null; // cordes de Mi grave à Mi aigu
  const PENTA = [0, 3, 5, 7, 10], MAJ = [0, 2, 4, 5, 7, 9, 11], MODES = [['Dorien', 1], ['Mixolydien', 4], ['Lydien', 3], ['Phrygien', 2], ['Éolien', 5], ['Locrien', 6]];
  const mode = k => MAJ.map(x => (x - MAJ[k] + 12) % 12).sort((a, b) => a - b), tempos = a => ({ levels: a.map(b => `${b} BPM`), bpm: a });
  const cats = [['scales', 'Gammes'], ['chords', 'Accords'], ['rhythm', 'Rythme'], ['tech', 'Technique'], ['ear', 'Oreille'], ['custom', 'À moi']];
  const list = [
    { id: 'penta-pos', cat: 'scales', name: 'Pentatonique mineure : les 5 positions', desc: 'Chaque position de bas en haut puis retour, sans regarder le manche. Les notes rouges sont la tonique.', levels: ['Position 1', 'Position 2', 'Position 3', 'Position 4', 'Position 5', 'Les 5 enchaînées'], key: 9 },
    { id: 'penta-tempo', cat: 'scales', name: 'Pentatonique en croches au métronome', desc: 'Position 1, deux notes par clic, aller-retour au médiator.', ...tempos([60, 80, 100, 120]), key: 9 },
    { id: 'major-3nps', cat: 'scales', name: 'Gamme majeure : 3 notes par corde', desc: 'Les 7 doigtés, chacun part d\'un degré différent sur la corde de Mi grave.', levels: [1, 2, 3, 4, 5, 6, 7].map(n => `Doigté ${n}`), key: 7 },
    { id: 'modes', cat: 'scales', name: 'Modes', desc: 'Chaque mode depuis la même tonique, pour entendre sa couleur. À jouer sur un accord tenu de la tonique.', levels: MODES.map(m => m[0]), key: 9 },
    { id: 'arp-caged', cat: 'scales', name: 'Arpèges majeurs (CAGED)', desc: 'Les notes de l\'accord dans chacune des 5 formes, puis sur tout le manche.', levels: ['Forme de Do', 'Forme de La', 'Forme de Sol', 'Forme de Mi', 'Forme de Ré', 'Tout le manche'], key: 0 },
    { id: 'open-chords', cat: 'chords', name: 'Accords ouverts', desc: 'Chaque accord doit sonner propre : gratter corde par corde pour vérifier.', levels: ['Majeurs', 'Mineurs', 'Septièmes', 'Sus et add9'] },
    { id: 'barre', cat: 'chords', name: 'Accords barrés', desc: 'Sans frisure, puis en rythme.', levels: ['Forme de Mi', 'Forme de La', 'Mineurs barrés', 'Enchaînés à 80 BPM'], bpm: [X, X, X, 80] },
    { id: 'changes', cat: 'chords', name: 'Changements d\'accords en 1 minute', desc: 'Passer d\'un accord à l\'autre pendant une minute, et compter les changements réussis.', levels: ['20 par minute', '30 par minute', '40 par minute', '60 par minute'] },
    { id: 'triads', cat: 'chords', name: 'Triades sur les cordes aiguës', desc: 'Les 3 renversements de l\'accord sur chaque groupe de 3 cordes.', levels: ['Sol-Si-Mi', 'Ré-Sol-Si', 'La-Ré-Sol', 'Mineures (Sol-Si-Mi)'], key: 0 },
    { id: 'piano-chords', cat: 'chords', name: 'Piano : accords dans les 12 tons', desc: 'Main droite puis mains ensemble, en suivant le cycle des quintes.', levels: ['12 majeurs', '12 mineurs', 'Renversements', 'Septièmes'] },
    { id: 'strum-8', cat: 'rhythm', name: 'Grattage en croches', desc: 'Main toujours en mouvement : bas sur les temps, haut entre. Sur un accord de Sol, puis en changeant d\'accord.', ...tempos([60, 80, 100, 120]) },
    { id: 'strum-16', cat: 'rhythm', name: 'Doubles croches', desc: 'Quatre coups par clic, réguliers.', ...tempos([60, 75, 90, 105]) },
    { id: 'funk', cat: 'rhythm', name: 'Funk : notes étouffées', desc: 'En doubles croches, la main gauche se relâche entre les accents pour étouffer (x).', ...tempos([70, 85, 100, 110]) },
    { id: 'shuffle', cat: 'rhythm', name: 'Ternaire, shuffle', desc: 'Le boogie blues en La : première croche longue, deuxième courte.', ...tempos([80, 100, 120, 140]) },
    { id: 'alt-pick', cat: 'tech', name: 'Aller-retour chromatique 1-2-3-4', desc: 'Un doigt par case, aller-retour strict, deux notes par clic.', ...tempos([60, 80, 100, 120, 140]) },
    { id: 'legato', cat: 'tech', name: 'Legato (hammer-on, pull-off)', desc: 'Gratter seulement la première note de chaque groupe : h = hammer-on, p = pull-off.', ...tempos([60, 80, 100]) },
    { id: 'bends', cat: 'tech', name: 'Bends justes et vibrato', desc: 'Jouer d\'abord la note cible, puis monter le bend jusqu\'à elle.', levels: ['Demi-ton', 'Un ton', 'Un ton et demi', 'Vibrato régulier'] },
    { id: 'palm', cat: 'tech', name: 'Palm mute', desc: 'Le tranchant de la main droite posé sur les cordes près du chevalet : son court et serré.', ...tempos([80, 100, 120, 140]) },
    { id: 'wah', cat: 'tech', name: 'Wah-wah', desc: 'La pédale suit le rythme : talon sur les temps, pointe entre.', levels: ['En croches', 'Funk en doubles croches', 'Phrasé en solo'] },
    { id: 'intervals', cat: 'ear', name: 'Reconnaître les intervalles', desc: 'Joue deux notes à la suite, ton élève nomme l\'intervalle. Niveau validé à 8 bonnes réponses sur 10.', levels: ['Octave et quinte', 'Tierces', 'Quartes et sixtes', 'Tous'] },
    { id: 'chord-qual', cat: 'ear', name: 'Majeur, mineur ou septième ?', desc: 'Joue un accord, ton élève donne sa couleur. Niveau validé à 8 bonnes réponses sur 10.', levels: ['Majeur ou mineur', 'Avec les septièmes', 'Avec sus et diminués'] },
    { id: 'transcribe', cat: 'ear', name: 'Repiquer à l\'oreille', desc: 'Retrouver un riff ou une mélodie sans tablature, en s\'aidant de la vidéo ralentie.', levels: ['1 riff', '3 riffs', 'Un solo court'] }
  ];

  /* ---------- Positions sur le manche : { s: corde, f: case, m: note MIDI, root: tonique } ---------- */
  const at = (s, f, root) => ({ s, f, m: OPEN[s] + f, root: (OPEN[s] + f) % 12 === root });
  function perString(iv, root, k, n) { // n notes par corde à partir du degré k, ramenées sur le manche
    const pcs = iv.map(x => (root + x) % 12), out = []; let m = OPEN[0] + ((pcs[k] - OPEN[0]) % 12 + 12) % 12, d = k;
    for (let s = 0; s < 6; s++) for (let j = 0; j < n; j++) { out.push([s, m - OPEN[s]]); d = (d + 1) % iv.length; do m++; while (m % 12 !== pcs[d]); }
    const f = out.map(x => x[1]), sh = Math.min(...f) < 0 ? 12 : Math.max(...f) > 20 ? -12 : 0; return out.map(([s, c]) => at(s, c + sh, root));
  }
  function position(iv, root, k, n) { // les positions se suivent en montant sur le manche
    const r = perString(iv, root, k, n), lo = perString(iv, root, 0, n)[0].f; return r[0].f < lo && Math.max(...r.map(x => x.f)) + 12 <= 20 ? r.map(x => at(x.s, x.f + 12, root)) : r;
  }
  function zone(iv, root, a, b) { const pcs = iv.map(x => (root + x) % 12), out = []; OPEN.forEach((o, s) => { for (let f = Math.max(0, a); f <= b; f++) if (pcs.includes((o + f) % 12)) out.push(at(s, f, root)); }); return out.sort((x, y) => x.m - y.m || x.s - y.s); }
  function caged(r, i) { const [E, A, D] = [4, 9, 2].map(o => (r - o + 12) % 12), [a, b] = [[A - 3, A + 1], [A - 1, A + 3], [E - 3, E + 1], [E - 1, E + 3], [D - 1, D + 3]][i]; return a < 0 ? [a + 12, b + 12] : [a, b]; }
  const upDown = l => [...l, ...l.slice(0, -1).reverse()];

  /* ---------- Dessins ---------- */
  const tip = t => `<p class="ex-tip">${t}</p>`, mono = 'font-family="JetBrains Mono,monospace"';
  function tab(ev, per = 12) { // ev : [{ s, t }], plusieurs cordes à la fois dans un tableau
    const rows = []; for (let i = 0; i < ev.length; i += per) rows.push(ev.slice(i, i + per));
    return `<pre class="ex-tab" tabindex="0">${esc(rows.map(row => { const L = ['e|', 'B|', 'G|', 'D|', 'A|', 'E|'];
      row.forEach(e => { const g = [].concat(e), w = Math.max(...g.map(n => String(n.t).length)) + 2; L.forEach((_, k) => { const n = g.find(y => 5 - y.s === k); L[k] += (n ? '-' + n.t : '').padEnd(w, '-'); }); });
      return L.map(l => l + '-|').join('\n'); }).join('\n\n'))}</pre>`;
  }
  const line = ns => ns.map(n => ({ s: n.s, t: n.f }));
  function neck(ns, a = Math.max(0, Math.min(...ns.map(n => n.f)) - 1), b = Math.max(...ns.map(n => n.f))) {
    a = Math.max(0, a); b = Math.max(b, a + 4); const n = b - a + 1, open = !a, x0 = open ? 46 : 30, W = x0 + 10 + n * 44, w = (W - x0 - 6) / n, y = s => 16 + (5 - s) * 26, x = f => x0 + (f - a + .5) * w; let g = `<rect x="${x0}" y="10" width="${W - x0 - 6}" height="142" rx="4" fill="#1a130e"/>`;
    for (let i = 0; i <= n; i++) g += `<path d="M${x0 + i * w} 10V152" stroke="${!i && open ? '#e8e2d6' : '#6b6359'}" stroke-width="${!i && open ? 4 : 1.2}"/>`;
    for (let s = 0; s < 6; s++) g += `<path d="M${x0} ${y(s)}H${W - 6}" stroke="#bdb5a8" stroke-width="${1 + (5 - s) * .3}"/><text x="6" y="${y(s) + 4}" font-size="11" fill="#aaa5b1" ${mono}>${'EADGBe'[s]}</text>`;
    for (let f = Math.max(1, a); f <= b; f++) g += `<text x="${x(f)}" y="166" text-anchor="middle" font-size="10" fill="#aaa5b1" ${mono}>${f}</text>`;
    ns.filter(p => p.f >= a && p.f <= b).forEach(p => { const c = p.f ? x(p.f) : x0 - 10; g += `<circle cx="${c}" cy="${y(p.s)}" r="10.5" fill="${p.root ? '#dc2626' : '#e5e7eb'}"/><text x="${c}" y="${y(p.s) + 3.5}" text-anchor="middle" font-size="9" font-weight="700" fill="${p.root ? '#fff' : '#111'}">${NOTES[p.m % 12]}</text>`; });
    return `<div class="ex-neck" tabindex="0"><svg viewBox="0 0 ${W} 170" style="width:${Math.min(W, 560)}px;min-width:${Math.min(W * .72, 560)}px" role="img" aria-label="Positions sur le manche">${g}</svg></div>`;
  }
  const CH = { C: [X, 3, 2, 0, 1, 0], A: [X, 0, 2, 2, 2, 0], G: [3, 2, 0, 0, 0, 3], E: [0, 2, 2, 1, 0, 0], D: [X, X, 0, 2, 3, 2], Am: [X, 0, 2, 2, 1, 0], Em: [0, 2, 2, 0, 0, 0], Dm: [X, X, 0, 2, 3, 1],
    A7: [X, 0, 2, 0, 2, 0], B7: [X, 2, 1, 2, 0, 2], C7: [X, 3, 2, 3, 1, 0], D7: [X, X, 0, 2, 1, 2], E7: [0, 2, 0, 1, 0, 0], G7: [3, 2, 0, 0, 0, 1], Asus2: [X, 0, 2, 2, 0, 0], Asus4: [X, 0, 2, 2, 3, 0], Dsus2: [X, X, 0, 2, 3, 0], Dsus4: [X, X, 0, 2, 3, 3], Cadd9: [X, 3, 2, 0, 3, 0],
    F: [1, 3, 3, 2, 1, 1], Bb: [X, 1, 3, 3, 3, 1], Fm: [1, 3, 3, 1, 1, 1], Bbm: [X, 1, 3, 3, 2, 1], Gm: [3, 5, 5, 3, 3, 3], Cm: [X, 3, 5, 5, 4, 3], B: [X, 2, 4, 4, 4, 2], Bm: [X, 2, 4, 4, 3, 2] };
  function box(name, fr) {
    const on = fr.map((f, i) => ({ f, i })).filter(p => p.f), max = Math.max(0, ...on.map(p => p.f)), min = Math.min(...on.map(p => p.f)), start = max <= 5 ? 1 : min, x = i => 30 + i * 16, y = f => 26 + (f - start + .5) * 22, low = on.filter(p => p.f === min), [a, b] = [low[0], low[low.length - 1]].map(p => p.i), fg = {};
    const barre = low.length > 1 && !fr.includes(0) && (b === 5 || b - a > 2) && fr.slice(a, b + 1).every(f => f !== X && f >= min); let k = barre ? 2 : 1; if (barre) low.forEach(p => { fg[p.i] = 1; }); on.filter(p => !fg[p.i]).sort((p, q) => p.f - q.f || p.i - q.i).forEach(p => { fg[p.i] = Math.min(4, k++); });
    let g = start === 1 ? '<rect x="29" y="22" width="82" height="5" rx="1.5" fill="#e8e4da"/>' : `<text x="21" y="41" fill="#fda4af" font-size="10" text-anchor="end" font-weight="700" ${mono}>${start}</text>`;
    for (let f = 0; f <= 5; f++) g += `<path d="M30 ${26 + f * 22}H110" stroke="#4b4b56" stroke-width="1.2"/>`; for (let i = 0; i < 6; i++) g += `<path d="M${x(i)} 26V136" stroke="#a8a49a" stroke-width="${1.6 - i * .15}"/>`;
    fr.forEach((f, i) => { if (f === X) g += `<text x="${x(i)}" y="18" fill="#aaa5b1" font-size="11" text-anchor="middle" font-weight="700">×</text>`; else if (!f) g += `<circle cx="${x(i)}" cy="14" r="4" fill="none" stroke="#e5e7eb" stroke-width="1.4"/>`; });
    if (barre) g += `<rect x="${x(a) - 8}" y="${y(min) - 8}" width="${x(b) - x(a) + 16}" height="16" rx="8" fill="#dc2626"/>`;
    on.forEach(p => { const flat = barre && p.f === min; if (!flat) g += `<circle cx="${x(p.i)}" cy="${y(p.f)}" r="7.5" fill="#dc2626"/>`; if (!flat || p.i === a) g += `<text x="${x(p.i)}" y="${y(p.f) + 3.6}" fill="#fff" font-size="10" text-anchor="middle" font-weight="700">${fg[p.i]}</text>`; });
    return `<figure><figcaption>${name}</figcaption><svg viewBox="0 0 126 142" role="img" aria-label="Diagramme de l'accord ${name}">${g}</svg></figure>`;
  }
  const chords = l => `<div class="ex-chords">${l.map(c => (Array.isArray(c) ? box(...c) : box(c, CH[c]))).join('')}</div>`;
  function triads(root, minor, s0) { // les 3 renversements sur 3 cordes voisines
    const pcs = [0, minor ? 3 : 4, 7].map(x => (root + x) % 12);
    return chords(['Fondamentale', '1er renversement', '2e renversement'].map((name, inv) => {
      const want = k => pcs[(k + inv) % 3];
      for (let f = 0; f <= 12; f++) { if ((OPEN[s0] + f) % 12 !== want(0)) continue; const fr = [f]; for (let k = 1; k < 3; k++) for (let g = Math.max(0, fr[k - 1] - 3); g <= fr[k - 1] + 4; g++) if ((OPEN[s0 + k] + g) % 12 === want(k)) { fr.push(g); break; } if (fr.length === 3) return [name, OPEN.map((_, s) => (s < s0 || s > s0 + 2 ? X : fr[s - s0]))]; }
    }).filter(Boolean));
  }
  const strum = (c, per) => `<div class="ex-strum" style="grid-template-columns:repeat(8,minmax(0,1fr))">${c.split(' ').map((x, i) => `<span class="${i % per ? '' : 'beat'} ${/^!/.test(x) ? 'hit' : /^x/.test(x) ? 'mute' : ''}"><b>${x.replace('!', '')}</b><small>${per === 2 ? (i % 2 ? 'et' : i / 2 + 1) : [i / 4 + 1, 'e', 'et', 'a'][i % 4]}</small></span>`).join('')}</div>`;
  const EIGHT = '↓ ↑ ↓ ↑ ↓ ↑ ↓ ↑', FUNK = '↓ x↑ x↓ ↑ !↓ x↑ x↓ ↑ ↓ x↑ x↓ ↑ !↓ x↑ x↓ ↑', on = (s, ...t) => t.map(x => ({ s, t: x }));

  function notes(x, i, key) {
    if (x.id === 'penta-pos' && i < 5) return upDown(position(PENTA, key, i, 2));
    if (x.id === 'penta-tempo') return upDown(perString(PENTA, key, 0, 2));
    if (x.id === 'major-3nps') return upDown(position(MAJ, key, i, 3));
    if (x.id === 'modes') return upDown(perString(mode(MODES[i][1]), key, 0, 3));
    if (x.id === 'arp-caged' && i < 5) return upDown(zone([0, 4, 7], key, ...caged(key, i)));
    return null;
  }
  function body(x, i, key) {
    const ns = notes(x, i, key), half = ns && ns.slice(0, (ns.length + 1) / 2);
    switch (x.id) {
      case 'penta-pos': return ns ? neck(half) + tab(line(ns)) : neck(zone(PENTA, key, 0, 15), 0, 15) + tip('Monter la position 1, glisser dans la position 2 sur la dernière note, et ainsi de suite jusqu\'à la 5, puis redescendre.');
      case 'penta-tempo': return i ? '' : tab(line(ns)) + tip('Passer au tempo suivant quand c\'est propre trois fois de suite.');
      case 'major-3nps': case 'modes': return neck(half) + tab(line(ns), 9);
      case 'arp-caged': return ns ? neck(half, caged(key, i)[0] - 1, caged(key, i)[1]) + tab(line(ns)) : neck(zone([0, 4, 7], key, 0, 15), 0, 15) + tip('Relier les 5 formes en montant sur le manche, sans s\'arrêter.');
      case 'open-chords': return chords([['C', 'A', 'G', 'E', 'D'], ['Am', 'Em', 'Dm'], ['A7', 'B7', 'C7', 'D7', 'E7', 'G7'], ['Asus2', 'Asus4', 'Dsus2', 'Dsus4', 'Cadd9']][i]);
      case 'barre': return [chords(['F']) + tip('Forme de Mi barrée en case 1 = Fa. En case 3 = Sol, en case 5 = La.'), chords(['Bb', 'B']) + tip('Forme de La barrée : case 1 = Si♭, case 2 = Si, case 3 = Do.'), chords(['Fm', 'Bbm', 'Bm', 'Gm']), chords(['F', 'Bb', 'Gm', 'Cm']) + tip('Un accord par mesure, 4 coups par mesure.')][i];
      case 'changes': return chords([['C', 'G'], ['Am', 'E'], ['D', 'A', 'G'], ['G', 'Em', 'C', 'D']][i]);
      case 'triads': return [triads(key, false, 3), triads(key, false, 2), triads(key, false, 1), triads((key + 9) % 12, true, 3)][i] + tip(`Les trois formes à la suite en montant sur le manche : c'est le même accord${i === 3 ? `, ici ${NOTES[(key + 9) % 12]} mineur` : ''}.`);
      case 'strum-8': return i ? '' : strum(EIGHT, 2) + chords(['G']);
      case 'strum-16': return i ? '' : strum(`${EIGHT} ${EIGHT}`, 4);
      case 'funk': return i ? '' : strum(FUNK, 4) + chords(['E7']) + tip('Rouge = accent sur les temps 2 et 4, x = coup étouffé.');
      case 'shuffle': return i ? '' : tab([2, 2, 4, 4, 2, 2, 4, 4].map(f => [{ s: 1, t: 0 }, { s: 2, t: f }]), 8) + tip('Corde de La à vide, avec case 2 puis 4 sur la corde de Ré, en ternaire : « daa-da daa-da ».');
      case 'alt-pick': return i ? '' : tab([...[0, 1, 2, 3, 4, 5].flatMap(s => on(s, 1, 2, 3, 4)), ...[5, 4, 3, 2, 1, 0].flatMap(s => on(s, 4, 3, 2, 1))], 12);
      case 'legato': return i ? '' : tab([...on(5, '5h', '7h', '8p', '7p', 5), ...on(4, '5h', '6h', '8p', '6p', 5), ...on(3, '4h', '5h', '7p', '5p', 4)], 5);
      case 'bends': return [tab(on(3, 8, '7b8')), tab([...on(3, 9, '7b9'), ...on(4, 10, '8b10')]), tab(on(3, 10, '7b10')), tab([...on(4, '8~~~~'), ...on(3, '7~~~~'), ...on(5, '5~~~~')])][i] + tip(i < 3 ? 'La première note est la cible : la jouer, puis l\'atteindre en poussant la corde avec 3 doigts.' : 'Même amplitude et même vitesse, comme une respiration.');
      case 'palm': return i ? '' : tab(on(0, 0, 0, 0, 0, 0, 0, 3, 5)) + tip('Les cordes à vide étouffées, les deux dernières notes ouvertes.');
      case 'wah': return [strum(EIGHT, 2) + tip('Talon sur « 1 2 3 4 », pointe sur les « et ». Sur un accord de Mi7.'), strum(FUNK, 4) + tip('Un aller-retour de pédale par temps.'), tip('Pentatonique de La en position 1 : ouvrir la pédale pendant les notes longues et les bends.')][i];
      default: return '';
    }
  }

  /* ---------- Écoute : corde pincée calculée (Karplus-Strong), sans fichier son ---------- */
  let playing = [];
  function stop() { playing.forEach(s => { try { s.stop(); } catch (e) {} }); playing = []; }
  function play(x, i, key) {
    const ns = notes(x, i, key), step = 30 / ((x.bpm && x.bpm[i]) || 90), was = playing.length; stop(); if (was || !ns) return;
    clickStop(); const c = clickCtx(), t0 = c.currentTime + .08;
    ns.forEach((n, k) => {
      const r = c.sampleRate, p = r / (440 * 2 ** ((n.m - 69) / 12)), N = Math.floor(p), z = p - N, b = c.createBuffer(1, Math.round(r * Math.min(1.4, step * 2.2)), r), d = b.getChannelData(0), s = c.createBufferSource(), g = c.createGain(), t = t0 + k * step;
      for (let j = 0; j <= N; j++) d[j] = Math.random() * 2 - 1;
      for (let j = N + 1; j < d.length; j++) d[j] = .996 * ((1 - z) * d[j - N] + z * d[j - N - 1]);
      g.gain.setValueAtTime(.5, t); g.gain.setTargetAtTime(0, t + step * 1.1, .06); s.buffer = b; s.connect(g).connect(c.destination); s.start(t); playing.push(s);
      if (k === ns.length - 1) s.onended = () => { if (playing.includes(s)) playing = []; };
    });
  }
  return { cats, list, NOTES, body, notes, play, stop };
})();
