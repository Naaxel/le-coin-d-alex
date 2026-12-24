/* Le QG — impression des setlists. (Ne pas nommer ce fichier « impression.js » : les bloqueurs de publicité refusent ce nom.)
   prLayout() place textes et rectangles en millimètres sur des pages A4. Les mêmes pages servent à l'aperçu,
   à l'impression (SVG) et au fichier PDF : ce qu'on voit est ce qui sort de l'imprimante. */
'use strict';

/* ---------- Réglages, gardés sur l'appareil ---------- */
const PR_DEF = {
  scene: { num: true, art: false, dur: false, key: true, bpm: false, tune: true, gtr: true, tags: true, notes: false, up: true, short: true, head: true, land: false, cols: 0, marg: 10 },
  regie: { num: true, art: true, dur: true, key: true, bpm: true, tune: true, gtr: true, tags: true, notes: true, up: false, short: false, head: true, land: false, cols: 0, marg: 10 }
};
const PR = (() => { let s = {}; try { s = JSON.parse(store.get('qg_print', '{}')) || {}; } catch (e) {} return { mode: s.mode === 'regie' ? 'regie' : 'scene', scene: { ...PR_DEF.scene, ...s.scene }, regie: { ...PR_DEF.regie, ...s.regie }, l: s.l || {}, doc: null }; })();
const prSave = () => store.set('qg_print', JSON.stringify({ mode: PR.mode, scene: PR.scene, regie: PR.regie, l: PR.l }));
/* Propre à chaque setlist : découpage en pages, taille du texte par format, date ou lieu */
const prOwn = id => PR.l[id] || (PR.l[id] = {});
const PR_CHK = [['num', 'Numéros'], ['tune', 'Accordages'], ['gtr', 'Guitares'], ['tags', 'Étiquettes'], ['key', 'Tonalité'], ['bpm', 'Tempo'], ['dur', 'Durées'], ['art', 'Artistes'], ['notes', 'Notes de jeu'], ['up', 'Majuscules'], ['short', 'Titres raccourcis'], ['head', 'En-tête']];
const PT = 72 / 25.4; // points par millimètre

/* ---------- Polices : chargées une fois, mesurées à 100 px ---------- */
const PF = { b: { fam: 'QG Barlow', file: 'Barlow-Bold' }, c: { fam: 'QG Barlow Serré', file: 'BarlowCondensed-Bold' }, m: { fam: 'QG Barlow Texte', file: 'Barlow-Medium' } };
const prFam = f => `'${PF[f].fam}', 'Arial Narrow', Arial, sans-serif`;
let prFontsP = null, prCtx = null; const prW = new Map();
function prFonts() {
  return prFontsP || (prFontsP = Promise.all(Object.values(PF).map(async p => {
    const r = await fetch(`fonts/${p.file}.ttf`); if (!r.ok) throw new Error(p.file);
    p.data = new Uint8Array(await r.arrayBuffer()); document.fonts.add(await new FontFace(p.fam, p.data).load());
  })).then(() => prW.clear()).catch(e => { prFontsP = null; prW.clear(); throw e; }));
}
function prWidth(f, t) { // largeur d'un texte de taille 1
  const k = f + t; let w = prW.get(k);
  if (w === undefined) { prCtx = prCtx || document.createElement('canvas').getContext('2d'); prCtx.font = `100px ${prFam(f)}`; prCtx.fontKerning = 'none'; w = prCtx.measureText(t).width / 100; prW.set(k, w); }
  return w;
}

/* ---------- Contenu ---------- */
const PR_ED = /\b(remaster(ed)?|remix|mono|stereo|deluxe|bonus|edit|version|live|feat|ft)\b/i; // mention d'édition : inutile sur scène
const prCut = t => t.replace(/\s*[([]([^()[\]]*)[)\]]/g, (all, x) => (PR_ED.test(x) || t.length > 26 ? '' : all)).replace(/\s+[-–]\s+[^-–]*\bremaster(ed)?\b.*$/i, '').trim() || t;
function prSource(id) { // setlist classique ou automatique
  const l = RP.lists.get(id), a = !l && RP.c.autos.get(id);
  if (!l && !a) return null;
  const sets = (l ? l.sets.map(x => ({ name: x.name, songs: x.items.map(i => playAs(l, i)).filter(Boolean) })) : [{ name: '', songs: autoSongs(a) }]).filter(x => x.songs.length);
  return { id, auto: !!a, name: (l || a).name, sets, n: sets.reduce((n, x) => n + x.songs.length, 0) };
}
function prSets(src, o) {
  const U = s => (o.up ? s.toLocaleUpperCase('fr') : s), cuts = new Map(); let n = 0;
  if (o.short) src.sets.forEach(x => x.songs.forEach(s => { const c = prCut(s.title); cuts.set(c, (cuts.get(c) || new Set()).add(s.title)); }));
  const title = s => { const c = prCut(s.title); return o.short && cuts.get(c).size === 1 ? c : s.title; }; // deux versions d'un même titre : on garde ce qui les distingue
  const see = { tune: o.tune, gtr: o.gtr }, flow = kitFlow(src.sets.map(x => x.songs), see);
  return src.sets.map((x, si) => ({
    name: x.name, dur: x.songs.reduce((t, s) => t + (s.dur || 0), 0),
    rows: x.songs.map((s, i) => ({ kit: U(kitText(kitOf(s, see))), chg: flow[si][i] ? U(flow[si][i].text) : '', n: String(++n), t: U(title(s)), art: o.art ? s.artist || '' : '', dur: o.dur ? fmtDur(s.dur) : '', key: o.key ? keyShort(s.key) : '', bpm: o.bpm && s.bpm ? `${s.bpm} bpm` : '', tags: o.tags ? kitTags(s).map(U) : [], notes: o.notes ? (s.notes || '').trim() : '' }))
  }));
}

/* ---------- Mise en page ---------- */
function prWrap(f, t, max) { // lignes d'un texte de taille 1 dans une largeur donnée
  const out = [];
  t.split(/\n+/).forEach(p => {
    let l = '';
    p.trim().split(/\s+/).forEach(w => {
      while (prWidth(f, w) > max && w.length > 1) { let i = w.length - 1; while (i > 1 && prWidth(f, w.slice(0, i)) > max) i--; if (l) out.push(l); l = ''; out.push(w.slice(0, i)); w = w.slice(i); }
      if (l && prWidth(f, `${l} ${w}`) > max) { out.push(l); l = w; } else l = l ? `${l} ${w}` : w;
    });
    if (l) out.push(l);
  });
  return out;
}
const PR_CHG = .78; // hauteur du bandeau « Accordage », pour des titres de taille 1
const prTagW = t => prWidth('b', t) * .42 + .36;
/* Une façon de composer les lignes : inline = artiste sur la ligne du titre ; band = bandeau avec le nom de chaque set ; wrap = un titre trop long passe à la ligne */
function prFlow(sets, o, W, { keep, inline, band, wrap }) {
  const rows = sets.flatMap(x => x.rows), mx = (f, k, z) => { const w = Math.max(0, ...rows.map(r => prWidth(f, r[k]))); return w ? w * z : 0; };
  const cw = { num: o.num ? mx('m', 'n', .52) : 0, key: mx('b', 'key', .66), bpm: mx('m', 'bpm', .46), dur: mx('m', 'dur', .5) };
  const left = cw.num ? cw.num + .32 : 0, right = ['key', 'bpm', 'dur'].reduce((s, k) => s + (cw[k] ? cw[k] + .34 : 0), 0), lh = o.up ? 1.08 : 1.16;
  const line = (r, S) => { // police et échelle du titre : large, puis serrée, puis plus petite
    const tw = r.tags.reduce((s, t) => s + prTagW(t) + .16, 0) + (r.tags.length ? .1 : 0), room = W / S - left - right - tw - (inline && r.art ? prWidth('m', r.art) * .5 + .3 : 0), b = prWidth('b', r.t), c = prWidth('c', r.t);
    const one = b <= room ? { f: 'b', k: 1, w: b } : c <= room ? { f: 'c', k: 1, w: c } : { f: 'c', k: Math.max(.05, room) / c, w: Math.max(.05, room) };
    if (!wrap || one.k >= .8) return { ...one, ls: [r.t], art: inline && !!r.art };
    const all = Math.max(1, W / S - left - right), ls = c <= all / .8 ? [r.t] : prWrap('c', r.t, all), k = ls.length > 1 ? 1 : Math.min(1, all / c), w = prWidth('c', ls[ls.length - 1]) * k;
    return { f: 'c', k, w, ls, art: false, tagsUnder: tw > 0 && w + tw > all };
  };
  const build = S => sets.map(x => {
    const it = x.rows.flatMap(r => {
      const l = line(r, S), notes = r.notes ? prWrap('m', r.notes, Math.max(4, (W / S - left) / .42)) : [], under = r.art && !l.art ? [r.art] : [];
      return [...(r.chg ? [{ chg: r.chg, h: S * PR_CHG }] : []), { r, ...l, notes, under, h: S * (lh * l.ls.length + (l.tagsUnder ? .8 : 0) + under.length * .5 + notes.length * .5 + (under.length || notes.length ? .14 : 0)) }];
    });
    if (band && x.name) it.unshift({ head: x, h: S * 1.06, gap: S * .3 });
    return it;
  });
  const pack = (blocks, h, S) => {
    const cols = [[]]; let y = 0; const next = () => { cols.push([]); y = 0; };
    blocks.forEach(it => {
      const all = it.reduce((s, b) => s + b.h + (b.gap || 0), 0);
      if (keep && y && y + all > h && all <= h) next();
      it.forEach((b, i) => {
        const need = b.h + (b.gap && y ? b.gap : 0) + (b.head || b.chg ? it.slice(i + 1, i + (b.head ? 3 : 2)).reduce((s, z) => s + z.h, 0) : 0); // un bandeau ne reste pas seul en bas
        if (y && y + need > h + .01) { next(); if (b.r && b.r.kit) { cols[cols.length - 1].push({ chg: b.r.kit + (o.up ? ' (SUITE)' : ' (suite)'), h: S * PR_CHG, y: 0 }); y = S * PR_CHG; } } // l'accordage et la guitare en cours sont rappelés en haut
        const g = b.gap && y ? b.gap : 0; cols[cols.length - 1].push({ ...b, y: y + g }); y += g + b.h;
      });
    });
    return cols;
  };
  return { cw, left, build, pack, fits: S => rows.every(r => { const l = line(r, S); return l.k >= .8 && l.ls.length < 3; }), long: S => rows.filter(r => { const l = line(r, S); return l.ls.length > 1 || l.tagsUnder; }).length / rows.length };
}
/* Remplit ncol colonnes par page. max = nombre de pages voulu, S = taille imposée (0 : la plus grande possible) */
function prFit(sets, o, W, H, ncol, max, S0, how) {
  const cw = (W - (ncol - 1) * 8) / ncol, fl = prFlow(sets, o, cw, how), want = max * ncol;
  let S = S0, cols;
  if (!S) {
    const ok = s => fl.fits(s) && fl.pack(fl.build(s), H, s).length <= want;
    let a = 2.8, b = 25; for (let i = 0; i < 14; i++) { const m = (a + b) / 2; if (ok(m)) a = m; else b = m; } S = a;
  }
  const bl = fl.build(S); cols = fl.pack(bl, H, S);
  if (cols.length > 1 && cols.length % ncol === 0) { // colonnes de hauteurs voisines
    let a = H * .3, b = H; for (let i = 0; i < 10; i++) { const m = (a + b) / 2; if (fl.pack(bl, m, S).length <= cols.length) b = m; else a = m; } cols = fl.pack(bl, b, S);
  }
  const pages = []; for (let i = 0; i < cols.length; i += ncol) pages.push(cols.slice(i, i + ncol));
  return { S, pages, cw, ncol, fl, how };
}
function prBest(sets, o, W, H, max, S, band) {
  const tries = [];
  (o.cols ? [o.cols] : S ? [1] : [1, 2]).forEach(c => (sets.length > 1 ? [true, false] : [false]).forEach(keep => (o.art ? [true, false] : [false]).forEach(inline => (S ? [true] : [false, true]).forEach(wrap => {
    const f = prFit(sets, o, W, H, c, max, S, { keep, inline, band, wrap });
    tries.push({ f, p: S ? -f.pages.length * 10 + (inline ? .2 : 0) + (keep ? .1 : 0) : f.S * (c === 2 ? .86 : 1) * (keep ? 1.08 : 1) * (inline ? 1.04 : 1) * (wrap ? Math.max(.6, .97 - .8 * f.fl.long(f.S)) : 1) - Math.max(0, f.pages.length - max) * 50 });
  }))));
  return tries.sort((a, b) => b.p - a.p)[0].f;
}
function prDrawPage(pg, f, o, x0, y0, H) {
  const { S, cw, fl } = f, T = (x, y, s, ff, t, a = 'l', c = 0) => pg.push({ x, y, s, f: ff, t, a, c }), R = (x, y, w, h, c = 0, r = 0) => pg.push({ x, y, w, h, c, r });
  return cols => {
    const used = cols.map(c => (c.length ? c[c.length - 1].y + c[c.length - 1].h : 0)), g = Math.max(0, Math.min(S * .5, ...cols.map((c, i) => (H - used[i]) / Math.max(1, c.filter(b => b.r).length)))); // place restante : partagée entre les lignes
    cols.forEach((c, ci) => {
      const x = x0 + ci * (cw + 8), xr = x + cw; let add = 0;
      c.forEach((b, i) => {
        const y = y0 + b.y + add;
        if (b.head) {
          const h = S * .86, d = o.dur && b.head.dur ? fmtDur(b.head.dur) : '', dw = d ? prWidth('m', d) * S * .5 + S * .3 : 0, n = b.head.name.toLocaleUpperCase('fr'), k = Math.min(1, (cw - S * .5 - dw) / (prWidth('b', n) * S * .58));
          R(x, y, cw, h); T(x + S * .25, y + h / 2 + S * .58 * k * .35, S * .58 * k, 'b', n, 'l', 255); if (d) T(xr - S * .25, y + h / 2 + S * .175, S * .5, 'm', d, 'r', 255); return;
        }
        if (b.chg) { const h = S * .62, k = Math.min(1, (cw - fl.left * S - S * .3) / (prWidth('b', b.chg) * S * .44)); R(x, y + S * .08, cw, h, 214); T(x + Math.max(fl.left, .25) * S, y + S * .08 + h / 2 + S * .44 * k * .35, S * .44 * k, 'b', b.chg); return; }
        add += g; const top = y + g / 2, lh = o.up ? 1.08 : 1.16, mid = top + S * lh / 2, at = z => mid + S * z * .35, base = at(1), r = b.r; // tout est centré sur la hauteur des capitales
        let cx = x + fl.left * S;
        if (o.num) { if (r.kit) R(x - S * .1, mid - S * .3, (fl.cw.num + .2) * S, S * .6, 0, S * .1); T(x + fl.cw.num * S, at(.52), S * .52, r.kit ? 'b' : 'm', r.n, 'r', r.kit ? 255 : 70); } // numéro en noir : autre accordage ou autre guitare
        b.ls.forEach((t, j) => T(cx, at(b.k) + j * S * lh, S * b.k, b.f, t)); let my = mid + (b.ls.length - 1) * S * lh, ny = my + S * lh / 2; cx += b.w * S;
        if (b.art) { T(cx + S * .3, base, S * .5, 'm', r.art, 'l', 70); cx += S * (.3 + prWidth('m', r.art) * .5); }
        if (b.tagsUnder) { cx = x + fl.left * S - S * .16; my = ny + S * .32; ny += S * .8; } else if (r.tags.length) cx += S * .1;
        r.tags.forEach(t => { const w = prTagW(t) * S; cx += S * .16; R(cx, my - S * .3, w, S * .6, 0, S * .12); T(cx + w / 2, my + S * .147, S * .42, 'b', t, 'c', 255); cx += w; });
        let rx = xr; [['dur', 'm', .5], ['bpm', 'm', .46], ['key', 'b', .66]].forEach(([k, ff, z]) => { if (!fl.cw[k]) return; if (r[k]) T(rx, at(z), S * z, ff, r[k], 'r'); rx -= (fl.cw[k] + .34) * S; });
        b.under.forEach(t => { ny += S * .5; const w = prWidth('m', t) * .46 * S, room = cw - fl.left * S; T(x + fl.left * S, ny - S * .14, S * .46 * Math.min(1, room / w), 'm', t, 'l', 70); });
        b.notes.forEach(t => { ny += S * .5; T(x + fl.left * S, ny - S * .14, S * .42, 'm', t); });
        const nx = c[i + 1]; if (nx && nx.r) R(x, y + b.h + g - .1, cw, .2, 150);
      });
    });
  };
}
/* Découpage : « set » = une page par set, sinon nombre de pages. Sans choix : de quoi garder de gros titres sur scène, le moins de feuilles possible en détaillé */
const prSplit = src => { const w = (prOwn(src.id).p || {})[PR.mode], many = src.sets.length > 1; return w && (many || w !== 'set') ? w : PR.mode === 'regie' ? (src.n > 45 ? 2 : 1) : many && src.n > 22 ? 'set' : src.n > 26 ? 2 : 1; };
function prLayout(src, o) {
  const own = prOwn(src.id), S = (own[PR.mode] || 0) / PT, sets = prSets(src, o), split = prSplit(src), PW = o.land ? 297 : 210, PH = o.land ? 210 : 297, m = o.marg, W = PW - 2 * m, top = o.head ? 9.5 : 0, H = PH - 2 * m - top;
  const groups = split === 'set' ? sets.map(x => [x]) : [sets], pages = [];
  groups.forEach(g => {
    const one = split === 'set', f = prBest(g, o, W, H, one ? 1 : split, S, !one && sets.length > 1);
    f.pages.forEach(cols => { const p = { items: [], S: f.S, set: one ? g[0] : null }; prDrawPage(p.items, f, o, m, m + top, H)(cols); pages.push(p); });
  });
  const tot = x => (o.dur ? `${plural(x.n, 'titre')}${x.dur ? ` · ${fmtDur(x.dur)}` : ''}` : '');
  if (o.head) pages.forEach((p, i) => {
    const all = { n: src.n, dur: sets.reduce((n, x) => n + x.dur, 0) }, x = p.set, big = x ? x.name.toLocaleUpperCase('fr') : src.name, sub = [x ? src.name : '', tot(x ? { n: x.rows.length, dur: x.dur } : all)].filter(Boolean).join(' · ');
    const r = [(bandCur() || {}).name, prSub(src.id), pages.length > 1 ? `${i + 1}/${pages.length}` : ''].filter(Boolean).join(' · '), wb = prWidth('b', big) * 5.6, ws = sub ? prWidth('m', sub) * 4 + 3 : 0, wr = r ? prWidth('m', r) * 4 : 0, k = Math.min(1, (W - (r ? 6 : 0)) / (wb + ws + wr));
    const y = m + 4.4; p.items.push({ x: m, y, s: 5.6 * k, f: 'b', t: big, a: 'l', c: 0 }, ...(sub ? [{ x: m + (wb + 3) * k, y, s: 4 * k, f: 'm', t: sub, a: 'l', c: 0 }] : []), ...(r ? [{ x: PW - m, y, s: 4 * k, f: 'm', t: r, a: 'r', c: 0 }] : []), { x: m, y: m + 6.3, w: W, h: .6, c: 0, r: 0 });
  });
  return { w: PW, h: PH, pages, split, name: src.name };
}

/* ---------- Sorties : SVG et PDF ---------- */
const prHex = c => '#' + c.toString(16).padStart(2, '0').repeat(3), prR = n => Math.round(n * 1000) / 1000;
const prSVG = (d, i) => `<svg viewBox="0 0 ${d.w} ${d.h}" role="img" aria-label="Page ${i + 1} sur ${d.pages.length}"><rect width="${d.w}" height="${d.h}" fill="#fff"/>${d.pages[i].items.map(q => (q.t === undefined ? `<rect x="${prR(q.x)}" y="${prR(q.y)}" width="${prR(q.w)}" height="${prR(q.h)}" ${q.r ? `rx="${prR(q.r)}" ` : ''}fill="${prHex(q.c)}"/>` : `<text x="${prR(q.x)}" y="${prR(q.y)}" font-size="${prR(q.s)}" font-family="${prFam(q.f)}" fill="${prHex(q.c)}"${q.a === 'l' ? '' : ` text-anchor="${q.a === 'r' ? 'end' : 'middle'}"`}>${esc(q.t)}</text>`)).join('')}</svg>`;
const PR_1252 = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ';
function prBytes(t) { // texte en Windows-1252, ou null si un caractère n'y existe pas
  const b = []; for (const ch of t.normalize('NFC')) { const c = ch.codePointAt(0), i = PR_1252.indexOf(ch); if (i >= 0) b.push(128 + i); else if (c >= 32 && c < 127 || c >= 160 && c < 256) b.push(c); else return null; } return b;
}
function prPDF(d) {
  const enc = new TextEncoder(), parts = [], off = []; let len = 0;
  const put = x => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; }, obj = (n, head, body) => { off[n] = len; put(`${n} 0 obj\n${head}\n`); if (body) { put('stream\n'); put(body); put('\nendstream\n'); } put('endobj\n'); };
  const n2 = n => String(Math.round(n * 1000) / 1000), fonts = Object.keys(PF), first = 4 + fonts.length * 3, chars = Array.from({ length: 224 }, (x, i) => (i + 32 < 128 ? String.fromCharCode(i + 32) : i + 32 < 160 ? PR_1252[i - 96] : String.fromCharCode(i + 32)));
  const hex = s => '<FEFF' + [...Array(s.length).keys()].map(i => s.charCodeAt(i).toString(16).padStart(4, '0')).join('') + '>';
  put('%PDF-1.4\n'); put(new Uint8Array([37, 226, 227, 207, 211, 10]));
  obj(1, '<</Type/Catalog/Pages 2 0 R/Lang(fr)/ViewerPreferences<</PrintScaling/None>>>>');
  obj(2, `<</Type/Pages/Count ${d.pages.length}/Kids[${d.pages.map((p, i) => `${first + i * 2} 0 R`).join(' ')}]>>`);
  obj(3, `<</Title ${hex(d.name)}/Producer(Le QG)>>`);
  fonts.forEach((k, i) => {
    const o = 4 + i * 3, ps = PF[k].file, data = PF[k].data;
    obj(o, `<</Type/Font/Subtype/TrueType/BaseFont/QGSUBS+${ps}/Encoding/WinAnsiEncoding/FirstChar 32/LastChar 255/Widths[${chars.map(c => Math.round(prWidth(k, c) * 1000)).join(' ')}]/FontDescriptor ${o + 1} 0 R>>`);
    obj(o + 1, `<</Type/FontDescriptor/FontName/QGSUBS+${ps}/Flags 32/FontBBox[-200 -250 1400 1100]/ItalicAngle 0/Ascent 1000/Descent -200/CapHeight 700/StemV 120/FontFile2 ${o + 2} 0 R>>`);
    obj(o + 2, `<</Length ${data.length}/Length1 ${data.length}>>`, data);
  });
  d.pages.forEach((p, i) => {
    const Y = y => (d.h - y) * PT, c = p.items.map(q => {
      const g = n2(q.c / 255);
      if (q.t === undefined) {
        const x = q.x * PT, w = q.w * PT, h = q.h * PT, y = Y(q.y) - h, r = q.r * PT, z = r * .4477;
        return `${g} g ` + (r ? `${n2(x + r)} ${n2(y)} m ${n2(x + w - r)} ${n2(y)} l ${n2(x + w - z)} ${n2(y)} ${n2(x + w)} ${n2(y + z)} ${n2(x + w)} ${n2(y + r)} c ${n2(x + w)} ${n2(y + h - r)} l ${n2(x + w)} ${n2(y + h - z)} ${n2(x + w - z)} ${n2(y + h)} ${n2(x + w - r)} ${n2(y + h)} c ${n2(x + r)} ${n2(y + h)} l ${n2(x + z)} ${n2(y + h)} ${n2(x)} ${n2(y + h - z)} ${n2(x)} ${n2(y + h - r)} c ${n2(x)} ${n2(y + r)} l ${n2(x)} ${n2(y + z)} ${n2(x + z)} ${n2(y)} ${n2(x + r)} ${n2(y)} c h f` : `${n2(x)} ${n2(y)} ${n2(w)} ${n2(h)} re f`);
      }
      const b = prBytes(q.t); if (!b) throw new RangeError(q.t);
      const w = prWidth(q.f, q.t) * q.s, x = q.x - (q.a === 'r' ? w : q.a === 'c' ? w / 2 : 0);
      return `${g} g BT /${q.f} ${n2(q.s * PT)} Tf ${n2(x * PT)} ${n2(Y(q.y))} Td <${b.map(v => v.toString(16).padStart(2, '0')).join('')}> Tj ET`;
    }).join('\n'), o = first + i * 2;
    obj(o, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${n2(d.w * PT)} ${n2(d.h * PT)}]/Resources<</Font<<${fonts.map((k, j) => `/${k} ${4 + j * 3} 0 R`).join('')}>>>>/Contents ${o + 1} 0 R>>`);
    obj(o + 1, `<</Length ${c.length}>>`, c);
  });
  const N = first + d.pages.length * 2, at = len;
  put(`xref\n0 ${N}\n0000000000 65535 f \n${off.slice(1).map(x => String(x).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size ${N}/Root 1 0 R/Info 3 0 R>>\nstartxref\n${at}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}

/* ---------- Écran ---------- */
const prSeg = (k, cur, items, label, cls) => `<div class="v2-seg ${cls || (items.length === 2 ? 'two' : 'three')}" role="group" aria-label="${label}">${items.map(([v, l]) => `<button data-pr="${k}:${v}" aria-pressed="${String(v) === String(cur)}">${l}</button>`).join('')}</div>`;
/* Proposition pour l'en-tête : le prochain concert (ou le dernier) où cette setlist est jouée */
function prEvent(id) {
  const l = all('events').filter(e => e.setlist === id && e.date).sort((a, b) => a.date.localeCompare(b.date)), e = l.find(x => evEnd(x) >= today()) || l[l.length - 1];
  return e ? [fmtDate(e.date), venueName(e)].filter(Boolean).join(', ') : '';
}
const prSub = id => { const s = prOwn(id).sub; return s === undefined ? prEvent(id) : s; };
ROUTES.imprimer = { t: 'Imprimer', r: (el, id) => {
  if (!RP.ready) { el.innerHTML = rpWait(); return; }
  const src = prSource(id); PR.id = id;
  if (!src || !src.n) { el.innerHTML = `<div class="v2-crumb"><a class="v2-link back" href="#setlists">${ico('chevron-left')}Setlists</a></div>${emptyHTML(src ? 'Cette setlist est vide : ajoute des morceaux avant de l\'imprimer.' : 'Cette setlist n\'existe plus.')}`; return; }
  const own = prOwn(id), o = PR[PR.mode], was = $('.pr-pages', el), pos = was ? [was.scrollLeft, was.scrollTop] : [0, 0];
  const sel = (k, l, items) => field(l, `<select class="inp" data-pr-sel="${k}">${items.map(([v, t]) => `<option value="${v}" ${String(v) === String(+o[k]) ? 'selected' : ''}>${t}</option>`).join('')}</select>`);
  el.innerHTML = `<div class="v2-crumb"><a class="v2-link back" href="#${src.auto ? 'auto' : 'setlists'}/${id}">${ico('chevron-left')}${esc(src.name)}</a></div>
    <div class="v2-head"><h2>Imprimer</h2><div class="pr-go"><button class="v2-btn" data-pr="share" hidden>${ico('share-2')}Envoyer</button><button class="v2-btn" data-pr="pdf">${ico('file-down')}PDF</button><button class="v2-btn main" data-pr="print">${ico('printer')}Imprimer</button></div></div>
    <div class="pr"><div class="pr-opts">
      ${prSeg('mode', PR.mode, [['scene', 'Scène'], ['regie', 'Détaillée']], 'Format')}
      <h3>Pages</h3>${prSeg('pages', prSplit(src), [...(src.sets.length > 1 ? [['set', 'Une par set']] : []), [1, 'Tout sur 1'], [2, 'Tout sur 2']], 'Nombre de pages')}
      <h3>Taille des titres</h3><div class="pr-size"><button class="v2-btn sq" data-pr="less" aria-label="Titres plus petits">A−</button><button class="v2-btn" data-pr="fit" aria-pressed="${!own[PR.mode]}">Remplir la feuille</button><button class="v2-btn sq" data-pr="more" aria-label="Titres plus grands">A+</button></div>
      <h3>Afficher</h3><div class="pr-chk">${PR_CHK.map(([k, l]) => `<label class="v2-chk"><input type="checkbox" data-pr-chk="${k}" ${o[k] ? 'checked' : ''}>${l}</label>`).join('')}</div>
      ${field('Date ou lieu, dans l\'en-tête', `<input class="inp" id="prSub" maxlength="60" value="${esc(prSub(id))}" placeholder="Samedi 27 juin, salle des fêtes">`)}
      <div class="pr-sel">${sel('land', 'Feuille', [[0, 'Portrait'], [1, 'Paysage']])}${sel('cols', 'Colonnes', [[0, 'Auto'], [1, '1'], [2, '2']])}${sel('marg', 'Marges', [[6, 'Fines'], [10, 'Normales'], [18, 'Larges']])}</div>
    </div><div class="pr-view"><p class="pr-info" role="status"></p><div class="pr-pages" tabindex="0" role="region" aria-label="Aperçu"></div></div></div>`;
  const f = new File(['x'], 'x.pdf', { type: 'application/pdf' }); $('[data-pr=share]', el).hidden = !(navigator.canShare && navigator.canShare({ files: [f] }));
  prDraw(); $('.pr-pages', el).scrollTo(...pos); if (!PF.b.data) prFonts().then(prDraw).catch(() => { if (view() === 'imprimer') toast('Police d\'impression indisponible : vérifie ta connexion'); });
} };
function prDraw() {
  const box = $('.pr-pages'), src = box && prSource(PR.id); if (!src || !src.n) return;
  const d = PR.doc = prLayout(src, PR[PR.mode]), pt = d.pages.map(p => Math.round(p.S * PT)), lo = Math.min(...pt), hi = Math.max(...pt);
  box.innerHTML = `<style>@page{size:A4 ${d.w > d.h ? 'landscape' : 'portrait'};margin:0}</style>` + d.pages.map((p, i) => prSVG(d, i)).join('');
  box.classList.toggle('land', d.w > d.h); box.classList.toggle('one', d.pages.length === 1);
  $('.pr-info').innerHTML = `<b>${plural(d.pages.length, 'page')} A4</b>, titres en ${lo === hi ? lo : `${lo} à ${hi}`} points${PR.mode === 'scene' && lo < 22 ? `<span>Un peu petit pour être lu debout : ${d.split === 'set' || src.sets.length < 2 ? 'essaie sur 2 pages.' : 'essaie une page par set.'}</span>` : ''}`;
}
async function prSend(how) {
  if (how === 'print' && navigator.standalone && !$('[data-pr=share]').hidden) how = 'share'; // iPad et iPhone, appli sur l'écran d'accueil : on imprime le PDF depuis le menu de partage
  if (how === 'print') { prDraw(); try { await prFonts(); prDraw(); } catch (e) {} window.print(); return; }
  try { await prFonts(); } catch (e) { toast('PDF impossible sans connexion'); return; }
  prDraw(); let blob;
  try { blob = prPDF(PR.doc); } catch (e) { toast(e instanceof RangeError ? 'Un titre a des caractères spéciaux : touche Imprimer, puis « Enregistrer au format PDF »' : 'Le PDF n\'a pas pu être créé'); return; }
  const name = `${PR.doc.name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Setlist'}.pdf`;
  if (how === 'share') { try { await navigator.share({ files: [new File([blob], name, { type: 'application/pdf' })], title: PR.doc.name }); } catch (e) { if (e.name !== 'AbortError') toast('Envoi impossible : touche PDF pour enregistrer le fichier'); } return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); toast('PDF enregistré');
}
function bindImpression() {
  const el = $('#v-imprimer'), redo = () => { prSave(); prDraw(); }, again = () => { prSave(); keepFocus(() => ROUTES.imprimer.r(el, PR.id)); icons(); };
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-pr]'); if (!b) return; const [k, v] = b.dataset.pr.split(':'), own = prOwn(PR.id);
    if (k === 'mode') { PR.mode = v; again(); }
    else if (k === 'pages') { own.p = { ...own.p, [PR.mode]: v === 'set' ? v : +v }; delete own[PR.mode]; again(); }
    else if (k === 'fit') { delete own[PR.mode]; again(); }
    else if (k === 'less' || k === 'more') { const cur = own[PR.mode] || Math.min(...PR.doc.pages.map(p => p.S)) * PT; own[PR.mode] = clamp(Math.round(cur * (k === 'more' ? 1.08 : .925)), 8, 72); again(); }
    else prSend(k);
  });
  el.addEventListener('change', e => { const d = e.target.dataset, o = PR[PR.mode]; if (d.prChk) { o[d.prChk] = e.target.checked; redo(); } else if (d.prSel) { o[d.prSel] = d.prSel === 'land' ? e.target.value === '1' : +e.target.value; redo(); } });
  el.addEventListener('input', e => { if (e.target.id === 'prSub') { prOwn(PR.id).sub = e.target.value.trim(); redo(); } });
}
