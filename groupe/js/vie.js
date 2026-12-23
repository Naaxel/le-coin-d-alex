/* =====================================================================
   VIE DU GROUPE : accueil, agenda, lieux, disponibilités, discussions, cagnotte, sondages, étiquettes
   bands/{id}/events { title, type, status, date, end, arrive, check, start, stop, venue, setlist, fee, paid, notes, rsvp{uid:oui|non|pe}, nc }
   bands/{id}/venues { name, address, contact, phone, mail, cap, notes }        bands/{id}/away  { from, to, why, uid }
   bands/{id}/talks  { title, text, state: open|done|arch, decision, nc, at }   bands/{id}/money { label, amount, date, tag, notes, event }
   bands/{id}/polls  { q, opts:[{id,t}], multi, closed, votes{uid:[idChoix]} }
   ===================================================================== */
const UI = { ev: 'next', aw: 'next', talk: 'open', mo: 'all', per: 'all', month: '' };
const EV_TYPES = { concert: 'Concert', repet: 'Répétition', autre: 'Autre' }, EV_STATUS = { ok: 'Confirmé', option: 'À confirmer', annule: 'Annulé' }, RSVP = [['oui', 'Oui'], ['non', 'Non'], ['pe', 'Peut-être']];
const opts = (o, cur) => Object.entries(o).map(([k, l]) => `<option value="${k}" ${k === cur ? 'selected' : ''}>${l}</option>`).join('');
const evEnd = e => e.end || e.date;
const upcoming = () => all('events').filter(e => evEnd(e) >= today()).sort((a, b) => (a.date + (a.start || '')).localeCompare(b.date + (b.start || '')));
const venueName = e => (RP.c.venues.get(e.venue) || {}).name || '';
const awayOn = (a, b) => all('away').filter(x => x.from <= b && x.to >= a && ((bandCur() || {}).members || []).includes(x.uid));
const rsvpHTML = e => `<div class="v2-seg three" role="group" aria-label="Ta réponse pour ${esc(e.title)}">${RSVP.map(([k, l]) => `<button data-rsvp="${e.id}:${k}" aria-pressed="${(e.rsvp || {})[AC.user.uid] === k}">${l}</button>`).join('')}</div>`;
const evTags = e => `<span class="v2-st ${e.type}">${EV_TYPES[e.type] || EV_TYPES.autre}</span>${e.status === 'ok' ? '' : `<span class="v2-st ${e.status}">${EV_STATUS[e.status]}</span>`}`;
const balance = () => all('money').reduce((n, m) => n + m.amount, 0);
const signed = n => (n > 0 ? '+' : '') + euro(n);
const toVote = () => all('polls').filter(p => !p.closed && !((p.votes || {})[AC.user.uid] || []).length);

/* ---------- Accueil du groupe : toutes les parties en tuiles, avec leur nombre ---------- */
ROUTES.accueil = { t: '', r: el => {
  if (!RP.ready) { el.innerHTML = rpWait(); return; }
  const b = bandCur(), n = k => all('songs').filter(s => s.state === k).length, next = partOn('agenda') ? upcoming().filter(e => e.status !== 'annule') : [], polls = partOn('sondages') ? toVote() : [];
  const tile = (h, i, l, c, k = '') => (!partOn(partOf(h)) ? '' : `<a class="v2-tile ${k}" href="#${h}">${ico(i)}<b>${l}</b><span class="mono">${c}</span></a>`), sec = (t, x) => (!x.some(Boolean) ? '' : `<section><h3>${t}</h3><div class="v2-tiles">${x.join('')}</div></section>`);
  const top = all('songs').filter(s => s.state === 'backlog' && rpScore(s) > 0).sort((x, y) => rpScore(y) - rpScore(x)).slice(0, 4);
  el.innerHTML = `<div class="v2-head home"><h2>${esc(b.name)}</h2>${RP.songs.size ? '' : `<button class="v2-btn main" data-home="add">${ico('plus')}Morceau</button>`}${isAdmin(b) ? `<button class="v2-btn" data-gr="opts">${ico('settings-2')}Options</button>` : ''}</div>
    ${next.length || polls.length ? `<section class="v2-next">${next.slice(0, 2).map(e => `<article><a href="#evenements/${e.id}"><time>${fmtDate(e.date)}${e.start ? ` · ${e.start}` : ''}</time><b>${esc(e.title)}</b><span class="v2-l2">${evTags(e)}${esc(venueName(e))}</span></a>${rsvpHTML(e)}</article>`).join('')}
      ${polls.slice(0, 2).map(p => `<article><a href="#sondages"><time>Sondage</time><b>${esc(p.q)}</b></a><a class="v2-btn" href="#sondages">Voter</a></article>`).join('')}</section>` : ''}
    ${sec('Répertoire', [tile('morceaux/approved', 'circle-check', 'Validés', n('approved'), 'approved'), tile('morceaux/working', 'guitar', 'En travail', n('working'), 'working'), tile('morceaux/backlog', 'lightbulb', 'Idées', n('backlog'), 'backlog'), tile('morceaux/rejected', 'circle-x', 'Refusés', n('rejected'), 'rejected'), tile('setlists', 'list-ordered', 'Setlists', all('setlists').filter(l => !l.archived).length), tile('auto', 'wand-sparkles', 'Setlists auto', RP.c.autos.size)])}
    ${sec('Concerts et répètes', [tile('evenements', 'ticket', 'Événements', next.length), tile('calendrier', 'calendar-days', 'Calendrier', new Date().toLocaleDateString('fr-FR', { month: 'short' })), tile('lieux', 'map-pin', 'Lieux', RP.c.venues.size), tile('dispos', 'calendar-x-2', 'Absences', all('away').filter(x => x.to >= today()).length)])}
    ${sec('Vie du groupe', [tile('membres', 'users', 'Membres', b.members.length), tile('discussions', 'messages-square', 'Discussions', all('talks').filter(t => t.state === 'open').length), tile('cagnotte', 'piggy-bank', 'Cagnotte', euro(balance())), tile('sondages', 'vote', 'Sondages', all('polls').filter(p => !p.closed).length), tile('etiquettes', 'tags', 'Étiquettes', rpTags().length)])}
    ${top.length ? `<section><h3>Idées les plus votées</h3><ul class="v2-rows">${top.map(s => `<li class="v2-row"><button class="v2-main" data-song="${s.id}">${artHTML(s)}<span class="v2-txt"><span class="v2-l1"><b>${esc(s.title)}</b> <span>${esc(s.artist)}</span></span></span></button>${voteHTML(s)}</li>`).join('')}</ul></section>` : ''}`;
} };

/* ---------- Événements ---------- */
const evLinks = cur => [['evenements', 'ticket', 'Liste'], ['calendrier', 'calendar-days', 'Calendrier'], ['dispos', 'calendar-x-2', 'Absences']].filter(x => x[0] !== cur).map(([h, i, l]) => `<a class="v2-link" href="#${h}">${ico(i)}${l}</a>`).join('');
const evRow = e => `<li class="v2-row ${e.status === 'annule' ? 'off' : ''}"><a class="v2-main" href="#evenements/${e.id}"><time class="v2-day" datetime="${e.date}"><b>${dayOf(e.date).getDate()}</b>${dayOf(e.date).toLocaleDateString('fr-FR', { month: 'short' })}</time><span class="v2-txt"><span class="v2-l1"><b>${esc(e.title)}</b></span>
  <span class="v2-l2">${evTags(e)}<span>${esc([dayOf(e.date).toLocaleDateString('fr-FR', { weekday: 'long' }) + (e.start ? ` ${e.start}` : ''), venueName(e)].filter(Boolean).join(' · '))}</span>${e.nc ? `<span class="v2-ico">${ico('message-square')}${e.nc}</span>` : ''}</span></span></a>${e.fee ? `<span class="v2-fee ${e.paid ? 'paid' : ''}">${euro(e.fee)}${e.paid ? '<small>payé</small>' : ''}</span>` : ''}</li>`;
ROUTES.evenements = { t: 'Événements', r: (el, id) => {
  if (!RP.ready) { el.innerHTML = rpWait(); return; }
  const e = id && RP.c.events.get(id); if (e) { eventPage(el, e); return; }
  const next = upcoming(), past = all('events').filter(x => evEnd(x) < today()).sort((a, b) => b.date.localeCompare(a.date)), rows = UI.ev === 'next' ? next : UI.ev === 'past' ? past : [...next, ...past];
  el.innerHTML = `${headHTML('Événements', `<button class="v2-btn main" data-ev="new">${ico('plus')}Événement</button>`, evLinks('evenements'))}
    ${pillsHTML('ev', UI.ev, [['next', 'À venir', next.length], ['past', 'Passés', past.length], ['all', 'Tous', RP.c.events.size]])}
    ${rows.length ? `<ul class="v2-rows">${rows.map(evRow).join('')}</ul>` : emptyHTML(UI.ev === 'past' ? 'Aucun événement passé.' : 'Rien de prévu. Ajoute un concert ou une répétition pour que chacun puisse répondre.')}`;
} };
function eventPage(el, e) {
  const l = RP.lists.get(e.setlist), v = RP.c.venues.get(e.venue), b = bandCur(), off = awayOn(e.date, evEnd(e)), times = [['Arrivée', e.arrive], ['Balance', e.check], ['Début', e.start], ['Fin', e.stop]].filter(x => x[1]);
  const said = RSVP.map(([k, t]) => [t, b.members.filter(u => (e.rsvp || {})[u] === k)]), none = b.members.filter(u => !(e.rsvp || {})[u]);
  el.innerHTML = `<div class="v2-crumb"><a class="v2-link back" href="#evenements">${ico('chevron-left')}Événements</a></div>
    <div class="v2-head"><h2>${esc(e.title)}</h2><button class="v2-btn" data-ev="edit">${ico('pencil')}Modifier</button></div><p class="v2-l2 lead">${evTags(e)}</p>
    <div class="v2-cards">
    <section class="v2-card"><h3>Date</h3><p class="cap">${fmtDate(e.date, true)}${e.end ? ` au ${fmtDate(e.end, true)}` : ''}</p>${times.length ? `<dl>${times.map(([k, t]) => `<div><dt>${k}</dt><dd class="mono">${t}</dd></div>`).join('')}</dl>` : ''}
      <div class="v2-acts"><a class="v2-btn" href="${esc(gcalURL(e))}" target="_blank" rel="noopener">${ico('calendar-plus')}Google Agenda</a><button class="v2-btn" data-ev="ics">Autre agenda (.ics)</button></div></section>
    <section class="v2-card"><h3>Réponses</h3>${rsvpHTML(e)}<ul class="v2-said">${said.filter(x => x[1].length).map(([t, u]) => `<li><b>${t}</b> ${u.map(x => esc(whoName(x))).join(', ')}</li>`).join('')}${none.length ? `<li class="dim"><b>Sans réponse</b> ${none.map(x => esc(whoName(x))).join(', ')}</li>` : ''}</ul>
      ${off.length ? `<p class="v2-warn">${ico('calendar-x-2')}<span>Absence ce jour-là : ${off.map(x => `${esc(whoName(x.uid))}${x.why ? ` (${esc(x.why)})` : ''}`).join(', ')}</span></p>` : ''}</section>
    ${v ? `<section class="v2-card"><h3>Lieu</h3><p><b>${esc(v.name)}</b></p>${v.address ? `<p class="dim">${esc(v.address)}</p>` : ''}<div class="v2-acts"><button class="v2-btn" data-venue="${v.id}">Voir la fiche</button><a class="v2-btn" href="${esc(mapURL(v))}" target="_blank" rel="noopener">${ico('map-pin')}Plan</a></div></section>` : ''}
    <section class="v2-card"><h3>Setlist</h3>${l ? `<p><b>${esc(l.name)}</b></p><p class="dim">${plural(listCount(l), 'titre')}${listDur(l) ? ` · ${fmtDur(listDur(l))}` : ''}</p><div class="v2-acts"><a class="v2-btn" href="#setlists/${l.id}">Ouvrir la setlist</a>${listCount(l) ? `<a class="v2-btn" href="#imprimer/${l.id}">${ico('printer')}Imprimer</a>` : ''}</div>` : '<p class="dim">Pas encore de setlist.</p><div class="v2-acts"><button class="v2-btn" data-ev="edit">Choisir une setlist</button></div>'}</section>
    ${e.fee ? `<section class="v2-card"><h3>Cachet</h3><p class="v2-big">${euro(e.fee)}</p><label class="v2-chk"><input type="checkbox" data-paid ${e.paid ? 'checked' : ''}>${partOn('cagnotte') ? 'Payé, à compter dans la cagnotte' : 'Payé'}</label></section>` : ''}
    ${e.notes ? `<section class="v2-card"><h3>Notes</h3><p class="pre">${esc(e.notes)}</p></section>` : ''}</div>
    ${comHTML(e.id)}<button class="v2-link danger" data-ev="del">Supprimer l'événement</button>`;
  comOn('events', e.id);
}
function openEvent(id, date) {
  const e = RP.c.events.get(id) || { type: 'concert', status: 'ok', date: date || today() }, t = (n, l) => field(l, `<input name="${n}" type="time" class="inp" value="${e[n] || ''}">`);
  const lists = Object.fromEntries([['', 'Aucune'], ...all('setlists').filter(l => !l.archived || l.id === e.setlist).sort((x, y) => (y.created || 0) - (x.created || 0)).map(l => [l.id, esc(l.name)])]);
  v2Open(`<h3>${id ? 'Modifier l\'événement' : 'Nouvel événement'}</h3><form data-form="event" data-id="${id || ''}" class="v2-grid" autocomplete="off">${field('Titre', `<input name="title" class="inp" required maxlength="100" value="${esc(e.title)}" placeholder="Concert au Music Hall">`, 'full')}
    ${field('Type', `<select name="type" class="inp">${opts(EV_TYPES, e.type)}</select>`)}${field('Statut', `<select name="status" class="inp">${opts(EV_STATUS, e.status)}</select>`)}
    ${field('Date', `<input name="date" type="date" class="inp" required value="${e.date}">`)}${field('Jusqu\'au (si plusieurs jours)', `<input name="end" type="date" class="inp" value="${e.end || ''}">`)}
    ${t('arrive', 'Arrivée')}${t('check', 'Balance')}${t('start', 'Début')}${t('stop', 'Fin')}
    ${field('Lieu', `<input name="venue" class="inp" list="evVenues" maxlength="80" value="${esc(venueName(e))}" placeholder="Nom de la salle"><datalist id="evVenues">${all('venues').map(v => `<option value="${esc(v.name)}">`).join('')}</datalist>`)}${field('Setlist', `<select name="setlist" class="inp">${opts(lists, e.setlist || '')}</select>`)}
    ${field('Cachet (€)', `<input name="fee" type="number" min="0" step="0.01" inputmode="decimal" class="inp" value="${e.fee || ''}">`)}<label class="v2-chk"><input type="checkbox" name="paid" ${e.paid ? 'checked' : ''}>Déjà payé</label>
    ${field('Notes', `<textarea name="notes" class="inp" rows="3" maxlength="2000">${esc(e.notes)}</textarea>`, 'full')}<p class="v2-err hidden full" role="alert"></p><button class="v2-btn main full">Enregistrer</button></form>`, 'Événement');
}
/* Cachet payé : une entrée de cagnotte liée à l'événement, sans doublon possible (identifiant fixe) */
function feeSync(id, e) {
  const ref = col('money').doc('ev-' + id), had = RP.c.money.get('ev-' + id);
  if (e.fee && e.paid) ref.set({ label: `Cachet : ${e.title}`, amount: e.fee, date: e.date, tag: 'Concert', notes: (had || {}).notes || '', event: id, created: (had || {}).created || Date.now(), by: (had || {}).by || AC.user.uid }).catch(rpFail);
  else if (had) ref.delete().catch(rpFail);
}
const formErr = (f, t) => { const p = $('.v2-err', f); p.textContent = t; p.classList.remove('hidden'); };
FORMS.event = (f, id) => {
  const d = Object.fromEntries(['title', 'type', 'status', 'date', 'end', 'arrive', 'check', 'start', 'stop', 'setlist', 'notes'].map(k => [k, val(f, k)]));
  if (d.end && d.end < d.date) { formErr(f, 'La date de fin est avant la date de début.'); return; }
  if (d.end === d.date) d.end = '';
  const name = val(f, 'venue'), v = name && all('venues').find(x => rpNorm(x.name) === rpNorm(name));
  d.venue = !name ? '' : v ? v.id : addDoc('venues', { name, address: '', contact: '', phone: '', mail: '', cap: 0, notes: '' });
  d.fee = Math.round((+val(f, 'fee') || 0) * 100) / 100; d.paid = !!(d.fee && f.elements.paid.checked);
  if (id) updDoc('events', id, d); else id = addDoc('events', { ...d, rsvp: { [AC.user.uid]: 'oui' }, nc: 0 });
  feeSync(id, d); v2Close(); go('evenements/' + id); toast('Événement enregistré');
};
/* Export vers un agenda : heure locale convertie, ou journée entière sans heure de début */
function evSpan(e) {
  const z = d => d.toISOString().replace(/[-:]|\.\d{3}/g, ''), day = (s, n) => { const d = dayOf(s); d.setDate(d.getDate() + n); return iso(d).replace(/-/g, ''); };
  const first = [e.arrive, e.check, e.start].filter(Boolean).sort()[0]; if (!first) return { all: true, a: day(e.date, 0), b: day(evEnd(e), 1) };
  const a = new Date(`${e.date}T${first}`), b = e.stop ? new Date(`${evEnd(e)}T${e.stop}`) : new Date(new Date(`${evEnd(e)}T${e.start || first}`).getTime() + 72e5); while (b <= a) b.setDate(b.getDate() + 1); // fin après minuit
  return { a: z(a), b: z(b) };
}
const evText = e => [EV_TYPES[e.type], e.arrive && `Arrivée ${e.arrive}`, e.check && `Balance ${e.check}`, e.start && `Début ${e.start}`, e.notes].filter(Boolean).join('\n');
const evWhere = e => { const v = RP.c.venues.get(e.venue); return v ? [v.name, v.address].filter(Boolean).join(', ') : ''; };
const gcalURL = e => { const s = evSpan(e); return `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: 'TEMPLATE', text: e.title, dates: `${s.a}/${s.b}`, details: evText(e), location: evWhere(e) })}`; };
const mapURL = v => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([v.name, v.address].filter(Boolean).join(' '))}`;
function evICS(e) {
  const s = evSpan(e), x = t => String(t).replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n'), p = s.all ? ';VALUE=DATE' : '';
  const t = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Le QG//Agenda//FR', 'BEGIN:VEVENT', `UID:${e.id}@le-qg`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d{3}/g, '')}`, `DTSTART${p}:${s.a}`, `DTEND${p}:${s.b}`, `SUMMARY:${x(e.title)}`, `LOCATION:${x(evWhere(e))}`, `DESCRIPTION:${x(evText(e))}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([t], { type: 'text/calendar' })); a.download = `${e.title.replace(/[^\p{L}\p{N} -]/gu, '').trim() || 'evenement'}.ics`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/* ---------- Calendrier du mois ---------- */
ROUTES.calendrier = { t: 'Calendrier', r: el => {
  if (!RP.ready) { el.innerHTML = rpWait(); return; }
  if (!UI.month) UI.month = today().slice(0, 7);
  const first = dayOf(UI.month + '-01'), d = new Date(first); d.setDate(1 - (first.getDay() + 6) % 7); const days = [];
  do { for (let i = 0; i < 7; i++) { days.push(iso(d)); d.setDate(d.getDate() + 1); } } while (iso(d).slice(0, 7) === UI.month);
  const month = all('events').filter(e => e.date.slice(0, 7) <= UI.month && evEnd(e).slice(0, 7) >= UI.month).sort((a, b) => a.date.localeCompare(b.date));
  el.innerHTML = `${headHTML('Calendrier', `<button class="v2-btn main" data-ev="new">${ico('plus')}Événement</button>`, evLinks('calendrier'))}
    <div class="v2-month"><button class="v2-btn sq" data-month="-1" aria-label="Mois précédent">${ico('chevron-left')}</button><b class="cap">${first.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}</b><button class="v2-btn sq" data-month="1" aria-label="Mois suivant">${ico('chevron-right')}</button>${UI.month === today().slice(0, 7) ? '' : '<button class="v2-btn" data-month="0">Aujourd\'hui</button>'}</div>
    <div class="v2-cal"><div class="dow" aria-hidden="true">${['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'].map(x => `<span>${x}</span>`).join('')}</div>${days.map(k => { const ev = all('events').filter(e => e.date <= k && evEnd(e) >= k && e.status !== 'annule'), off = awayOn(k, k);
      return `<div class="day ${k.slice(0, 7) === UI.month ? '' : 'out'} ${k === today() ? 'now' : ''}"><button data-day="${k}" aria-label="Ajouter un événement le ${fmtDate(k, true)}">${+k.slice(8)}</button>${ev.map(e => `<a class="v2-ev ${e.type}" href="#evenements/${e.id}" title="${esc(e.title)}"><span>${esc(e.title)}</span></a>`).join('')}${off.length ? `<span class="v2-ev away" title="Absence : ${off.map(x => esc(whoName(x.uid))).join(', ')}"><span>Absence : ${off.map(x => esc(whoName(x.uid))).join(', ')}</span></span>` : ''}</div>`; }).join('')}</div>
    <p class="v2-key"><span class="concert">Concert</span><span class="repet">Répétition</span><span class="autre">Autre</span><span class="away">Absence</span></p>
    ${month.length ? `<ul class="v2-rows only-s">${month.map(evRow).join('')}</ul>` : ''}`;
} };

/* ---------- Lieux ---------- */
ROUTES.lieux = { t: 'Lieux', r: el => {
  if (!RP.ready) { el.innerHTML = rpWait(); return; }
  const v = all('venues').sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  el.innerHTML = `${headHTML('Lieux', `<button class="v2-btn main" data-venue="">${ico('plus')}Lieu</button>`)}
    ${v.length ? `<ul class="v2-rows">${v.map(x => { const n = all('events').filter(e => e.venue === x.id).length; return `<li class="v2-row"><button class="v2-main" data-venue="${x.id}"><span class="v2-art">${ico('map-pin')}</span><span class="v2-txt"><span class="v2-l1"><b>${esc(x.name)}</b></span><span class="v2-l2">${esc([x.address, x.cap ? `${x.cap} places` : ''].filter(Boolean).join(' · '))}</span></span></button><span class="v2-l2">${n ? plural(n, 'événement') : ''}</span></li>`; }).join('')}</ul>` : emptyHTML('Garde ici les salles où vous jouez, avec leur contact et leurs infos pratiques.')}`;
} };
function openVenue(id) {
  const v = RP.c.venues.get(id) || {}, i = (n, l, x = '') => field(l, `<input name="${n}" class="inp" maxlength="160" value="${esc(v[n] || '')}" ${x}>`), used = id ? all('events').filter(e => e.venue === id).sort((a, b) => b.date.localeCompare(a.date)) : [];
  v2Open(`<h3>${id ? esc(v.name) : 'Nouveau lieu'}</h3>${id ? `<div class="v2-acts"><a class="v2-btn" href="${esc(mapURL(v))}" target="_blank" rel="noopener">${ico('map-pin')}Plan</a>${v.phone ? `<a class="v2-btn" href="tel:${esc(v.phone.replace(/[^+\d]/g, ''))}">${ico('phone')}Appeler</a>` : ''}${v.mail ? `<a class="v2-btn" href="mailto:${esc(v.mail)}">${ico('mail')}Écrire</a>` : ''}</div>` : ''}
    <form data-form="venue" data-id="${id || ''}" class="v2-grid" autocomplete="off">${field('Nom', `<input name="name" class="inp" required maxlength="80" value="${esc(v.name || '')}">`, 'full')}${field('Adresse', `<input name="address" class="inp" maxlength="200" value="${esc(v.address || '')}">`, 'full')}
    ${i('contact', 'Contact')}${field('Capacité', `<input name="cap" type="number" min="0" class="inp" value="${v.cap || ''}">`)}${i('phone', 'Téléphone', 'type="tel"')}${i('mail', 'E-mail', 'type="email"')}
    ${field('Notes', `<textarea name="notes" class="inp" rows="3" maxlength="2000" placeholder="Sono sur place, accès, parking…">${esc(v.notes)}</textarea>`, 'full')}<button class="v2-btn main full">Enregistrer</button></form>
    ${used.length ? `<h4>Événements ici</h4><ul class="v2-rows">${used.slice(0, 8).map(evRow).join('')}</ul>` : ''}${id ? `<button class="v2-link danger" data-del="venues:${id}">Supprimer ce lieu</button>` : ''}`, 'Lieu');
}
FORMS.venue = (f, id) => {
  const d = Object.fromEntries(['name', 'address', 'contact', 'phone', 'mail', 'notes'].map(k => [k, val(f, k)])); d.cap = +val(f, 'cap') || 0;
  if (id) updDoc('venues', id, d); else addDoc('venues', d); v2Close(); toast('Lieu enregistré');
};

/* ---------- Absences ---------- */
ROUTES.dispos = { t: 'Absences', r: el => {
  if (!RP.ready) { el.innerHTML = rpWait(); return; }
  const next = all('away').filter(x => x.to >= today()).sort((a, b) => a.from.localeCompare(b.from)), past = all('away').filter(x => x.to < today()).sort((a, b) => b.from.localeCompare(a.from)), rows = UI.aw === 'next' ? next : past;
  el.innerHTML = `${headHTML('Absences', `<button class="v2-btn main" data-away="">${ico('plus')}Absence</button>`, evLinks('dispos'))}${pillsHTML('aw', UI.aw, [['next', 'À venir', next.length], ['past', 'Passées', past.length]])}
    ${rows.length ? `<ul class="v2-rows">${rows.map(x => { const i = ((bandCur().info || {})[x.uid]) || {}, mine = x.uid === AC.user.uid, body = `${faceHTML(whoName(x.uid), i.p)}<span class="v2-txt"><span class="v2-l1"><b>${esc(whoName(x.uid))}</b>${x.why ? ` <span>${esc(x.why)}</span>` : ''}</span><span class="v2-l2">${x.from === x.to ? fmtDate(x.from) : `du ${fmtDate(x.from)} au ${fmtDate(x.to)}`}</span></span>`; return `<li class="v2-row">${mine ? `<button class="v2-main" data-away="${x.id}">${body}</button>` : `<span class="v2-main">${body}</span>`}</li>`; }).join('')}</ul>` : emptyHTML(UI.aw === 'next' ? 'Tout le monde est disponible. Indique tes absences pour qu\'aucun concert ne tombe dessus.' : 'Aucune absence passée.')}`;
} };
function openAway(id) {
  const a = RP.c.away.get(id) || { from: today(), to: '' };
  v2Open(`<h3>${id ? 'Mon absence' : 'Nouvelle absence'}</h3><form data-form="away" data-id="${id || ''}" class="v2-grid" autocomplete="off">${field('Du', `<input name="from" type="date" class="inp" required value="${a.from}">`)}${field('Au (inclus)', `<input name="to" type="date" class="inp" value="${a.to}">`)}${field('Raison, vue par le groupe', `<input name="why" class="inp" maxlength="100" value="${esc(a.why || '')}" placeholder="Vacances">`, 'full')}
    <p class="v2-err hidden full" role="alert"></p><button class="v2-btn main full">Enregistrer</button></form>${id ? `<button class="v2-link danger" data-del="away:${id}">Supprimer cette absence</button>` : ''}`, 'Absence');
}
FORMS.away = (f, id) => {
  const d = { from: val(f, 'from'), to: val(f, 'to') || val(f, 'from'), why: val(f, 'why'), uid: AC.user.uid }; if (d.to < d.from) { formErr(f, 'La date de fin est avant la date de début.'); return; }
  if (id) updDoc('away', id, d); else addDoc('away', d); v2Close();
  const hit = upcoming().filter(e => e.status !== 'annule' && e.date <= d.to && evEnd(e) >= d.from); toast(hit.length ? `Attention, tu as ${plural(hit.length, 'événement')} à ces dates` : 'Absence enregistrée');
};

/* ---------- Discussions ---------- */
const TALK = [['open', 'Ouvertes'], ['done', 'Résolues'], ['arch', 'Archivées']];
ROUTES.discussions = { t: 'Discussions', r: (el, id) => {
  if (!RP.ready) { el.innerHTML = rpWait(); return; }
  const t = id && RP.c.talks.get(id);
  if (t) {
    el.innerHTML = `<div class="v2-crumb"><a class="v2-link back" href="#discussions">${ico('chevron-left')}Discussions</a></div><div class="v2-head"><h2>${esc(t.title)}</h2>${t.state === 'open' ? '<button class="v2-btn main" data-tk="decide">Noter la décision</button>' : ''}</div>
      <p class="dim v2-by">${esc(whoName(t.by))}, ${fmtDate(iso(new Date(t.created)))}</p>${t.text ? `<p class="pre">${esc(t.text)}</p>` : ''}${t.decision ? `<section class="v2-card done"><h3>Décision</h3><p class="pre">${esc(t.decision)}</p></section>` : ''}
      ${comHTML(t.id)}<div class="v2-acts">${t.state === 'open' ? '' : '<button class="v2-btn" data-tk="open">Rouvrir</button>'}${t.state === 'arch' ? '' : '<button class="v2-btn" data-tk="arch">Archiver</button>'}<button class="v2-btn" data-tk="edit">Modifier</button></div>`;
    comOn('talks', t.id); return;
  }
  const n = k => all('talks').filter(x => x.state === k).length, rows = all('talks').filter(x => x.state === UI.talk).sort((a, b) => (b.at || b.created) - (a.at || a.created));
  el.innerHTML = `${headHTML('Discussions', `<button class="v2-btn main" data-tk="new">${ico('plus')}Discussion</button>`)}${pillsHTML('talk', UI.talk, TALK.map(([k, l]) => [k, l, n(k)]))}
    ${rows.length ? `<ul class="v2-rows">${rows.map(x => `<li class="v2-row"><a class="v2-main" href="#discussions/${x.id}"><span class="v2-art">${ico(x.state === 'done' ? 'check' : 'messages-square')}</span><span class="v2-txt"><span class="v2-l1"><b>${esc(x.title)}</b></span><span class="v2-l2">${x.decision ? esc(x.decision.slice(0, 90)) : `${esc(whoName(x.by))}, ${fmtDate(iso(new Date(x.created)))}`}</span></span></a>${x.nc ? `<span class="v2-ico v2-l2">${ico('message-square')}${x.nc}</span>` : ''}</li>`).join('')}</ul>` : emptyHTML(UI.talk === 'open' ? 'Aucune discussion ouverte. Lances-en une quand il faut décider ensemble : un cachet, une date, l\'ordre d\'un set.' : 'Rien ici.')}`;
} };
function openTalk(id) {
  const t = RP.c.talks.get(id) || {};
  v2Open(`<h3>${id ? 'Modifier la discussion' : 'Nouvelle discussion'}</h3><form data-form="talk" data-id="${id || ''}" autocomplete="off">${field('Sujet', `<input name="title" class="inp" required maxlength="120" value="${esc(t.title || '')}">`)}${field('Détails', `<textarea name="text" class="inp" rows="5" maxlength="4000">${esc(t.text)}</textarea>`)}<button class="v2-btn main wide">${id ? 'Enregistrer' : 'Lancer la discussion'}</button></form>${id ? `<button class="v2-link danger" data-del="talks:${id}">Supprimer la discussion</button>` : ''}`, 'Discussion');
}
FORMS.talk = (f, id) => { const d = { title: val(f, 'title'), text: val(f, 'text') }; if (id) updDoc('talks', id, d); else id = addDoc('talks', { ...d, state: 'open', decision: '', nc: 0, at: Date.now() }); v2Close(); go('discussions/' + id); };
FORMS.decide = (f, id) => { updDoc('talks', id, { decision: val(f, 'decision'), state: 'done', at: Date.now() }); v2Close(); toast('Décision notée'); };

/* ---------- Cagnotte ---------- */
ROUTES.cagnotte = { t: 'Cagnotte', r: el => {
  if (!RP.ready) { el.innerHTML = rpWait(); return; }
  const from = UI.per === 'month' ? today().slice(0, 7) : UI.per === 'year' ? today().slice(0, 4) : '', per = all('money').filter(m => m.date.startsWith(from)), sum = s => per.filter(m => m.amount * s > 0).reduce((n, m) => n + m.amount, 0);
  const rows = per.filter(m => UI.mo === 'all' || (UI.mo === 'in') === (m.amount > 0)).sort((a, b) => b.date.localeCompare(a.date) || b.created - a.created), due = !partOn('agenda') ? [] : all('events').filter(e => e.fee && !e.paid && e.status === 'ok' && evEnd(e) < today());
  el.innerHTML = `${headHTML('Cagnotte', `<button class="v2-btn main" data-money="">${ico('plus')}Opération</button>`)}
    <div class="v2-sums"><div><span>Solde</span><b>${euro(balance())}</b></div><div><span>Entrées</span><b class="in">${signed(sum(1))}</b></div><div><span>Dépenses</span><b class="out">${euro(sum(-1))}</b></div></div>
    ${due.length ? `<p class="v2-warn">${ico('clock')}<span>Cachet à recevoir : ${due.map(e => `<a href="#evenements/${e.id}">${esc(e.title)} (${euro(e.fee)})</a>`).join(', ')}</span></p>` : ''}
    <div class="v2-bar">${pillsHTML('mo', UI.mo, [['all', 'Tout'], ['in', 'Entrées'], ['out', 'Dépenses']])}<select class="inp" data-per aria-label="Période">${opts({ all: 'Depuis le début', year: 'Cette année', month: 'Ce mois-ci' }, UI.per)}</select></div>
    ${rows.length ? `<ul class="v2-rows">${rows.map(m => `<li class="v2-row"><button class="v2-main" data-money="${m.id}"><span class="v2-art">${ico(m.amount > 0 ? 'arrow-down-left' : 'arrow-up-right')}</span><span class="v2-txt"><span class="v2-l1"><b>${esc(m.label)}</b></span><span class="v2-l2">${m.tag ? tagHTML(m.tag) : ''}${fmtDate(m.date)} · ${esc(whoName(m.by))}</span></span></button><span class="v2-fee ${m.amount > 0 ? 'in' : 'out'}">${signed(m.amount)}</span></li>`).join('')}</ul>` : emptyHTML(RP.c.money.size ? 'Aucune opération sur cette période.' : 'Note ici les cachets reçus et les dépenses du groupe pour connaître le solde à tout moment.')}`;
} };
function openMoney(id) {
  const m = RP.c.money.get(id) || { date: today(), amount: -1 }, auto = m.event && partOn('agenda') && RP.c.events.has(m.event), tags = [...new Set(['Concert', 'Matériel', 'Studio', 'Transport', ...all('money').map(x => x.tag).filter(Boolean)])];
  if (auto) { v2Open(`<h3>${esc(m.label)}</h3><p class="v2-big in">${signed(m.amount)}</p><p class="dim">${fmtDate(m.date, true)}</p><p>Cette entrée suit le cachet de l'événement : modifie-la depuis l'événement.</p><div class="v2-acts"><a class="v2-btn main" href="#evenements/${m.event}" data-dlg-link>Voir l'événement</a></div>`, 'Opération'); return; }
  v2Open(`<h3>${id ? 'Modifier l\'opération' : 'Nouvelle opération'}</h3><form data-form="money" data-id="${id || ''}" class="v2-grid" autocomplete="off"><div class="v2-seg two full" role="group" aria-label="Sens">${[['out', 'Dépense', m.amount <= 0], ['in', 'Entrée', m.amount > 0]].map(([k, l, on]) => `<label><input type="radio" name="dir" value="${k}" ${on ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
    ${field('Libellé', `<input name="label" class="inp" required maxlength="100" value="${esc(m.label || '')}" placeholder="Cordes, location du studio…">`, 'full')}${field('Montant (€)', `<input name="amount" type="number" min="0.01" step="0.01" inputmode="decimal" class="inp" required value="${id ? Math.abs(m.amount) : ''}">`)}${field('Date', `<input name="date" type="date" class="inp" required value="${m.date}">`)}
    ${field('Catégorie', `<input name="tag" class="inp" list="moTags" maxlength="30" value="${esc(m.tag || '')}"><datalist id="moTags">${tags.map(t => `<option value="${esc(t)}">`).join('')}</datalist>`, 'full')}${field('Notes', `<textarea name="notes" class="inp" rows="2" maxlength="1000">${esc(m.notes)}</textarea>`, 'full')}
    <button class="v2-btn main full">Enregistrer</button></form>${id ? `<button class="v2-link danger" data-del="money:${id}">Supprimer l'opération</button>` : ''}`, 'Opération');
}
FORMS.money = (f, id) => { const d = { label: val(f, 'label'), amount: Math.round(+val(f, 'amount') * 100) / 100 * (f.elements.dir.value === 'in' ? 1 : -1), date: val(f, 'date'), tag: val(f, 'tag'), notes: val(f, 'notes') }; if (id) updDoc('money', id, d); else addDoc('money', d); v2Close(); toast('Opération enregistrée'); };

/* ---------- Sondages ---------- */
ROUTES.sondages = { t: 'Sondages', r: el => {
  if (!RP.ready) { el.innerHTML = rpWait(); return; }
  const l = all('polls').sort((a, b) => !!a.closed - !!b.closed || b.created - a.created), members = bandCur().members;
  el.innerHTML = `${headHTML('Sondages', `<button class="v2-btn main" data-poll="new">${ico('plus')}Sondage</button>`)}
    ${l.map(p => { const votes = Object.entries(p.votes || {}).filter(([u, v]) => v.length && members.includes(u)), mine = (p.votes || {})[AC.user.uid] || [], top = Math.max(1, ...p.opts.map(o => votes.filter(v => v[1].includes(o.id)).length)); return `<section class="v2-card poll ${p.closed ? 'off' : ''}"><h3>${esc(p.q)}</h3><p class="dim">${p.closed ? 'Terminé' : p.multi ? 'Plusieurs choix possibles' : 'Un seul choix'} · ${votes.length} sur ${plural(members.length, 'membre')} ${votes.length > 1 ? 'ont' : 'a'} voté</p>
      ${p.opts.map(o => { const w = votes.filter(v => v[1].includes(o.id)); return `<button class="v2-opt" data-opt="${p.id}:${o.id}" aria-pressed="${mine.includes(o.id)}" ${p.closed ? 'disabled' : ''} style="--w:${w.length / top}"><span>${esc(o.t)}</span><small>${w.map(([u]) => esc(whoName(u))).join(', ')}</small><b class="mono">${w.length}</b></button>`; }).join('')}
      <div class="v2-acts"><button class="v2-btn" data-poll-end="${p.id}">${p.closed ? 'Rouvrir' : 'Terminer'}</button>${p.by === AC.user.uid || isAdmin(bandCur()) ? `<button class="v2-btn ghost" data-del="polls:${p.id}">Supprimer</button>` : ''}</div></section>`; }).join('') || emptyHTML('Pose une question au groupe : chacun vote, et le résultat se met à jour en direct.')}`;
} };
function openPoll() {
  v2Open(`<h3>Nouveau sondage</h3><form data-form="poll" autocomplete="off">${field('Question', '<input name="q" class="inp" required maxlength="160" placeholder="Quel jour pour la prochaine répète ?">')}${field('Choix, un par ligne', '<textarea name="opts" class="inp" rows="4" required placeholder="Jeudi soir&#10;Samedi après-midi"></textarea>')}
    <label class="v2-chk"><input type="checkbox" name="multi">Plusieurs choix possibles</label><p class="v2-err hidden" role="alert"></p><button class="v2-btn main wide">Lancer le sondage</button></form>`, 'Nouveau sondage');
}
FORMS.poll = f => {
  const o = [...new Set(val(f, 'opts').split('\n').map(x => x.trim().slice(0, 120)).filter(Boolean))].slice(0, 12); if (o.length < 2) { formErr(f, 'Écris au moins deux choix, un par ligne.'); return; }
  addDoc('polls', { q: val(f, 'q'), opts: o.map((t, i) => ({ id: 'o' + i, t })), multi: f.elements.multi.checked, closed: false, votes: {} }); v2Close();
};
function pollVote(id, o) { const p = RP.c.polls.get(id), mine = (p.votes || {})[AC.user.uid] || [], has = mine.includes(o); updDoc('polls', id, { [`votes.${AC.user.uid}`]: has ? mine.filter(x => x !== o) : p.multi ? [...mine, o] : [o] }); }

/* ---------- Étiquettes ---------- */
ROUTES.etiquettes = { t: 'Étiquettes', r: el => {
  if (!RP.ready) { el.innerHTML = rpWait(); return; }
  const t = rpTags();
  el.innerHTML = `${headHTML('Étiquettes')}${t.length ? `<ul class="v2-rows">${t.map(x => `<li class="v2-row"><button class="v2-main" data-tag-open="${esc(x)}"><span class="v2-txt"><span>${tagHTML(x)}</span></span><span class="v2-l2">${plural(all('songs').filter(s => (s.tags || []).includes(x)).length, 'morceau')}</span></button><button class="v2-btn sq ghost" data-tag-edit="${esc(x)}" aria-label="Renommer ${esc(x)}">${ico('pencil')}</button><button class="v2-btn sq ghost" data-tag-del="${esc(x)}" aria-label="Supprimer ${esc(x)}">${ico('trash-2')}</button></li>`).join('')}</ul>` : emptyHTML('Aucune étiquette. Ajoutes-en depuis la fiche d\'un morceau, par exemple « rappel » ou « reprise ».', '<a class="v2-btn" href="#morceaux">Voir les morceaux</a>')}`;
} };
function tagSet(old, neu) { const b = AC.db.batch(); all('songs').filter(s => (s.tags || []).includes(old)).forEach(s => b.update(rpSongs().doc(s.id), { tags: [...new Set(s.tags.map(t => (t === old ? neu : t)).filter(Boolean))] })); all('autos').forEach(a => ['tag', 'noTag'].forEach(k => { if (a[k] === old) b.update(col('autos').doc(a.id), { [k]: neu }); })); b.commit().catch(rpFail); }
FORMS.tag = (f, old) => { const n = val(f, 'name').replace(/,/g, ' ').trim(); if (n && n !== old) tagSet(old, n); v2Close(); };
FORMS.band = f => { AC.db.collection('bands').doc(AC.cur).update({ name: val(f, 'name'), off: PARTS.map(x => x[0]).filter(k => !f.elements[k].checked) }).catch(rpFail); v2Close(); toast('Options enregistrées'); };

function bindVie() {
  document.addEventListener('click', e => {
    const lk = e.target.closest('#v2Dlg a[href^="#"]'); if (lk) { v2Close(); return; }
    const b = e.target.closest('button'); if (!b || b.disabled) return; const d = b.dataset, id = route().id;
    if (d.pill) { const [k, v] = d.pill.split(':'); UI[k] = v; render(); }
    else if (d.home) openAdd();
    else if (d.rsvp) { const [i, v] = d.rsvp.split(':'), same = ((RP.c.events.get(i) || {}).rsvp || {})[AC.user.uid] === v; updDoc('events', i, { [`rsvp.${AC.user.uid}`]: same ? firebase.firestore.FieldValue.delete() : v }); }
    else if (d.ev === 'new') openEvent(); else if (d.ev === 'edit') openEvent(id); else if (d.ev === 'ics') evICS(RP.c.events.get(id));
    else if (d.ev === 'del') armConfirm(b, 'Confirmer la suppression ?', () => { if (RP.c.money.has('ev-' + id)) col('money').doc('ev-' + id).update({ event: '' }).catch(rpFail); delDoc('events', id); go('evenements'); toast('Événement supprimé'); }); // le cachet déjà reçu reste dans la cagnotte
    else if (d.month) { const x = d.month === '0' ? new Date() : dayOf(UI.month + '-01'); x.setMonth(x.getMonth() + +d.month); UI.month = iso(x).slice(0, 7); render(); }
    else if (d.day) openEvent('', d.day);
    else if (d.venue !== undefined) openVenue(d.venue);
    else if (d.away !== undefined) openAway(d.away);
    else if (d.money !== undefined) openMoney(d.money);
    else if (d.del) armConfirm(b, 'Confirmer la suppression ?', () => { const [n, i] = d.del.split(':'); delDoc(n, i); v2Close(); if (n === 'talks') go('discussions'); });
    else if (d.tk === 'new') openTalk(); else if (d.tk === 'edit') openTalk(id); else if (d.tk === 'open') updDoc('talks', id, { state: 'open' }); else if (d.tk === 'arch') { updDoc('talks', id, { state: 'arch' }); toast('Discussion archivée'); }
    else if (d.tk === 'decide') v2Open(`<h3>Qu'avez-vous décidé ?</h3><form data-form="decide" data-id="${id}">${field('Décision', '<textarea name="decision" class="inp" rows="3" required maxlength="1000"></textarea>')}<button class="v2-btn main wide">Enregistrer la décision</button></form>`, 'Décision');
    else if (d.poll) openPoll(); else if (d.opt) pollVote(...d.opt.split(':')); else if (d.pollEnd) updDoc('polls', d.pollEnd, { closed: !RP.c.polls.get(d.pollEnd).closed });
    else if (d.tagOpen) { RP.tag = d.tagOpen; go('morceaux/all'); }
    else if (d.tagEdit) v2Open(`<h3>Renommer l'étiquette</h3><form data-form="tag" data-id="${esc(d.tagEdit)}">${field('Nom', `<input name="name" class="inp" required maxlength="30" value="${esc(d.tagEdit)}">`)}<button class="v2-btn main wide">Renommer</button></form>`, 'Étiquette');
    else if (d.tagDel) armConfirm(b, 'Sûr ?', () => tagSet(d.tagDel, ''));
  });
  document.addEventListener('change', e => {
    if (e.target.dataset.per !== undefined) { UI.per = e.target.value; render(); }
    else if (e.target.dataset.paid !== undefined) { const id = route().id, paid = e.target.checked; e.target.blur(); updDoc('events', id, { paid }); feeSync(id, { ...RP.c.events.get(id), paid }); if (partOn('cagnotte')) toast(paid ? 'Cachet ajouté à la cagnotte' : 'Cachet retiré de la cagnotte'); }
  });
}
