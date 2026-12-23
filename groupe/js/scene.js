/* Mode scène : un morceau par écran, en grand, avec un clic au tempo */
const ST = { on: false, list: [], i: 0, size: Number(store.get('st_stage_size', '1')) || 1, n: 0, pos: -1, lock: null };
const CK = { ctx: null, timer: 0, next: 0, beat: 0, wait: [] };
const metaOf = s => { const v = s.view || {}; return [s.timeSignature, s.bpm ? `${s.bpm} BPM` : '', keyShort(keyOf(s.key, v.t || 0)), v.capo ? `capo ${v.capo}` : ''].filter(Boolean).join(' · '); };
function gridHTML(s, z) {
  const v = s.view || {}, n = (v.t || 0) - (v.capo || 0); let k = 0;
  return (s.sections || []).map(x => `<div class="st-sec"><h4 style="font-size:calc(${z} * clamp(.75rem,2.6vw,1.1rem))">${esc(x.name)}</h4><div class="st-grid">${(x.bars || []).map(b => `<div class="st-bar" data-stb="${k++}" style="font-size:calc(${z} * clamp(.95rem,4.1vw,2.3rem))">${barChords(b).map(c => `<span>${esc(xpose(c, n))}</span>`).join('') || '—'}</div>`).join('')}</div></div>`).join('');
}
async function openStage(songs, start) {
  if (!songs.length) { toast('Ajoute d\'abord des morceaux à la setlist'); return; }
  ST.list = songs; ST.i = clamp(start || 0, 0, songs.length - 1); ST.on = true; $('#stage').hidden = false; document.body.classList.add('noscroll');
  try { document.documentElement.requestFullscreen?.().catch(() => {}); ST.lock = await navigator.wakeLock?.request('screen'); } catch (e) {}
  renderStage();
}
function closeStage() { ST.on = false; clickStop(); $('#stage').hidden = true; document.body.classList.remove('noscroll'); try { ST.lock?.release(); ST.lock = null; if (document.fullscreenElement) document.exitFullscreen(); } catch (e) {} }
function stageGo(d) { const n = ST.i + d; if (n < 0 || n >= ST.list.length) return; clickStop(); ST.i = n; renderStage(); }
function renderStage() {
  const s = ST.list[ST.i], z = ST.size, nx = ST.list[ST.i + 1], grid = (s.sections || []).length;
  $('#stPos').textContent = `${ST.i + 1}/${ST.list.length}`; $('#stTitle').textContent = s.title; $('#stMeta').textContent = [s.artist, metaOf(s)].filter(Boolean).join(' · ');
  $('#stClick').disabled = !s.bpm; $('#stPrev').disabled = !ST.i; $('#stNext').disabled = !nx;
  $('#stBody').innerHTML = `${grid ? '' : `<div class="st-solo" style="font-size:calc(${z} * clamp(2rem,9vw,5rem))">${esc(s.title)}</div>`}${s.notes ? `<p class="st-notes" style="font-size:calc(${z} * clamp(1rem,3vw,1.4rem))">${esc(s.notes)}</p>` : ''}${gridHTML(s, z)}
    ${nx ? `<button class="v2-btn wide st-next" data-st="1">Suivant : ${esc(nx.title)}</button>` : '<p class="dim st-end">Fin de la setlist</p>'}`;
  ST.n = $$('#stBody [data-stb]').length; ST.pos = -1; $('#stBody').scrollTo(0, 0); clickLabel();
}
/* Clic : programmé un peu en avance sur l'horloge audio, donc régulier */
function clickLabel() { const on = !!CK.timer; $('#stClick').textContent = on ? 'Stop' : 'Clic'; $('#stClick').setAttribute('aria-pressed', on); }
function clickStart() {
  const s = ST.list[ST.i], per = clamp(parseInt(s.timeSignature) || 4, 2, 12), dt = 60 / s.bpm; clickStop();
  CK.ctx = CK.ctx || new (window.AudioContext || window.webkitAudioContext)(); CK.ctx.resume(); CK.next = CK.ctx.currentTime + .1; CK.beat = 0; ST.pos = -1;
  const tick = () => { while (CK.next < CK.ctx.currentTime + .15) {
    const one = CK.beat % per === 0, o = CK.ctx.createOscillator(), g = CK.ctx.createGain(), t = CK.next;
    o.frequency.value = one ? 1500 : 1000; g.gain.setValueAtTime(one ? .6 : .35, t); g.gain.exponentialRampToValueAtTime(.001, t + .045); o.connect(g).connect(CK.ctx.destination); o.start(t); o.stop(t + .05);
    if (one && ST.n) CK.wait.push(setTimeout(() => { ST.pos = (ST.pos + 1) % ST.n; $$('#stBody .st-bar.on').forEach(x => x.classList.remove('on')); const el = $(`#stBody [data-stb="${ST.pos}"]`); if (el) { el.classList.add('on'); el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } }, Math.max(0, (t - CK.ctx.currentTime) * 1000)));
    CK.beat++; CK.next += dt; } };
  CK.timer = setInterval(tick, 40); tick(); clickLabel();
}
function clickStop() { clearInterval(CK.timer); CK.timer = 0; CK.wait.forEach(clearTimeout); CK.wait = []; $$('#stBody .st-bar.on').forEach(x => x.classList.remove('on')); clickLabel(); }
function bindStage() {
  const size = d => { ST.size = +clamp(ST.size + d, .6, 2).toFixed(2); store.set('st_stage_size', ST.size); renderStage(); };
  $('#stage').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'stClose') closeStage(); else if (b.id === 'stPrev') stageGo(-1); else if (b.id === 'stNext' || b.dataset.st) stageGo(1);
    else if (b.id === 'stBigger') size(.15); else if (b.id === 'stSmaller') size(-.15); else if (b.id === 'stClick') { CK.timer ? clickStop() : clickStart(); }
  });
  document.addEventListener('keydown', e => { // pédalier Bluetooth ou clavier
    if (!ST.on) return; const k = e.key;
    if (['ArrowRight', 'PageDown', 'ArrowDown'].includes(k)) stageGo(1); else if (['ArrowLeft', 'PageUp', 'ArrowUp'].includes(k)) stageGo(-1); else if (k === 'Escape') closeStage(); else if (k === ' ') { if (!$('#stClick').disabled) $('#stClick').click(); } else return;
    e.preventDefault(); e.stopPropagation();
  }, true);
  let x = 0, y = 0;
  $('#stBody').addEventListener('touchstart', e => { x = e.touches[0].clientX; y = e.touches[0].clientY; }, { passive: true });
  $('#stBody').addEventListener('touchend', e => { const dx = e.changedTouches[0].clientX - x, dy = e.changedTouches[0].clientY - y; if (Math.abs(dx) > 90 && Math.abs(dy) < 60) stageGo(dx < 0 ? 1 : -1); }, { passive: true });
}
