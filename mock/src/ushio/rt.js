/* ---------- リアルタイム解析 ----------
   Two ways in: 「深く読む」 on a move of the game (starts with the button, goes on until it is stopped), and a
   switch for branches (on: every new position is read by itself for 30 seconds). Both belong to the paid plan.
   st: off | prep | run | rest | offline | limit | busy */
const RT = { hold: false, on: false, st: 'off', d: 0, r: null, tok: 0, t: 0, from: 0, told: false, low: false, jam: false, nap: false };   // jam, nap: turned away, or taking its break at once (画面と状態の一覧)
const REST = { auto: 30, hold: 300 };   // seconds without a move before it takes a break
const rtActive = () => (GM.br ? RT.on : RT.hold);
const rtResult = () => (rtActive() && RT.r && GM.g ? RT.r : null);
const rtBusy = () => rtActive() && (RT.st === 'run' || RT.st === 'prep');
const rtMin = () => Math.ceil(rtLeft());
const rtHead = () => ({ prep: '読みはじめています', run: '読み進めています', rest: '休止中', offline: '通信できません', limit: '今月は残り0分', busy: '解析が混み合っています' }[RT.st] || 'リアルタイム解析');
const lowText = () => (rtLeft() < DB.usage.rtMax * .1 && rtLeft() > 0 ? `・残り${rtMin()}分` : '');
/* the short form for the card, the long one for the panel */
const rtText = () => (RT.st === 'offline' ? 'つながると、評価値と最善手が出ます' : RT.st === 'limit' ? '月が変わると、また300分使えます' : RT.st === 'busy' ? '少し待つと使えます' : RT.st === 'rest' ? `深さ${RT.d}・駒を動かすと再開` : RT.r ? `深さ${RT.d}・解析中${lowText()}` : `リアルタイム解析${lowText()}`);
const rtLine = () => {
  const s = (t, b) => `<span>${t}</span><button type="button" class="bt sm" data-a="rtwake">${b}</button>`;
  return RT.st === 'offline' ? '通信できません。つながると、評価値と最善手が出ます。' : RT.st === 'limit' ? '今月のリアルタイム解析は残り0分です。月が変わると、また300分使えます。' : RT.st === 'busy' ? s('いまは解析が混み合っています。', 'もう一度試す') : RT.st === 'rest' ? s('休止中です。', '再開') : RT.st === 'prep' ? `準備しています${dots3}` : `読み進めています${dots3}<span>${lowText().slice(1)}</span>`;
};

/* the value of any position: what the saved analysis knows, else a short look-ahead measured against the nearest known position */
const seen2 = new Map();
async function baseLook(g, i, stop) {
  const k = g.id + ':' + i;
  if (!seen2.has(k)) { const r = await MINI.think(stAt(g, i), turnSide(i), stop, 260); if (!r) return null; seen2.set(k, r.v); }
  return seen2.get(k);
}
async function rtRead(c, stop) {
  const g = GM.g, b = GM.br;
  /* on the game's own moves the saved lines are used, whether or not they have been shown yet */
  if (!c.br) { const x = GM.P[c.i].cands[0]; if (x) return { usi: x.usi, cp: x.cp, pvUsi: x.pvUsi, shift: 1 }; }
  if (c.br) { const l = GM.P[b.base].cands.find((x) => b.moves.slice(0, b.at).every((q, i) => x.pvUsi[i] === q.usi) && x.pvUsi.length > b.at); if (l) return { usi: l.pvUsi[b.at], cp: l.cp, pvUsi: l.pvUsi.slice(b.at), shift: 1 }; }
  const i = c.br ? b.base : c.i, ref = g.raw.e ? g.raw.e[i] : null, r = await MINI.think(c.st, c.side, stop, 620);
  if (!r) return null;
  let cp = r.v;
  if (Math.abs(cp) < 3000 && ref != null) { const r0 = await baseLook(g, i, stop); if (r0 == null) return null; cp = clamp(ref + clamp(r.v - r0, -1700, 1700), -2900, 2900); }
  return { usi: r.pv[0], cp, pvUsi: r.pv, shift: 0 };
}
function rtOff() { clearTimeout(RT.t); RT.tok++; RT.st = 'off'; RT.r = null; RT.d = 0; }
/* called whenever the board has settled on another position, or a switch was touched */
function rtGo() {
  rtOff();
  if (!GM.g || GM.quiz || !rtActive()) return;
  if (!DB.online) { RT.st = 'offline'; rtDraw(); return; }
  if (rtLeft() <= 0) { RT.st = 'limit'; rtDraw(); return; }
  const c = here();
  if ((!c.br && GM.ply >= GM.N) || c.mate) return;
  const id = RT.tok, stop = () => id !== RT.tok || $('#game').hidden;
  RT.st = 'prep'; rtDraw();
  RT.t = setTimeout(async () => {
    const r = await rtRead(c, stop);
    if (!r || stop()) return;
    if (RT.jam) { RT.jam = false; await wait(RM.matches ? 60 : 700); if (stop()) return; RT.st = 'busy'; rtDraw(); rtFull(false, true); return; }
    if (!r.usi) { RT.st = 'rest'; if (c.br) { GM.br.moves[GM.br.at - 1].cp = r.cp; tell(here()); } rtDraw(); return; }
    r.pv = jaLine(c.st, c.side, r.pvUsi.slice(0, 7), c.last ? c.last.to : null); r.ja = r.pv[0];
    let seed = 0; for (const x of r.usi) seed += x.charCodeAt(0);
    const goal = r.cp, auto = !!c.br, t0 = performance.now(); let last = t0;
    RT.d = RT.nap ? 27 : 7;
    const deeper = () => {
      if (stop()) return;
      const now = performance.now(), sec = (now - t0) / 1000;
      DB.usage.rt = Math.min(DB.usage.rtMax, DB.usage.rt + (now - last) / 60000); last = now;
      if (rtLeft() <= 0) { RT.st = 'limit'; rtDraw(); return; }
      if (sec > (auto ? REST.auto : REST.hold)) { RT.st = 'rest'; rtDraw(); rtFull(false, true); return; }
      if (rtLeft() < DB.usage.rtMax * .1 && !RT.low) { RT.low = true; toast(`リアルタイム解析は、今月あと${rtMin()}分使えます`); }
      const first = RT.st === 'prep';
      if (RT.d < 40) RT.d++;
      RT.st = 'run';
      const j = Math.abs(goal) >= 3000 ? 0 : Math.sin(seed + RT.d * 2.3) * 330 / (RT.d - 4);
      RT.r = { ...r, cp: Math.round(goal + j) };
      if (auto && GM.br) { const m = GM.br.moves[GM.br.at - 1]; m.cp = RT.r.cp; m.rt = RT.d; m.next = { usi: r.usi, ja: r.ja, cp: RT.r.cp, pv: r.pv }; tell(here()); }
      if (first) { clearTimeout(arrowT); if (!Stage.pick) Stage.arrow(r.usi, c.side, true); }
      rtDraw(); if (first) rtFull();
      if (RT.nap) { RT.nap = false; RT.st = 'rest'; rtDraw(); rtFull(false, true); return; }
      RT.t = setTimeout(deeper, 150 + Math.max(0, RT.d - 9) ** 2 * 7);
    };
    deeper();
  }, RM.matches ? 40 : 240);
}
/* only the parts that belong to the reading are redrawn */
function rtDraw() {
  if (!GM.g || GM.quiz || $('#game').hidden) return;
  if (GM.br && $('#rc')) patch($('#rc'), rowBr(here()));
  if (GM.open && GM.tab === 'read') patch($('#cb'), tabRead());
}
/* the card grows when it has something to say: keep all of it in sight, unless the user is reading something else by now.
   Where it does not fit, its top is shown, or its foot when there is a button to press (low) */
function rtFull(start, low) {
  const cb = $('#cb'), r = GM.open && GM.tab === 'read' && $('.rtc', cb);
  if (!r) return;
  const a = cb.getBoundingClientRect(), b = r.getBoundingClientRect(), end = b.bottom + 12 - a.bottom, over = low ? end : Math.min(end, b.top - a.top - 8);
  if (over > 1 && (start || b.top < a.bottom - 30)) cb.scrollTo({ top: cb.scrollTop + over, behavior: RM.matches ? 'auto' : 'smooth' });
}
A.rtinfo = () => ask('リアルタイム解析は、有料プランで使えます', '本譜の「深く読む」や分岐で、その局面の評価値・最善手・読み筋が出ます。', 'プランを見る', () => push('plan'), { no: 'とじる', pic: 'face-best' });
A.deep = () => {
  if (!paid()) { A.rtinfo(); return; }
  if (!RT.hold && rtLeft() <= 0) { ask('今月のリアルタイム解析は残り0分', '月が変わると、また300分使えます。保存した解析は、いまも見られます。', 'わかった', null, { no: '', pic: 'sys-limit' }); return; }
  RT.hold = !RT.hold; koma(.3); if (!RT.hold) rtOff(); else rtGo();
  show(); if (GM.open) drawTab();
  if (RT.hold) rtFull(true);
};
A.rton = () => {
  if (!paid()) { A.rtinfo(); return; }
  untoast();
  RT.on = !RT.on; koma(.3); if (!RT.on) rtOff(); else if (GM.br) rtGo();
  if (GM.br && !RT.on) { const m = GM.br.moves[GM.br.at - 1]; if (!m.line && m.rt) m.next = null; show(); }
  rtDraw(); if (GM.open) drawTab();
  toast(RT.on ? 'リアルタイム解析をオンにしました' : 'リアルタイム解析をオフにしました');
};
A.rtwake = () => rtGo();
/* follow the line it has found, on the board */
A.rtline = () => {
  const r = rtResult() || nextBest();
  if (!r) return;
  if (GM.br) { A.brnext(); return; }
  const l = r.pvUsi || (r.usi ? [r.usi] : []); if (l.length) playLine(GM.ply, l.slice(0, 7));
};
function rtNet() { if (GM.g && rtActive()) rtGo(); }
