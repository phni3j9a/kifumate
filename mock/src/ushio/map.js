/* ---------- 画面と状態の一覧: every screen and every state the app can be in, one tap away ----------
   Beside the phone on a wide window; a page of its own (設定 → 画面と状態の一覧) on a phone. */
const MAP = [
  ['基本の画面', [['棋譜', 'home'], ['対局', 'game'], ['次の一手', 'next'], ['戦績', 'stats'], ['取り込み', 'import'], ['設定', 'settings'], ['はじめて開いたとき', 'onb']]],
  ['解析できる回数', [['今日の1局を使う', 'none'], ['2局目からはチケット', 'q:tix'], ['中止してもどる', 'q:back'], ['日付が変わった', 'q:next'], ['無料で使い切った', 'q:free0'], ['有料の残りわずか', 'q:paid2'], ['有料で使い切った', 'q:paid0'], ['回数の説明', 'quota']]],
  ['深く読む（有料）', [['深く読む', 'hold'], ['勝負所から深く読む', 'holdkey'], ['分岐で候補を見る', 'branch'], ['分岐の「読み」', 'brread'], ['休止中', 'rt:rest'], ['混雑', 'rt:busy'], ['今月の残りわずか', 'rt:low'], ['今月は残り0分', 'rt:0']]],
  ['プラン', [['無料で鍵を押した', 'lock'], ['無料の勝負所', 'free'], ['無料の分岐', 'brfree'], ['有料プランの案内', 'plan'], ['登録の確認', 'buy'], ['登録できた', 'welcome'], ['利用中', 'planin'], ['解約したあと', 'cancel'], ['無料にもどったあと', 'back2'], ['購入が見つからない', 'norestore']]],
  ['対局画面のなか', [['読み', 'read'], ['勝負所', 'key'], ['棋譜の手順', 'kifu'], ['情報', 'info'], ['戦法と囲いを直す', 'tags'], ['評価値の見かた', 'help'], ['メニュー', 'gmenu'], ['KIFを書き出す', 'kif'], ['自分以外の対局', 'watch'], ['以前の精密解析の結果', 'oldres']]],
  ['ふりかえり', [['問題を解く', 'quiz'], ['詰み逃しの問題', 'mate'], ['結果', 'qdone']]],
  ['解析の進み', [['解析中', 'run'], ['解析待ち', 'wait'], ['通信が切れて中断', 'pause'], ['終えられなかった', 'fail'], ['途中までの結果', 'part'], ['前回の結果が不明', 'lost'], ['はじめての解析', 'first']]],
  ['さがす・絞り込む', [['リスト表示', 'list'], ['絞り込み', 'filter'], ['絞り込んだあと', 'filtered'], ['当てはまらない', 'nohit'], ['検索', 'search'], ['戦績からの一覧', 'record']]],
  ['取り込みの結果', [['読み取れた', 'im:new'], ['保存済み', 'im:dup'], ['途中で切れた', 'im:cut'], ['手数が飛んだ', 'im:gap'], ['指せない手', 'im:ill'], ['棋譜ではない', 'im:non'], ['名前が違う', 'im:nob'], ['両方が自分の名前', 'im:two']]],
  ['そのほか', [['棋譜が1局もない', 'empty'], ['通信なし', 'offline'], ['自分の対局者名', 'names'], ['バックアップ', 'backup'], ['復元の確認', 'bkpre'], ['復元できない', 'bkbad'], ['このアプリについて', 'about'], ['利用規約', 'terms'], ['プライバシー', 'privacy']]],
];
/* some states belong to one plan; the others are shown on the plan that was chosen last, which is free to begin with */
const ON_PAID = ['hold', 'holdkey', 'branch', 'brread', 'rt', 'planin', 'cancel', 'welcome', 'q:paid2', 'q:paid0'], ON_FREE = ['lock', 'free', 'brfree', 'plan', 'buy', 'norestore', 'back2', 'none', 'q'];
const planFor = (v) => { const f = (l) => l.includes(v) || l.includes(v.split(':')[0]); return f(ON_PAID) ? 'paid' : f(ON_FREE) ? 'free' : UI.plan || 'free'; };
const mapHtml = () => `<div class="jm">${MAP.map(([h, l]) => `<h3>${h}</h3><div>${l.map(([t, v]) => `<button type="button" data-a="jump2" data-v="${v}">${t}</button>`).join('')}</div>`).join('')}</div>`;
PAGES.map = () => `${pageHead('画面と状態の一覧')}<div class="spc"><p class="nt">このモックだけの画面です。押すと、その画面や状態に移ります。棋譜は、最初の26局に戻ります。</p>${mapHtml()}</div>`;

/* put everything back to an app in use for a few months, then change only what the state needs */
function resetAll(plan) {
  JOBS.length = 0; clearTimeout(jobT); clearTimeout(arrowT); untoast();
  if (sheetOn()) A.closesheet();
  $('#dlg').hidden = true; dlgOk = dlgNo = null;
  popAll(); stopAuto(); RT.hold = RT.on = RT.low = RT.jam = RT.nap = false; rtOff();
  if (!$('#game').hidden) { $('#game').hidden = true; PH.classList.remove('ingame', 'qdone'); layers(); }
  Object.assign(GM, { quiz: false, g: null, back: null, br: null, old: null });
  DB.plan = plan; DB.cancel = false; UI.want = null; GAVE.clear(); DB.online = true; PH.classList.remove('off'); UI.store = 'found'; UI.shelf = 'art';
  seedData(); seedDone(); seen2.clear(); OB.g = null;
  Object.assign(HM, { k: 'all', q: '', f: newF() }); SS.f = newF(); SS.dim = 'my'; NX.f = 'left'; NX.n = 10; Object.assign(BK, { st: 'idle', bad: null }); readKif('');
  UI.tab = 'home'; $$('.pg').forEach((p) => { p.scrollTop = 0; });
}
/* every state has an address of its own: #run, #im-new … ("settings" is taken by the page this one may be shown in) */
const hashOf = (v) => (v === 'settings' ? 'prefs' : v.replace(':', '-'));
const byKey = (k) => DB.games.find((g) => g.key === k) || DB.games[0];
const NONE = 'tsugumi-1114';                      // the game that has not been analysed yet
A.jump2 = async (v) => {
  resetAll(planFor(v));
  A.jump2.v = v; try { history.replaceState(null, '', '#' + hashOf(v)); } catch (e) { /* not allowed here */ }
  const id = A.jump2.n = (A.jump2.n || 0) + 1, still = () => A.jump2.n === id, soon = (f, ms = 750) => setTimeout(() => { if (still()) { stopAuto(); f(); } }, RM.matches ? 60 : ms);
  const tab = (t) => { UI.tab = t; drawTabs(); }, game = (g, o) => { tab('home'); openGame((g || GAME1).id, o); }, none = byKey(NONE), big = questionsOf(GAME1).slice().sort((a, b) => b.loss - a.loss)[0];
  /* a game at one move, with something done to it once the board has arrived */
  const at = (ply, f, ms = 1700) => { game(null, { ply }); soon(() => { if (GM.ply !== ply || GM.br) go(ply); f(); }, ms); };
  const job = (at, o = {}) => { const j = { id: o.g || none.id, pay: nextPay() || 'day', st: 'run', at, n: gameById(o.g || none.id).plies, fail: !!o.fail }; JOBS.push(j); return j; };
  const [a, b] = v.split(':');
  if (['home', 'next', 'stats'].includes(v)) tab(v);
  else if (v === 'game') game();
  else if (v === 'read' || v === 'key' || v === 'kifu' || v === 'info') at(v === 'read' ? big.i - 1 : big.i, () => setOpen(true, v));
  else if (v === 'tags') at(big.i, () => { setOpen(true, 'info'); A.tagedit(GM.self); });
  else if (v === 'branch') at(big.i - 1, () => { RT.on = true; tryMove(freeMove(GM.P[GM.ply])); });
  else if (v === 'brread') at(big.i - 1, () => { RT.on = true; setOpen(true, 'read'); tryMove(freeMove(GM.P[GM.ply])); });
  else if (v === 'brfree') at(big.i - 1, () => tryMove(freeMove(GM.P[GM.ply])));
  else if (v === 'hold') { game(byKey(DEMO.k), { ply: DEMO.i }); soon(() => { if (GM.ply !== DEMO.i) go(DEMO.i); A.deep(); }, 1700); }
  else if (v === 'holdkey') at(big.i, () => { setOpen(true, 'key'); soon(() => A.deepat(big.i), 900); });
  else if (v === 'lock') at(big.i - 1, () => { setOpen(true, 'read'); A.deep(); });
  else if (v === 'help' || v === 'gmenu' || v === 'kif') at(big.i, () => A[v]());
  else if (v === 'watch') game(byKey('kiji-1101'), { ply: 65 });
  else if (v === 'oldres') { const g = byKey('kawasemi-1024'), q = questionsOf(g)[0]; game(g, { ply: q.i - 1 }); soon(() => { go(q.i - 1); setOpen(true, 'read'); }, 1700); }
  else if (v === 'quiz') { tab('home'); A.quiz(GAME1.id); }
  else if (v === 'mate') { tab('next'); const q = allQuestions().find((x) => x.mate); A.quizone(qKey(q)); }
  else if (v === 'qdone') { tab('home'); A.quiz(GAME1.id); const n = QZ.list.length; QZ.tok = null; QZ.res = QZ.list.map((_, i) => (i === n - 2 ? 'ng' : 'ok')); quizDone(); }
  else if (v === 'none') game(none, { ply: 0 });
  else if (v === 'run' || v === 'wait' || v === 'pause' || v === 'fail') {
    if (v === 'wait') { job(8, { g: byKey('sekirei-1112').id }); job(-1).st = 'wait'; }
    else job(v === 'run' ? 20 : v === 'pause' ? 58 : Math.floor(none.plies * .5), { fail: v === 'fail' });
    if (v === 'pause') { DB.online = false; PH.classList.add('off'); }
    game(none); jobLoop();
  } else if (v === 'part') { none.an = 'part'; none.upto = 61; game(none, { ply: 61 }); }
  else if (v === 'lost') { none.note = 'lost'; game(none, { ply: 0 }); }
  else if (v === 'first') { DB.games = [none]; DB.celebrated = false; DB.usage = usageOf(); job(60); game(none); jobLoop(); }
  else if (a === 'q') qState2(b, none, tab, game, job, soon);
  else if (v === 'quota') { shelfTop(tab); soon(A.quota, 400); }
  else if (v === 'list') { UI.shelf = 'list'; tab('home'); $('#pg-home').scrollTop = $('.shelf').offsetTop - 60; }
  else if (v === 'filter' || v === 'filtered' || v === 'nohit') {
    if (v !== 'filter') HM.f = { ...newF(), who: 'me', per: '90', side: v === 'nohit' ? 'g' : 'b', my: v === 'nohit' ? ['矢倉'] : ['四間飛車', '矢倉'], op: v === 'nohit' ? ['中飛車'] : [] };
    tab('home'); $('#pg-home').scrollTop = $('.shelf').offsetTop - 60; if (v === 'filter') A.filter('home');
  } else if (v === 'search') { tab('home'); push('search'); }
  else if (v === 'record') { tab('stats'); A.vsel(F); }
  else if (a === 'im') { tab('home'); readKif(sampleKif(b)); push('import'); }
  else if (v === 'buy') { tab('home'); push('plan'); soon(A.buy, 500); }
  else if (v === 'plan') { tab('home'); push('plan'); }
  else if (v === 'planin' || v === 'cancel') { DB.cancel = v === 'cancel'; tab('home'); push('plan'); }
  else if (v === 'welcome') { game(null, { ply: big.i - 1 }); UI.want = { id: GAME1.id, ply: big.i - 1 }; push('welcome', GAME1.id); }
  else if (v === 'back2') { DB.usage.day = 1; const g = byKey('kawasemi-1024'), q = questionsOf(g)[0]; game(g, { ply: q.i - 1 }); soon(() => { go(q.i - 1); setOpen(true, 'read'); toast('有料プランが終わりました。保存した結果は、そのまま見られます'); }, 1700); }
  else if (v === 'norestore') { UI.store = 'none'; tab('home'); push('plan'); soon(A.restore, 500); }
  else if (v === 'free') { const g = byKey('sekirei-1112'), q = questionsOf(g)[0]; game(g, { ply: q.i }); soon(() => { go(q.i); setOpen(true, 'key'); }, 1700); }
  else if (a === 'rt') { DB.usage.rt = b === 'low' ? 282 : b === '0' ? 300 : 48; at(big.i - 1, () => { RT.jam = b === 'busy'; RT.nap = b === 'rest'; A.deep(); }); }
  else if (v === 'onb') { clearData(); tab('home'); push('onb'); OB.n = 0; OB.ok = false; OB.first = true; redraw(); }
  else if (v === 'empty') { clearData(); tab('home'); }
  else if (v === 'offline') { setOnline(false); tab('home'); }
  else if (v === 'bkpre' || v === 'bkbad') { DB.games = DB.games.slice(0, 14); tab('home'); push('backup'); A.bkin(v === 'bkpre' ? 'ok' : 'broken'); }
  else { tab('home'); push(v); }
  deskSync();
  $$('#dk-m button').forEach((x) => x.setAttribute('aria-current', x.dataset.v === v));
};
/* what the day has cost so far */
const shelfTop = (tab) => { tab('home'); $('#pg-home').scrollTop = $('.shelf').offsetTop - 150; };
function qState2(b, none, tab, game, job, soon) {
  const u = DB.usage;
  if (b === 'tix') { u.day = 1; game(none, { ply: 0 }); return; }
  if (b === 'back') {
    u.day = 1; const j = job(34); game(none); jobLoop();
    soon(() => { if (!JOBS.includes(j)) return; dropJob(j); clearTimeout(jobT); jobSay(j, 'stop'); toast(`解析を中止しました。${paidBack(j)}`); }, 1500);
    return;
  }
  if (b === 'next') {
    shelfTop(tab);
    soon(() => { const k = $('.qbar .kmt'); if (k && !RM.matches) k.animate([{ scale: '.3', rotate: '-50deg' }, { scale: '1.35', rotate: '10deg', offset: .5 }, { scale: '1' }], { duration: 560, easing: 'ease-out' }); toast('日付が変わりました。今日の1局が使えます'); }, 500);
    return;
  }
  if (b === 'paid2') { u.day = 8; shelfTop(tab); return; }
  u.day = dayMax(); if (b === 'free0') u.tix = 0;
  game(none, { ply: 0 }); soon(A.limit, 1100);
}
/* a move that is neither the one played nor in the saved lines, so that the reading has something to do */
function freeMove(p) {
  const st = stAt(GM.g, p.ply), g = gridOf(posOf(st)), side = turnSide(p.ply), no = new Set([usisOf(GM.g)[p.ply], ...p.cands.map((c) => c.usi)]);
  for (const k of ['G', 'S', 'P', 'K']) for (const c of st) if (!c.hand && c.side === side && c.k === k && !c.prom) for (const [f, r] of legalFrom(g, c.f, c.r)) { const u = toSq(c.f, c.r) + toSq(f, r); if (!no.has(u) && !g[r - 1][f - 1] && !canPromote(c, c.r, r)) return u; }
  return p.cands[0].usi;
}
