/* Le QG, l'appli du groupe — utilitaires et navigation */
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const icons = () => { try { window.lucide && lucide.createIcons(); } catch (e) {} };
const ico = n => `<i data-lucide="${n}" class="v2-i"></i>`;
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
};
let toastTimer;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 2600); }
/* Bouton à toucher deux fois avant une action définitive */
function armConfirm(btn, label, fn) {
  if (btn.dataset.armed) { delete btn.dataset.armed; fn(); return; }
  const old = btn.innerHTML; btn.dataset.armed = '1'; btn.textContent = label;
  setTimeout(() => { if (btn.dataset.armed) { delete btn.dataset.armed; btn.innerHTML = old; } }, 3000);
}

/* Tonalité en abrégé : « E Minor » donne « Em » */
const keyShort = k => String(k || '').replace(/\s*Major$/i, '').replace(/\s*Minor$/i, 'm');
/* ---------- Dates et montants ---------- */
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = () => iso(new Date());
const dayOf = s => new Date(`${s}T12:00:00`);
const fmtDate = (s, long) => dayOf(s).toLocaleDateString('fr-FR', { weekday: long ? 'long' : 'short', day: 'numeric', month: long ? 'long' : 'short', ...(long || s.slice(0, 4) !== today().slice(0, 4) ? { year: 'numeric' } : {}) });
const euro = n => n.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: n % 1 ? 2 : 0 });
const plural = (n, w) => `${n} ${w.split(' ').map(x => (n > 1 ? (/(eau)$/.test(x) ? x + 'x' : /[sxz]$/.test(x) ? x : x + 's') : x)).join(' ')}`;

/* ---------- Navigation : une adresse par écran, #nom ou #nom/identifiant ---------- */
const ROUTES = {}; // rempli par chaque fichier : nom → { t: titre, r: fonction d'affichage }
const route = () => { const [k, id] = location.hash.slice(1).split('/'); return { k: ROUTES[k] ? k : 'accueil', id: id || '' }; };
const view = () => document.body.dataset.view;
/* Rubriques qu'un groupe peut masquer pour tous ses membres : bands/{id} { off: ['agenda'…] }. Rien n'est effacé. */
const PARTS = [
  ['agenda', 'Agenda', 'Événements, calendrier, lieux et absences', ['evenements', 'calendrier', 'lieux', 'dispos']], ['auto', 'Setlists auto', 'Setlists remplies selon des critères'], ['discussions', 'Discussions', 'Sujets à débattre et décisions'],
  ['cagnotte', 'Cagnotte', 'Cachets et dépenses du groupe'], ['sondages', 'Sondages', 'Questions à voter'], ['etiquettes', 'Étiquettes', 'Page pour renommer ou supprimer les étiquettes']
];
const partOn = k => { const o = (bandCur() || {}).off; return !Array.isArray(o) || !o.includes(k); };
const partOf = r => (PARTS.find(([k, , , l]) => (l || [k]).includes(r)) || [''])[0]; // rubrique d'un écran
const go = h => { if (location.hash === '#' + h) render(); else location.hash = h; };
/* Redessiner sans perdre la place du clavier */
function keepFocus(fn) {
  const a = document.activeElement, at = a && a !== document.body && !/^(INPUT|TEXTAREA)$/.test(a.tagName) ? [...a.attributes].filter(x => x.name.startsWith('data-') && x.name !== 'data-lucide') : [];
  const typed = ($('main [data-com-form] input') || {}).value;
  const sel = at.length ? a.tagName + at.map(x => `[${x.name}="${CSS.escape(x.value)}"]`).join('') : '', rank = sel ? $$(sel).indexOf(a) : -1; fn();
  if (typed && $('main [data-com-form] input')) $('main [data-com-form] input').value = typed;
  if (sel && !document.contains(a)) { const l = $$(sel), shown = x => x && x.getClientRects().length, n = shown(l[rank]) ? l[rank] : l.find(shown); if (n) n.focus({ preventScroll: true }); }
}
function render() {
  const { k, id } = route(), a = document.activeElement, ok = AC.ready && AC.user && acctOk();
  const v = !AC.ready ? 'attente' : !ok ? 'connexion' : AC.blocked ? 'bloque' : k === 'admin' && isSuper() ? k : !AC.bandsReady ? 'attente' : k === 'eleves' ? k : !AC.bands.length ? 'groupes' : k === 'admin' || !partOn(partOf(k)) ? 'accueil' : k; // sans compte : connexion ; sans groupe : création (les élèves n'en demandent pas)
  const changed = view() !== v || RP.at !== location.hash;
  if (!changed && !/^(morceaux|connexion|setlists)$/.test(v) && /^(INPUT|TEXTAREA)$/.test(a.tagName) && $('#v-' + v).contains(a)) { RP.dirty = true; return; } // saisie en cours : on attend
  if (v !== 'admin' && SA.on) saStop();
  RP.dirty = false; if (changed && CM.id !== id && !$('#v2Dlg').open) comStop();
  document.body.dataset.view = v; RP.at = location.hash;
  $$('main > section').forEach(s => { s.hidden = s.id !== 'v-' + v; if (s.hidden) s.textContent = ''; });
  $$('nav a').forEach(a => { a.hidden = !partOn(partOf(a.hash.slice(1))); });
  $$('nav a, #hdrAdmin, #hdrStu').forEach(a => { if (a.hash === '#' + v || (a.hash === '#evenements' && v === 'calendrier') || (a.hash === '#setlists' && (v === 'imprimer' || v === 'auto'))) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  document.title = `${ROUTES[v] && ROUTES[v].t ? ROUTES[v].t + ' · ' : ''}Le QG`;
  if (v === 'attente') $('#v-attente').innerHTML = '<div class="v2-empty">Chargement…</div>';
  else keepFocus(() => ROUTES[v].r($('#v-' + v), id));
  icons(); if (changed) scrollTo(0, 0);
}
/* En-tête de page : retour à l'accueil du groupe, titre, bouton principal */
const headHTML = (t, act = '', links = '') => `<div class="v2-crumb"><a class="v2-link back" href="#accueil">${ico('chevron-left')}${esc((bandCur() || {}).name || 'Accueil')}</a>${links}</div><div class="v2-head"><h2>${t}</h2>${act}</div>`;
const pillsHTML = (key, cur, items) => `<div class="v2-pills" role="group">${items.map(([k, l, n]) => `<button data-pill="${key}:${k}" aria-pressed="${k === cur}">${l}${n === undefined ? '' : ` <span>${n}</span>`}</button>`).join('')}</div>`;
const emptyHTML = (t, act = '') => `<div class="v2-empty"><p>${t}</p>${act}</div>`;

/* ---------- Fenêtre ---------- */
const DL = { live: null }; // live : partie de la fenêtre à redessiner quand les données bougent
function v2Open(html, label, live) { const d = $('#v2Dlg'); d.setAttribute('aria-label', label); d.innerHTML = `<button class="v2-x" data-dlg-close aria-label="Fermer">${ico('x')}</button>${html}`; DL.live = live || null; if (!d.open) d.showModal(); d.scrollTop = 0; if (live) live(); icons(); }
function v2Close() { const d = $('#v2Dlg'); if (d.open) d.close(); else dlgClosed(); }
function dlgClosed() { DL.live = null; BT.want = ''; if (!ST.on) { btStop(); clickStop(); EXO.stop(); } if (CM.id !== route().id) comStop(); RP.open = null; }
const field = (label, html, cls = '') => `<label class="v2-f ${cls}">${label}${html}</label>`;
const val = (f, n) => (f.elements[n] ? f.elements[n].value.trim() : '');
