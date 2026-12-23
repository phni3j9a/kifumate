/* ---------- start, resize, and the controls beside the phone ---------- */
seedData();
seedDone();
/* plan and connection: the two switches that change what several screens show */
function deskSync() {
  $('#dk-c').innerHTML = [['プラン', seg('mplan', [['free', '無料'], ['paid', '有料']], DB.plan, 'プラン')], ['通信', seg('mnet', [['on', 'あり'], ['off', 'なし']], DB.online ? 'on' : 'off', '通信')]].map(([t, s]) => `<div><span>${t}</span>${s}</div>`).join('');
}
$('#dk-m').innerHTML = mapHtml();
Stage.init();
deskSync();
drawTabs();
const fit = () => { document.documentElement.style.setProperty('--ph', PH.clientHeight + 'px'); PH.classList.toggle('small', PH.clientHeight < 740); };
fit();
let rzT = 0;
addEventListener('resize', () => { clearTimeout(rzT); rzT = setTimeout(() => { fit(); relayout(true); if (UI.tab === 'stats') drawStats(); }, 60); });
document.fonts && document.fonts.ready.then(() => relayout(true));
/* a horizontal flick on the board steps through the moves */
{
  let x0 = 0, y0 = 0, t0 = 0;
  const s = $('#stage');
  s.addEventListener('pointerdown', (e) => { x0 = e.clientX; y0 = e.clientY; t0 = e.timeStamp; });
  s.addEventListener('pointerup', (e) => { const dx = e.clientX - x0; if (!GM.quiz && Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(e.clientY - y0) * 1.6 && e.timeStamp - t0 < 450) { step(dx < 0 ? 1 : -1); s._sw = e.timeStamp; } });
  s.addEventListener('click', (e) => { if (s._sw && e.timeStamp - s._sw < 80) { e.stopPropagation(); e.preventDefault(); } }, true);
}
/* #run, #plan …: open the page at one of the states in the list */
const hashGo = () => { const h = location.hash.slice(1), x = MAP.flatMap(([, l]) => l).find(([, v]) => v === h || hashOf(v) === h); if (x && x[1] !== A.jump2.v) A.jump2(x[1]); };
addEventListener('hashchange', hashGo); hashGo();
