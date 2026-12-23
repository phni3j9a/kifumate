/* ---------- 画面と状態の一覧: every screen and every state the app can be in, one tap away ----------
   Beside the phone on a wide window; a page of its own (設定 → 画面と状態の一覧) on a phone. */
const MAP = [
  ['基本の画面', [['棋譜', 'home'], ['対局', 'game'], ['次の一手', 'next'], ['戦績', 'stats'], ['取り込み', 'import'], ['設定', 'settings'], ['はじめて開いたとき', 'onb']]],
  ['対局画面のなか', [['読み', 'read'], ['勝負所', 'key'], ['棋譜の手順', 'kifu'], ['情報', 'info'], ['戦法と囲いを直す', 'tags'], ['別の手を試す（分岐）', 'branch'], ['深く読む', 'hold'], ['深く読む（休止中）', 'rt:rest'], ['深く読む（混雑）', 'rt:busy'], ['評価値の見かた', 'help'], ['メニュー', 'gmenu'], ['KIFを書き出す', 'kif'], ['自分以外の対局', 'watch']]],
  ['ふりかえり', [['問題を解く', 'quiz'], ['詰み逃しの問題', 'mate'], ['結果', 'qdone']]],
  ['解析の進み', [['まだ解析していない', 'none'], ['解析中', 'run'], ['勝負所を深読み中', 'deep'], ['解析待ち', 'wait'], ['通信が切れて中断', 'pause'], ['終えられなかった', 'fail'], ['途中までの結果', 'part'], ['前回の結果が不明', 'lost'], ['はじめての解析', 'first']]],
  ['さがす・絞り込む', [['リスト表示', 'list'], ['絞り込み', 'filter'], ['絞り込んだあと', 'filtered'], ['当てはまらない', 'nohit'], ['検索', 'search'], ['戦績からの一覧', 'record']]],
  ['取り込みの結果', [['読み取れた', 'im:new'], ['保存済み', 'im:dup'], ['途中で切れた', 'im:cut'], ['手数が飛んだ', 'im:gap'], ['指せない手', 'im:ill'], ['棋譜ではない', 'im:non'], ['名前が違う', 'im:nob'], ['両方が自分の名前', 'im:two']]],
  ['プランと残り', [['有料プランの案内', 'plan'], ['登録の確認', 'buy'], ['登録できた', 'welcome'], ['購入が見つからない', 'norestore'], ['利用中', 'planin'], ['解約したあと', 'cancel'], ['無料プランの対局', 'free'], ['無料で残り0局', 'lim:free'], ['精密が残り0局', 'lim:pre'], ['合計が残り0局', 'lim:all'], ['リアルタイム残りわずか', 'rt:low'], ['リアルタイム残り0分', 'rt:0']]],
  ['そのほか', [['棋譜が1局もない', 'empty'], ['通信なし', 'offline'], ['自分の対局者名', 'names'], ['バックアップ', 'backup'], ['復元の確認', 'bkpre'], ['復元できない', 'bkbad'], ['このアプリについて', 'about'], ['利用規約', 'terms'], ['プライバシー', 'privacy']]],
];
const mapHtml = () => `<div class="jm">${MAP.map(([h, l]) => `<h3>${h}</h3><div>${l.map(([t, v]) => `<button type="button" data-a="jump2" data-v="${v}">${t}</button>`).join('')}</div>`).join('')}</div>`;
PAGES.map = () => `${pageHead('画面と状態の一覧')}<div class="spc"><p class="nt">このモックだけの画面です。押すと、その画面や状態に移ります。棋譜は、最初の26局に戻ります。</p>${mapHtml()}</div>`;

/* put everything back to an app in use for a few months, then change only what the state needs */
function resetAll() {
  JOBS.length = 0; clearTimeout(jobT); clearTimeout(arrowT); untoast();
  if (sheetOn()) A.closesheet();
  $('#dlg').hidden = true; dlgOk = dlgNo = null;
  popAll(); stopAuto(); RT.hold = RT.on = RT.low = RT.jam = RT.nap = false; RT.told = false; rtOff();
  if (!$('#game').hidden) { $('#game').hidden = true; PH.classList.remove('ingame', 'qdone'); layers(); }
  Object.assign(GM, { quiz: false, g: null, back: null, br: null, old: null });
  DB.plan = 'paid'; DB.cancel = false; DB.online = true; PH.classList.remove('off'); UI.store = 'found'; UI.shelf = 'art';
  seedData(); seedDone(); seen2.clear(); OB.g = null;
  Object.assign(HM, { k: 'all', q: '', f: newF() }); SS.f = newF(); SS.dim = 'my'; NX.f = 'left'; NX.n = 10; Object.assign(BK, { st: 'idle', bad: null }); readKif('');
  UI.tab = 'home'; $$('.pg').forEach((p) => { p.scrollTop = 0; });
}
/* every state has an address of its own: #run, #im-new … ("settings" is taken by the page this one may be shown in) */
const hashOf = (v) => (v === 'settings' ? 'prefs' : v.replace(':', '-'));
const byKey = (k) => DB.games.find((g) => g.key === k) || DB.games[0];
const NONE = 'tsugumi-1114';                      // the game that has not been analysed yet
A.jump2 = async (v) => {
  resetAll();
  A.jump2.v = v; try { history.replaceState(null, '', '#' + hashOf(v)); } catch (e) { /* not allowed here */ }
  const id = A.jump2.n = (A.jump2.n || 0) + 1, still = () => A.jump2.n === id, soon = (f, ms = 750) => setTimeout(() => { if (still()) { stopAuto(); f(); } }, RM.matches ? 60 : ms);
  const tab = (t) => { UI.tab = t; drawTabs(); }, game = (g, o) => { tab('home'); openGame((g || GAME1).id, o); }, none = byKey(NONE), big = questionsOf(GAME1).slice().sort((a, b) => b.loss - a.loss)[0];
  /* a game at one move, with something done to it once the board has arrived */
  const at = (ply, f, ms = 1700) => { game(null, { ply }); soon(() => { if (GM.ply !== ply || GM.br) go(ply); f(); }, ms); };
  const job = (kind, at, o = {}) => { const j = { id: o.g || none.id, kind, st: 'run', at, n: gameById(o.g || none.id).plies, deep: kind === 'pre' ? deepOf(gameById(o.g || none.id)) : [], dk: 0, fail: !!o.fail }; JOBS.push(j); return j; };
  const [a, b] = v.split(':');
  if (['home', 'next', 'stats'].includes(v)) tab(v);
  else if (v === 'game') game();
  else if (v === 'read' || v === 'key' || v === 'kifu' || v === 'info') at(v === 'read' ? big.i - 1 : big.i, () => setOpen(true, v));
  else if (v === 'tags') at(big.i, () => { setOpen(true, 'info'); A.tagedit(GM.self); });
  else if (v === 'branch') at(big.i - 1, () => { RT.on = RT.told = true; tryMove(freeMove(GM.P[GM.ply])); });
  else if (v === 'hold') at(big.i - 1, () => { setOpen(true, 'read'); A.deep(); });
  else if (v === 'help' || v === 'gmenu' || v === 'kif') at(big.i, () => A[v]());
  else if (v === 'watch') game(byKey('kiji-1101'), { ply: 65 });
  else if (v === 'quiz') { tab('home'); A.quiz(GAME1.id); }
  else if (v === 'mate') { tab('next'); const q = allQuestions().find((x) => x.mate); A.quizone(qKey(q)); }
  else if (v === 'qdone') { tab('home'); A.quiz(GAME1.id); const n = QZ.list.length; QZ.tok = null; QZ.res = QZ.list.map((_, i) => (i === n - 2 ? 'ng' : 'ok')); quizDone(); }
  else if (v === 'none') game(none, { ply: 0 });
  else if (v === 'run' || v === 'deep' || v === 'wait' || v === 'pause' || v === 'fail') {
    if (v === 'wait') { job('std', 8, { g: byKey('sekirei-1112').id }); const j = job('pre', -1); j.st = 'wait'; }
    else { const j = job('pre', v === 'run' ? 20 : v === 'deep' ? none.plies : v === 'pause' ? 58 : Math.floor(none.plies * .5), { fail: v === 'fail' }); if (v === 'deep') { j.st = 'deep'; j.dk = 0; } }
    if (v === 'pause') { DB.online = false; PH.classList.add('off'); }
    game(none); jobLoop();
  } else if (v === 'part') { none.an = 'part'; none.upto = 61; game(none, { ply: 61 }); }
  else if (v === 'lost') { none.note = 'lost'; game(none, { ply: 0 }); }
  else if (v === 'first') { DB.games = [none]; DB.celebrated = false; DB.usage = usageOf(); job('std', 60); game(none); jobLoop(); }
  else if (v === 'list') { UI.shelf = 'list'; tab('home'); $('#pg-home').scrollTop = $('.shelf').offsetTop - 60; }
  else if (v === 'filter' || v === 'filtered' || v === 'nohit') {
    if (v !== 'filter') HM.f = { ...newF(), who: 'me', per: '90', side: v === 'nohit' ? 'g' : 'b', my: v === 'nohit' ? ['矢倉'] : ['四間飛車', '矢倉'], op: v === 'nohit' ? ['中飛車'] : [] };
    tab('home'); $('#pg-home').scrollTop = $('.shelf').offsetTop - 60; if (v === 'filter') A.filter('home');
  } else if (v === 'search') { tab('home'); push('search'); }
  else if (v === 'record') { tab('stats'); A.vsel(F); }
  else if (a === 'im') { tab('home'); readKif(sampleKif(b)); push('import'); }
  else if (v === 'buy') { DB.plan = 'free'; DB.renew = '2026-12-16'; tab('home'); push('plan'); soon(A.buy, 500); }
  else if (v === 'plan') { DB.plan = 'free'; tab('home'); push('plan'); }
  else if (v === 'planin' || v === 'cancel') { DB.cancel = v === 'cancel'; tab('home'); push('plan'); }
  else if (v === 'welcome') { game(none, { ply: 0 }); push('welcome', none.id); }
  else if (v === 'norestore') { DB.plan = 'free'; UI.store = 'none'; tab('home'); push('plan'); soon(A.restore, 500); }
  else if (v === 'free') { DB.plan = 'free'; const g = byKey('sekirei-1112'), q = questionsOf(g)[0]; game(g, { ply: q.i }); soon(() => { go(q.i); setOpen(true, 'key'); }, 1700); }
  else if (a === 'lim') { if (b === 'free') { DB.plan = 'free'; DB.usage.free = 10; } else if (b === 'pre') DB.usage.precise = 20; else DB.usage.total = 100; game(none, { ply: 0 }); soon(() => A.analyze(b === 'free' ? 'std' : 'pre'), 900); }
  else if (a === 'rt') { DB.usage.rt = b === 'low' ? 282 : b === '0' ? 300 : 48; at(big.i - 1, () => { setOpen(true, 'read'); RT.jam = b === 'busy'; RT.nap = b === 'rest'; if (b !== '0') A.deep(); else { RT.hold = true; rtGo(); drawTab(); rtFull(true); } }); }
  else if (v === 'onb') { clearData(); tab('home'); push('onb'); OB.n = 0; OB.ok = false; OB.first = true; redraw(); }
  else if (v === 'empty') { clearData(); tab('home'); }
  else if (v === 'offline') { setOnline(false); tab('home'); }
  else if (v === 'bkpre' || v === 'bkbad') { DB.games = DB.games.slice(0, 14); tab('home'); push('backup'); A.bkin(v === 'bkpre' ? 'ok' : 'broken'); }
  else { tab('home'); push(v); }
  deskSync();
  $$('#dk-m button').forEach((x) => x.setAttribute('aria-current', x.dataset.v === v));
};
/* a move that is neither the one played nor in the saved lines, so that the reading has something to do */
function freeMove(p) {
  const st = stAt(GM.g, p.ply), g = gridOf(posOf(st)), side = turnSide(p.ply), no = new Set([usisOf(GM.g)[p.ply], ...p.cands.map((c) => c.usi)]);
  for (const k of ['G', 'S', 'P', 'K']) for (const c of st) if (!c.hand && c.side === side && c.k === k && !c.prom) for (const [f, r] of legalFrom(g, c.f, c.r)) { const u = toSq(c.f, c.r) + toSq(f, r); if (!no.has(u) && !g[r - 1][f - 1] && !canPromote(c, c.r, r)) return u; }
  return p.cands[0].usi;
}
