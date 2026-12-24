// Parle à la page ouverte dans l'appli par les outils de développement de Chrome
const quoi = process.argv[2], onglets = async () => (await (await fetch('http://127.0.0.1:9222/json')).json()).filter(t => t.type === 'page');
const dire = (t, x) => console.log(`[${t}]`, JSON.stringify(x));
async function js(t, code) {
  const w = new WebSocket(t.webSocketDebuggerUrl); await new Promise((ok, ko) => { w.onopen = ok; w.onerror = ko; });
  const r = await new Promise(ok => { w.onmessage = m => ok(JSON.parse(m.data)); w.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: code, awaitPromise: true, returnByValue: true, userGesture: true } })); setTimeout(() => ok({ delai: true }), 15000); });
  w.close(); return r.result ? (r.result.exceptionDetails || r.result.result.value) : r;
}
try {
  const l = await onglets(), qg = l.find(t => t.url.includes('naaxel.github.io/qg/')); dire('onglets', l.map(t => t.url.slice(0, 110)));
  if (!qg) throw Error('page du QG absente');
  if (quoi === 'etat') dire('état', await js(qg, `(async()=>({titre:document.title,origine:document.referrer,plein:matchMedia('(display-mode: standalone)').matches,reseau:navigator.onLine,sw:!!navigator.serviceWorker.controller,caches:await caches.keys(),bandeau:document.querySelector('#net').innerText,pret:AC.ready,message:AC.msg,taille:[innerWidth,innerHeight]}))()`));
  if (quoi === 'google') {
    await js(qg, `document.querySelector('[data-lg=google]').click()`); await new Promise(r => setTimeout(r, 12000));
    for (const t of await onglets()) if (t.id !== qg.id) dire('fenêtre', { url: t.url.slice(0, 160), ...(await js(t, `({titre:document.title,parent:!!window.opener,texte:document.body.innerText.slice(0,200)})`)) });
  }
  if (quoi === 'fermer') for (const t of l) if (t.id !== qg.id) dire('fermeture', await js(t, `window.close()`) ?? 'demandée');
  if (quoi === 'invitation') dire('invitation gardée', await js(qg, `localStorage.getItem('st_join')`));
} catch (e) { dire('erreur', String(e)); }
