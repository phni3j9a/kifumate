/* ---------- リアルタイム解析 ----------
   Two ways in, both on the paid plan. 「深く読む」 reads a position of the game: it starts only when it is asked for, follows
   the moves from then on, and ends with 「終了」, with a branch, or when the game or the app is left. In a branch there is a switch
   instead: while it is on, every new position is read by itself. One move is there at once; up to three candidates follow and
   go on getting deeper. The graph, the big number and the water follow it for as long as it lasts (live.js); none of it is saved,
   and the marks stay those of the saved analysis.
   st: off | prep | run | rest | offline | limit | busy */
const RT = { hold: false, on: false, st: 'off', d: 0, l: [], sel: null, tok: 0, t: 0, key: '', grip: false, low: false, jam: false, nap: false, re: new Map() };   // jam, nap: turned away, or taking its break at once (画面と状態の一覧)
const REST = { auto: 30, hold: 300 };   // seconds without a move before it takes a break
const DEEP = 40;
const rtActive = () => (GM.br ? RT.on : RT.hold);
/* the candidate being looked at: the first, or the one that was chosen, wherever it stands by now */
const rtSel = () => RT.l.find((x) => x.usi === RT.sel) || RT.l[0] || null;
const rtResult = () => (rtActive() && GM.g ? rtSel() : null);
const rtBusy = () => rtActive() && (RT.st === 'run' || RT.st === 'prep');
const rtMin = () => Math.ceil(rtLeft());
const rtLow = () => rtLeft() < DB.usage.rtMax * .1 && rtLeft() > 0;
const lowText = () => (rtLow() ? `今月あと${rtMin()}分` : '');
const rtHead = () => ({ prep: '読みはじめています', run: '読み進めています', rest: '休止中', offline: '通信できません', limit: '今月は残り0分', busy: '解析が混み合っています' }[RT.st] || 'リアルタイム解析');
/* one short line for the card under the graph */
const rtText = () => ({ offline: 'つながると、また読みはじめます', limit: `${BACK.month}から、また${DB.usage.rtMax}分使えます`, busy: '少し待つと使えます', rest: `深さ${RT.d}で休止中` }[RT.st] || (RT.l.length ? `深さ${RT.d}${rtLow() ? `・${lowText()}` : ''}` : 'この局面を調べています'));

/* the value of any position: what the saved analysis knows, else a short look-ahead measured against the nearest known position */
const seen2 = new Map();
async function baseLook(g, i, stop) {
  const k = g.id + ':' + i;
  if (!seen2.has(k)) { const r = await MINI.think(stAt(g, i), turnSide(i), stop, 260); if (!r) return null; seen2.set(k, r.v); }
  return seen2.get(k);
}
/* a branch that follows a line of the saved analysis: that line, from here on */
const onLine = () => { const b = GM.br, l = GM.P[b.base].cands.find((x) => b.moves.slice(0, b.at).every((q, i) => x.pvUsi[i] === q.usi) && x.pvUsi.length > b.at); return l ? { usi: l.pvUsi[b.at], cp: l.cp, pvUsi: l.pvUsi.slice(b.at) } : null; };
/* values of the look-ahead, moved to where the analysis of the game puts this part of it */
async function tuned(c, l, stop) {
  const g = GM.g, i = c.br ? GM.br.base : c.i, ref = g.raw.e ? g.raw.e[i] : null, r0 = ref == null ? null : await baseLook(g, i, stop);
  if (stop()) return null;
  return l.map((r) => ({ usi: r.pv[0], pvUsi: r.pv, cp: Math.abs(r.v) < 3000 && r0 != null ? clamp(ref + clamp(r.v - r0, -1700, 1700), -2900, 2900) : r.v }));
}
/* the first answer: one move, as fast as possible */
async function rtRead(c, stop) {
  const p = c.br ? onLine() : (GM.g.raw.c && GM.g.raw.c[c.i] || []).slice(0, 1).map((x) => candOf(GM.g, c.i, x))[0];
  if (p) return { usi: p.usi, cp: p.cp, pvUsi: p.pvUsi };
  const r = await MINI.think(c.st, c.side, stop, 260);
  return !r ? null : r.pv.length ? ((await tuned(c, [r], stop)) || [null])[0] : { usi: null, cp: r.v, pvUsi: [] };
}
/* the longer look: up to three moves, best first */
async function rtMore(c, first, stop) {
  const g = GM.g, up = c.side === 's' ? 1 : -1;
  if (!c.br) { const l = (g.raw.dp && g.raw.dp[c.i] ? g.raw.dp[c.i][1] : g.raw.c && g.raw.c[c.i]) || []; if (l.length) return l.map((x) => candOf(g, c.i, x)); }
  const line = c.br && onLine(), r = await MINI.think(c.st, c.side, stop, 700, 4);
  if (!r) return null;
  if (!line) { const l = await tuned(c, r.all.slice(0, 3), stop); return l; }
  /* the saved line stays in front; the others lose what the look-ahead says they lose */
  return [line, ...r.all.filter((x) => x.pv[0] !== line.usi).slice(0, 2).map((x, k) => ({ usi: x.pv[0], pvUsi: x.pv, cp: clamp(line.cp - up * Math.max(24 + k * 21, up * (r.v - x.v) * .8), -2900, 2900) }))];
}
function rtOff() { clearTimeout(RT.t); RT.tok++; RT.st = 'off'; RT.l = []; RT.sel = null; RT.d = 0; RT.key = ''; }
/* the order only changes for a clear difference, and never while a finger is on the list */
function rtSort(l, side) {
  const up = side === 's' ? 1 : -1, was = RT.l.map((x) => x.usi), at = (x) => { const i = was.indexOf(x.usi); return i < 0 ? 9 : i; };
  if (was.length < l.length) l.sort((p, q) => up * (q.cp - p.cp)); else l.sort((p, q) => at(p) - at(q));
  if (!RT.grip) for (let n = 0; n < 2; n++) for (let i = 1; i < l.length; i++) if (up * (l[i].cp - l[i - 1].cp) > 10) [l[i - 1], l[i]] = [l[i], l[i - 1]];
  return l;
}
/* called whenever the board has settled on another position, or a switch was touched */
function rtGo() {
  rtOff();
  if (!GM.g || GM.quiz || !rtActive()) return;
  if (!DB.online) { RT.st = 'offline'; rtDraw(); return; }
  if (rtLeft() <= 0) { RT.st = 'limit'; rtDraw(); return; }
  const c = here();
  if ((!c.br && GM.ply >= GM.N) || c.mate) return;
  const id = RT.tok, stop = () => id !== RT.tok || $('#game').hidden, auto = !!c.br;
  RT.st = 'prep'; rtDraw();
  RT.t = setTimeout(async () => {
    const r = await rtRead(c, stop);
    if (!r || stop()) return;
    if (RT.jam) { RT.jam = false; await wait(RM.matches ? 60 : 700); if (stop()) return; RT.st = 'busy'; rtDraw(); return; }
    if (!r.usi) { RT.st = 'rest'; if (auto) { GM.br.moves[GM.br.at - 1].cp = r.cp; tell(here()); } rtDraw(); return; }
    const named = (x) => { const pv = jaLine(c.st, c.side, x.pvUsi.slice(0, 7), c.last ? c.last.to : null); let s = 0; for (const k of x.usi) s = s * 3 + k.charCodeAt(0); return { usi: x.usi, pvUsi: x.pvUsi, pv, ja: pv[0], goal: x.cp, s }; };
    let goal = [named(r)], more = null; const t0 = performance.now(); let last = t0;
    rtMore(c, r, stop).then((l) => { if (l && !stop()) more = l.map(named); });
    RT.d = RT.nap ? 21 : 7;
    const deeper = () => {
      if (stop()) return;
      const now = performance.now(), sec = (now - t0) / 1000, first = RT.st === 'prep';
      DB.usage.rt = Math.min(DB.usage.rtMax, DB.usage.rt + (now - last) / 60000); last = now;
      if (rtLeft() <= 0) { RT.st = 'limit'; RT.l = []; rtDraw(); return; }
      if (sec > (auto ? REST.auto : REST.hold)) { RT.st = 'rest'; rtDraw(); return; }
      if (rtLow() && !RT.low) { RT.low = true; toast(`リアルタイム解析は、今月あと${rtMin()}分使えます`); }
      if (more && sec > (RM.matches ? .1 : .85)) { goal = more; more = null; }
      if (RT.d < DEEP) RT.d++;
      RT.st = 'run';
      RT.l = rtSort(goal.map((x) => ({ ...x, cp: Math.round(x.goal + (Math.abs(x.goal) >= 3000 ? 0 : Math.sin(x.s + RT.d * 2.3) * 330 / (RT.d - 4))) })), c.side);
      if (RT.sel && !RT.l.some((x) => x.usi === RT.sel)) RT.sel = null;
      if (auto && GM.br) { const m = GM.br.moves[GM.br.at - 1]; m.cp = RT.l[0].cp; m.rt = RT.d; m.next = rtSel(); tell(here()); }
      if (!auto) { RT.re.set(c.i, RT.l[0].cp); tell(here()); }
      rtDraw(); rtArrows();
      if (RT.nap && RT.l.length > 1) { RT.nap = false; RT.st = 'rest'; rtDraw(); return; }
      RT.t = setTimeout(deeper, RT.nap ? 150 : 150 + Math.max(0, RT.d - 9) ** 2 * 7);
    };
    deeper();
  }, RM.matches ? 40 : 240);
}
/* the arrows on the board: the chosen move, and the others thinner */
function rtArrows(again) {
  const s = rtResult();
  if (!s || Stage.pick || GM.auto || GM.quiz) return;
  const k = RT.l.map((x) => x.usi).join() + '|' + s.usi;
  if (RT.key === k && !again) return;
  RT.key = k; clearTimeout(arrowT);
  Stage.arrows(RT.l.map((x) => ({ usi: x.usi, on: x === s })), here().side);
}
/* only the parts that belong to the reading are redrawn */
function rtDraw() {
  if (!GM.g || GM.quiz || $('#game').hidden || !topNow) return;
  if ($('#rc')) slide($('#rc'), () => patch($('#rc'), rowC(topNow, topNow.br ? GM.br.base : topNow.i, topNow.br ? null : markOf(topNow.i))));
  if (GM.open && GM.tab === 'read') slide($('#cb'), () => patch($('#cb'), tabRead()));
  if (GM.open && GM.tab === 'key') patch($('#cb'), tabKey());
}
/* candidates that change places slide past each other; new ones pop in. The keyboard's focus stays with its move */
function slide(box, draw) {
  const all = () => $$('[data-u]', box), was = new Map(all().map((n) => [n.dataset.u, n.getBoundingClientRect()]));
  const f = kbd && document.activeElement && box.contains(document.activeElement) ? document.activeElement.closest('[data-u]') : null, fu = f && f.dataset.u;
  draw();
  const now = all();
  if (fu && f.dataset.u !== fu) { const n = now.find((x) => x.dataset.u === fu); if (n) (n.matches('button') ? n : $('button', n)).focus({ preventScroll: true }); }
  if (RM.matches) return;
  now.forEach((n, i) => {
    const a = was.get(n.dataset.u), b = n.getBoundingClientRect();
    if (!b.width) return;
    if (!a) { n.animate([{ transform: 'scale(.86)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 320, delay: i * 70, easing: 'cubic-bezier(.3,1.7,.5,1)', fill: 'backwards' }); return; }
    const x = a.left - b.left, y = a.top - b.top;
    if (a.width && n._at !== undefined && n._at !== n.dataset.u && Math.abs(x) + Math.abs(y) > 4) n.animate([{ transform: `translate(${x}px,${y}px)`, zIndex: 2 }, { transform: 'none', zIndex: 2 }], { duration: 380, easing: 'cubic-bezier(.3,1.2,.4,1)' });
  });
  now.forEach((n) => { n._at = n.dataset.u; });
}
/* what can be done with it: choose a candidate, follow its line, stop, go on */
A.lvpick = (v) => {
  const s = rtSel();
  if (GM.br && !GM.open && s && s.usi === v) { A.brnext(); return; }   // on the strip under the graph: pressed again, it is played
  RT.sel = v; koma(.2);
  if (GM.br) GM.br.moves[GM.br.at - 1].next = rtSel();
  rtDraw(); rtArrows();
};
A.rtline = () => {
  const r = rtResult() || nextBest();
  if (!r) return;
  if (GM.br) { A.brnext(); return; }
  playLine(GM.ply, (r.pvUsi || [r.usi]).slice(0, 7));
};
A.rtwake = () => { const s = RT.sel; rtGo(); RT.sel = s; };
A.openread = () => setOpen(true, 'read');
/* 深く読む on the position that is on the board; pressed again, it ends */
A.deep = () => {
  if (!paid()) { A.rtinfo(); return; }
  if (RT.hold) { RT.hold = false; rtOff(); koma(.3); show(); if (GM.open) drawTab(); return; }
  deepFrom(GM.ply);
};
/* the same from a move in the list of 勝負所: it goes to the position before that move, where something better could still be played */
A.deepat = (v) => { const i = Math.max(0, v - 1); if (paid()) deepFrom(i); else A.rtinfo(i); };
function deepFrom(i) {
  const here2 = !GM.br && GM.ply === i;
  if (!RT.hold) RT.re.clear();
  RT.hold = true; koma(.4); buzz(8);
  if (GM.br) { GM.br = null; show(); }
  setOpen(true, 'read'); $('#cb').scrollTop = 0;
  if (here2) { rtGo(); show(); } else go(i);
}
A.rton = () => {
  if (!paid()) { A.rtinfo(); return; }
  untoast();
  RT.on = !RT.on; koma(.3); if (!RT.on) rtOff(); else if (GM.br) rtGo();
  if (GM.br && !RT.on) { const m = GM.br.moves[GM.br.at - 1]; if (!m.line && m.rt) m.next = null; show(); }
  if (GM.open) drawTab();
};
function rtNet() { if (GM.g && rtActive()) rtGo(); }
/* leaving the app ends 深く読む, as 「終了」 does, and says so on returning; in a branch the switch stays on and the reading is taken up again */
let rtAway = false;
document.addEventListener('visibilitychange', () => {
  if (!GM.g || $('#game').hidden || GM.quiz) return;
  if (document.hidden) { if (!rtActive()) return; rtAway = !GM.br; RT.hold = false; rtOff(); if (rtAway) { show(); if (GM.open) drawTab(); } }
  else if (GM.br) rtNet();
  else if (rtAway) { rtAway = false; toast('アプリを離れたので、深く読むは終わりました', ['もう一度読む', 'deep']); }
});
/* a finger on the list keeps the order as it is */
document.addEventListener('pointerdown', (e) => { RT.grip = !!(e.target.closest && e.target.closest('[data-u]')); }, true);
for (const k of ['pointerup', 'pointercancel']) document.addEventListener(k, () => { setTimeout(() => { RT.grip = false; }, 60); }, true);
