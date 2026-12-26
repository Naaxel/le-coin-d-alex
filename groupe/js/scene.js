/* Mode scène : un morceau par écran, en grand, avec un clic au tempo */
const ST = { on: false, list: [], i: 0, size: Number(store.get('st_stage_size', '1')) || 1, lock: null };
const CK = { ctx: null, timer: 0, next: 0, beat: 0 };
async function openStage(songs) {
  if (!songs.length) { toast('Ajoute d\'abord des morceaux à la setlist'); return; }
  ST.list = songs; ST.i = 0; ST.on = true; $('#stage').hidden = false; document.body.classList.add('noscroll'); btStop(); renderStage(); btPrepare(songs);
  try { if (!navigator.standalone) document.documentElement.requestFullscreen?.().catch(() => {}); ST.lock = await navigator.wakeLock?.request('screen'); if (!ST.on) ST.lock?.release(); } catch (e) {}
}
function closeStage() { ST.on = false; clickStop(); btStop(); $('#stage').hidden = true; document.body.classList.remove('noscroll'); try { ST.lock?.release(); ST.lock = null; if (document.fullscreenElement) document.exitFullscreen(); } catch (e) {} }
function stageGo(d) { const n = ST.i + d; if (n < 0 || n >= ST.list.length) return; clickStop(); btStop(); ST.i = n; renderStage(); }
function renderStage() {
  const s = ST.list[ST.i], z = ST.size, nx = ST.list[ST.i + 1], kit = kitOf(s), chg = kitText(kit, ST.i ? kitOf(ST.list[ST.i - 1]) : undefined), next = nx ? kitText(kitOf(nx), kit) : '';
  $('#stPos').textContent = `${ST.i + 1}/${ST.list.length}`; $('#stTitle').textContent = s.title; $('#stMeta').textContent = [s.artist, s.bpm ? `${s.bpm} BPM` : '', keyShort(s.key)].filter(Boolean).join(' · ');
  $('#stClick').disabled = !s.bpm; $('#stPrev').disabled = !ST.i; $('#stNext').disabled = !nx;
  $('#stBody').innerHTML = `${chg || kitText(kit) ? `<p class="st-tune${chg ? ' chg' : ''}">${esc(chg || kitText(kit))}</p>` : ''}<div class="st-solo" style="font-size:calc(${z} * clamp(2rem,9vw,5rem))">${esc(s.title)}</div><div id="stBt"></div>${s.notes ? `<p class="st-notes" style="font-size:calc(${z} * clamp(1rem,3vw,1.4rem))">${esc(s.notes)}</p>` : ''}
    ${nx ? `<button class="v2-btn wide st-next" data-st="1"><span>Suivant : ${esc(nx.title)}${next ? `<b>${esc(next)}</b>` : ''}</span></button>` : '<p class="dim st-end">Fin de la setlist</p>'}`;
  $('#stBody').scrollTo(0, 0); clickLabel(); btDraw();
}
/* Clic : programmé un peu en avance sur l'horloge audio, donc régulier */
function clickLabel() { const on = !!CK.timer; $$('#stClick, [data-clic]').forEach(b => { b.textContent = on ? 'Stop' : b.dataset.clic || 'Clic'; b.setAttribute('aria-pressed', on); }); }
function clickCtx() { CK.ctx = CK.ctx || new (window.AudioContext || window.webkitAudioContext)(); CK.ctx.resume(); return CK.ctx; }
function clickStart(bpm) {
  const dt = 60 / bpm; clickStop(); BT.a.pause(); EXO.stop(); // l'un ou l'autre : le clic n'est pas calé sur la backing track
  CK.next = clickCtx().currentTime + .1; CK.beat = 0;
  const tick = () => { while (CK.next < CK.ctx.currentTime + .15) {
    const one = CK.beat % 4 === 0, o = CK.ctx.createOscillator(), g = CK.ctx.createGain(), t = CK.next;
    o.frequency.value = one ? 1500 : 1000; g.gain.setValueAtTime(one ? .6 : .35, t); g.gain.exponentialRampToValueAtTime(.001, t + .045); o.connect(g).connect(CK.ctx.destination); o.start(t); o.stop(t + .05);
    CK.beat++; CK.next += dt; } };
  CK.timer = setInterval(tick, 40); tick(); clickLabel();
}
function clickStop() { clearInterval(CK.timer); CK.timer = 0; clickLabel(); }
function bindStage() {
  const size = d => { ST.size = +clamp(ST.size + d, .6, 2).toFixed(2); store.set('st_stage_size', ST.size); renderStage(); };
  $('#stage').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'stClose') closeStage(); else if (b.id === 'stPrev') stageGo(-1); else if (b.id === 'stNext' || b.dataset.st) stageGo(1);
    else if (b.id === 'stBigger') size(.15); else if (b.id === 'stSmaller') size(-.15); else if (b.id === 'stClick') { CK.timer ? clickStop() : clickStart(ST.list[ST.i].bpm); }
  });
  document.addEventListener('keydown', e => { // pédalier Bluetooth ou clavier
    if (!ST.on) return; const k = e.key;
    if (['ArrowRight', 'PageDown', 'ArrowDown'].includes(k)) stageGo(1); else if (['ArrowLeft', 'PageUp', 'ArrowUp'].includes(k)) stageGo(-1); else if (k === 'Escape') closeStage(); else if (k === ' ') { const p = $('#stBt [data-bt=play]'); if (p) p.click(); else if (!$('#stClick').disabled) $('#stClick').click(); } else return;
    e.preventDefault(); e.stopPropagation();
  }, true);
  let x = 0, y = 0;
  $('#stBody').addEventListener('touchstart', e => { x = e.target.closest('.bt-play') ? NaN : e.touches[0].clientX; y = e.touches[0].clientY; }, { passive: true });
  $('#stBody').addEventListener('touchend', e => { const dx = e.changedTouches[0].clientX - x, dy = e.changedTouches[0].clientY - y; if (Math.abs(dx) > 90 && Math.abs(dy) < 60) stageGo(dx < 0 ? 1 : -1); }, { passive: true });
}
