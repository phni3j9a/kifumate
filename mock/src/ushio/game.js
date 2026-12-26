/* ---------- the game screen: the board on top, one panel below ---------- */
const GM = { g: null, P: null, N: 0, self: 's', own: true, ply: 0, br: null, old: null, tab: 'read', open: false, auto: 0, fresh: false, quiz: false, follow: false, kf: 'all', kx: true, back: null };
const youN = () => (GM.own ? 'あなた' : '先手');
const oppN = () => (GM.own ? '相手' : '後手');
const nameOf = (side) => (side === GM.self ? youN() : oppN());
const wSelf = (cp) => { const w = wrOf(cp); return GM.self === 's' ? w : 100 - w; };
const wAt = (i) => (series(GM.g) || [])[i];
/* the engine's score, seen from the user; past 3000 the size no longer means anything */
const cpText = (cp) => { const v = (GM.self === 's' ? 1 : -1) * cp, a = Math.abs(Math.round(v)); return a >= 3000 ? (v > 0 ? '+3000以上' : '−3000以下') : (v > 0 ? '+' : v < 0 ? '−' : '±') + a; };
/* the same steps as the app: 150, 450, 1000 and 2000 points, here as win rates */
const lead = (w) => { const d = Math.abs(w - 50), n = d < 6.2 ? '' : d < 17.9 ? 'やや有利' : d < 34.1 ? '有利' : d < 46.5 ? '優勢' : '勝勢'; return n ? `${w > 50 ? youN() : oppN()}が${n}` : 'ほぼ互角'; };
const pct = (w) => clamp(Math.round(w), 0, 100);
const markOf = (i) => markIn(GM.g, i);
const bestBefore = (i) => GM.P[i - 1].cands[0];
const endText = (g) => (g.win === 's' || g.win === 'g' ? `${nameOf(g.win)}の勝ち` : g.win === 'd' ? g.end : '結果は不明');
/* the moves worth trying again: the user's own, the biggest losses first, at most four, then back in game order */
function questionsOf(g) {
  if (!g.self || !known(g)) return [];
  if (g._q && g._qk === g.an + g.self) return g._q;
  const P = positions(g), ws = series(g), out = [];
  for (let i = 1; i <= g.plies; i++) {
    const m = P[i].mark;
    if (moverSide(i) !== g.self || !m || !P[i - 1].cands.length) continue;
    if (m === '詰み逃し') out.push({ g: g.id, i, loss: 30, mate: P[i - 1].tsume || 3 });
    else if (ws[i - 1] - ws[i] > 4) out.push({ g: g.id, i, loss: ws[i - 1] - ws[i], mate: 0 });
  }
  g._qk = g.an + g.self;
  return g._q = out.sort((a, b) => b.loss - a.loss).slice(0, 4).sort((a, b) => a.i - b.i);
}

/* ---------- opening and closing ---------- */
function openGame(id, o = {}) {
  const g = gameById(id);
  if (!g) return;
  stopAuto(); RT.hold = false; rtOff();
  Object.assign(GM, { g, P: positions(g), N: g.plies, self: g.self || 's', own: !!g.self, br: null, old: null, tab: o.tab || 'read', open: false, fresh: false, quiz: !!o.quiz, follow: live(g) && !known(g) && !o.still, kf: 'all', kx: true, back: o.back || null, ply: 0 });
  $('#game').hidden = false; layers(); $('#con').hidden = GM.quiz; $('#qz').hidden = !GM.quiz;
  PH.classList.add('ingame'); Stage.el.classList.toggle('quiz', GM.quiz);
  Stage.unpick(); Stage.closePro(); Stage.flip(GM.self); names();
  Stage.side = () => here().side;
  Stage.onmove = GM.quiz ? quizMove : tryMove;
  Stage.rest = GM.quiz ? null : () => { clearTimeout(arrowT); arrowT = setTimeout(pointNext, 60); };
  if (GM.quiz) return;
  drawCon();
  const bad = known(g) && g.self ? GM.P.findIndex((p, i) => i && moverSide(i) === g.self && p.mark === '悪手') : -1;
  const first = known(g) && g.self ? GM.P.findIndex((p, i) => i && moverSide(i) === g.self && p.mark) : -1;
  const to = o.ply != null ? o.ply : bad > 0 ? bad : first > 0 ? first : known(g) ? GM.N : live(g) ? Math.max(0, jobOf(g).at) : g.an === 'part' ? g.upto : 0;
  if (GM.follow || o.still) GM.ply = to;
  relayout(true); show(true);
  if (o.still) return;
  const enter = $('#game'); enter.classList.remove('enter'); void enter.offsetWidth; enter.classList.add('enter');
  if (o.from && !RM.matches) morph(o.from);
  if (!GM.follow) setTimeout(() => { if (GM.g === g && GM.ply === 0 && !GM.br && !GM.quiz) { sweep(to); if (o.ply == null && bad > 0) toast('あなたの最初の悪手から表示しています'); } }, RM.matches ? 0 : 520);
}
/* the cover shrinks into the strip under the board: the same picture, now a control */
function morph(from) {
  const src = from.querySelector('.art') || from, to = $('#scr .art');
  if (!to || !src.classList.contains('art')) return;
  const b = PH.getBoundingClientRect(), a = src.getBoundingClientRect(), z = to.getBoundingClientRect(), c = src.cloneNode(true);
  c.className += ' fly';
  PH.append(c); $('#scr').style.visibility = 'hidden';
  const k = (r) => ({ left: r.left - b.left + 'px', top: r.top - b.top + 'px', width: r.width + 'px', height: r.height + 'px' });
  c.animate([k(a), k(z)], { duration: 520, easing: 'cubic-bezier(.3,.9,.25,1)', fill: 'forwards' }).onfinish = () => { $('#scr').style.visibility = ''; c.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, fill: 'forwards' }).onfinish = () => c.remove(); };
}
function closeGame() {
  const back = GM.back;
  stopAuto(); RT.hold = false; rtOff(); clearTimeout(arrowT);
  $('#game').hidden = true; PH.classList.remove('ingame', 'qdone'); layers();
  GM.quiz = false; GM.g = null; GM.back = null;
  if (back) back.forEach((p) => push(p.n, p.a, p.y));
  drawTabs();
}
A.back = () => { if (GM.quiz) { quitQuiz(); return; } if (GM.open) { setOpen(false); return; } closeGame(); };
/* opened from a list: closing the game brings the same list back, at the same place */
A.open = (id, el) => {
  untoast(); if (sheetOn()) A.closesheet();
  const back = STACK.map((p) => ({ n: p.dataset.pg, a: p.arg, y: $('.spc', p) ? $('.spc', p).scrollTop : 0 })).filter((p) => p.n === 'list' || p.n === 'search');
  if (!$('#game').hidden && GM.quiz) { GM.quiz = false; PH.classList.remove('qdone'); }
  popAll(); openGame(id, { from: el && el.closest('[data-cover]'), back: back.length ? back : null });
};
function names() {
  const g = GM.g, y = GM.self === 's' ? g.sente : g.gote, o = GM.self === 's' ? g.gote : g.sente, yt = GM.self === 's' ? '☗' : '☖', ot = GM.self === 's' ? '☖' : '☗';
  const a = [y, yt, GM.own ? 'あなた' : '先手'], b = [o, ot, GM.own ? '相手' : '後手'], up = Stage.bottom === GM.self;
  const f = ([n, t, w]) => `<b>${esc(n)}</b><span>${t}${w}</span><em>手番</em>`;
  Stage.say('o', f(up ? b : a)); Stage.say('y', f(up ? a : b));
}

/* ---------- what is on the board right now ---------- */
function here() {
  const b = GM.br, g = GM.g;
  if (b && b.at) { const m = b.moves[b.at - 1]; return { st: m.st, last: moveOfUsi(m.usi, m.ja), side: flip(m.side), cp: m.cp, ja: m.ja, by: m.side, br: true, mate: m.mate, i: b.base + b.at }; }
  const i = GM.ply, p = GM.P[i];
  return { st: stAt(g, i), last: p.move, side: turnSide(i), cp: i <= evTo(g) ? (rereads().has(i) ? rereads().get(i) : p.cp) : null, re: rereads().has(i), ja: p.move && p.move.ja, by: moverSide(i), i };
}
let arrowT = 0;
function show(still) {
  const c = here();
  Stage.place(c.st, c.last);
  if (!c.br) Stage.badge(markOf(c.i));
  tell(c, still);
  clearTimeout(arrowT);
  if (!GM.auto && !Stage.pick && !GM.quiz) arrowT = setTimeout(pointNext, 420);
}
const pointNext = () => { if (!GM.g || GM.quiz || GM.auto || Stage.pick) return; if (rtResult()) { rtArrows(true); return; } const a = nextBest(); if (a) Stage.arrow(a.usi, here().side, true); };
/* everything that depends on the value: the level of the tide, the title, the line above the graph */
function tell(c, still) {
  const g = GM.g, end = !c.br && c.i === GM.N, w = c.mate ? (c.by === GM.self ? 100 : 0) : c.cp == null ? (c.br ? Stage.w : 50) : end ? wAt(GM.N) : wSelf(c.cp);
  c.w = c.cp == null ? null : w;
  Stage.level(w, still);
  Stage.el.classList.toggle('turn-y', c.side === Stage.bottom);
  Stage.el.classList.toggle('ended', end || !!c.mate);
  Stage.say('t', end ? endText(g) : c.mate ? `${nameOf(c.by)}の勝ち` : c.w == null ? (c.br ? '分岐' : jobOf(g) && !known(g) ? stateOf(g)[1].replace(/ .*/, '') : '未解析') : lead(w));
  drawTop(c);
}
/* the best move from the position on the board: the candidate chosen in the reading in progress, or the one that was saved */
function nextBest() {
  const b = GM.br, r = rtResult();
  if (b && b.at && b.moves[b.at - 1].mate) return null;
  if (r && r.usi) return r;
  if (b && b.at) return b.moves[b.at - 1].next || null;
  if (!known(GM.g) || GM.ply >= GM.N) return null;
  const m = markOf(GM.ply);
  if (m && moverSide(GM.ply) === GM.self) return null;
  return GM.P[GM.ply].cands[0] || null;
}
function go(i, o = {}) {
  i = clamp(i, 0, GM.N);
  const moved = i !== GM.ply || GM.br;
  if (!o.job && !o.auto) GM.follow = false;
  if (GM.br) GM.br = null;
  if (!o.keep) stopAuto();
  GM.ply = i; Stage.unpick(); Stage.closePro();
  if (!moved) return;
  rtOff();                                        // a reading belongs to one position only
  GM.fresh = GM.fresh && !!o.keep; GM.kx = true;
  Stage.el.classList.toggle('fast', !!o.fast);
  if (o.job) tick(); else if (o.fast) tick(); else koma(.9);
  show();
  if (!o.fast) { rtGo(); if (GM.open) drawTab(); }
}
/* run through the moves to one point, letting the tide follow */
let autoId = 0;
function sweep(to) {
  const from = GM.ply, n = to - from;
  if (!n) return;
  if (RM.matches || Math.abs(n) < 2) { go(to); return; }
  stopAuto();
  const t0 = performance.now(), dur = clamp(Math.abs(n) * 34, 500, 1700), id = ++autoId;
  GM.auto = id; GM.follow = false;
  const f = (now) => {
    if (GM.auto !== id) return;
    const t = Math.min(1, (now - t0) / dur), e = t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2, i = Math.round(from + n * e);
    if (i !== GM.ply) go(i, { keep: true, fast: true });
    if (t < 1) requestAnimationFrame(f); else landed();
  };
  requestAnimationFrame(f);
}
/* the board has come to rest after running through moves */
function landed() { GM.auto = 0; Stage.el.classList.remove('fast'); koma(1); show(); rtGo(); if (GM.open) drawTab(); }
function stopAuto() { const was = GM.auto; GM.auto = 0; autoId++; if (Stage.el) Stage.el.classList.remove('fast'); if (was && playing) { playing = false; if (GM.open) drawTab(); } }
/* the whole game, one move at a time */
let playing = false;
A.play = async () => {
  if (playing) { stopAuto(); show(); return; }
  stopAuto(); if (GM.br || GM.ply >= GM.N) go(0);
  const id = ++autoId; GM.auto = id; playing = true; if (GM.open) drawTab();
  while (GM.auto === id && GM.ply < GM.N) { await wait(620); if (GM.auto !== id) return; go(GM.ply + 1, { keep: true, fast: false, play: true }); }
  if (GM.auto === id) { GM.auto = 0; playing = false; show(); if (GM.open) drawTab(); }
};
function step(d) {
  const b = GM.br;
  GM.follow = false;
  if (!b) { go(GM.ply + d); return; }
  stopAuto();
  const at = b.at + d;
  if (at < 0) { go(GM.ply - 1); return; }
  if (at > b.moves.length) { if (b.moves[b.at - 1].next) A.brnext(); return; }
  if (at === 0) { A.leave(); return; }
  b.at = at; Stage.unpick(); koma(.9); show(); rtGo(); if (GM.open) drawTab();
}

/* ---------- trying other moves ---------- */
/* no way out of a check: the side to move has lost */
function mated(st, side) {
  const pos = posOf(st), g = gridOf(pos);
  return inCheck(g, side) && !pos.cells.some((c) => c.side === side && legalFrom(g, c.f, c.r).length) && !Object.keys(pos.hands[side]).some((k) => dropsOf(g, k, side).length);
}
/* a line the saved analysis has already read, as long as the branch keeps to it */
function savedLine(b) { return known(GM.g) ? GM.P[b.base].cands.find((x) => b.moves.slice(0, b.at).every((q, i) => x.pvUsi[i] === q.usi)) : null; }
function addBranch(usi) {
  rtOff();
  if (!GM.br) { GM.br = { base: GM.ply, moves: [], at: 0 }; RT.hold = false; }   // a reading of the game itself ends here
  const b = GM.br, c = b.at ? b.moves[b.at - 1] : null, st = c ? c.st : stAt(GM.g, b.base), side = c ? flip(c.side) : turnSide(b.base), last = c ? c.usi.slice(2, 4) : GM.P[b.base].move && GM.P[b.base].move.to;
  if (b.moves[b.at] && b.moves[b.at].usi === usi) { b.at++; return; }
  b.moves.length = b.at;
  const m = { usi, side, st: play(st, usi, side), ja: jaIn(posOf(st), side, usi, last), cp: null, next: null, line: false };
  m.mate = mated(m.st, flip(side));
  b.moves.push(m); b.at++;
  if (m.mate) { m.cp = side === 's' ? 3000 : -3000; m.line = true; return; }
  const line = savedLine(b);
  if (line) { m.cp = line.cp; m.line = true; if (line.pvUsi[b.at]) m.next = { usi: line.pvUsi[b.at], ja: line.pv[b.at], cp: line.cp, pv: line.pv.slice(b.at) }; }
}
function tryMove(usi) {
  const nx = !GM.br && GM.P[GM.ply + 1];
  GM.follow = false;
  if (nx && nx.move.usi === usi) { go(GM.ply + 1); toast('本譜と同じ手です'); return; }
  const fresh = !GM.br, held = RT.hold;
  stopAuto(); addBranch(usi); koma(1); buzz(8); show(); rtGo(); if (GM.open) drawTab();
  if (fresh && held && !RT.on) toast('分岐に入ったので、深く読むは終わりました', ['分岐でも読む', 'rton']);
}
A.leave = () => {
  const b = GM.br;
  if (!b) return;
  GM.br = null; stopAuto(); Stage.unpick(); koma(.6); show(); rtGo(); if (GM.open) drawTab();
  leftBranch(b);
};
const leftBranch = (b) => { if (b.moves.length > 1) { GM.old = b; toast('本譜にもどりました', ['分岐に戻る', 'brback']); } };
A.brback = () => { const b = GM.old; untoast(); if (!b || GM.quiz || $('#game').hidden) return; stopAuto(); GM.ply = b.base; GM.br = b; GM.old = null; koma(.8); show(); rtGo(); if (GM.open) drawTab(); };
A.brgo = (v) => { const b = GM.br; stopAuto(); if (!+v) { A.leave(); return; } b.at = +v; koma(.8); show(); rtGo(); if (GM.open) drawTab(); };
A.brnext = () => { const n = nextBest(); if (!n || !GM.br) return; stopAuto(); addBranch(n.usi); koma(1); show(); rtGo(); if (GM.open) drawTab(); };
/* play a line out on the board, one move at a time */
async function playLine(base, usis) {
  stopAuto(); GM.follow = false;
  const id = ++autoId; GM.auto = id;
  if (GM.br || GM.ply !== base) { GM.br = null; GM.ply = base; koma(.5); show(); if (GM.open) drawTab(); await wait(RM.matches ? 0 : 620); }
  for (let i = 0; i < usis.length; i++) {
    if (GM.auto !== id) return;
    addBranch(usis[i]); koma(1); show();
    if (i < usis.length - 1) await wait(RM.matches ? 60 : 800);
  }
  if (GM.auto === id) { GM.auto = 0; show(); rtGo(); if (GM.open) drawTab(); }
}
A.alt = (v) => { const i = +v; playLine(i - 1, bestBefore(i).pvUsi.slice(0, 6)); };
A.line = (v) => { const [i, k, n] = v.split(':').map(Number); playLine(i, GM.P[i].cands[k].pvUsi.slice(0, n || 7)); };

/* ---------- the panel: what is on the board, the graph, one thing to do next, four views ---------- */
const CT = [['read', '読み'], ['key', '勝負所'], ['kifu', '棋譜'], ['info', '情報']];
function drawCon() {
  const g = GM.g;
  $('#con').innerHTML = `<button type="button" class="grab" data-a="grab" aria-label="パネルを開く"></button>
    <div class="ra" id="ra"></div>
    <div id="scr" role="slider" tabindex="0" aria-label="手数" aria-valuemin="0" aria-valuemax="${GM.N}"><div class="wv">${stripArt(g)}</div></div>
    <div class="rc" id="rc"></div>
    <div class="bar"><button type="button" class="stp-b" data-step="-1" aria-label="1手戻る">${ic('back')}</button><div role="tablist">${CT.map(([k, t]) => `<button type="button" role="tab" data-a="ctab" data-v="${k}" aria-selected="${GM.open && GM.tab === k}">${t}</button>`).join('')}</div><button type="button" class="stp-b" data-step="1" aria-label="1手進む">${ic('next')}</button></div>
    <div class="brb" id="brb"></div><div class="cb" id="cb"></div>`;
  Rider.mount(UI.crew ? $('.rider') : null);
  new ResizeObserver(() => Rider.follow()).observe($('#scr'));
  bindScrub(); bindGrab(); bindHold();
}
/* the strip: the cover's graph again, with the user's own mistakes pinned to the line */
function stripArt(g) {
  const N = GM.N, W = PH.clientWidth, to = evTo(g), j = jobOf(g);
  if (to < 0 && !(j && j.st !== 'wait')) return `${art(g)}${liveArt}<span class="nowave">${j ? '順番が来ると、ここに形勢のグラフが出ます' : '解析すると、ここに形勢のグラフが出ます'}</span>${helm()}`;
  /* move numbers every 20 moves, kept clear of the two names at the left edge */
  let ticks = '';
  for (let i = 20; i < N - 3; i += 20) if (i / N * W > 108) ticks += `<span class="tk" style="left:${(i / N * 100).toFixed(2)}%">${i}</span>`;
  const rest = g.an === 'part' && !j ? `<span class="rst" style="left:${(g.upto / N * 100).toFixed(1)}%">${(1 - g.upto / N) * W > 122 ? 'ここから先は' : ''}未解析</span>` : '';
  return `${art(g)}${liveArt}<span class="ax t">${youN()}が優勢</span><span class="ax b">${oppN()}が優勢</span>${ticks}${rest}${pins(g, 'strip', 17, W)}${helm()}`;
}
/* the graph as it is being rewritten, on top of the saved one (live.js) */
const halfBox = (y, c) => `<svg y="${y}" width="100" height="50" viewBox="0 ${y} 100 50" preserveAspectRatio="none"><path class="${c}"/></svg>`;
const liveArt = `<div class="art vgr" aria-hidden="true"><i class="vg-h"></i><i class="vg-h"></i><svg viewBox="0 0 100 100" preserveAspectRatio="none">${halfBox(0, 'g-yy')}${halfBox(50, 'g-oo')}<path class="g-m" d="M0 50H100"/><path class="vg-g"/><path class="vg-r"/><path class="g-l"/><path class="vg-o"/><path class="vg-d"/></svg></div><div class="vgn" aria-hidden="true"></div>`;
/* the handle: a raft on the wave, or a plain knob when the user has turned the crew off */
const helm = () => (UI.crew ? `<div class="head line"></div>${raft(FACES, 'rider')}` : '<div class="head"><i></i></div>');
let topNow = null;
const atNow = (c) => (c.br && GM.br ? GM.br.base + GM.br.at : Math.min(GM.N, c.i));
/* the moves of a branch, each one a step that can be gone back to */
const brSteps = (cls = 'sl') => `<p class="seq ${cls}">${GM.br.moves.map((x, k) => `<button type="button" data-a="brgo" data-v="${k + 1}" class="${x.side === GM.self ? 'y' : 'o'}" aria-current="${k + 1 === GM.br.at}">${mv(x.ja)}</button>`).join('')}</p>`;
function drawTop(c) {
  const g = GM.g, N = GM.N, ra = $('#ra');
  if (!ra || GM.quiz) return;
  const i = c.br ? GM.br.base : c.i, m = c.br ? null : markOf(i), at = atNow(c), end = !c.br && i === N;
  const cap = c.br ? `<em class="brt">分岐</em>${GM.br.base + GM.br.at}手目・${nameOf(c.by)}` : i ? `${i}手目・${nameOf(c.by)}` : '開始局面';
  const ev = c.w == null ? '' : end ? '終局' : c.mate ? '詰み' : `評価値 ${cpText(c.cp)}`, was = m && c.w != null && !c.re ? pct(wAt(i - 1)) : null;
  patch(ra, `<div class="mv"><small>${cap}${tag(m)}</small><b>${c.ja ? mv(c.ja) : '初手から'}</b></div>
    <div class="pc-n" aria-label="${youN()}の勝率">${c.w == null ? '<b class="na">–</b>' : `<small>${ev}</small><b id="pcn"${was != null && was !== pct(c.w) ? ` data-was="${was}"` : ''}>${pct(c.w)}<i>%</i></b>`}</div>`);
  patch($('#brb'), c.br ? `<small>${GM.br.base ? `${GM.br.base}手目` : '初手'}から<i>の分岐</i></small>${brSteps()}<button type="button" class="bt sm" data-a="leave">${ic('return')}本譜へ</button>` : '');
  const cur = c.br && $('#brb [aria-current=true]');
  if (cur) { const l = cur.parentElement, a = cur.getBoundingClientRect(), b = l.getBoundingClientRect(); if (a.left < b.left + 4 || a.right > b.right - 4) l.scrollLeft += a.left - b.left - b.width / 2 + a.width / 2; }
  $('#con').classList.toggle('brw', wideBr());
  Live.aim(topNow !== c && !topNow);
  const sc = $('#scr'), y = gy(restW(c)) + '%', hd = $('.head', sc), x = Live.x(at), W = Live.W;
  sc.setAttribute('aria-valuenow', Math.min(N, at)); sc.setAttribute('aria-valuetext', `${c.br ? '分岐 ' : ''}${at}手目${c.w == null ? '' : ` 勝率${pct(c.w)}%`}`);
  hd.style.left = `clamp(10px, ${x * 100}%, calc(100% - 10px))`;
  /* with the raft on, the line hangs from it down to the move numbers; the plain knob slides on a full-height line */
  if (hd.firstChild) hd.firstChild.style.top = y; else hd.style.top = y;
  topNow = c; Rider.to(c, at);
  $$('.mk', sc).forEach((k) => k.classList.toggle('under', Math.abs(Live.x(+k.dataset.i) - x) * W < (UI.crew ? 25 : 14)));
  /* a move number makes room for the pole, and for the whole raft when that floats low */
  const low = UI.crew && (1 - gy(restW(c)) / 100) * (graphH() - parseFloat(getComputedStyle(sc).getPropertyValue('--sky'))) < 38 ? parseFloat(getComputedStyle(sc).getPropertyValue('--rz')) * .6 + 9 : 13;
  $$('.tk,.vg-k', sc).forEach((k) => k.classList.toggle('under', Math.abs(Live.x(+k.textContent) - x) * W < low));
  patch($('#rc'), rowC(c, i, m));
}
/* how high the raft sits: at the value, or where the last one was while a branch has none */
const restW = (c) => { const w = c.w != null ? c.w : c.br && GM.br ? Live.w(GM.br.base + GM.br.at) : null; return w == null ? 50 : w; };

/* ---------- the one card under the graph ---------- */
const card = (act, v, cls, icon, b, s) => `<button type="button" class="alt ${cls}" data-a="${act}" data-v="${v}">${icon ? ic(icon) : ''}<span><b>${b}</b>${s}</span></button>`;
const said = (b, s, cls = '') => `<div class="alt in ${cls}"><span><b>${b}</b>${s}</span></div>`;
const side2 = (act, v, icon, t, s = '') => `<button type="button" class="ret" data-a="${act}" data-v="${v}">${icon ? ic(icon) : ''}<b>${t}</b>${s ? `<small>${s}</small>` : ''}</button>`;
/* the way into 深く読む from the board itself; while it reads, the way out */
const deep2 = () => side2('deep', '', paid() ? 'bolt' : 'lock', '深く', '').replace('</b>', '<br>読む</b>').replace('class="ret"', `class="ret dp${paid() ? '' : ' no'}" aria-label="深く読む"`);
function rowC(c, i, m) {
  const g = GM.g, j = jobOf(g);
  if (c.br) return rowBr(c);
  if (j) {
    const far = !known(g) && !GM.follow && j.st === 'run';
    if (j.stop) return said('中止を依頼しました', '通信が戻ると中止します', 'run');
    const [b, s] = j.st === 'wait' ? ['解析待ち', 'いまの解析のあとに始まります'] : j.st === 'pause' ? ['中断中', '通信が戻ると、続きから再開します'] : ['解析しています', `<i class="n">${Math.max(0, j.at)} / ${j.n}手</i>${far ? '' : '・アプリを閉じても続きます'}`];
    return said(b, s, 'run') + (far ? side2('follow', '', '', 'いまの', '局面へ') : '') + side2('jobstop', g.id, '', j.st === 'wait' ? 'やめる' : '中止');
  }
  if (RT.hold && i < GM.N) { const s = rtSel(); return card('openread', '', 'lv3', 'bolt', s ? `${RT.l.indexOf(s) + 1}位 ${mv(s.ja)} ${pct(wSelf(s.cp))}%` : rtHead(), rtText()).replace('</button>', ic('up') + '</button>') + side2('deep', '', '', '終了'); }
  if (g.note === 'lost') return card('relost', g.id, 'q', 'info', '前回の依頼の結果が分かりません', '押して、もう一度解析する');
  if (g.note === 'fail') return runBtn('analyze', g, 'もう一度解析する', `使った${g.pay2 === 'tix' ? 'チケット' : '分'}は、もどりました`);
  if (g.an === 'part') return runBtn('analyze', g, '解析し直す', `いまは${g.upto}手目までの結果です`);
  if (!known(g)) return runBtn('analyze', g);
  const qs = questionsOf(g);
  if (GM.fresh && qs.length) return card('quiz', g.id, 'go', '', `解き直したい手が${qs.length}つ見つかりました`, '自分の番にもどって、もう一度指す').replace('</button>', ic('next') + '</button>');
  if (i === GM.N || !i) return qs.length ? card('quiz', g.id, 'go', '', 'ふりかえる', `自分の悪手を、${qs.length}問の「次の一手」に`).replace('</button>', ic('next') + '</button>') : said(`${GM.N}手 ${esc(g.end)}`, resText(g));
  if (m) { const b = bestBefore(i), t = GM.P[i - 1].tsume; return card('alt', i, '', 'play', t ? `${mv(b.ja)} で${t}手詰めあり` : `${mv(b.ja)} なら ${pct(wSelf(b.cp))}%`, t ? '詰みまでを盤で見る' : 'つづきを盤で見る') + deep2(); }
  const n = GM.P[i].cands[0], t = GM.P[i].tsume;
  if (!n) return said(`${GM.N}手 ${esc(g.end)}`, resText(g));
  if (t) return card('line', `${i}:0`, 'mate', 'play', `${nameOf(turnSide(i))}に詰みあり（${t}手詰め）`, n.pv.slice(0, t).map(mv).join(' ')) + deep2();
  return card('line', `${i}:0`, 'q', 'play', `次の最善は ${mv(n.ja)}`, n.pv.slice(1, 5).map(mv).join(' ')) + deep2();
}
/* in a branch. Free: the saved line as far as it goes. Paid: up to three candidates side by side, and under them the switch
   of the real-time analysis; the graph above gives up the height this takes, so the board stays as it is */
const wideBr = () => !!GM.br && GM.br.at > 0 && paid() && !GM.br.moves[GM.br.at - 1].mate;
function rowBr(c) {
  const b = GM.br, g = GM.g, q = b.moves[b.at - 1], main2 = Math.min(GM.N, b.base + b.at), w0 = main2 <= evTo(g) ? pct(wAt(main2)) : null, home = side2('leave', '', 'return', '本譜へ', w0 == null ? '' : `${w0}%`);
  if (c.mate) return said('詰みです', `${b.base}手目から${b.at}手`) + home;
  const n = nextBest(), nx = n && n.ja;
  if (!paid()) return q.line ? (nx ? card('brnext', '', 'q', 'play', `次は ${mv(nx)}`, '保存した解析の読み筋です') : said('読み筋はここまでです', '駒を動かすと、別の手も試せます')) + home : card('rtinfo', '', 'q', 'lock', 'この局面の評価値と最善手', '有料プランで見られます') + home;
  const s = rtSel(), l = RT.on ? RT.l : [], wide = (t) => `<div class="brn">${t}</div>`;
  const cells = l.length ? l.map((x, k) => { const on = x === s; return `<button type="button" class="brq${on ? ' on' : ''}" data-u="${x.usi}" data-a="lvpick" data-v="${x.usi}" aria-pressed="${on}" aria-label="${k + 1}位 ${mv(x.ja)} 勝率${pct(wSelf(x.cp))}%${on ? '。押すと、この手を指します' : ''}"><b>${mv(x.ja)}</b><span><i>${k + 1}</i>${pct(wSelf(x.cp))}%${on ? ic('play') : ''}</span></button>`; }).join('') + '<span class="brq gh" aria-hidden="true"></span>'.repeat(RT.d < 13 ? 3 - l.length : 0)
    : RT.on && RT.st === 'busy' ? wide(`<span><b>${rtHead()}</b>${rtText()}</span><button type="button" class="bt sm" data-a="rtwake">もう一度試す</button>`)
      : RT.on && (RT.st === 'offline' || RT.st === 'limit') ? wide(`<span><b>${rtHead()}</b>${rtText()}</span>`)
        : RT.on ? '<span class="brq gh" aria-hidden="true"></span>'.repeat(3)
          : nx ? card('brnext', '', 'q', 'play', `次は ${mv(nx)}`, '保存した解析の読み筋です')
            : wide(`<span><b>${q.line ? '読み筋はここまでです' : 'オンにすると、この局面を読みます'}</b>${q.line ? '駒を動かすと、別の手も試せます' : '最善手と、ほかの候補が並びます'}</span>`);
  const rest = RT.on && RT.st === 'rest';
  return `<div class="brc">${cells}</div><div class="brs"><button type="button" class="alt sw2${RT.on ? ' on' : ''}" data-a="rton" role="switch" aria-checked="${RT.on}" aria-label="リアルタイム解析"><span><b>リアルタイム解析</b>${RT.on ? (l.length || RT.st === 'prep' ? rtText() : rtHead()) : 'オフ'}</span>${swit(RT.on)}</button>${rest ? side2('rtwake', '', 'refresh', '再開') : ''}${home}</div>`;
}
A.analyze = (v, el) => { if (GM.g) askJob(GM.g, { el }); };
A.relost = (id, el) => ask('前回の依頼の結果が分かりません', `保存期間が過ぎている可能性があります。もう一度解析すると、${nextPay() ? `${payName(nextPay())}を新たに使うことがあります。` : '今日の分やチケットを新たに使うことがあります。'}`, 'もう一度解析する', () => askJob(gameById(id), { el }));
A.follow = () => { const j = jobOf(GM.g); if (!j) return; GM.follow = true; go(Math.max(0, j.at), { job: true, keep: true, fast: true }); show(); };

/* the analysis reports here while its game is on the screen */
function gameJob(j, what, g) {
  if (GM.quiz) return;
  const redo = known(g) && what !== 'done';
  const again = () => { drawCon(); relayout(true); show(true); if (GM.open) drawTab(); };
  if (what === 'step') {
    if (redo) { drawTop({ ...here(), w: topNow && topNow.w }); return; }
    const a = $('#scr .art'), n = $('#rc .n');
    if (a) artGrow(a, g);
    if (GM.follow) go(j.at, { keep: true, fast: true, job: true }); else if (n) n.textContent = `${j.at} / ${j.n}手`;
    return;
  }
  if (what === 'new') { GM.follow = !redo; if (GM.open) setOpen(false); GM.br = null; if (!redo) GM.ply = 0; again(); return; }
  if (what !== 'done') { again(); return; }
  /* finished: the marks drop onto the graph one by one, then the board goes to the move that cost the most */
  const follow = GM.follow || !GM.br;
  GM.P = positions(g); GM.follow = false;
  $('#con').classList.add('reveal'); setTimeout(() => $('#con').classList.remove('reveal'), 1800);
  if (GM.br) GM.br = null;
  again(); Stage.el.classList.remove('fast'); koma(1); chime();
  const qs = questionsOf(g), top = qs.slice().sort((a, b) => b.loss - a.loss)[0], first = !DB.celebrated;
  DB.celebrated = true;
  setTimeout(() => {
    if (GM.g !== g || GM.quiz || GM.br || jobOf(g)) return;
    if (follow && top) sweep(top.i);
    setTimeout(() => {
      if (GM.g !== g || GM.quiz) return;
      if (!GM.br && top) { GM.fresh = true; tell(here()); }
      if (first) { ask('はじめての解析ができました', 'グラフの印をタップすると、その手に移れます。盤の駒を動かせば、別の手も試せます。まずは、印のついた手を見てみましょう。', '見てみる', () => setOpen(true, 'key'), { pic: 'sys-done', no: 'あとで', cls: 'yay' }); confetti($('#dlg'), 34); }
    }, RM.matches ? 60 : 1900);
  }, RM.matches ? 30 : 1000);
}

/* ---------- dragging the strip, pulling the panel, holding a step button ---------- */
function bindScrub() {
  const s = $('#scr');
  let on = false, off = 0, x0 = 0, held = false, pin = 0, br = null;
  const at = (e) => { const r = s.getBoundingClientRect(); return clamp(Live.at((e.clientX - off - r.left) / r.width), 0, 9999); };
  /* along the line that is on the graph: through the moves of a branch, and out of it to the left of where it began */
  const move = (i) => {
    const b = GM.br;
    if (b && i > b.base) { const k = Math.min(i - b.base, b.moves.length); if (k !== b.at) { rtOff(); b.at = k; Stage.unpick(); Stage.el.classList.add('fast'); tick(); show(); } }
    else if (i !== GM.ply || b) go(i, { fast: true });
  };
  s.onpointerdown = (e) => {
    on = true; off = 0; held = false; x0 = e.clientX; pin = 0; br = GM.br;
    /* taking hold of the raft must not make it jump under the finger; letting go without moving makes it hop */
    const r = UI.crew && $('.rider', s) ? $('.rider .hull', s).getBoundingClientRect() : null, box = s.getBoundingClientRect(), here3 = topNow ? Live.x(atNow(topNow)) * box.width : 0;
    if (r && Math.abs(e.clientX - r.left - r.width / 2) < 28 && e.clientY < r.bottom + 14) { held = true; off = e.clientX - box.left - here3; }
    try { s.setPointerCapture(e.pointerId); } catch (x) { /* synthetic pointer */ }
    s.classList.add('drag'); stopAuto();
    if (held) return;
    /* a mark is a small target: a touch near one goes to exactly that move */
    for (const k of $$('.mk:not(.under,.off)', s)) { const b = k.getBoundingClientRect(), d = Math.hypot(e.clientX - b.left - b.width / 2, e.clientY - b.top - b.height / 2); if (d < 21 && (!pin || d < pin.d)) pin = { d, i: +k.dataset.i }; }
    const i = pin ? pin.i : at(e);
    /* past the end of a branch there is only the pale line of the game: touching it goes back there */
    if (br && !pin && i > br.base && (e.clientX - box.left) / box.width < Live.x(br.base + br.moves.length) + 14 / box.width) { move(i); return; }
    if (Math.abs(i - GM.ply) > 6) sweep(clamp(i, 0, GM.N)); else go(i, { fast: true });
  };
  s.onpointermove = (e) => {
    if (!on) return;
    if (held || pin) { if (Math.abs(e.clientX - x0) < (pin ? 9 : 4)) return; held = false; pin = 0; }
    if (GM.auto) { if (!e.buttons) return; stopAuto(); }
    move(at(e));
  };
  s.onpointerup = s.onpointercancel = () => {
    if (!on) return;
    on = false; s.classList.remove('drag');
    if (held) { Rider.hop(); return; }
    if (br && (!GM.br || GM.auto)) leftBranch(br);   // still on its way there: it leaves the branch with its first step
    if (!GM.auto) landed();
  };
  s.onkeydown = (e) => { const d = { ArrowLeft: -1, ArrowRight: 1, PageDown: -10, PageUp: 10 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); if (GM.br && Math.abs(d) < 2) step(d); else go(GM.ply + d); } else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); e.stopPropagation(); go(e.key === 'Home' ? 0 : GM.N); } };
}
function bindHold() {
  for (const b of $$('[data-step]', $('#con'))) {
    const d = +b.dataset.step; let t = 0, iv = 0, held = false;
    const end = () => { clearTimeout(t); clearInterval(iv); };
    b.onpointerdown = () => { held = false; end(); t = setTimeout(() => { held = true; iv = setInterval(() => step(d), 130); }, 380); };
    b.onpointerup = b.onpointerleave = b.onpointercancel = end;
    b.onclick = () => { if (!held) step(d); held = false; };
  }
}
const LAY = { compact: 0, top: 0, g: 126, u: 104, gb: 52 };
function measure() {
  const H = PH.clientHeight, hd = $('.hd', Stage.el) ? $('.hd', Stage.el).offsetHeight : 48, con = $('#con');
  PH.classList.toggle('small', H - (PH.classList.contains('off') ? 28 : 0) < 740);
  const want = Stage.want();
  let need;
  if (con.hidden) {
    /* 次の一手 has no graph: there the panel itself takes what the board leaves */
    const q = $('#qz'), m = Math.round(H - hd - want - 34);
    q.style.minHeight = m > 260 ? m + 'px' : ''; q.classList.toggle('roomy', m > 310);
    need = q.offsetHeight;
  } else {
    /* the graph takes what the board leaves, and never less than a third of what the two share. In a branch the card below it
       grows by as much as the graph gives up (--gb), so the board keeps its size */
    const bar = $('.bar', con), gb = parseFloat(getComputedStyle(con).getPropertyValue('--gb')), rest = bar.offsetTop + bar.offsetHeight - $('#scr').offsetHeight - $('#rc').offsetHeight + parseFloat(getComputedStyle(con).getPropertyValue('--rc')), both = H - hd - rest;
    Object.assign(LAY, { gb, g: Math.round(clamp(both - want - 6, both * .32, 250)), u: Math.round(clamp((H - hd) * .135, 88, 120)) });
    con.style.setProperty('--gh', LAY.g + 'px'); con.style.setProperty('--gu', LAY.u + 'px');
    con.classList.toggle('tall', LAY.g > 165);
    need = rest + LAY.g;
  }
  LAY.H = H; LAY.compact = H - need; LAY.top = hd + Math.max(204, (H - hd) * .29);
}
/* the height the graph has, or is on its way to */
const graphH = () => (GM.open ? LAY.u : LAY.g - (wideBr() ? LAY.gb : 0));
function relayout(still) {
  if ($('#game').hidden) return;
  const con = $('#con');
  con.classList.remove('up');
  measure();
  con.classList.toggle('up', GM.open);
  const top = GM.open && !GM.quiz ? LAY.top : LAY.compact;
  con.style.height = LAY.H - LAY.top + 'px';
  con.style.transform = `translateY(${top}px)`;
  Stage.layout(LAY.H, top, GM.open ? 1 : 0, still);
  Rider.fit();
}
function setOpen(on, tab) {
  if (tab) GM.tab = tab;
  GM.open = on;
  $('#con').classList.remove('noanim'); Stage.el.classList.remove('noanim');
  relayout();
  $$('[role=tab]', $('#con')).forEach((b) => b.setAttribute('aria-selected', on && b.dataset.v === GM.tab));
  $('.grab', $('#con')).setAttribute('aria-label', on ? 'パネルを下げる' : 'パネルを開く');
  if (on) drawTab(true);
}
A.ctab = (v) => { if (GM.open && GM.tab === v) setOpen(false); else setOpen(true, v); };
let grabbed = false;
A.grab = () => { if (grabbed) { grabbed = false; return; } setOpen(!GM.open); };
function bindGrab() {
  const con = $('#con'), hs = [$('.grab', con), $('#ra')];
  for (const h of hs) {
    let y0 = 0, on = false, moved = false, base = 0, lo = 0;
    h.onpointerdown = (e) => { on = true; moved = false; y0 = e.clientY; base = GM.open ? LAY.top : LAY.compact; try { h.setPointerCapture(e.pointerId); } catch (x) { /* synthetic pointer */ } };
    h.onpointermove = (e) => {
      if (!on) return;
      const dy = e.clientY - y0;
      if (!moved && Math.abs(dy) < 6) return;
      if (!moved) { moved = true; lo = LAY.g - (wideBr() ? LAY.gb : 0); con.classList.add('noanim'); Stage.el.classList.add('noanim'); if (!GM.open) { con.classList.add('up'); Rider.fit(); drawTab(true); } }
      const y = clamp(base + dy, LAY.top, LAY.compact);
      con.style.transform = `translateY(${y}px)`; $('#scr').style.height = lo + (LAY.u - lo) * (LAY.compact - y) / Math.max(1, LAY.compact - LAY.top) + 'px'; Stage.layout(LAY.H, y, 0, true);
    };
    h.onpointerup = h.onpointercancel = (e) => { if (!on) return; on = false; if (!moved) return; grabbed = h.classList.contains('grab'); setTimeout(() => { grabbed = false; }, 60); $('#scr').style.height = ''; const dy = e.clientY - y0; setOpen(GM.open ? dy < 60 : dy < -50); };
  }
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { if (!$('#dlg').hidden) A.dlgno(); else if (sheetOn()) A.closesheet(); else if (STACK.length) A.pop(); else if (!$('#game').hidden) A.back(); return; }
  if ($('#game').hidden || STACK.length || sheetOn() || !$('#dlg').hidden || GM.quiz || /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;
  const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
  if (d) { e.preventDefault(); step(d); }
});
