/* ---------- 起動と入力 ---------- */
SCR.addEventListener('click', (e) => {
  if (e.target.closest('#board') && !e.target.closest('.prm')) { tapBoard(e); return; }
  const t = e.target.closest('[data-a]');
  if (t && !t.disabled && A[t.dataset.a]) A[t.dataset.a](t.dataset.v, t, e);
});
SCR.addEventListener('input', (e) => {
  const t = e.target, c = t.dataset.c;
  if (t.id === 'q') { UI.q = t.value; const p = t.selectionStart; renderList(); const q = $('q'); q.focus(); q.setSelectionRange(p, p); }
  if (c === 'snd') { SND.on = t.checked; if (SND.on) komaoto(); syncCtl(); }
  if (c === 'goal') DB.profile.goal = t.value;
  if (c === 'obr') { OB.w = t.value / 100; $('obw').firstChild.data = t.value; setAir(OB.w, 90); }
  if (c === 'kif') { IM.text = t.value; if (t.value.trim().length > 40) setTimeout(() => { if ($('kif') === t) A.imppaste(); }, 250); }
});
SCR.addEventListener('submit', (e) => { e.preventDefault(); const n = $('nm').value.trim(); if (n && !DB.names.includes(n)) DB.names.push(n); A.sheet('names'); renderTabs(); });

/* 山の上の日をつまんで動かす: 盤の40枚が、指の動きに合わせて滑る */
{
  const r = $('rdg'); let drag = false, lastP = -1;
  const at = (e) => { const b = r.getBoundingClientRect(); return clamp(Math.round(((e.clientX - b.left - 16) / (RG.w - 32)) * GM.N), 0, GM.N); };
  const mv1 = (e) => { const p = at(e); if (p === lastP) return; lastP = p; if (GM.marks.some((m) => m.i === p) && known()) tick(); GM.br = null; GM.pick = null; GM.ply = p; drawGame('fast'); };
  r.addEventListener('pointerdown', (e) => { if (GM.mode === 'retry' || GM.run) return; stopPlay(); clearInterval(GM.brT); drag = true; lastP = -1; try { r.setPointerCapture(e.pointerId); } catch (x) { /* 合成イベント */ } r.classList.add('drag'); mv1(e); });
  r.addEventListener('pointermove', (e) => { if (drag) mv1(e); });
  const end = () => { if (!drag) return; drag = false; r.classList.remove('drag'); if (GM.rt) startDeep(); drawGame('glide'); };
  r.addEventListener('pointerup', end); r.addEventListener('pointercancel', end);
}
{
  /* 戦績の帯も、なぞって選べる */
  let on = false;
  const pick = (e) => { const s = $('sts'); if (!s) return; const b = s.getBoundingClientRect(), i = clamp(Math.floor(((e.clientX - b.left) / b.width) * s.children.length), 0, s.children.length - 1); if (i !== UI.strip) { UI.strip = i; drawStrip(); } };
  SCR.addEventListener('pointerdown', (e) => { if (e.target.closest('#sts')) { on = true; pick(e); } });
  SCR.addEventListener('pointermove', (e) => { if (on) pick(e); });
  addEventListener('pointerup', () => { on = false; }); addEventListener('pointercancel', () => { on = false; });
}
addEventListener('keydown', (e) => {
  if (e.target.matches('input,textarea')) return;
  if (e.key === 'Escape') { if (UI.sheet) closeSheet(); else if (CO.open) closeCoach(); return; }
  if (UI.view !== 'game' || UI.sheet || GM.mode === 'retry' || GM.run) return;
  const k = { ArrowLeft: () => step(-1), ArrowRight: () => step(1), Home: () => go(0), End: () => go(GM.N), ' ': play }[e.key];
  if (k && !(e.key === ' ' && e.target.closest('button'))) { e.preventDefault(); if (GM.lapse) stopPlay(); k(); }
});

/* 枠の外の操作（広い画面だけに出る） */
const JUMP = {
  onb: () => A.onb(), list: () => { UI.only = null; UI.quick = 'all'; UI.tab = 'list'; show('root'); }, stats: () => A.tab('stats'), set: () => A.tab('set'),
  game: () => { ensure(); show('game'); openGame(GAME1); }, retry: () => { ensure(); const ps = retryPlies(GAME1); show('game'); openGame(GAME1, { ply: ps[0] - 1, stay: true }); startRetry(ps); },
  ai: () => { ensure(); show('game'); openGame(GAME1, { ply: 49, stay: true, flat: true }); A.coach(); }, turns: () => { ensure(); show('game'); openGame(GAME1, { ply: 49, stay: true, flat: true }); A.sheet('turns'); },
  import: () => A.import(), fog: () => { ensure(); GAME3.an = 'none'; GAME3._vals = null; show('game'); openGame(GAME3, { stay: true }); },
  run: () => { ensure(); GAME3.an = 'none'; GAME3._vals = null; show('game'); openGame(GAME3, { run: true, kind: 'pre' }); }, empty: () => { clearData(); UI.tab = 'list'; UI.only = null; show('root'); },
};
function ensure() { if (!GAME1 || !DB.games.includes(GAME1)) { seedData(); renderTabs(); } }
function syncCtl() { document.querySelectorAll('[data-ctl]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.ctl === 'snd' ? SND.on : DB.plan === b.dataset.ctl)); }
document.querySelector('.side').addEventListener('click', (e) => {
  const j = e.target.closest('[data-j]'), c = e.target.closest('[data-ctl]');
  if (j) { if (j.dataset.j !== 'empty') ensure(); JUMP[j.dataset.j](); history.replaceState(null, '', '#' + j.dataset.j); }
  if (c) { if (c.dataset.ctl === 'snd') { SND.on = !SND.on; if (SND.on) komaoto(); syncCtl(); } else A.plan(c.dataset.ctl); }
});
buildBoard($('board'));
$('stars').innerHTML = Array.from({ length: 46 }, (_, i) => { const h = (n) => { const x = Math.sin(i * 91.7 + n * 47.3) * 43758.5; return x - Math.floor(x); }, a = h(1) * 100, b = h(2) * 96; return `<i style="left:${a.toFixed(1)}%;top:${b.toFixed(1)}%;--z:${[2, 2, 3, 1.5][i % 4]}px"></i>`; }).join('');
$('mist').innerHTML = `<div class="m1">${kasumi(MIST_A, 420, 84)}</div><div class="m2">${kasumi(MIST_B, 380, 60)}</div>`;
$('obs').addEventListener('scroll', airOnb, { passive: true });
let rsT = 0;
addEventListener('resize', repaintAir);
new ResizeObserver(() => { cancelAnimationFrame(rsT); rsT = requestAnimationFrame(() => { if (UI.view === 'game') { layoutGame(); drawRidge(); if (CO.open) sizeCoach(CO.full); } }); }).observe(SCR);
syncCtl();
const start = () => { const h = location.hash.slice(1); (JUMP[h] || JUMP.list)(); };
start(); addEventListener('hashchange', start);
document.fonts && document.fonts.ready.then(() => { if (UI.view === 'game') { layoutGame(); drawRidge(); } });
