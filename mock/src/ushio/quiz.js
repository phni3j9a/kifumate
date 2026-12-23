/* ---------- 次の一手: the user's own mistakes, played again ---------- */
const QZ = { list: [], n: 0, res: [], step: 'ask', back: null };
const DONE = {}; /* solved or missed so far: 'gameId:ply' → 'ok' | 'ng' */
const qKey = (q) => q.g + ':' + q.i;

A.quiz = (id) => { if (!RUN || RUN.id !== id) startQuiz(questionsOf(gameById(id)), GM.g && !$('#game').hidden ? { id, ply: GM.ply } : null); };
A.quizone = (key) => { const [id, i] = key.split(':'); startQuiz(questionsOf(gameById(id)).filter((q) => q.i === +i), null); };
A.quizall = () => startQuiz(allQuestions().filter((q) => DONE[qKey(q)] !== 'ok'), null);
const allQuestions = () => DB.games.filter((g) => g.data && !isRun(g)).flatMap(questionsOf);

function startQuiz(list, back) {
  if (!list.length) return;
  Object.assign(QZ, { list, n: 0, res: [], back });
  openGame(list[0].g, { quiz: true });
  setQuestion(true);
}
function quitQuiz() {
  const b = QZ.back;
  stopAuto(); GM.quiz = false;
  PH.classList.remove('qdone');
  if (b) openGame(b.id, { ply: b.ply }); else closeGame();
}
A.qquit = quitQuiz;
async function setQuestion(first) {
  const q = QZ.list[QZ.n];
  if (GM.g.id !== q.g) openGame(q.g, { quiz: true });
  QZ.step = 'wait'; QZ.hint = false; QZ.tries = 0;
  PH.classList.remove('qdone');
  GM.br = null; GM.ply = Math.max(0, q.i - 2);
  drawQuiz();
  relayout(first); quizShow(first);
  const id = QZ.tok = {};
  await wait(RM.matches ? 0 : 700);
  if (QZ.tok !== id || !GM.quiz) return;
  GM.ply = q.i - 1; koma(1); QZ.step = 'ask'; quizShow(); drawQuiz();
}
function quizShow(still) {
  const c = here();
  Stage.place(c.st, c.last);
  Stage.level(c.cp == null ? Stage.w : wSelf(c.cp), still);
  Stage.el.classList.toggle('turn-y', c.side === Stage.bottom); Stage.el.classList.remove('ended');
  Stage.say('t', QZ.list.length > 1 ? `<span class="pips">${QZ.list.map((_, i) => `<i class="${i === QZ.n ? 'on' : ''} ${QZ.res[i] || ''}"></i>`).join('')}</span>` : '次の一手');
  if (QZ.step === 'ask' && QZ.hint) { const b = bestBefore(QZ.list[QZ.n].i); if (b.usi[1] !== '*') { const [x, y] = Stage.xy(...sq(b.usi)); $('.hls', Stage.el).insertAdjacentHTML('beforeend', `<i class="hint" style="transform:translate(${x}px,${y}px)"></i>`); } else { const s = Stage.slots(Stage.st)[GM.self + b.usi[0]]; $('.hls', Stage.el).insertAdjacentHTML('beforeend', `<i class="hint" style="transform:translate(${s[0]}px,${s[1]}px)"></i>`); } }
}
function drawQuiz() {
  const w = $('#qz'), q = QZ.list[QZ.n], g = GM.g, p = GM.P[q.i], b = bestBefore(q.i), last = QZ.n === QZ.list.length - 1;
  const before = pct(wAt(q.i - 1)), after = pct(wAt(q.i));
  const next = `<button type="button" class="bt ink wide" data-a="qnext">${last ? '結果を見る' : '次の問題へ'}</button>`;
  const head = (t, s) => `<h2>${t}</h2><p>${s}</p>`;
  let h, tone = '';
  if (QZ.step === 'ask' || QZ.step === 'wait') {
    h = head(q.mate ? '詰みがあります。どう指す？' : 'ここで、どう指す？', q.mate ? `${q.i}手目、あなたの番。本譜では${q.mate}手詰めを逃しました。` : `${q.i}手目、あなたの番。勝率は${before}%。本譜ではここで${after}%まで下がりました。`)
      + `<div class="qb"><button type="button" class="bt" data-a="qhint" ${QZ.hint ? 'disabled' : ''}>${ic('bulb')}ヒント</button><button type="button" class="bt" data-a="qshow">答えを見る</button></div>`;
  } else {
    const v = QZ.v, now = v.w == null ? null : pct(v.w);
    if (v.kind === 'best') { tone = 'ok'; h = head(q.mate ? `正解！ ${q.mate}手詰めです` : '正解！ 最善の手です', q.mate ? `${b.pv.map(mv).join(' ')} まで。本譜は ${mv(p.move.ja)} でした。` : `勝率は${now}%のまま。本譜の ${mv(p.move.ja)} では${after}%でした。`) + `<div class="qb"><button type="button" class="bt" data-a="qline">${ic('play')}つづきを見る</button></div>${next}`; }
    else if (v.kind === 'same') { tone = 'wet'; h = head('本譜と同じ手です', q.mate ? `${mv(p.move.ja)} では、すぐには詰みません。` : `${mv(p.move.ja)} で、勝率は${before}%から${after}%に下がります。`) + `<div class="qb"><button type="button" class="bt" data-a="qretry">${ic('return')}もう一度</button><button type="button" class="bt ink" data-a="qshow">答えを見る</button></div>`; }
    else if (v.kind === 'cand') { const near = before - now < 8; tone = near ? 'ok' : ''; h = head(near ? 'わるくない手です' : 'もっといい手があります', `${mv(v.ja)} なら${now}%。最善の手は${before}%です。`) + `<div class="qb"><button type="button" class="bt" data-a="qretry">${ic('return')}もう一度</button><button type="button" class="bt ink" data-a="qshow">答えを見る</button></div>`; }
    else if (v.kind === 'none') { h = head('候補にない手です', q.mate ? `${mv(v.ja)} では、${q.mate}手で詰みません。` : `${mv(v.ja)} は、保存した解析の候補に入っていません。`) + `<div class="qb"><button type="button" class="bt" data-a="qretry">${ic('return')}もう一度</button><button type="button" class="bt ink" data-a="qshow">答えを見る</button></div>`; }
    else { h = head(`答えは ${mv(b.ja)}`, q.mate ? `${b.pv.map(mv).join(' ')} までの${q.mate}手詰めです。` : `勝率${before}%を保てる手です。${b.pv.slice(1, 5).map(mv).join(' ')} と続きます。`) + `<div class="qb"><button type="button" class="bt" data-a="qretry">${ic('return')}自分で指す</button><button type="button" class="bt" data-a="qline">${ic('play')}もう一度見る</button></div>${next}`; }
  }
  w.className = tone;
  const v = QZ.v, face = QZ.step === 'said' ? { best: 'face-good', same: 'face-oops', cand: tone ? 'face-good' : 'face-turn', none: 'face-hmm', told: 'face-turn' }[v.kind] : QZ.hint ? 'face-turn' : 'face-hmm';
  w.innerHTML = `<div class="qi">${h.replace('<div class="qb">', `$&${pic(face, 'qf')}`)}</div>`;
  relayout();
}
function quizMove(usi) {
  if (QZ.step !== 'ask') { return; }
  const q = QZ.list[QZ.n], b = bestBefore(q.i), P0 = GM.P[q.i - 1], c = (P0.cands || []).find((x) => x.usi === usi);
  addBranch(usi);
  const m = GM.br.moves[0], same = GM.P[q.i].move.usi === usi, best = b.usi === usi;
  const cp = best ? b.cp : same ? GM.P[q.i].cp : q.mate ? null : c ? c.cp : null;
  m.cp = cp;
  QZ.v = { kind: best ? 'best' : same ? 'same' : c && !q.mate ? 'cand' : 'none', w: cp == null ? null : wSelf(cp), ja: m.ja };
  QZ.tries++;
  record(best ? 'ok' : 'ng');
  QZ.step = 'said';
  koma(1); if (navigator.vibrate) navigator.vibrate(best ? [12, 60, 20] : 24);
  quizShow(); drawQuiz();
  if (best) confetti($('#game')), Stage.el.classList.add('burst'), setTimeout(() => Stage.el.classList.remove('burst'), 900);
}
/* only the first try counts */
function record(r) { if (!QZ.res[QZ.n]) { QZ.res[QZ.n] = r; } const k = qKey(QZ.list[QZ.n]); if (r === 'ok' || !DONE[k]) DONE[k] = r; }
A.qhint = () => { QZ.hint = true; quizShow(); drawQuiz(); };
A.qretry = () => { stopAuto(); GM.br = null; QZ.step = 'ask'; GM.ply = QZ.list[QZ.n].i - 1; koma(.6); quizShow(); drawQuiz(); };
A.qshow = () => { record('ng'); QZ.step = 'said'; QZ.v = { kind: 'told' }; drawQuiz(); A.qline(); };
A.qline = async () => {
  const q = QZ.list[QZ.n], b = bestBefore(q.i), id = ++autoId;
  GM.auto = id; GM.br = null; GM.ply = q.i - 1; quizShow(); Stage.arrow(b.usi, GM.self);
  await wait(900);
  for (let i = 0; i < Math.min(b.pvUsi.length, 5); i++) {
    if (GM.auto !== id || !GM.quiz) return;
    addBranch(b.pvUsi[i], b.pv[i]); GM.br.moves[i].cp = b.cp; koma(1); quizShow();
    await wait(850);
  }
  if (GM.auto === id) GM.auto = 0;
};
A.qnext = () => { stopAuto(); if (QZ.n < QZ.list.length - 1) { QZ.n++; setQuestion(); } else quizDone(); };
function quizDone() {
  const ok = QZ.res.filter((r) => r === 'ok').length, n = QZ.list.length, g = GM.g, one = QZ.list.every((q) => q.g === g.id);
  QZ.step = 'done'; QZ.tok = null;
  PH.classList.add('qdone');
  const w = $('#qz');
  w.className = 'done';
  w.innerHTML = `${art(g, 'bg', 'end')}<div class="qd"><p class="qs"><b>${ok}</b><span>/ ${n}問</span></p><h2>${ok === n ? 'ぜんぶ自分で見つけました！' : ok ? `${ok}つの悪手を、自分で直せました` : 'もう一度、指してみましょう'}</h2>
    <ul>${QZ.list.map((q, i) => `<li class="${QZ.res[i]}"><b>${mv(bestBefore(q.i).ja)}</b><small>${one ? '' : `${esc(oppName(gameById(q.g)))}・`}${q.i}手目</small>${ic(QZ.res[i] === 'ok' ? 'check' : 'return')}</li>`).join('')}</ul>
    ${raft(ok === n ? 'goal' : ok ? 'learn-first' : 'onb-7', 'body qp')}
    <div class="qb">${ok < n ? '<button type="button" class="bt" data-a="qagain">もう一度解く</button>' : ''}<button type="button" class="bt ink" data-a="qquit">${QZ.back ? '対局にもどる' : 'おわる'}</button></div></div>`;
  if (ok) { confetti(w, 20 + ok * 10); koma(1); }
}
A.qagain = () => { const l = QZ.list.filter((_, i) => QZ.res[i] !== 'ok'); startQuiz(l, QZ.back); };

/* ---------- the tab: every question collected from the user's games ---------- */
function drawNext() {
  const all = allQuestions(), left = all.filter((q) => DONE[qKey(q)] !== 'ok'), top = left[0] || all[0], pg = $('#pg-next');
  if (!all.length) {
    pg.innerHTML = `<div class="empty">${seaArt(raft('face-hmm', 'emp'))}<h1>解く問題は、まだありません</h1><p>対局を解析すると、あなたの悪手がここで<span class="nw">「次の一手」</span>の問題になります。</p><button type="button" class="bt ink wide" data-a="${DB.games.length ? 'tab' : 'push'}" data-v="${DB.games.length ? 'home' : 'import'}">${DB.games.length ? '棋譜を見る' : '棋譜を取り込む'}</button></div>`;
    return;
  }
  const st = (q) => { const P = gameById(q.g).data.positions; let s = startState(P[0].sfen); for (let i = 1; i < q.i; i++) s = play(s, P[i].move.usi, moverSide(i)); return s; };
  const g = gameById(top.g), P = g.data.positions, bd = (q, big) => { const gg = gameById(q.g), m = gg.data.positions[q.i - 1].move; return miniBoard(st(q), gg.self, big && m ? sq(m.to) : null); };
  pg.innerHTML = `<div class="nx"><header><h1>次の一手</h1><p>自分の対局で、勝率が<br>大きく下がった場面です。</p>${pic('face-hmm', 'nxc')}</header>
    <button type="button" class="nxb" data-a="quizone" data-v="${qKey(top)}"><span class="nxm">${bd(top, true)}</span><span class="nxt"><b>${top.mate ? `${top.mate}手詰めを見つける` : `${pct(series(g)[top.i - 1])}%を守る手は？`}</b><small>${esc(oppName(g))} 戦・${top.i}手目</small></span></button>
    ${left.length > 1 ? `<button type="button" class="bt ink wide" data-a="quizall">のこり${left.length}問をつづけて解く</button>` : ''}
    <ul class="nxl">${all.map((q) => { const s = DONE[qKey(q)], gg = gameById(q.g); return `<li><button type="button" data-a="quizone" data-v="${qKey(q)}"><span class="s">${bd(q)}</span><span><b>${q.mate ? `${q.mate}手詰め` : `${pct(series(gg)[q.i - 1])}% → ${pct(series(gg)[q.i])}%`}</b><small>${esc(oppName(gg))} 戦・${q.i}手目</small></span>${s === 'ok' ? `<em class="ok">${ic('check')}</em>` : s ? '<em>もう一度</em>' : ''}</button></li>`; }).join('')}</ul></div>`;
}
