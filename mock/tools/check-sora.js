// 空模様案のモックの確認: node mock/tools/check-sora.js [mock/dist/app-sora.standalone.html]   （Playwright が必要）
// 互いに関係のない項目を別々のページで並列に確かめるので、30秒ほどで終わる。
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const file = path.resolve(process.argv[2] || path.join(__dirname, '../dist/app-sora.standalone.html')), url = 'file://' + file;
let pass = 0; const fails = [];
const ok = (c, label) => { if (c) pass++; else fails.push(label); };

/* 盤の升を、実際の座標で押す */
const tap = async (p, f, r) => { const b = await p.evaluate(([f, r]) => { const g = BD.pcsEl.getBoundingClientRect(); return [g.left + (colOf(f) + .5) * BD.c, g.top + (rowOf(r) + .5) * BD.h]; }, [f, r]); await p.touchscreen.tap(b[0], b[1]); await p.waitForTimeout(90); };
const text = (p) => p.evaluate(() => document.querySelector('#scr').innerText.replace(/\s+/g, ' '));
const act = async (p, a, v) => { await p.evaluate(([a, v]) => { const e = [...document.querySelectorAll(`#scr [data-a="${a}"]${v != null ? `[data-v="${v}"]` : ''}`)].find((x) => x.offsetParent); if (!e) throw new Error('ボタンがない: ' + a + ' ' + v); e.click(); }, [a, v]); await p.waitForTimeout(120); };
const until = (p, fn, arg) => p.waitForFunction(fn, arg, { timeout: 20000 });

const jobs = {
  /* 出してはいけない名前（README「決まっていること」） */
  async names() { const src = fs.readFileSync(file, 'utf8'); for (const w of ['やねうら', '水匠', 'YaneuraOu', 'Suisho', 'suisho', 'yaneura', 'NNUE', '将棋ウォーズ', '将棋クエスト', '81道場', 'ぴよ将棋', '将棋倶楽部24', 'lishogi']) ok(!src.includes(w), '出してはいけない名前: ' + w); },
  /* どの勝率でも、空の上の文字が読める */
  async contrast(open) {
    const p = await open('list');
    const bad = await p.evaluate(() => {
      const lum = (h) => { const n = parseInt(h.slice(1), 16); return [16, 8, 0].map((s) => s2l((n >> s) & 255)).reduce((a, c, i) => a + c * [.2126, .7152, .0722][i], 0); };
      const cr = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }, out = [];
      for (let i = 0; i <= 200; i++) { const w = restW(i / 200), c = skyAt(w), on = isNight(w) ? '#FFFFFF' : '#1C2046'; [0, 1, 2, 3].forEach((k) => { const r = cr(on, c[k]); if (r < 4.4) out.push(`w=${w} 層${k} ${r.toFixed(2)}`); }); }
      return out;
    });
    ok(!bad.length, '空の上の文字のコントラスト不足: ' + bad.slice(0, 6).join(' / '));
  },
  /* 40枚の駒を動かした結果が、棋譜データの局面と全手数で一致する */
  async engine(open) {
    const p = await open('list');
    const bad = await p.evaluate(() => {
      const key = (x) => x.cells.map((c) => [c.f, c.r, c.k, c.side, c.prom].join()).sort().join('|') + JSON.stringify(['s', 'g'].map((s) => Object.entries(x.hands[s]).sort()));
      const out = [];
      for (const G of [window.KIFU, window.KIFU2]) { const P = G.positions; let st = stateOfSfen(P[0].sfen); for (let i = 1; i < P.length; i++) { st = stepState(st, P[i].move.usi, moverOf(i)); if (key(posOf(st)) !== key(parseSfen(P[i].sfen)) || st.length !== 40) out.push(i); } }
      return out;
    });
    ok(!bad.length, '局面がデータと違う手数: ' + bad.slice(0, 5));
  },
  async replay(open) {
    const p = await open('game');
    await until(p, () => !GM.lapse && GM.ply === 49);
    let t = await text(p);
    ok(t.includes('49手目') && t.includes('悪手') && t.includes('17%'), '最初の悪手で止まる');
    ok(await p.evaluate(() => document.documentElement.dataset.air) === 'night', '不利な局面は夜になる');
    ok(t.includes('勝負所 11'), '勝負所の件数');
    await act(p, 'prev'); await p.waitForTimeout(900);
    ok(await p.evaluate(() => document.documentElement.dataset.air) === 'day', '1手戻ると昼に戻る');
    await p.keyboard.press('End'); t = await text(p); ok(t.includes('85手であなたの勝ち（詰み）'), '終局の表示');
    /* 日をつまんで動かす */
    const b = await p.locator('#rdg').boundingBox();
    await p.mouse.move(b.x + 340, b.y + 40); await p.mouse.down(); await p.mouse.move(b.x + 16 + (b.width - 32) * .4, b.y + 60, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(200);
    ok(await p.evaluate(() => GM.ply) === 34, '日をつまむと、その手数へ移る');
    ok(await p.evaluate(() => document.querySelectorAll('.pc').length) === 40, '駒は40枚');
    await act(p, 'sheet', 'turns'); t = await text(p); ok(t.includes('勝負所（11手）') && t.includes('3つの局面を指し直す'), '勝負所の一覧');
    await act(p, 'jump', '62'); ok(await p.evaluate(() => GM.ply === 62 && !UI.sheet), '一覧の行から局面へ移る');
    /* 分岐: 候補を盤で進めて、本譜に戻る */
    await act(p, 'line', '0'); t = await text(p); ok(t.includes('分岐 1手目') && t.includes('本譜に戻る'), '候補手を盤で進める');
    await act(p, 'leave'); ok(await p.evaluate(() => !GM.br && GM.ply === 62), '本譜に戻る');
    /* 見本の解析にない手は、リアルタイム解析（演出）になる */
    await p.evaluate(() => go(0, 'cut')); await tap(p, 9, 7); await tap(p, 9, 6); await p.waitForTimeout(700);
    t = await text(p); ok(t.includes('▲9六歩') && t.includes('深さ'), '盤の駒を動かして分岐する');
  },
  async retry(open) {
    const p = await open('retry');
    ok((await text(p)).includes('あなたなら、どう指す'), '指し直しが始まる');
    ok(await p.evaluate(() => [...document.querySelectorAll('.mkk')].length) === 2, '答えになる先の印を見せない');
    await tap(p, 2, 3); await tap(p, 2, 2); await act(p, 'promo', '+'); ok((await text(p)).includes('本譜と同じ手です'), '本譜と同じ手');
    await act(p, 'rtagain'); await tap(p, 9, 6); await tap(p, 9, 5); ok((await text(p)).includes('候補にない手です'), '候補にない手');
    await act(p, 'rtagain'); await tap(p, 2, 8); await tap(p, 1, 8); ok((await text(p)).includes('見つけました'), '最善の手');
    await act(p, 'rtnext'); await act(p, 'rthint'); ok((await text(p)).includes('矢印の手'), 'ヒント');
    await act(p, 'rtshow'); ok((await text(p)).includes('最善は ▲6二金'), '答えを見る');
    await act(p, 'rtnext'); ok((await text(p)).includes('3手で詰ませられます'), '詰みの問題');
    await p.evaluate(() => answer('S*8b')); ok((await text(p)).includes('3手詰めで'), '詰みの正解');
    await act(p, 'rtnext'); ok((await text(p)).includes('3つのうち2つ、見つけました'), '結果');
    await act(p, 'closesheet'); await act(p, 'back'); ok((await text(p)).includes('あと1局面'), '一覧に残りが出る');
  },
  async analyse(open) {
    const p = await open('fog');
    let t = await text(p); ok(t.includes('この対局を解析する') && t.includes('未解析'), '未解析の表示');
    await act(p, 'analyze'); await p.waitForTimeout(700); t = await text(p); ok(t.includes('解析しています'), '解析中の表示');
    const used = await p.evaluate(() => DB.usage.precise);
    await act(p, 'stoprun'); ok(await p.evaluate(() => DB.usage.precise) === used, '中止は回数に数えない');
    await act(p, 'analyze'); await until(p, () => GM.run && GM.run.done >= GM.N); ok((await text(p)).includes('勝負所を深く読んでいます'), '精密解析の2段目');
    await until(p, () => !GM.run); t = await text(p);
    ok(t.includes('霞が晴れました') && await p.evaluate(() => DB.usage.precise) === used + 1, '解析の完了と回数');
    await act(p, 'toastact'); ok(await p.evaluate(() => GM.mode === 'retry' && BD.flip), '知らせから指し直しへ（後手番は盤が逆向き）');
  },
  async imports(open) {
    const p = await open('import'), n = await p.evaluate(() => DB.games.length);
    await act(p, 'imppaste'); await until(p, () => IM.ok); let t = await text(p); ok(t.includes('読み取れました') && t.includes('登録した名前と一致'), '棋譜の確認');
    await act(p, 'impsave', ''); ok(await p.evaluate(() => DB.games.length) === n + 1, '保存される'); await act(p, 'back'); ok((await text(p)).includes('hiyodori'), '一覧に並ぶ');
    await act(p, 'quick', 'none'); ok(await p.evaluate(() => document.querySelectorAll('.gc').length) === 3, '未解析の絞り込み');
    await act(p, 'quick', 'all'); await act(p, 'search'); await p.fill('#q', 'mozu'); ok(await p.evaluate(() => document.querySelectorAll('.gc').length) === 2, '検索');
    await p.fill('#q', 'ない名前'); ok((await text(p)).includes('見つかりませんでした'), '見つからないとき');
  },
  async stats(open) {
    const p = await open('stats');
    ok(await p.evaluate(() => { const a = wl(own()); return a.w + a.l === document.querySelectorAll('#sts button').length && document.querySelector('.big').textContent === `${a.w}勝${a.l}敗`; }), '勝敗の合計と帯の数が合う');
    const n = await p.evaluate(() => dimRows().find((r) => r[0] === '四間飛車')[1].n); await act(p, 'only', '四間飛車');
    ok(await p.evaluate(() => document.querySelectorAll('.gc').length) === n, '戦法の行から、その対局の一覧へ');
    await p.evaluate(() => A.plan('free')); await act(p, 'tab', 'set'); ok((await text(p)).includes('無料プラン'), '無料プランの表示');
    await p.evaluate(() => JUMP.ai()); ok((await text(p)).includes('AIコーチは有料プランの機能です'), '無料プランのAIコーチ'); await act(p, 'coclose');
    await act(p, 'deep'); ok(await p.evaluate(() => UI.sheet) === 'plan', '無料プランの「深く読む」は案内へ');
  },
  async onboarding(open) {
    const p = await open('onb');
    for (let i = 0; i < 3; i++) { await act(p, 'obnext'); await until(p, (k) => OB.at === k, i + 1); await p.waitForTimeout(350); if (i === 1) { await until(p, () => AIR.w < .2); ok(true, ''); } }
    await act(p, 'prac', '中飛車'); ok(await p.evaluate(() => DB.profile.practice.includes('中飛車')), '練習する戦法を選ぶ');
    await act(p, 'obnext'); ok(await p.evaluate(() => UI.view) === 'root', 'はじめる');
    await p.evaluate(() => JUMP.empty()); ok((await text(p)).includes('まだ棋譜がありません'), '棋譜がないとき'); await act(p, 'sample'); await until(p, () => GM.ply === 49 && !GM.lapse); ok(true, '');
  },
  /* 動きを減らす設定 */
  async calm(open) { const p = await open('game', 393, 852, { reducedMotion: 'reduce' }); await until(p, () => GM.ply === 49); ok(await p.evaluate(() => AIR.w < .2), '動きを減らす設定でも、空と局面が合う'); },
};
/* 幅と高さごとに、文字の切れと画面からのはみ出しを調べる */
for (const [w, h] of [[360, 640], [393, 852], [430, 932]]) for (const v of ['list', 'game', 'retry', 'turns', 'ai', 'stats', 'set', 'import', 'fog', 'onb', 'empty']) {
  jobs[`fit ${w} ${v}`] = async (open) => {
    const p = await open(v, w, h, { reducedMotion: 'reduce' });
    const bad = await p.evaluate(() => {
      const S = SCR.getBoundingClientRect(), out = [];
      const free = (e) => { for (let q = e.parentElement; q && q !== SCR; q = q.parentElement) if (/auto|scroll/.test(getComputedStyle(q).overflowX) && q.scrollWidth > q.clientWidth + 1) return true; return false; };
      for (const e of SCR.querySelectorAll('button,p,h1,h2,h3,b,span,small,strong,em')) {
        const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
        if (!r.width || cs.visibility === 'hidden' || !e.textContent.trim() || e.closest('.sky,.pcs,.cnt,.stand') || free(e)) continue;
        const nm = `${e.tagName.toLowerCase()}.${e.className} "${e.textContent.trim().slice(0, 14)}"`;
        if (r.left < S.left - 1 || r.right > S.right + 1) out.push('はみ出し ' + nm);
        if (cs.textOverflow !== 'ellipsis' && cs.display !== 'inline' && e.scrollWidth > e.clientWidth + 2 && cs.overflowX !== 'visible') out.push('切れ ' + nm);
      }
      for (const c of SCR.querySelectorAll('.cd,.gc,.hero')) if (c.scrollHeight > c.clientHeight + 2) out.push('縦の切れ ' + c.className + ' ' + (c.scrollHeight - c.clientHeight));
      if (document.documentElement.scrollWidth > innerWidth) out.push('横スクロール');
      return [...new Set(out)];
    });
    ok(!bad.length, `${w}×${h} ${v}: ${bad.slice(0, 4).join(' / ')}`);
  };
}

(async () => {
  const t0 = Date.now(), browser = await chromium.launch(), errs = [], names = Object.keys(jobs);
  const run = async (n) => {
    const pages = [];
    const open = async (hash, w = 393, h = 852, o = {}) => {
      const c = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, ...o }), p = await c.newPage(); pages.push(c);
      p.on('pageerror', (e) => errs.push(`${n}: ${e.message}`)); p.on('console', (m) => { if (m.type() === 'error' && !/ERR_|Failed to load/.test(m.text())) errs.push(`${n}: ${m.text()}`); });
      await p.goto(url + '#' + hash); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(500);
      return p;
    };
    try { await jobs[n](open); } catch (e) { fails.push(`${n}: 途中で止まった ${e.message.split('\n')[0]}`); }
    for (const c of pages) await c.close();
  };
  let i = 0; await Promise.all(Array.from({ length: 4 }, async () => { while (i < names.length) await run(names[i++]); }));
  await browser.close();
  fails.forEach((f) => console.log('FAIL: ' + f)); errs.forEach((e) => console.log('ERROR: ' + e));
  console.log(`${pass} passed, ${fails.length} failed, ${errs.length} page errors (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
  process.exit(fails.length || errs.length ? 1 : 0);
})();
