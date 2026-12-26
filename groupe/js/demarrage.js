/* Démarrage : liaisons, première page, appli installable */
bindComptes(); bindRepertoire(); bindStage(); bindVie(); bindPistes(); bindImpression(); bindAdmin(); bindEleves(); render();
addEventListener('hashchange', () => {
  const m = /^#rejoindre=([a-z0-9]+)$/.exec(location.hash); // lien d'invitation ouvert dans l'appli déjà lancée
  if (m) { store.set('st_join', m[1]); history.replaceState(null, '', '#accueil'); if (AC.bandsReady) acctJoin(); }
  render();
});
document.addEventListener('focusout', () => setTimeout(() => { if (RP.dirty && view() !== 'setlists' && !/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) render(); }, 200));
/* Hors connexion : Firestore garde les données et les changements sur l'appareil, puis envoie tout au retour du réseau */
function netBar(txt) { const n = $('#net'); n.hidden = !txt; n.innerHTML = txt ? `${ico(navigator.onLine ? 'refresh-cw' : 'wifi-off')}<span>${txt}</span>` : ''; icons(); }
const netOff = () => netBar(AC.user ? 'Hors connexion : tu peux tout consulter et modifier, ce sera envoyé au retour du réseau.' : AC.ready ? 'Pas de connexion internet : il en faut une pour entrer dans ton compte.' : 'Hors connexion');
addEventListener('offline', netOff);
addEventListener('online', () => {
  if (AC.bandsReady) acctJoin();
  if (!AC.db || !AC.user) { netBar(''); return; }
  netBar('Connexion revenue, envoi de tes changements…'); AC.db.waitForPendingWrites().catch(() => {}).then(() => { if (navigator.onLine) netBar(''); });
});
if (!navigator.onLine) netOff();
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.addEventListener('controllerchange', () => { artKeep.k = ''; if (RP.ready) artKeep(); }); // première visite ou nouvelle version
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
