/* ---------- 次の一手: the user's own mistakes, played again ---------- */
const QZ = { list: [], n: 0, res: [], step: 'ask', back: null, more: false, hint: 0, v: null, tok: null };
const DONE = {}; /* solved or missed so far: 'gameId:ply' → 'ok' | 'ng' */
const qKey = (q) => q.g + ':' + q.i;
const allQuestions = () => byDate().filter((g) => !jobOf(g)).flatMap(questionsOf);
const undone = () => allQuestions().filter((q) => DONE[qKey(q)] !== 'ok');
const backTo = () => (GM.g && !$('#game').hidden && !GM.quiz ? { id: GM.g.id, ply: GM.ply, from: GM.back, tab: GM.open && GM.tab } : null);

A.quiz = (id) => { if (!jobOf(gameById(id))) startQuiz(questionsOf(gameById(id)), backTo()); };
A.quizone = (key) => { const [id, i] = key.split(':'), b = backTo(); startQuiz(questionsOf(gameById(id)).filter((q) => q.i === +i), b, !b); };
/* five at a time: enough to finish while waiting for a train */
A.quizset = () => { const l = undone(); startQuiz((l.length ? l : allQuestions()).slice(0, 5), null); };

function startQuiz(list, back, more) {
  if (!list.length) return;
  Object.assign(QZ, { list, n: 0, res: [], back, more: !!more });
  openGame(list[0].g, { quiz: true });
  setQuestion(true);
}
function quitQuiz() {
  const b = QZ.back;
  stopAuto(); GM.quiz = false; QZ.tok = null;
  PH.classList.remove('qdone');
  /* back to where the questions were started from: the same move, the same view */
  if (b) { openGame(b.id, { ply: b.ply, back: b.from, still: true }); if (b.tab) setOpen(true, b.tab); } else closeGame();
}
A.qquit = quitQuiz;
async function setQuestion(first) {
  const q = QZ.list[QZ.n];
  if (GM.g.id !== q.g) openGame(q.g, { quiz: true });
  Object.assign(QZ, { step: 'wait', hint: 0, v: null });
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
  const c = here(), q = QZ.list[QZ.n];
  Stage.place(c.st, c.last);
  Stage.level(c.mate ? (c.by === GM.self ? 100 : 0) : c.cp == null ? Stage.w : wSelf(c.cp), still);
  Stage.el.classList.toggle('turn-y', c.side === Stage.bottom); Stage.el.classList.remove('ended');
  Stage.say('t', QZ.list.length > 1 ? `<span class="pips" aria-label="${QZ.list.length}問中の${QZ.n + 1}問目">${QZ.list.map((_, i) => `<i class="${i === QZ.n ? 'on' : ''} ${QZ.res[i] || ''}"></i>`).join('')}</span>` : '次の一手');
  if (QZ.step === 'ask' && QZ.hint) {
    const b = bestBefore(q.i), put = ([x, y], k = '') => $('.hls', Stage.el).insertAdjacentHTML('beforeend', `<i class="hint ${k}" style="transform:translate(${x}px,${y}px)"></i>`);
    put(b.usi[1] === '*' ? Stage.slots(Stage.st)[GM.self + b.usi[0]] : Stage.xy(...sq(b.usi)));
    if (QZ.hint > 1) put(Stage.xy(...sq(b.usi.slice(2, 4))), 'go');
  }
  /* why the move does not work: the reply it allows */
  if (QZ.step === 'said' && QZ.v.reply && !GM.auto) Stage.arrow(QZ.v.reply, flip(GM.self), true);
}
const qbtn = (a, t, icon, cls = '', dis = '') => `<button type="button" class="bt ${cls}" data-a="${a}" ${dis}>${icon ? ic(icon) : ''}${t}</button>`;
/* what each move is worth, best first, in the colours of the graph */
const qwin = (l) => `<ul>${l.sort((x, y) => y[2] - x[2]).map(([t, ja, w]) => `<li><span>${t}${ja ? `<b>${mv(ja)}</b>` : ''}</span><em>${pct(w)}%</em><i class="lvb" style="--w:${pct(w)}%"></i></li>`).join('')}</ul>`;
function drawQuiz() {
  const w = $('#qz'), q = QZ.list[QZ.n], g = GM.g, p = GM.P[q.i], b = bestBefore(q.i), end = QZ.n === QZ.list.length - 1;
  const left = QZ.more ? undone().filter((x) => qKey(x) !== qKey(q)).length : 0;
  /* one row of buttons in every state: they stay under the thumb, and the board keeps its size */
  const next = QZ.more ? (left ? qbtn('qmore', '次の問題へ', '', 'ink') : qbtn('qquit', 'おわる', '', 'ink')) : qbtn('qnext', !end ? '次の問題へ' : QZ.list.length > 1 ? '結果を見る' : 'おわる', '', 'ink');
  const head = (t, s, l) => `<h2>${t}</h2>${l ? `<div class="qwr">${s ? `<p>${s}</p>` : ''}${qwin(l)}</div>` : `<p>${s}</p>`}`, two = (...l) => `<div class="qb">${l.join('')}</div>`;
  const again = qbtn('qretry', 'もう一度', 'return'), tell2 = qbtn('qshow', '答えを見る', '', 'ink');
  const best = (show) => ['最善の手', show ? b.ja : '', wAt(q.i - 1)], real = ['本譜の手', p.move.ja, wAt(q.i)];
  let h, tone = '';
  if (QZ.step === 'ask' || QZ.step === 'wait') {
    h = head(q.mate ? '詰みがあります。<span class="nw">どう指す？</span>' : 'ここで、どう指す？', `${q.i}手目、あなたの番です。${q.mate ? `本譜では${q.mate}手詰めを逃しました。` : ''}`, q.mate ? 0 : [best(), ['本譜の手', '', wAt(q.i)]])
      + two(qbtn('qhint', QZ.hint ? 'もう少しヒント' : 'ヒント', 'bulb', '', QZ.hint > 1 ? 'disabled' : ''), qbtn('qshow', '答えを見る'));
  } else {
    const v = QZ.v;
    if (v.kind === 'best') { tone = 'ok'; h = head(q.mate ? `正解！ ${q.mate}手詰めです` : '正解！ 最善の手です', q.mate ? `${b.pv.slice(0, q.mate).map(mv).join(' ')} まで。本譜は ${mv(p.move.ja)} でした。` : '', q.mate ? 0 : [best(true), real]) + two(qbtn('qline', 'つづきを見る', 'play'), next); }
    else if (v.kind === 'near') { tone = 'ok'; h = head('それも良い手です！', '', [best(true), ['あなたの手', v.ja, v.w], real]) + two(qbtn('qline', '最善を見る', 'play'), next); }
    else if (v.kind === 'same') { tone = 'wet'; h = head('本譜と同じ手です', q.mate ? `${mv(p.move.ja)} では、すぐには詰みません。` : '', q.mate ? 0 : [best(), ['あなたの手', p.move.ja, wAt(q.i)]]) + two(again, tell2); }
    else if (v.kind === 'cand') h = head('もっといい手があります', v.rt ? 'リアルタイム解析で調べました。' : '', [best(), ['あなたの手', v.ja, v.w], ['本譜の手', '', wAt(q.i)]]) + two(again, tell2);
    else if (v.kind === 'look') h = head('この手を調べています', `リアルタイム解析で、${mv(v.ja)} の先を読んでいます${dots3}`) + two(again, tell2);
    else if (v.kind === 'none') h = head('候補にない手です', q.mate ? `${mv(v.ja)} では、${q.mate}手で詰みません。` : `${mv(v.ja)} は、保存した解析の候補に入っていません。`) + (q.mate ? '' : `<button type="button" class="tx ql" data-a="qask">${paid() ? '' : ic('lock')}この手を調べる</button>`) + two(again, tell2);
    else h = head(`答えは ${mv(b.ja)}`, q.mate ? `${b.pv.slice(0, q.mate).map(mv).join(' ')} までの${q.mate}手詰めです。` : b.pv.slice(1, 5).map(mv).join(' '), q.mate ? 0 : [best(true), real]) + two(qbtn('qretry', '自分で指す'), qbtn('qline', '再生', 'play'), next);
  }
  w.className = tone;
  const v = QZ.v, face = QZ.step === 'said' ? { best: 'face-good', near: 'face-good', same: 'face-oops', cand: 'face-turn', none: 'face-hmm', look: 'face-best', told: 'face-book' }[v.kind] : QZ.hint ? 'face-turn' : 'face-hmm';
  w.innerHTML = `<div class="qi" aria-live="polite">${h.replace('<div class="qb">', `$&${pic(face, 'qf')}`)}</div>`;
  relayout();
}
function quizMove(usi) {
  if (QZ.step !== 'ask') return;
  const q = QZ.list[QZ.n], b = bestBefore(q.i), P0 = GM.P[q.i - 1], c = shown(GM.g, q.i - 1).find((x) => x.usi === usi);
  addBranch(usi);
  const m = GM.br.moves[0], same = GM.P[q.i].move.usi === usi, best = b.usi === usi || (!!q.mate && (m.mate || P0.cands.some((x) => x.usi === usi && x.mate > 0 && x.mate <= q.mate)));
  const cp = best ? b.cp : same ? GM.P[q.i].cp : q.mate ? null : c ? c.cp : null, w = cp == null ? null : wSelf(cp), near = !best && !same && w != null && wAt(q.i - 1) - w < 5;
  m.cp = cp;
  QZ.v = { kind: best ? 'best' : same ? 'same' : near ? 'near' : cp != null ? 'cand' : 'none', w, ja: m.ja, reply: best || near ? null : same ? (GM.P[q.i].cands[0] || {}).usi : c && !q.mate ? c.pvUsi[1] : null };
  const ok = best || near;
  record(ok ? 'ok' : 'ng');
  QZ.step = 'said';
  koma(1); buzz(ok ? [12, 60, 20] : 24);
  quizShow(); drawQuiz();
  if (ok) cheer();
}
function cheer() { chime(); confetti($('#game')); Stage.el.classList.add('burst'); setTimeout(() => Stage.el.classList.remove('burst'), 900); }
/* only the first try counts */
function record(r) { if (!QZ.res[QZ.n]) QZ.res[QZ.n] = r; const k = qKey(QZ.list[QZ.n]); if (r === 'ok' || !DONE[k]) DONE[k] = r; }
A.qhint = () => { QZ.hint = Math.min(2, QZ.hint + 1); quizShow(); drawQuiz(); };
A.qretry = () => { stopAuto(); QZ.tok = null; GM.br = null; QZ.step = 'ask'; QZ.v = null; GM.ply = QZ.list[QZ.n].i - 1; koma(.6); quizShow(); drawQuiz(); };
A.qshow = () => { record('ng'); QZ.tok = null; QZ.step = 'said'; QZ.v = { kind: 'told' }; drawQuiz(); A.qline(); };
A.qline = async () => {
  const q = QZ.list[QZ.n], b = bestBefore(q.i), id = ++autoId, say = QZ.v;
  GM.auto = id; GM.br = null; GM.ply = q.i - 1; quizShow(); Stage.arrow(b.usi, GM.self);
  await wait(RM.matches ? 60 : 900);
  for (let i = 0; i < Math.min(b.pvUsi.length, q.mate || 5); i++) {
    if (GM.auto !== id || !GM.quiz || QZ.v !== say) return;
    addBranch(b.pvUsi[i]); GM.br.moves[i].cp = b.cp; koma(1); quizShow();
    await wait(RM.matches ? 60 : 850);
  }
  if (GM.auto === id) GM.auto = 0;
};
/* a move the saved analysis does not know: the real-time analysis answers on the spot */
A.qask = async () => {
  if (!paid()) { A.rtinfo(); return; }
  if (!DB.online) { ask('通信できません', 'つながると、この手の評価値を調べられます。', 'わかった', null, { no: '', pic: 'sys-offline' }); return; }
  if (rtLeft() <= 0) { ask('今月のリアルタイム解析は残り0分', `${nb(BACK.month)}から、また${DB.usage.rtMax}分使えます。`, 'わかった', null, { no: '', pic: 'sys-limit' }); return; }
  const v = QZ.v, id = QZ.tok = {}, q = QZ.list[QZ.n];
  v.kind = 'look'; drawQuiz();
  const [r] = await Promise.all([rtRead(here(), () => QZ.tok !== id), wait(RM.matches ? 60 : 1100)]);
  if (!r || QZ.tok !== id || !GM.quiz) return;
  DB.usage.rt = Math.min(DB.usage.rtMax, DB.usage.rt + .1);
  v.w = wSelf(r.cp); v.rt = true; v.kind = wAt(q.i - 1) - v.w < 5 ? 'near' : 'cand'; v.reply = v.kind === 'near' ? null : r.usi;
  GM.br.moves[0].cp = r.cp;
  if (v.kind === 'near') { DONE[qKey(q)] = QZ.res[QZ.n] = 'ok'; cheer(); }
  quizShow(); drawQuiz();
};
A.qnext = () => { stopAuto(); if (QZ.n < QZ.list.length - 1) { QZ.n++; setQuestion(); } else if (QZ.list.length > 1) quizDone(); else quitQuiz(); };
A.qmore = () => { stopAuto(); const l = undone().filter((x) => qKey(x) !== qKey(QZ.list[QZ.n])); if (!l.length) { quitQuiz(); return; } Object.assign(QZ, { list: [l[0]], n: 0, res: [] }); setQuestion(); };
function quizDone() {
  const ok = QZ.res.filter((r) => r === 'ok').length, n = QZ.list.length, g = GM.g, one = QZ.list.every((q) => q.g === g.id);
  QZ.step = 'done'; QZ.tok = null;
  PH.classList.add('qdone');
  const w = $('#qz');
  w.className = 'done';
  w.innerHTML = `${one ? art(g, 'bg', 'end') : '<div class="bg wv2"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><path class="far" d="M-3 26C18 26 30 10 48 14S80 34 103 16L103 104L-3 104Z"/><path class="near" d="M-3 40C24 40 34 26 52 30S82 48 103 36L103 104L-3 104Z"/></svg></div>'}<div class="qd" style="--n:${n}"><p class="qs"><b>${ok}</b><span>/ ${n}問</span></p><h2>${ok === n ? 'ぜんぶ自分で見つけました！' : ok ? `${ok}つの悪手を直せました` : 'もう一度、指してみましょう'}</h2>
    <ul>${QZ.list.map((q, i) => { const gg = gameById(q.g); return `<li class="${QZ.res[i]}"><b>${mv(positions(gg)[q.i - 1].cands[0].ja)}</b><small>${one ? '' : `${esc(oppName(gg))}・`}${q.i}手目${q.mate ? `・${q.mate}手詰め` : ''}</small>${ic(QZ.res[i] === 'ok' ? 'check' : 'return')}</li>`; }).join('')}</ul>
    ${raft(ok === n ? 'goal' : ok ? 'learn-first' : 'onb-7', 'body qp')}
    <div class="qb">${ok < n ? qbtn('qagain', 'もう一度解く') : ''}${qbtn('qquit', QZ.back ? '対局にもどる' : 'おわる', '', 'ink')}</div></div>`;
  if (ok) { confetti(w, 20 + ok * 10); koma(1); chime(ok === n ? [784, 988, 1175, 1568] : [784, 988]); }
}
A.qagain = () => { const l = QZ.list.filter((_, i) => QZ.res[i] !== 'ok'); startQuiz(l, QZ.back); };

/* ---------- the tab: every question collected from the user's games ---------- */
const NX = { f: 'left', n: 10 };
const NF = [['left', 'まだ', (q) => !DONE[qKey(q)]], ['ng', 'もう一度', (q) => DONE[qKey(q)] === 'ng'], ['mate', '詰み', (q) => q.mate], ['ok', 'できた', (q) => DONE[qKey(q)] === 'ok'], ['all', 'すべて', () => true]];
const qState = (q) => stAt(gameById(q.g), q.i - 1);
const qw = (q, d) => pct(series(gameById(q.g))[q.i + d]);
function drawNext() {
  const all = allQuestions(), pg = $('#pg-next'), left = all.filter((q) => DONE[qKey(q)] !== 'ok'), y = pg.scrollTop;
  if (!all.length) {
    const has = DB.games.length;
    pg.innerHTML = `<div class="empty">${seaArt(raft('face-hmm', 'emp'))}<h1>解く問題は、まだありません</h1><p>対局を解析すると、あなたの悪手がここで<span class="nw">「次の一手」</span>の問題になります。</p><button type="button" class="bt ink wide" data-a="${has ? 'tab' : 'push'}" data-v="${has ? 'home' : 'import'}">${has ? '棋譜を見る' : '棋譜を取り込む'}</button></div>`;
    return;
  }
  const top = left.find((q) => !DONE[qKey(q)]) || left[0] || all[0], g = gameById(top.g), ok = all.length - left.length;
  if (!all.some(NF.find((f) => f[0] === NX.f)[2])) NX.f = 'all';
  const l = all.filter(NF.find((f) => f[0] === NX.f)[2]), m = positions(g)[top.i - 1].move;
  const li = (q) => { const s = DONE[qKey(q)], gg = gameById(q.g); return `<li><button type="button" data-a="quizone" data-v="${qKey(q)}"><span class="s">${miniBoard(qState(q), gg.self)}</span><span><b>${q.mate ? `${q.mate}手詰め` : `${qw(q, -1)}<u>→</u>${qw(q, 0)}%`}</b><small>${esc(oppName(gg))} 戦・${q.i}手目<br>${dShort(gg.date)}</small></span>${s === 'ok' ? `<em class="ok">${ic('check')}</em>` : s ? '<em>もう一度</em>' : ic('next')}</button></li>`; };
  pg.innerHTML = `<div class="nx"><header><h1>次の一手</h1><p>自分の対局で、勝率が<br>大きく下がった場面です。</p>${pic(left.length ? 'face-hmm' : 'learn-routine', 'nxc')}</header>
    <button type="button" class="nxb" data-a="quizone" data-v="${qKey(top)}"><span class="nxm">${miniBoard(qState(top), g.self, m ? sq(m.to) : null)}</span><span class="nxt"><b>${top.mate ? `${top.mate}手詰めを見つける` : `${qw(top, -1)}%を守る手は？`}</b><small>${esc(oppName(g))} 戦・${top.i}手目</small></span></button>
    <button type="button" class="bt ink wide" data-a="quizset">${left.length ? `${Math.min(5, left.length)}問つづけて解く` : 'もう一度、5問解く'}</button>
    <div class="nxp"><p><b>${ok}</b>問できた<small>／ ${all.length}問</small></p><i style="--w:${(ok / all.length * 100).toFixed(1)}%"></i></div>
    <div class="chips sc">${NF.map(([k, t, f]) => `<button type="button" data-a="nxf" data-v="${k}" aria-pressed="${NX.f === k}">${t}<small>${all.filter(f).length}</small></button>`).join('')}</div>
    ${l.length ? `<ul class="nxl">${l.slice(0, NX.n).map(li).join('')}</ul>` : ''}${l.length > NX.n ? `<button type="button" class="bt wide" data-a="nxmore">もっと見る<small>あと${l.length - NX.n}問</small></button>` : ''}</div>`;
  pg.scrollTop = y;
  const c = $('.chips [aria-pressed=true]', pg); if (c) c.parentElement.scrollLeft = c.offsetLeft - 60;
}
A.nxf = (v) => { NX.f = v; NX.n = 10; drawNext(); };
A.nxmore = () => { NX.n += 15; drawNext(); };
/* a few months of practice, for the state the mock opens in */
function seedDone() {
  for (const k of Object.keys(DONE)) delete DONE[k];
  allQuestions().forEach((q, i) => { const old = gameById(q.g).date < '2026-10-20'; if (old && i % 5) DONE[qKey(q)] = i % 7 === 3 ? 'ng' : 'ok'; else if (!old && i % 6 === 5) DONE[qKey(q)] = 'ng'; });
}
