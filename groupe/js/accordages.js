/* =====================================================================
   ACCORDAGES ET GUITARES : ce qu'il faut changer d'un morceau à l'autre
   bands/{id}/songs     { tune, gtr } : « » pour l'accordage standard et la guitare habituelle, sinon leur nom (« 1/2 ton », « Folk »…)
   bands/{id}/setlists  { alt: { idMorceau: { tune, gtr } } } : ce qui change dans cette setlist seulement
   Une étiquette qui porte un nom d'accordage compte comme un accordage tant que le champ n'a pas été rempli.
   ===================================================================== */
const TUNES = [['1/2 ton', '1/2 ton plus bas (Mi bémol)'], ['1 ton', '1 ton plus bas (Ré)'], ['Drop D', 'Drop D (Ré grave)'], ['Drop C#', 'Drop C# (Do dièse grave)'], ['Drop C', 'Drop C (Do grave)'], ['Open G', 'Open G (Sol)'], ['Open D', 'Open D (Ré)'], ['Open E', 'Open E (Mi)'], ['DADGAD', 'DADGAD']];
const GTRS = [['Folk', 'Folk'], ['Classique', 'Classique (nylon)'], ['12 cordes', '12 cordes'], ['Électrique', 'Électrique']];
const KIT = {
  tune: { l: 'Accordage', std: 'Standard', ph: 'Drop B', i: 'audio-lines', opts: TUNES, of: s => tuneOf(s) },
  gtr: { l: 'Guitare', std: 'Habituelle', ph: 'Télécaster', i: 'guitar', opts: GTRS, of: s => gtrOf(s) }
};
const KITS = Object.keys(KIT);
const kitNorm = t => rpNorm(t).replace(/½/g, '1/2').replace(/[\s-]+/g, '').replace(/^demiton/, '1/2ton').replace(/^((?:1\/2|1)ton)(?:en|plus)?(?:bas|dessous)$/, '$1');
const kitKnown = (k, t) => (KIT[k].opts.find(x => kitNorm(x[0]) === kitNorm(t)) || [''])[0];
const tuneKnown = t => kitKnown('tune', t);
const tuneOf = s => (!s ? '' : s.tune !== undefined ? s.tune : (s.tags || []).map(tuneKnown).find(Boolean) || '');
const gtrOf = s => (s && s.gtr) || '';
const kitTags = s => { const h = KITS.map(k => kitNorm(KIT[k].of(s))).filter(Boolean); return (s.tags || []).filter(t => !h.includes(kitNorm(t))); }; // une étiquette ne répète ni l'accordage ni la guitare
const kitUsed = k => [...new Set([...RP.songs.values()].map(KIT[k].of).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'));
function kitOptions(k, cur, first, more = '') {
  const l = [...KIT[k].opts, ...[...new Set([...kitUsed(k), cur])].filter(t => t && !kitKnown(k, t)).map(t => [t, t])];
  return `${first}${l.map(([v, t]) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(t)}</option>`).join('')}${more}`;
}
const KIT_NEW = '<option value="__new">Autre…</option>';
/* Pastilles d'un morceau ; en pointillés : ce qui ne vaut que dans cette setlist */
const kitHTML = s => KITS.map(k => { const v = KIT[k].of(s), here = s.usual && KIT[k].of(s.usual) !== v; return v || here ? `<span class="v2-tag kit ${k}${here ? ' here' : ''}">${ico(KIT[k].i)}${esc(v || (k === 'tune' ? 'Standard' : 'Guitare habituelle'))}</span>` : ''; }).join('');

/* ---------- Dans une setlist ---------- */
function playAs(l, id) { // le morceau tel qu'on le joue dans cette setlist
  const s = RP.songs.get(id), a = (l.alt || {})[id]; return s && a ? { ...s, ...a, tags: kitTags(s), usual: s } : s;
}
const playSets = l => l.sets.map(x => x.items.map(i => playAs(l, i)));
function altSet(l, id, k, v) { // « __def » : comme d'habitude
  const a = { ...(l.alt || {})[id] }; if (v === '__def') delete a[k]; else a[k] = kitKnown(k, v) || v;
  const none = !Object.keys(a).length; l.alt = { ...l.alt, [id]: a }; if (none) delete l.alt[id];
  rpLists().doc(l.id).update({ [`alt.${id}`]: none ? firebase.firestore.FieldValue.delete() : a }).catch(rpFail);
}
function altHTML(l, id) {
  const s = RP.songs.get(id), a = (l.alt || {})[id] || {}, off = l.locked || l.archived ? 'disabled' : '';
  return `<div class="v2-here"><h4>Dans « ${esc(l.name)} » seulement</h4><div class="v2-grid">${KITS.map(k => field(KIT[k].l, `<select class="inp" data-alt="${k}" data-kit="${k}" ${off}>${kitOptions(k, a[k] || '', `<option value="__def">Comme d'habitude${KIT[k].of(s) ? ` (${esc(KIT[k].of(s))})` : k === 'tune' ? ' (standard)' : ''}</option><option value="__std" ${a[k] === '' ? 'selected' : ''}>${KIT[k].std}</option>`, KIT_NEW)}</select>`)).join('')}</div></div>`;
}

/* ---------- Changements d'un morceau à l'autre ---------- */
const kitOf = (s, o = {}) => ({ tune: o.tune === false ? '' : tuneOf(s), gtr: o.gtr === false ? '' : gtrOf(s) });
const KIT_STD = { tune: '', gtr: '' };
function kitText(now, was = KIT_STD) { // « » si rien ne change
  const dg = now.gtr !== was.gtr, dt = now.tune !== was.tune;
  if (!dg) return !dt ? '' : now.tune ? `Accordage : ${now.tune}` : 'Retour en standard';
  return `${now.gtr ? `Guitare : ${now.gtr}` : 'Guitare habituelle'}${now.tune ? `, accordage ${now.tune}` : dt ? ', en standard' : ''}`;
}
/* Pour chaque morceau de chaque set : null, ou ce qui change juste avant. On part en standard, avec la guitare habituelle. */
function kitFlow(sets, o) {
  let was = KIT_STD; return sets.map(x => x.map(s => { const now = kitOf(s, o), text = kitText(now, was), c = text ? { text, tune: now.tune !== was.tune, gtr: now.gtr !== was.gtr, back: !now.tune && !now.gtr } : null; was = now; return c; }));
}
const kitCount = sets => { const f = kitFlow(sets).flat().slice(1), n = k => f.filter(c => c && c[k]).length; return [['tune', 'd\'accordage'], ['gtr', 'de guitare']].filter(([k]) => n(k)).map(([k, t]) => `${plural(n(k), 'changement')} ${t}`).join(' · '); }; // le tout premier morceau se prépare avant de monter sur scène

/* ---------- Regrouper un set ---------- */
const kitKey = s => `${gtrOf(s)}|${tuneOf(s)}`;
/* Chaque réglage est réuni là où il apparaît d'abord ; ceux du plus grand nombre gardent leur ordre, et une autre guitare ne se prend qu'une fois */
function kitGather(l, items) {
  const at = new Map(items.map(i => [i, playAs(l, i)])), key = i => kitKey(at.get(i)), n = new Map(); items.forEach(i => n.set(key(i), (n.get(key(i)) || 0) + 1));
  const main = [...n].sort((a, b) => b[1] - a[1] || (a[0] === '|' ? -1 : 1))[0][0], mg = main.split('|')[0], seen = new Set(), out = [];
  const all = k => { if (seen.has(k)) return; seen.add(k); out.push(...items.filter(x => key(x) === k)); };
  items.forEach(i => { if (key(i) === main) { out.push(i); return; } const g = gtrOf(at.get(i)); if (g === mg) all(key(i)); else items.filter(x => gtrOf(at.get(x)) === g).forEach(x => all(key(x))); });
  return out;
}
const kitRuns = (l, items) => items.filter((id, i) => i && kitKey(playAs(l, id)) !== kitKey(playAs(l, items[i - 1]))).length;
function kitButton(l, si) { // regrouper, ou revenir à l'ordre d'avant
  const it = l.sets[si].items, u = RP.undo, many = k => new Set(it.map(i => KIT[k].of(playAs(l, i)))).size > 1;
  if (u && u.id === l.id && u.set === l.sets[si].id && u.now === it.join()) return `<button class="v2-link dim" data-kit-back="${si}">${ico('undo-2')}Remettre l'ordre d'avant</button>`;
  return it.length > 2 && kitRuns(l, kitGather(l, it)) < kitRuns(l, it) ? `<button class="v2-link" data-kit-group="${si}">${ico('guitar')}Regrouper ${many('gtr') ? (many('tune') ? 'guitares et accordages' : 'les guitares') : 'les accordages'}</button>` : '';
}
function kitMove(l, si, items, undo) {
  RP.undo = undo ? { id: l.id, set: l.sets[si].id, was: l.sets[si].items, now: items.join() } : null;
  saveSets(l.id, l.sets.map((x, i) => (i === si ? { ...x, items } : x))); renderSetlist();
}
