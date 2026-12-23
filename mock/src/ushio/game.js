/* ---------- the game screen: stage on top, one panel below ---------- */
const GM = { g: null, P: null, N: 0, self: 's', own: true, st: [], ply: 0, br: null, tab: 'read', open: false, auto: 0, rt: null, fresh: false, flip: false, quiz: false };
let RUN = null; /* the analysis in progress: { id, kind, at } */
const moverSide = (i) => (i % 2 ? 's' : 'g');
const turnSide = (i) => (i % 2 ? 'g' : 's');
const isRun = (g) => RUN && RUN.id === g.id;
const known = (g) => g.an !== 'none' && !isRun(g);
const youN = () => (GM.own ? 'あなた' : '先手');
const oppN = () => (GM.own ? '相手' : '後手');
const nameOf = (side) => (side === GM.self ? youN() : oppN());
const wSelf = (cp) => { const w = wrOf(cp); return GM.self === 's' ? w : 100 - w; };
const wAt = (i) => series(GM.g)[i];
const cpText = (cp) => { const v = (GM.self === 's' ? 1 : -1) * cp, a = Math.abs(Math.round(v)); return a >= 3000 ? (v > 0 ? '+3000以上' : '−3000以下') : (v > 0 ? '+' : v < 0 ? '−' : '±') + a; };
const lead = (w) => { const d = Math.abs(w - 50), n = d < 6 ? '' : d < 18 ? '有利' : d < 34 ? '優勢' : '勝勢'; return n ? `${w > 50 ? youN() : oppN()}が${n}` : 'ほぼ互角'; };
const pct = (w) => clamp(Math.round(w), 0, 100);
/* the mark shown for a move; a missed mate counts as its own kind */
const markOf = (i) => { const p = GM.P[i]; return !i ? null : p.missedTsume ? '詰み逃し' : p.mark || null; };
const bestBefore = (i) => { const p = GM.P[i - 1]; if (p.tsume) { const m = p.tsume.line[0]; return { ...m, cp: p.cp, mate: p.tsume.len, pvUsi: p.tsume.line.map((x) => x.usi), pv: p.tsume.line.map((x) => x.ja) }; } return (p.cands || [])[0]; };
/* the moves worth trying again: the user's own, biggest loss first, at most four, then back in game order */
function questionsOf(g) {
  if (!g.data || g.an === 'none' || !g.self) return [];
  const P = g.data.positions, ws = series(g), out = [];
  for (let i = 1; i < P.length; i++) {
    if (moverSide(i) !== g.self) continue;
    const p = P[i];
    if (p.missedTsume) out.push({ g: g.id, i, loss: 30, mate: p.missedTsume });
    else if ((p.mark === '悪手' || p.mark === '疑問手') && ws[i - 1] - ws[i] > 4) out.push({ g: g.id, i, loss: ws[i - 1] - ws[i] });
  }
  return out.sort((a, b) => b.loss - a.loss).slice(0, 4).sort((a, b) => a.i - b.i);
}

/* ---------- opening and closing ---------- */
function openGame(id, o = {}) {
  const g = gameById(id);
  if (!g) return;
  if (!g.data) { toast('このモックで中まで開けるのは、上の棚の対局だけです'); return; }
  const P = g.data.positions;
  stopAuto();
  Object.assign(GM, { g, P, N: P.length - 1, self: g.self || 's', own: !!g.self, br: null, tab: o.tab || 'read', open: false, rt: null, fresh: false, flip: false, quiz: !!o.quiz });
  GM.st = [startState(P[0].sfen)];
  for (let i = 1; i <= GM.N; i++) GM.st.push(play(GM.st[i - 1], P[i].move.usi, moverSide(i)));
  $('#game').hidden = false; $('#con').hidden = GM.quiz; $('#qz').hidden = !GM.quiz;
  PH.classList.add('ingame');
  Stage.unpick(); Stage.flip(GM.self); names();
  Stage.side = () => { const c = here(); return c.side; };
  Stage.onmove = GM.quiz ? quizMove : tryMove;
  if (GM.quiz) return;
  drawCon();
  const first = P.findIndex((p, i) => i && moverSide(i) === GM.self && markOf(i) && markOf(i) !== '好手'), to = o.ply != null ? o.ply : known(g) && first > 0 ? first : known(g) ? GM.N : 0;
  GM.ply = 0; relayout(true); show(true);
  const enter = $('#game'); enter.classList.remove('enter'); void enter.offsetWidth; enter.classList.add('enter');
  if (o.from && !RM.matches) morph(o.from);
  setTimeout(() => { if (GM.g === g && GM.ply === 0) sweep(to); }, RM.matches ? 0 : 520);
}
/* the cover shrinks into the strip under the board: the same picture, now a control */
function morph(from) {
  const src = from.querySelector('.art') || from, to = $('#scr .art');
  if (!to) return;
  const b = PH.getBoundingClientRect(), a = src.getBoundingClientRect(), z = to.getBoundingClientRect(), c = src.cloneNode(true);
  c.className += ' fly';
  PH.append(c); $('#scr').style.visibility = 'hidden';
  const k = (r) => ({ left: r.left - b.left + 'px', top: r.top - b.top + 'px', width: r.width + 'px', height: r.height + 'px' });
  c.animate([k(a), k(z)], { duration: 520, easing: 'cubic-bezier(.3,.9,.25,1)', fill: 'forwards' }).onfinish = () => { $('#scr').style.visibility = ''; c.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, fill: 'forwards' }).onfinish = () => c.remove(); };
}
function closeGame() {
  stopAuto(); clearTimeout(arrowT);
  $('#game').hidden = true; PH.classList.remove('ingame');
  GM.quiz = false;
  if (!RUN || !GM.g || RUN.id !== GM.g.id) GM.g = null;
  drawTabs();
}
A.back = () => { if (GM.quiz) { quitQuiz(); return; } if (GM.open) { setOpen(false); return; } closeGame(); };
function names() {
  const g = GM.g, y = GM.self === 's' ? g.sente : g.gote, o = GM.self === 's' ? g.gote : g.sente, yt = GM.self === 's' ? '☗' : '☖', ot = GM.self === 's' ? '☖' : '☗';
  const top = Stage.bottom === GM.self ? [o, ot, GM.own ? '相手' : ''] : [y, yt, GM.own ? 'あなた' : ''], bot = Stage.bottom === GM.self ? [y, yt, GM.own ? 'あなた' : ''] : [o, ot, GM.own ? '相手' : ''];
  const f = ([n, t, w]) => `<b>${esc(n)}</b><span>${t}${w}</span><em>手番</em>`;
  Stage.say('o', f(top)); Stage.say('y', f(bot));
}

/* ---------- what is on the board right now ---------- */
function here() {
  const b = GM.br;
  if (b && b.at) { const m = b.moves[b.at - 1]; return { st: m.st, last: moveOfUsi(m.usi, m.ja), side: flip(m.side), cp: m.cp, ja: m.ja, by: m.side, br: true }; }
  const i = GM.ply, p = GM.P[i];
  return { st: GM.st[i], last: p.move, side: turnSide(i), cp: known(GM.g) || (isRun(GM.g) && i <= RUN.at) ? p.cp : null, ja: p.move && p.move.ja, by: moverSide(i), i };
}
let arrowT = 0;
function show(still) {
  const c = here(), g = GM.g;
  Stage.place(c.st, c.last);
  const w = c.cp == null ? (c.br ? Stage.w : 50) : !c.br && c.i === GM.N && known(g) ? wAt(GM.N) : wSelf(c.cp);
  c.w = c.cp == null ? null : w;
  Stage.level(w, still);
  Stage.el.classList.toggle('turn-y', c.side === Stage.bottom);
  Stage.el.classList.toggle('ended', !c.br && c.i === GM.N);
  Stage.say('t', c.w == null ? (c.br ? '分岐' : '未解析') : !c.br && c.i === GM.N ? (g.win === 'd' ? '引き分け' : `${nameOf(g.win)}の勝ち`) : lead(w));
  if (!c.br && known(g)) Stage.badge(markOf(c.i));
  clearTimeout(arrowT);
  if (!GM.auto && !Stage.pick) arrowT = setTimeout(() => { const a = nextBest(); if (a && !GM.auto) Stage.arrow(a.usi, here().side, true); }, 420);
  drawTop(c);
}
/* the best move from the position on the board, when the data has one */
function nextBest() {
  if (!known(GM.g) || isRun(GM.g)) return null;
  const b = GM.br;
  if (b && b.at) { const m = b.moves[b.at - 1]; return m.next || null; }
  if (GM.ply >= GM.N) return null;
  const p = GM.P[GM.ply];
  if (markOf(GM.ply) && markOf(GM.ply) !== '好手' && moverSide(GM.ply) === GM.self) return null;
  return p.tsume ? { usi: p.tsume.line[0].usi } : (p.cands || [])[0] || null;
}
function go(i, o = {}) {
  i = clamp(i, 0, GM.N);
  const moved = i !== GM.ply || GM.br;
  if (GM.br) GM.br = null;
  if (!o.keep) stopAuto();
  GM.ply = i; Stage.unpick(); Stage.closePro();
  if (!moved) return;
  GM.fresh = GM.fresh && o.keep;
  Stage.el.classList.toggle('fast', !!o.fast);
  if (o.fast) tick(); else koma(.9);
  show(); restartRt();
  if (GM.open && !o.fast) drawTab();
}
/* run through the moves to one point, letting the tide follow */
function sweep(to) {
  const from = GM.ply, n = to - from;
  if (!n) return;
  if (RM.matches || Math.abs(n) < 2) { go(to); return; }
  stopAuto();
  const t0 = performance.now(), dur = clamp(Math.abs(n) * 34, 500, 1700), id = ++autoId;
  GM.auto = id;
  const f = (now) => {
    if (GM.auto !== id) return;
    const t = Math.min(1, (now - t0) / dur), e = t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2, i = Math.round(from + n * e);
    if (i !== GM.ply) go(i, { keep: true, fast: t < 1 });
    if (t < 1) requestAnimationFrame(f); else { GM.auto = 0; Stage.el.classList.remove('fast'); koma(1); show(); if (GM.open) drawTab(); }
  };
  requestAnimationFrame(f);
}
let autoId = 0;
function stopAuto() { GM.auto = 0; autoId++; Stage.el && Stage.el.classList.remove('fast'); }
function step(d) {
  const b = GM.br;
  if (!b) { go(GM.ply + d); return; }
  stopAuto();
  const at = b.at + d;
  if (at < 0) { go(GM.ply - 1); return; }
  if (at > b.moves.length) return;
  if (at === 0) { GM.br = null; koma(.8); show(); if (GM.open) drawTab(); return; }
  b.at = at; koma(.9); show(); if (GM.open) drawTab();
}

/* ---------- trying other moves ---------- */
function addBranch(usi, ja) {
  if (!GM.br) GM.br = { base: GM.ply, moves: [], at: 0 };
  const b = GM.br, c = b.at ? b.moves[b.at - 1] : null, st = c ? c.st : GM.st[b.base], side = c ? flip(c.side) : turnSide(b.base), last = c ? c.usi.slice(2, 4) : GM.P[b.base].move && GM.P[b.base].move.to;
  if (b.moves[b.at] && b.moves[b.at].usi === usi) { b.at++; return; }
  b.moves.length = b.at;
  const m = { usi, side, st: play(st, usi, side), ja: ja || jaOf(posOf(st), side, moveOfUsi(usi, ''), last), cp: null, next: null };
  b.moves.push(m); b.at++;
  /* inside a line the analysis already read, its value still holds; elsewhere the mock makes one up */
  const line = (GM.P[b.base].cands || []).concat(GM.P[b.base].tsume ? [bestBefore(b.base + 1)] : []).find((x) => x && b.moves.every((q, i) => x.pvUsi[i] === q.usi));
  if (line && known(GM.g)) { m.cp = line.cp; m.line = true; if (line.pvUsi[b.at]) m.next = { usi: line.pvUsi[b.at], ja: line.pv[b.at], cp: line.cp }; } else if (paid() && known(GM.g)) {
    const pr = b.at > 1 ? b.moves[b.at - 2].cp : GM.P[b.base].cp, r = rng(usi + b.at + b.base);
    m.cp = clamp((pr == null ? 0 : pr) + (side === 's' ? -1 : 1) * (40 + r() * 420), -2800, 2800); m.made = true;
  }
}
function tryMove(usi) {
  const nx = !GM.br && GM.P[GM.ply + 1];
  if (nx && nx.move.usi === usi) { go(GM.ply + 1); toast('本譜と同じ手です'); return; }
  addBranch(usi); koma(1); show(); if (GM.open) drawTab();
}
A.leave = () => { GM.br = null; stopAuto(); koma(.6); show(); if (GM.open) drawTab(); };
/* play a line out on the board, one move at a time */
async function playLine(base, usis, jas) {
  stopAuto();
  if (GM.br || GM.ply !== base) { GM.br = null; GM.ply = base; koma(.5); show(); if (GM.open) drawTab(); await wait(650); }
  const id = ++autoId; GM.auto = id;
  for (let i = 0; i < usis.length; i++) {
    if (GM.auto !== id) return;
    addBranch(usis[i], jas && jas[i]); koma(1); show();
    await wait(i === usis.length - 1 ? 0 : 820);
  }
  if (GM.auto === id) { GM.auto = 0; show(); if (GM.open) drawTab(); }
}
A.alt = (v) => { const i = +v, b = bestBefore(i); playLine(i - 1, b.pvUsi.slice(0, 6), b.pv); };
A.line = (v) => {
  const [i, k] = v.split(':').map(Number), p = GM.P[i], c = k < 0 ? bestBefore(i + 1) : p.cands[k];
  playLine(i, c.pvUsi.slice(0, 7), c.pv);
};

/* ---------- the panel ---------- */
const CT = () => [['read', '読み'], ['key', '勝負所'], ['kifu', '棋譜'], ...(UI.coach ? [['coach', 'コーチ']] : [])];
function drawCon() {
  const g = GM.g;
  $('#con').innerHTML = `<button type="button" class="grab" data-a="grab" aria-label="パネルを開く"></button>
    <div class="ra" id="ra"></div>
    <div id="scr" role="slider" tabindex="0" aria-label="手数" aria-valuemin="0" aria-valuemax="${GM.N}"><div class="wv">${stripArt(g)}</div></div>
    <div class="rc" id="rc"></div>
    <div class="bar"><button type="button" class="stp-b" data-step="-1" aria-label="1手もどる">${ic('back')}</button><div role="tablist">${CT().map(([k, t]) => `<button type="button" role="tab" data-a="ctab" data-v="${k}">${t}</button>`).join('')}</div><button type="button" class="stp-b" data-step="1" aria-label="1手すすむ">${ic('next')}</button></div>
    <div class="cb" id="cb"></div>`;
  Rider.mount(UI.crew ? $('.rider') : null);
  bindScrub(); bindGrab(); bindHold();
}
/* the strip: the cover's graph again, with the user's own mistakes pinned to the line */
function stripArt(g) {
  if (g.an === 'none' && !isRun(g)) return `${art(g)}<span class="nowave">解析すると、ここに形勢のグラフが出ます</span>${helm()}`;
  const run = isRun(g), N = GM.N, W = PH.clientWidth;
  /* move numbers every 20 moves, kept clear of the two names at the left edge */
  let ticks = '';
  for (let i = 20; i < N - 3; i += 20) if (i / N * W > 88) ticks += `<span class="tk" style="left:${(i / N * 100).toFixed(2)}%">${i}</span>`;
  return `${run ? art({ ...g, an: 'std', _w: null, _art: null }, 'running') : art(g)}<span class="ax t">${youN()}が優勢</span><span class="ax b">${oppN()}が優勢</span>${ticks}${run || !GM.own ? '' : pins(g, 'strip', 17, W)}${helm()}`;
}
/* the handle: a raft on the wave, or a plain knob when the user has turned the crew off */
const helm = () => (UI.crew ? `<div class="head line"></div>${raft(FACES, 'rider')}` : '<div class="head"><i></i></div>');
let topNow = null;
function drawTop(c) {
  const g = GM.g, N = GM.N, ra = $('#ra');
  if (!ra || GM.quiz) return;
  const i = c.br ? GM.br.base : c.i, m = !c.br && known(g) ? markOf(i) : null;
  const cap = c.br ? `分岐 ${GM.br.at}手目` : i ? `${i}手目・${nameOf(c.by)}` : '開始局面', ev = c.w == null ? '' : !c.br && i === N ? '終局' : c.cp == null ? '' : `評価値 ${cpText(c.cp)}`, was = !c.br && known(g) && i && m ? pct(wAt(i - 1)) : null;
  ra.innerHTML = `<div class="mv"><small>${cap}${tag(m)}</small><b>${c.ja ? mv(c.ja) : '初手から'}</b></div>
    <div class="pc-n" aria-label="${youN()}の勝率">${c.w == null ? '<b class="na">–</b>' : `<small>${ev}</small><b id="pcn"${was != null && was !== pct(c.w) ? ` data-was="${was}"` : ''}>${pct(c.w)}<i>%</i></b>`}</div>`;
  ra.classList.toggle('br', c.br === true);
  const sc = $('#scr');
  sc.setAttribute('aria-valuenow', GM.ply); sc.setAttribute('aria-valuetext', `${GM.ply}手目 ${c.w == null ? '' : `勝率${pct(c.w)}%`}`);
  const hd = $('.head', sc);
  hd.style.left = `clamp(10px, ${(c.br ? GM.br.base : i) / N * 100}%, calc(100% - 10px))`;
  /* with the raft on, the line hangs from it down to the move numbers; the plain knob slides on a full-height line */
  if (hd.firstChild) hd.firstChild.style.top = gy(c.w == null ? 50 : c.w) + '%'; else hd.style.top = gy(c.w == null ? 50 : c.w) + '%';
  topNow = c; Rider.to(c, c.br ? GM.br.base : i);
  $$('.mk', sc).forEach((k) => k.classList.toggle('under', Math.abs(k.dataset.i - i) / N * sc.clientWidth < (UI.crew ? 25 : 14)));
  $$('.tk', sc).forEach((k) => k.classList.toggle('under', Math.abs(k.textContent - i) / N * sc.clientWidth < 13));
  $('#rc').innerHTML = rowC(c, i, m);
}
function rowC(c, i, m) {
  const g = GM.g;
  if (isRun(g)) return `<div class="run"><span><b>解析しています</b>${RUN.at} / ${GM.N}手</span><button type="button" class="tx" data-a="stoprun">中止</button></div>`;
  if (g.an === 'none' && !c.br) return `<button type="button" class="bt ink wide" data-a="analyze" data-v="${paid() ? 'pre' : 'std'}">${paid() ? '精密解析する' : '解析する'}<small>今週あと${paid() ? preLeft() : totLeft()}局</small></button>`;
  if (c.br) {
    if (c.cp == null) return `<button type="button" class="alt lk" data-a="push" data-v="plan">${ic('lock')}<span><b>この局面の形勢</b>リアルタイム解析は有料プランの機能です</span></button><button type="button" class="ret" data-a="leave">${ic('return')}本譜へ</button>`;
    const n = GM.br.moves[GM.br.at - 1].next;
    return `<div class="alt in"><span><b>${n ? `次は ${mv(n.ja)}` : GM.br.moves[GM.br.at - 1].made ? 'リアルタイム解析' : '読み筋の終わり'}</b>${GM.br.moves[GM.br.at - 1].made ? '見本の数字です' : `本譜 ${GM.br.base + 1}手目の代わりの手順`}</span></div><button type="button" class="ret" data-a="leave">${ic('return')}本譜へ</button>`;
  }
  const qs = questionsOf(g);
  if (GM.fresh) return `<button type="button" class="alt go" data-a="quiz" data-v="${g.id}"><span><b>解き直したい手が${qs.length}つ見つかりました</b>自分の番にもどって、もう一度指す</span>${ic('next')}</button>`;
  if (i === GM.N || !i) return qs.length ? `<button type="button" class="alt go" data-a="quiz" data-v="${g.id}"><span><b>ふりかえる</b>自分の悪手を、${qs.length}問の「次の一手」に</span>${ic('next')}</button>` : `<div class="alt in"><span><b>${GM.N}手 ${esc(g.end)}</b>${resText(g)}</span></div>`;
  if (m && m !== '好手') { const b = bestBefore(i); return `<button type="button" class="alt" data-a="alt" data-v="${i}">${ic('play')}<span><b>${mv(b.ja)} なら ${b.mate ? `${b.mate}手詰め` : `${pct(wSelf(b.cp))}%`}</b>${b.mate ? '詰みまでを盤で見る' : 'つづきを盤で見る'}</span></button>`; }
  const n = nextBest(), p = GM.P[i];
  if (p.tsume) { const b = bestBefore(i + 1); return `<button type="button" class="alt" data-a="line" data-v="${i}:-1">${ic('play')}<span><b>${nameOf(turnSide(i))}に ${p.tsume.len}手詰めがあります</b>${b.pv.map(mv).join(' ')}</span></button>`; }
  if (n) return `<button type="button" class="alt q" data-a="line" data-v="${i}:0">${ic('play')}<span><b>次の最善は ${mv(n.ja)}</b>${n.pv.slice(1, 5).map(mv).join(' ')}</span></button>`;
  return '';
}

/* ---------- dragging the strip, pulling the panel, holding a step button ---------- */
function bindScrub() {
  const s = $('#scr');
  const at = (e) => { const r = s.getBoundingClientRect(); return Math.round((e.clientX - off - r.left) / r.width * GM.N); };
  let on = false, off = 0, x0 = 0, held = false;
  s.onpointerdown = (e) => {
    on = true; off = 0; held = false; x0 = e.clientX;
    /* taking hold of the raft must not make it jump under the finger; letting go without moving makes it hop */
    const r = UI.crew && $('.rider', s) ? $('.rider .hull', s).getBoundingClientRect() : null;
    if (r && !GM.br && Math.abs(e.clientX - r.left - r.width / 2) < 28 && e.clientY < r.bottom + 14) { held = true; off = e.clientX - s.getBoundingClientRect().left - GM.ply / GM.N * s.clientWidth; }
    try { s.setPointerCapture(e.pointerId); } catch (x) { /* synthetic pointer */ } s.classList.add('drag'); stopAuto(); if (held) return; const i = clamp(at(e), 0, GM.N); if (Math.abs(i - GM.ply) > 6) sweep(i); else go(i, { fast: true }); };
  s.onpointermove = (e) => { if (held) { if (Math.abs(e.clientX - x0) < 4) return; held = false; } if (on && Math.abs(at(e) - GM.ply) > 0 && !GM.auto) go(at(e), { fast: true }); else if (on && GM.auto && e.buttons) { stopAuto(); go(at(e), { fast: true }); } };
  s.onpointerup = s.onpointercancel = () => { if (!on) return; on = false; s.classList.remove('drag'); if (held) { Rider.hop(); return; } if (!GM.auto) { Stage.el.classList.remove('fast'); show(); if (GM.open) drawTab(); } };
  s.onkeydown = (e) => { const d = { ArrowLeft: -1, ArrowRight: 1, PageDown: -10, PageUp: 10 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); go(GM.ply + d); } else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); e.stopPropagation(); go(e.key === 'Home' ? 0 : GM.N); } };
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
const LAY = { compact: 0, top: 0 };
function measure() {
  const H = PH.clientHeight, hd = $('.hd', Stage.el) ? $('.hd', Stage.el).offsetHeight : 48, con = $('#con');
  const small = H < 740;
  PH.classList.toggle('small', small);
  const need = con.hidden ? $('#qz').offsetHeight : $('.bar', con).offsetTop + $('.bar', con).offsetHeight;
  LAY.H = H; LAY.compact = H - need; LAY.top = Math.max(hd + U.h * .5, hd + (H - hd) * .36);
}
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
    let y0 = 0, on = false, moved = false, base = 0;
    h.onpointerdown = (e) => { on = true; moved = false; y0 = e.clientY; base = GM.open ? LAY.top : LAY.compact; try { h.setPointerCapture(e.pointerId); } catch (x) { /* synthetic pointer */ } };
    h.onpointermove = (e) => {
      if (!on) return;
      const dy = e.clientY - y0;
      if (!moved && Math.abs(dy) < 6) return;
      if (!moved) { moved = true; con.classList.add('noanim'); Stage.el.classList.add('noanim'); if (!GM.open) { con.classList.add('up'); Rider.fit(); drawTab(true); } }
      const y = clamp(base + dy, LAY.top, LAY.compact);
      con.style.transform = `translateY(${y}px)`; Stage.layout(LAY.H, y, 0, true);
    };
    h.onpointerup = h.onpointercancel = (e) => { if (!on) return; on = false; if (!moved) return; grabbed = h.classList.contains('grab'); setTimeout(() => { grabbed = false; }, 60); const dy = e.clientY - y0; setOpen(GM.open ? dy < 60 : dy < -50); };
  }
}

/* ---------- the four views inside the panel ---------- */
function drawTab(top) {
  const cb = $('#cb'), y = cb.scrollTop;
  cb.className = 'cb t-' + GM.tab;
  cb.innerHTML = { read: tabRead, key: tabKey, kifu: tabKifu, coach: tabCoach }[GM.tab]();
  if (GM.tab === 'coach') { coachAfter(top); return; }
  const on = $('[aria-current=true]', cb);
  if ((GM.tab === 'kifu' || GM.tab === 'key') && on) cb.scrollTop += on.getBoundingClientRect().top - cb.getBoundingClientRect().top - cb.clientHeight / 2 + 24; else cb.scrollTop = top ? 0 : y;
}
const blank = (t, extra = '') => `<div class="blank"><p>${t}</p>${extra}</div>`;
const anBtn = () => `<button type="button" class="bt ink" data-a="analyze" data-v="${paid() ? 'pre' : 'std'}">${paid() ? '精密解析する' : '解析する'}</button>`;
function tabRead() {
  const g = GM.g, c = here();
  if (isRun(g)) return blank('解析しています。終わると、ここに候補の手が並びます。');
  if (g.an === 'none') return blank('まだ解析していない対局です。', anBtn());
  const rt = GM.rt, on = rt && rt.on;
  let h = `<button type="button" class="deep${on ? ' on' : ''}" data-a="deep" aria-pressed="${!!on}">${paid() ? '<i></i>' : ic('lock')}<span><b>深く読む</b>${on ? (rt.rest ? '休止中。局面を動かすと再開します' : `深さ ${rt.d} まで読みました`) : paid() ? 'いまの局面を、続けて読みます' : '有料プランで使えます'}</span></button>`;
  const row = (r, x, sideNow, act) => { const w = pct(wSelf(x.cp)); return `<button type="button" class="cd" data-a="line" data-v="${act}"><span class="rk">${r}</span><span class="cm"><b>${mv(x.ja)}</b><small>${x.pv.slice(1, 7).map(mv).join(' ')}</small></span><span class="cw"><b>${w}%</b><small>${cpText(x.cp)}</small></span><span class="lv" style="--b:${w}%"><i></i></span></button>`; };
  if (c.br) {
    const m = GM.br.moves[GM.br.at - 1];
    h += `<h3>分岐の手順</h3><p class="seq">${GM.br.moves.map((x, k) => `<button type="button" data-a="brgo" data-v="${k + 1}" class="${x.side === GM.self ? 'y' : 'o'}" aria-current="${k + 1 === GM.br.at}">${mv(x.ja)}</button>`).join('')}</p>`;
    if (m.cp == null) h += '<p class="nt">この局面の形勢は、有料プランのリアルタイム解析で見られます。</p>';
    else h += `<p class="nt">${m.made ? 'この局面の数字は、モックが作った見本です。' : '保存した解析の読み筋のとおりに進んでいます。'}分岐は保存されません。</p>`;
    return h;
  }
  const p = GM.P[GM.ply], side = turnSide(GM.ply);
  if (GM.ply === GM.N) return h + `<h3>終局</h3><p class="nt">${GM.N}手で${nameOf(g.win)}の勝ち（${esc(g.end)}）。グラフをなぞると、途中の局面にもどれます。</p>`;
  h += `<h3>${side === GM.self ? youN() : oppN()}の候補</h3>`;
  if (p.tsume) { const b = bestBefore(GM.ply + 1); h += `<button type="button" class="cd mate" data-a="line" data-v="${GM.ply}:-1"><span class="rk">!</span><span class="cm"><b>${mv(b.ja)}</b><small>${b.pv.slice(1).map(mv).join(' ') || 'この手で詰み'}</small></span><span class="cw"><b>${p.tsume.len}手</b><small>詰み</small></span><span class="lv" style="--b:${side === GM.self ? 100 : 0}%"><i></i></span></button>`; }
  h += (p.cands || []).slice(0, g.an === 'pre' ? 3 : 1).map((x, k) => (on && !k ? row(k + 1, { ...x, cp: clamp(x.cp + rt.j, -3000, 3000) }, side, `${GM.ply}:0`) : row(k + 1, x, side, `${GM.ply}:${k}`))).join('');
  if (g.an === 'std') h += '<p class="nt">ふつうの解析は候補が1手です。精密解析では3手まで出ます。</p>';
  h += `<p class="nt">数字は${youN()}から見た勝率と評価値です。</p>`;
  return h;
}
A.brgo = (v) => { GM.br.at = +v; stopAuto(); koma(.8); show(); drawTab(); };
function tabKey() {
  const g = GM.g;
  if (!known(g)) return blank(isRun(g) ? '解析が終わると、形勢が動いた手がここに並びます。' : '解析すると、悪手・疑問手・好手がここに並びます。', isRun(g) ? '' : anBtn());
  const qs = questionsOf(g), rows = [];
  for (let i = 1; i <= GM.N; i++) if (markOf(i)) rows.push(i);
  if (!rows.length) return blank('形勢が大きく動いた手はありませんでした。');
  const deep = new Set(g.deep || []);
  return `${qs.length ? `<button type="button" class="bt ink wide" data-a="quiz" data-v="${g.id}">自分の${qs.length}手を解き直す</button>` : ''}<ul class="keys">${rows.map((i) => {
    const m = markOf(i), a = pct(wAt(i - 1)), b = pct(wAt(i)), x = bestBefore(i), mine = moverSide(i) === GM.self;
    return `<li><button type="button" data-a="jump" data-v="${i}" aria-current="${i === GM.ply && !GM.br}"><span class="lv" style="--a:${a}%;--b:${b}%"><i></i></span><span class="kn">${i}</span><span class="km"><b>${mv(GM.P[i].move.ja)}${stamp(m)}</b><small>${m === '好手' ? `${nameOf(moverSide(i))}の最善手` : `${mine ? 'おすすめ' : '最善'}は ${mv(x.ja)}${x.mate ? `（${x.mate}手詰め）` : ''}`}${deep.has(i) && deep.has(i - 1) ? '<em>深読み</em>' : ''}</small></span><span class="kw">${a === b ? `${b}%` : `${a}<u>→</u>${b}%`}</span></button></li>`;
  }).join('')}</ul>${g.an === 'std' ? `<p class="nt">${paid() ? '精密解析では、勝負所を5秒ずつ深く読みます。' : '有料プランでは、勝負所を5秒ずつ深く読みます。'}</p>` : ''}`;
}
A.jump = (v) => { const i = +v; if (Math.abs(i - GM.ply) > 1) sweep(i); else go(i); if (GM.br) A.leave(); };
function tabKifu() {
  let h = '';
  for (let i = 1; i <= GM.N; i++) h += `<button type="button" data-a="jump" data-v="${i}" aria-current="${i === GM.ply && !GM.br}"><small>${i}</small><b>${mv(GM.P[i].move.ja)}</b>${known(GM.g) && markOf(i) ? stamp(markOf(i)) : ''}</button>`;
  return `<div class="mvs">${h}</div>`;
}

/* ---------- reading on and on (paid) ---------- */
let rtT = 0;
A.deep = () => {
  if (!paid()) { push('plan'); return; }
  if (GM.rt && GM.rt.on) { GM.rt = null; clearInterval(rtT); drawTab(); return; }
  GM.rt = { on: true }; restartRt(); drawTab();
};
function restartRt() {
  if (!GM.rt || !GM.rt.on) return;
  clearInterval(rtT);
  Object.assign(GM.rt, { d: 12, j: 0, rest: false });
  rtT = setInterval(() => {
    if (!GM.g || !GM.rt) { clearInterval(rtT); return; }
    GM.rt.d++; GM.rt.j = Math.round((Math.random() - .5) * 900 / GM.rt.d);
    if (GM.rt.d >= 34) { GM.rt.rest = true; clearInterval(rtT); }
    if (GM.open && GM.tab === 'read' && !$('#game').hidden) drawTab();
  }, 620);
}

/* ---------- the analysis: the board runs ahead and the wave is drawn behind it ---------- */
let runT = 0;
A.analyze = (kind) => {
  const g = GM.g || null;
  if (g) startRun(g, kind);
};
function startRun(g, kind) {
  if (!DB.online) { ask('通信できません', '解析には通信が必要です。保存した棋譜と解析結果は、通信がなくても見られます。', 'もう一度試す', () => startRun(g, kind)); return; }
  if (RUN) { toast('解析は1局ずつです。いまの解析が終わってから始めてください'); return; }
  if (kind === 'pre' && preLeft() <= 0) { ask('今週の精密解析は残り0局です', '月曜の午前0時（日本時間）にもどります。ふつうの解析は、いまも使えます。', 'ふつうの解析をする', () => startRun(g, 'std')); return; }
  if (totLeft() <= 0) { ask('今週の解析は残り0局です', '月曜の午前0時（日本時間）にもどります。', '有料プランを見る', () => push('plan'), { pic: 'sys-limit' }); return; }
  RUN = { id: g.id, kind, at: 0 };
  if (GM.g === g && !$('#game').hidden) { if (GM.open) setOpen(false); GM.ply = 0; GM.br = null; drawCon(); relayout(); show(true); }
  clearInterval(runT);
  runT = setInterval(() => {
    const n = g.data.positions.length - 1;
    RUN.at = Math.min(n, RUN.at + 1);
    const seen = GM.g === g && !$('#game').hidden && !GM.quiz;
    if (seen) { const a = $('#scr .art'); if (a) a.style.setProperty('--pr', RUN.at / n * 100 + '%'); GM.br = null; go(RUN.at, { keep: true, fast: true }); }
    if (RUN.at >= n) endRun(g, seen);
  }, RM.matches ? 12 : 52);
}
function endRun(g, seen) {
  clearInterval(runT);
  const u = DB.usage;
  if (RUN.kind === 'pre') { u.precise++; u.total++; } else if (paid()) u.total++; else u.free++;
  g.an = RUN.kind; g._w = g._art = null; if (g.an === 'pre') g.deep = deepOf(g.data);
  RUN = null;
  if (!seen) { toast(`${oppName(g)}との対局の解析が終わりました`, ['開く', 'open', g.id], 'chat-cheer'); if ($('#game').hidden) drawTabs(); return; }
  drawCon(); relayout(); Stage.el.classList.remove('fast'); koma(1); show();
  setTimeout(() => { if (GM.g !== g || GM.quiz) return; const qs = questionsOf(g); if (qs.length) { sweep(qs.slice().sort((a, b) => b.loss - a.loss)[0].i); setTimeout(() => { if (GM.g === g && !GM.br) { GM.fresh = true; drawTop({ ...here(), w: wAt(GM.ply) }); } }, 1900); } }, 700);
}
A.stoprun = () => ask('解析を中止しますか', '中止した解析は、今週の回数に数えません。', '中止する', () => { clearInterval(runT); const g = gameById(RUN.id); RUN = null; if (GM.g === g) { drawCon(); relayout(); GM.ply = 0; show(); } });
A.open = (id, el) => { $('#toast').classList.remove('on'); popAll(); openGame(id, { from: el.closest('[data-cover]') }); };

/* ---------- menu, details, export ---------- */
const mrow = (act, icon, t, sub = '', v = '') => `<button type="button" class="mr" data-a="${act}" data-v="${v}">${ic(icon)}<span><b>${t}</b>${sub ? `<small>${sub}</small>` : ''}</span></button>`;
A.gmenu = () => {
  if (GM.quiz) { quitQuiz(); return; }
  const g = GM.g;
  sheet(`${esc(g.sente)} 対 ${esc(g.gote)}`, `<p class="nt">${dLong(g.date)}・${GM.N}手 ${esc(g.end)}・${resText(g)}</p>
    ${mrow('gfav', 'star', g.fav ? 'お気に入りからはずす' : 'お気に入りに入れる')}${mrow('gflip', 'flip', '盤を上下に回す')}${mrow('sound', 'sound', `駒の音を${UI.sound ? '消す' : '出す'}`)}${mrow('ginfo', 'info', '対局情報', [...stNames(g.tags[GM.self]), csFinal(g.tags[GM.self])].filter(Boolean).join('・'))}${mrow('kif', 'out', 'KIFを書き出す')}
    ${known(g) && g.an === 'std' && paid() ? mrow('redo', 'bulb', '精密解析でやり直す', `今週あと${preLeft()}局`) : ''}${mrow('gdel', 'trash', 'この棋譜を削除する')}`);
};
A.gfav = () => { GM.g.fav = !GM.g.fav; A.closesheet(); toast(GM.g.fav ? 'お気に入りに入れました' : 'お気に入りからはずしました'); };
A.gflip = () => { A.closesheet(); Stage.flip(flip(Stage.bottom)); names(); show(); };
A.sound = () => { UI.sound = !UI.sound; if (!$('#shw').hidden) A.closesheet(); else redraw(); koma(1); toast(UI.sound ? '駒の音を出します' : '駒の音を消しました'); };
A.redo = () => { A.closesheet(); startRun(GM.g, 'pre'); };
A.gdel = () => { A.closesheet(); ask('この棋譜を削除しますか', `解析の結果${UI.coach ? 'とコーチの解説' : ''}も消えます。元にはもどせません。`, '削除する', () => { const g = GM.g; closeGame(); DB.games = DB.games.filter((x) => x !== g); drawTabs(); toast('削除しました'); }, { bad: true }); };
A.kif = () => { sheet('KIFを書き出す', `<pre class="kif" tabindex="0">${esc(kifText({ ...GM.g.data, meta: { ...GM.g.data.meta, sente: GM.g.sente, gote: GM.g.gote, date: GM.g.date } }))}</pre><button type="button" class="bt ink wide" data-a="kifcopy">コピーする</button>`); };
A.kifcopy = () => { const t = $('.kif').textContent; (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast('コピーしました'), () => toast('コピーできませんでした。文字を長押しして選んでください')); };
A.ginfo = () => {
  const g = GM.g, t = (s) => { const x = g.tags[s]; return `<div class="gi ${s === GM.self ? 'y' : 'o'}"><small>${s === 's' ? '☗先手' : '☖後手'}${GM.own ? (s === GM.self ? '・あなた' : '・相手') : ''}</small><b>${esc(s === 's' ? g.sente : g.gote)}</b><p>${stNames(x).join('・') || '未分類'}</p><p>${x.cs.join(' → ') || '囲いなし'}</p></div>`; };
  sheet('対局情報', `<div class="gis">${t(GM.self)}${t(flip(GM.self))}</div><h3>結果</h3>${seg('gres', [['w', '勝ち'], ['l', '負け'], ['d', '引き分け'], ['u', 'わからない']], resOf(g) || 'u')}<p class="nt">引き分けと「わからない」は、勝率に数えません。</p>`);
};
A.gres = (v) => { const g = GM.g; g.win = v === 'w' ? GM.self : v === 'l' ? flip(GM.self) : v; g._w = g._art = null; A.ginfo(); show(); };

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { if (!$('#dlg').hidden) A.dlgno(); else if (!$('#shw').hidden) A.closesheet(); else if (STACK.length) A.pop(); else if (!$('#game').hidden) A.back(); return; }
  if ($('#game').hidden || STACK.length || !$('#shw').hidden || GM.quiz || /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;
  const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
  if (d) { e.preventDefault(); step(d); }
});
