/* Démarrage : liaisons, première page, appli installable */
bindComptes(); bindRepertoire(); bindStage(); bindVie(); bindPistes(); bindImpression(); bindAdmin(); render();
addEventListener('hashchange', () => {
  const m = /^#rejoindre=([a-z0-9]+)$/.exec(location.hash); // lien d'invitation ouvert dans l'appli déjà lancée
  if (m) { store.set('st_join', m[1]); history.replaceState(null, '', '#accueil'); if (AC.bandsReady) acctJoin(); }
  render();
});
document.addEventListener('focusout', () => setTimeout(() => { if (RP.dirty && view() !== 'setlists' && !/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) render(); }, 200));
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
