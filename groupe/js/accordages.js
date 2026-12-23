/* =====================================================================
   ACCORDAGES : bands/{id}/songs { tune } — « » pour l'accordage standard, sinon son nom (« 1/2 ton », « Drop D »…)
   Une étiquette qui porte un nom d'accordage compte comme un accordage tant que le champ n'a pas été rempli.
   ===================================================================== */
const TUNES = [['1/2 ton', '1/2 ton plus bas (Mi bémol)'], ['1 ton', '1 ton plus bas (Ré)'], ['Drop D', 'Drop D (Ré grave)'], ['Drop C#', 'Drop C# (Do dièse grave)'], ['Drop C', 'Drop C (Do grave)'], ['Open G', 'Open G (Sol)'], ['Open D', 'Open D (Ré)'], ['Open E', 'Open E (Mi)'], ['DADGAD', 'DADGAD']];
const tuneKey = t => rpNorm(t).replace(/½/g, '1/2').replace(/[\s-]+/g, '').replace(/^demiton/, '1/2ton').replace(/^((?:1\/2|1)ton)(?:en|plus)?(?:bas|dessous)$/, '$1');
const tuneKnown = t => (TUNES.find(x => tuneKey(x[0]) === tuneKey(t)) || [''])[0];
const tuneOf = s => (!s ? '' : s.tune !== undefined ? s.tune : (s.tags || []).map(tuneKnown).find(Boolean) || '');
const tuneTags = s => { const k = tuneKey(tuneOf(s)); return (s.tags || []).filter(t => !k || tuneKey(t) !== k); }; // l'étiquette ne répète pas l'accordage
const tuneHTML = s => (tuneOf(s) ? `<span class="v2-tag tune">${ico('guitar')}${esc(tuneOf(s))}</span>` : '');
const tuneUsed = () => [...new Set([...RP.songs.values()].map(tuneOf).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'));
const tuneText = t => (t ? `Accordage : ${t}` : 'Retour en standard');
function tuneOptions(cur, first, more = '') {
  const l = [...TUNES, ...[...new Set([...tuneUsed(), cur])].filter(t => t && !tuneKnown(t)).map(t => [t, t])];
  return `${first}${l.map(([k, t]) => `<option value="${esc(k)}" ${k === cur ? 'selected' : ''}>${esc(t)}</option>`).join('')}${more}`;
}
/* Changements d'accordage : pour chaque set, « undefined » si rien ne change avant le morceau, sinon le nouvel accordage */
function tuneFlow(sets) { // sets : tableaux de morceaux ; on part en standard
  let was = ''; return sets.map(x => x.map(s => { const t = tuneOf(s), c = t === was ? undefined : t; was = t; return c; }));
}
const tuneCount = sets => { const f = tuneFlow(sets).flat(); return f.slice(1).filter(c => c !== undefined).length; }; // l'accordage du tout premier morceau se prépare avant de monter sur scène
const tuneSongs = l => l.sets.map(x => x.items.map(i => RP.songs.get(i) || {}));
/* Regroupe chaque accordage là où il apparaît d'abord ; ceux du plus grand nombre gardent leur ordre */
function tuneGather(items) {
  const at = id => tuneOf(RP.songs.get(id)), n = new Map(); items.forEach(i => n.set(at(i), (n.get(at(i)) || 0) + 1));
  const main = [...n].sort((a, b) => b[1] - a[1] || (a[0] ? 1 : -1))[0], seen = new Set(), out = [];
  items.forEach(i => { const k = at(i); if (k === main[0]) out.push(i); else if (!seen.has(k)) { seen.add(k); out.push(...items.filter(x => at(x) === k)); } });
  return out;
}
const tuneRuns = items => items.filter((id, i) => i && tuneOf(RP.songs.get(id)) !== tuneOf(RP.songs.get(items[i - 1]))).length;
/* Bouton d'un set : regrouper, ou revenir à l'ordre d'avant */
function tuneButton(l, si) {
  const it = l.sets[si].items, u = RP.undo;
  if (u && u.id === l.id && u.set === l.sets[si].id && u.now === it.join()) return `<button class="v2-link dim" data-tune-back="${si}">${ico('undo-2')}Remettre l'ordre d'avant</button>`;
  return it.length > 2 && tuneRuns(tuneGather(it)) < tuneRuns(it) ? `<button class="v2-link" data-tune-group="${si}">${ico('guitar')}Regrouper les accordages</button>` : '';
}
function tuneMove(l, si, items, undo) {
  RP.undo = undo ? { id: l.id, set: l.sets[si].id, was: l.sets[si].items, now: items.join() } : null;
  saveSets(l.id, l.sets.map((x, i) => (i === si ? { ...x, items } : x))); renderSetlist();
}
