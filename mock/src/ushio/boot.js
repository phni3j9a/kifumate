/* ---------- start, resize, and the controls beside the phone ---------- */
function fill() {
  seedData();
  GAME1.date = '2026-11-15'; GAME3.date = '2026-11-14';
  GAME1.data = window.KIFU;
}
window.KIFU.meta.date = '2026-11-15'; window.KIFU2.meta.date = '2026-11-16';
fill();

const JUMP = [['棋譜の棚', 'home'], ['対局画面', 'game'], ['ふりかえり', 'quiz'], ['コーチ', 'coach'], ['勝負所', 'key'], ['次の一手', 'next'], ['戦績', 'stats'], ['取り込み', 'import'], ['解析の進み', 'run'], ['有料プラン', 'plan'], ['設定', 'settings'], ['初回の案内', 'onb']];
A.djump = (v) => {
  if (DB.first && v !== 'onb') { clearData(); DB.first = false; fill(); }
  popAll(); if (!$('#shw').hidden) A.closesheet(); if (!$('#dlg').hidden) A.dlgno();
  if (!$('#game').hidden) { GM.quiz = false; closeGame(); }
  if (['home', 'next', 'stats'].includes(v)) { UI.tab = v; drawTabs(); return; }
  UI.tab = 'home'; drawTabs();
  if (v === 'game') openGame(GAME1.id); else if (v === 'quiz') A.quiz(GAME1.id);
  else if (v === 'coach' || v === 'key') { openGame(GAME1.id, { ply: 49 }); setTimeout(() => { setOpen(true, v); }, 900); if (v === 'coach' && paid() && !GAME1.ai) setTimeout(() => A.cogo(), 1100); }
  else if (v === 'run') { const g = DB.games.find((x) => x.data && x.an === 'none'); if (g) { openGame(g.id, { ply: 0 }); setTimeout(() => startRun(g, paid() ? 'pre' : 'std'), 700); } else toast('未解析の対局がありません。「状態」を「利用中」にするともどります'); }
  else push(v);
  deskSync();
};
function deskSync() {
  $('#dk-j').innerHTML = JUMP.filter(([, v]) => UI.coach || v !== 'coach').map(([t, v]) => `<button type="button" data-a="djump" data-v="${v}">${t}</button>`).join('');
  $('#dk-c').innerHTML = [['プラン', seg('mplan', [['free', '無料'], ['paid', '有料']], DB.plan)], ['状態', seg('mstate', [['lived', '利用中'], ['first', '初回起動']], DB.first ? 'first' : 'lived')], ['通信', seg('mnet', [['on', 'あり'], ['off', 'なし']], DB.online ? 'on' : 'off')], ['版', seg('med', [['inv', '招待版'], ['store', 'ストア版']], UI.coach ? 'inv' : 'store')]].map(([t, s]) => `<div><span>${t}</span>${s}</div>`).join('');
  $('#dk-co').hidden = !UI.coach;
}
Stage.init();
deskSync();
drawTabs();
const fit = () => document.documentElement.style.setProperty('--ph', PH.clientHeight + 'px');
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
if (location.hash === '#first-run') A.mstate('first');
