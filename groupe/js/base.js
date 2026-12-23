/* Backline, l'appli du groupe — utilitaires, accords et navigation */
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

/* ---------- Accords (même notation que le Coin d'Alex) ---------- */
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }, XNAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
function parsePc(s) { const m = /^([A-G])([#b♯♭]?)/.exec(String(s || '').trim()); if (!m) return null; return { pc: (PC[m[1]] + (/[#♯]/.test(m[2]) ? 1 : /[b♭]/.test(m[2]) ? -1 : 0) + 12) % 12, len: m[0].length }; }
function xpose(sym, n) {
  n = ((n % 12) + 12) % 12; const m = /^([A-G][#b♯♭]?)(.*)$/.exec(String(sym).trim()); if (!n || !m) return sym;
  const nm = r => XNAMES[(parsePc(r).pc + n) % 12]; let rest = m[2], bass = ''; const sl = rest.lastIndexOf('/');
  if (sl >= 0 && /^[A-G][#b♯♭]?$/.test(rest.slice(sl + 1))) { bass = '/' + nm(rest.slice(sl + 1)); rest = rest.slice(0, sl); }
  return nm(m[1]) + rest + bass;
}
const keyOf = (k, t) => { const p = parsePc(k); return p && t ? XNAMES[(p.pc + t + 120) % 12] + String(k).slice(p.len) : k || ''; };
const keyShort = k => String(k || '').replace(/\s*Major$/i, '').replace(/\s*Minor$/i, 'm');
const barChords = bar => String(bar).split(/\s+/).filter(Boolean);

/* ---------- Grilles compressées : même format que les liens de partage du Coin d'Alex ---------- */
const V1_URL = 'https://naaxel.github.io/le-coin-d-alex/';
const b64u = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
async function pack(str) {
  if (!window.CompressionStream) return 'j' + b64u(new TextEncoder().encode(str));
  return 'z' + b64u(new Uint8Array(await new Response(new Blob([str]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()));
}
async function unpack(v) {
  if (v[0] === 'j' && /^j[[{]/.test(v)) return v.slice(1); // synchro du Coin d'Alex sans compression
  let b = v.slice(1).replace(/-/g, '+').replace(/_/g, '/'); while (b.length % 4) b += '=';
  const u8 = Uint8Array.from(atob(b), c => c.charCodeAt(0));
  return v[0] === 'z' ? new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text() : new TextDecoder().decode(u8);
}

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
const go = h => { if (location.hash === '#' + h) render(); else location.hash = h; };
/* Redessiner sans perdre la place du clavier */
function keepFocus(fn) {
  const a = document.activeElement, at = a && a !== document.body && !/^(INPUT|TEXTAREA)$/.test(a.tagName) ? [...a.attributes].filter(x => x.name.startsWith('data-') && x.name !== 'data-lucide') : [];
  const typed = ($('main [data-com-form] input') || {}).value;
  const sel = at.length ? a.tagName + at.map(x => `[${x.name}="${CSS.escape(x.value)}"]`).join('') : ''; fn();
  if (typed && $('main [data-com-form] input')) $('main [data-com-form] input').value = typed;
  if (sel && !document.contains(a)) { const n = $$(sel).find(x => x.getClientRects().length); if (n) n.focus({ preventScroll: true }); }
}
function render() {
  const { k, id } = route(), a = document.activeElement, ok = AC.ready && AC.user && acctOk();
  const v = !AC.ready ? 'attente' : !ok ? 'connexion' : AC.blocked ? 'bloque' : k === 'admin' && isSuper() ? k : !AC.bandsReady ? 'attente' : !AC.bands.length ? 'groupes' : k === 'admin' ? 'accueil' : k; // sans compte : connexion ; sans groupe : création
  const changed = view() !== v || RP.at !== location.hash;
  if (!changed && !/^(morceaux|connexion|setlists)$/.test(v) && /^(INPUT|TEXTAREA)$/.test(a.tagName) && $('#v-' + v).contains(a)) { RP.dirty = true; return; } // saisie en cours : on attend
  if (v !== 'admin' && SA.on) saStop();
  RP.dirty = false; if (changed && CM.id !== id && !$('#v2Dlg').open) comStop();
  document.body.dataset.view = v; RP.at = location.hash;
  $$('main > section').forEach(s => { s.hidden = s.id !== 'v-' + v; if (s.hidden) s.textContent = ''; });
  $$('nav a, #hdrAdmin').forEach(a => { if (a.hash === '#' + v || (a.hash === '#evenements' && v === 'calendrier')) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  document.title = `${ROUTES[v] && ROUTES[v].t ? ROUTES[v].t + ' · ' : ''}Backline`;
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
function dlgClosed() { DL.live = null; if (CM.id !== route().id) comStop(); RP.open = null; }
const field = (label, html, cls = '') => `<label class="v2-f ${cls}">${label}${html}</label>`;
const val = (f, n) => (f.elements[n] ? f.elements[n].value.trim() : '');
