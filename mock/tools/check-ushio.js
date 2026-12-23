// Plays through the 潮案 mock the way a person would (real taps on a touch screen) and reports what does not hold.
//   node mock/tools/check-ushio.js                 everything, four parts at a time
//   node mock/tools/check-ushio.js quiz import     only the parts whose name contains one of these words
//   node mock/tools/check-ushio.js --list          the names of the parts
// Needs Playwright with Chromium, and a built dist/app-ushio.standalone.html (python3 mock/tools/build.py).
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), os = require('os');
const FILE = path.join(__dirname, '../dist/app-ushio.standalone.html');
const GAMES = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/ushio-games.json'), 'utf8'));
const game = (k) => GAMES.find((g) => g.k === k), BIG = game('kawasemi-1115'), MV = BIG.m.split(' ');
const PHONE = [393, 852], SMALL = [360, 640], LARGE = [430, 932], DESK = [1440, 900];
const PARTS = [], bad = [];
/* calm: with reduced motion, where only the logic matters; the parts without it also cover the animations */
const part = (name, o, run) => PARTS.push({ name, size: PHONE, calm: false, ...o, run });

/* what a part works with: one page, taps, and checks that carry on after a failure */
class Page {
  constructor(p, name) { this.p = p; this.name = name; this.n = 0; this.at = 'start'; }
  fail(m) { bad.push(`${this.name}: ${m}`); }
  ok(what, c, info = '') { this.n++; if (!c) this.fail(`${what}${info === '' ? '' : ` (${String(info).slice(0, 160)})`}`); return !!c; }
  is(what, a, b) { return this.ok(what, a === b, `${a} instead of ${b}`); }
  has(what, a, b) { return this.ok(what, String(a).includes(b), a); }
  wait(ms) { return this.p.waitForTimeout(ms); }
  /* one of the states in the list beside the phone */
  async jump(v) { this.at = `state ${v}`; await this.p.evaluate((x) => document.querySelector(`#dk-m [data-v="${x}"]`).click(), v); await this.wait(120); }
  async side(a, v) { await this.p.evaluate(([x, y]) => document.querySelector(`#dk-c [data-a="${x}"][data-v="${y}"]`).click(), [a, v]); await this.wait(80); }
  async tap(s, n = 0) { this.at = `tap ${s}`; await this.p.locator(s).nth(n).tap(); await this.wait(60); }
  n_(s) { return this.p.locator(s).count(); }
  async seen(s) { const l = this.p.locator(s).first(); return (await l.count()) > 0 && l.isVisible(); }
  async text(s) { this.at = `read ${s}`; return (await this.p.locator(s).first().innerText()).replace(/\s+/g, ' ').trim(); }
  async texts(s) { return (await this.p.locator(s).allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').trim()); }
  /* wait until something becomes true in the page */
  async until(what, f, arg, ms = 8000) { this.at = what; this.n++; try { await this.p.waitForFunction(f, arg, { timeout: ms }); return true; } catch (e) { this.fail(`${what}: did not happen`); return false; } }
  shows(s, x, ms) { return this.until(`"${x}" in ${s}`, ([a, b]) => [...document.querySelectorAll(a)].some((e) => e.innerText.replace(/\s+/g, ' ').includes(b)), [s, x], ms); }
  gone(s, ms) { return this.until(`${s} goes away`, (a) => ![...document.querySelectorAll(a)].some((e) => e.offsetParent || e.getClientRects().length), s, ms); }
  ply() { return this.p.evaluate(() => +document.querySelector('#scr').getAttribute('aria-valuenow')); }
  stops(i, ms) { return this.until(`the board comes to move ${i}`, (x) => +document.querySelector('#scr').getAttribute('aria-valuenow') === x && !document.querySelector('#stage.fast'), i, ms); }
  /* the middle of a square of the board, or of a piece in hand */
  spot(q) {
    return this.p.evaluate((q) => {
      const u = document.querySelector('#ugp'), r = u.getBoundingClientRect(), s = new DOMMatrix(getComputedStyle(u).transform).a, b = +document.querySelector('#stage .co text').getAttribute('x') > 300;
      const f = +q[0], k = 'abcdefghi'.indexOf(q[1]) + 1;
      return [r.left + (12 + (b ? 9 - f : f - 1) * 40 + 20) * s, r.top + (52 + (b ? k - 1 : 9 - k) * 43.5 + 21) * s];
    }, q);
  }
  async sq(q) { this.at = `square ${q}`; await this.p.touchscreen.tap(...(await this.spot(q))); await this.wait(70); }
  /* a piece in hand is found by its letter on the screen: the upright ones are the lower player's */
  async hand(kanji, low = true) {
    this.at = `hand ${kanji}`;
    const at = await this.p.evaluate(([k, low]) => { const b = document.querySelector('#stage .grid rect').getBoundingClientRect(), e = [...document.querySelectorAll('#stage .pc')].find((x) => { const r = x.getBoundingClientRect(), y = r.top + r.height / 2; return x.textContent === k && (low ? y > b.bottom : y < b.top); }); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, [kanji, low]);
    if (!this.ok(`${kanji} is in hand`, at)) return;
    await this.p.touchscreen.tap(...at); await this.wait(70);
  }
  /* make a move given as 7g7f, 8h2b+ or P*5e */
  async move(u, low = true) {
    if (u[1] === '*') await this.hand({ P: '歩', L: '香', N: '桂', S: '銀', G: '金', B: '角', R: '飛' }[u[0]], low); else await this.sq(u.slice(0, 2));
    await this.sq(u.slice(2, 4));
    if (await this.seen('.pro')) await this.tap(`.pro [aria-label="${u.endsWith('+') ? '成る' : '成らない'}"]`);
    await this.wait(80);
  }
}

/* ---------- the game screen ---------- */
part('open', {}, async (t) => {
  await t.tap('.hero .hop');
  await t.stops(63);
  t.is('the title says who is ahead', await t.text('#stage .fld ~ .hd .ht'), '相手がやや有利');
  await t.shows('.pc-n', '38%');
  await t.wait(500); t.is('the flying picture is gone', await t.n_('.fly'), 0);
  await t.tap('[data-step="1"]'); t.is('one move on', await t.ply(), 64);
  await t.tap('[data-step="-1"]'); await t.tap('[data-step="-1"]'); t.is('two moves back', await t.ply(), 62);
  await t.until('the best move is drawn on the board', () => document.querySelector('.arr path'));
  const b = await t.p.locator('[data-step="1"]').boundingBox();
  await t.p.mouse.move(b.x + 20, b.y + 20); await t.p.mouse.down(); await t.wait(1100); await t.p.mouse.up(); await t.wait(80);
  const a = await t.ply(); t.ok('holding the button runs on', a >= 65, a); await t.wait(300); t.is('and stops with the finger', await t.ply(), a);
  const [x, y] = await t.spot('5e'); await t.p.mouse.move(x, y); await t.p.mouse.down(); await t.p.mouse.move(x - 90, y + 4, { steps: 4 }); await t.p.mouse.up(); await t.wait(120);
  t.is('a flick to the left is one move on', await t.ply(), a + 1);
  const m = await t.p.locator('#scr .mk[data-i="97"]').boundingBox(); await t.p.touchscreen.tap(m.x + m.width / 2 + 5, m.y + m.height / 2 + 4); await t.stops(97);
  t.has('the card names the better move', await t.text('#rc'), '▲8三香成 なら');
  await t.tap('#rc .alt'); await t.shows('#ra', '分岐', 3000); await t.shows('#ra', '102手目', 7000);
  await t.tap('.ret'); t.is('back on the game', await t.ply(), 96); t.is('the branch is closed', await t.n_('.brt'), 0);
  await t.tap('#toast [data-a=brback]'); await t.shows('#ra', '102手目'); await t.tap('.ret');
  const s = await t.p.locator('#scr').boundingBox(), go = async (f) => t.p.mouse.move(s.x + s.width * f, s.y + s.height * .85, { steps: 8 });
  await go(.2); await t.p.mouse.down(); await t.wait(1900); const p0 = await t.ply(); await go(.5); const p1 = await t.ply(); await t.p.mouse.up(); await t.wait(100);
  t.ok('dragging on the graph moves through the game', p1 > p0 + 20, `${p0} → ${p1}`);
  await t.p.locator('#scr').focus(); await t.p.keyboard.press('ArrowLeft'); t.is('arrow key', await t.ply(), p1 - 1);
  await t.p.keyboard.press('End'); await t.wait(150); t.is('the end of the game', await t.text('#stage .hd .ht'), 'あなたの勝ち'); t.has('what to do at the end', await t.text('#rc'), 'ふりかえる');
  await t.tap('.hl-b'); await t.gone('#game'); t.ok('home again', await t.seen('#pg-home .hero'));
});
part('raft', {}, async (t) => {
  await t.jump('game'); await t.stops(63); await t.wait(700);
  const hull = async () => { const b = await t.p.locator('.rider .hull').boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  let [x, y] = await hull(); await t.p.mouse.move(x, y); await t.p.mouse.down(); await t.p.mouse.up(); await t.wait(1200); t.is('tapping the raft is a hop, not a move', await t.ply(), 63);
  [x, y] = await hull(); await t.p.mouse.move(x, y); await t.p.mouse.down(); await t.p.mouse.move(x + 70, y, { steps: 6 }); await t.p.mouse.up(); await t.wait(200); t.ok('pulling the raft moves on', await t.ply() > 70, await t.ply());
  await t.tap('.hl-b'); await t.gone('#game'); await t.tap('.top [data-v=settings]'); await t.tap('[data-a=crew]'); await t.tap('.sp [data-a=pop]'); await t.gone('.sp');
  await t.tap('.hero .hop'); await t.stops(63); t.is('no raft', await t.n_('.rider'), 0); t.is('a plain knob instead', await t.n_('.head i'), 1);
});
part('branch', {}, async (t) => {
  await t.jump('none'); await t.wait(700);
  const own = game('tsugumi-1114').m.split(' ');
  await t.move(own[0], false); await t.shows('#toast', '本譜と同じ手です'); t.is('the move of the game goes on in the game', await t.ply(), 1);
  await t.tap('[data-step="-1"]');
  const alt = own[0] === '7g7f' ? '2g2f' : '7g7f';
  await t.sq(alt.slice(0, 2)); t.ok('where the piece can go', await t.n_('.dots i') >= 1); await t.sq('5e'); t.is('another square puts it down again', await t.n_('.dots i'), 0);
  await t.move(alt, false); await t.shows('#ra', '1手目'); t.has('it is a branch', await t.text('#ra'), '分岐');
  await t.shows('#toast', 'リアルタイム解析をオンにすると'); await t.tap('#toast button'); await t.shows('#rc', '深さ'); await t.until('a win rate for the branch', () => document.querySelector('#pcn'));
  const d = async () => +((await t.text('#rc')).match(/深さ(\d+)/) || [])[1], d0 = await d(); await t.wait(1500); t.ok('it keeps reading deeper', await d() > d0, `${d0} → ${await d()}`);
  await t.tap('#rc .swb'); await t.wait(200); t.ok('switched off', !(await t.text('#rc')).includes('深さ'), await t.text('#rc'));
  await t.tap('.ret'); t.is('left', await t.n_('.brt'), 0);
  /* promotion, capture and a drop */
  for (const u of ['7g7f', '3c3d', '8h2b+']) await t.move(u, (u === '3c3d'));
  t.ok('the bishop is promoted', (await t.texts('#stage .pc.pr b')).includes('馬'));
  await t.move('3a2b'); await t.move('B*5e', false); t.has('a dropped piece', await t.text('#ra'), '5五角');
  await t.tap('[role=tab][data-v=read]'); const n = await t.n_('.cb .seq button'); t.is('the branch as a list', n, 3);
  await t.tap('.cb .seq [data-v="1"]'); t.has('back to its first move', await t.text('#ra'), '2二角成'); for (const v of ['kifu', 'key', 'info']) { await t.tap(`[role=tab][data-v=${v}]`); t.ok(`the way back is there in ${v}`, await t.seen('.brb button')); } await t.tap('.brb button'); await t.wait(200); t.is('and leads back', await t.n_('.brt'), 0); t.ok('then it is gone', !(await t.seen('.brb')));
});
part('mate-line', {}, async (t) => {
  await t.jump('kifu'); await t.wait(1900); await t.tap('.mvs [data-v="116"]'); await t.stops(116); await t.tap('.grab'); await t.wait(400);
  t.has('the mate is announced', await t.text('#rc'), 'あなたに詰みあり（3手詰め）'); await t.tap('#rc .alt'); await t.shows('#rc', '詰みです', 9000); t.is('the title', await t.text('#stage .hd .ht'), 'あなたの勝ち');
  await t.tap('.ret'); t.is('back', await t.ply(), 116);
});
part('panel', {}, async (t) => {
  await t.jump('read'); await t.wait(2100);
  t.is('three candidates and the move of the game', await t.n_('.cb .cd'), 4);
  const rows = await t.texts('.cb .cd .cw b'); t.is('win rates', rows.join(), '82%,61%,51%,38%');
  await t.tap('.cb .cd', 1); await t.shows('#ra', '67手目', 9000); await t.wait(200); await t.tap('.brb button'); await t.wait(150); t.is('back to the position', await t.ply(), 62);
  if (!(await t.seen('.deep'))) await t.tap('[role=tab][data-v=read]');
  await t.tap('.deep'); await t.shows('.rtc', '深さ'); t.has('the saved values stay', (await t.texts('.cb .cd .cw b')).join(), '82%,61%,51%,38%'); t.is('the saved value on top stays', (await t.text('.pc-n')).includes('82%'), true);
  await t.tap('.rtc [data-a=deep]'); await t.wait(100); t.is('ended', await t.n_('.rtc'), 0);
  await t.tap('[role=tab][data-v=key]'); const c = (await t.texts('.kft button')).map((x) => +x.match(/\d+/)[0]); t.is('all = mine + theirs', c[0], c[1] + c[2]); t.is('as many rows', await t.n_('.keys > li'), c[0]);
  await t.tap('.kft button', 1); t.is('mine only', await t.n_('.keys > li'), c[1]); await t.tap('.keys [data-v="97"]'); await t.stops(97); await t.wait(200); t.has('the row opens', await t.text('.keys .op'), 'おすすめの手');
  await t.tap('.keys [data-v="97"]'); t.is('and closes', await t.n_('.keys .op'), 0); await t.tap('.keys [data-v="97"]');
  await t.tap('.keys .op [data-a=quizone]'); await t.shows('#qz', 'どう指す'); await t.tap('.hl-b'); await t.wait(500); t.is('back from the question to the same move', await t.ply(), 97); t.ok('and to the same view', await t.seen('#con.up .keys .op'));
  await t.tap('[role=tab][data-v=kifu]'); await t.wait(400); t.is('every move is listed', await t.n_('.mvs > button'), 132); await t.tap('.mvs [data-v="20"]'); await t.stops(20);
  await t.tap('.kfh [data-a=play]'); await t.wait(1700); await t.tap('.kfh [data-a=play]'); const p = await t.ply(); t.ok('it plays by itself', p > 20, p); await t.wait(900); t.is('and stops', await t.ply(), p);
  await t.tap('.kfh [data-a=jump]', 1); await t.stops(131); await t.tap('.kfh [data-a=jump]', 0); await t.stops(0);
  const g = await t.p.locator('.grab').boundingBox(); await t.p.mouse.move(g.x + g.width / 2, g.y + 8); await t.p.mouse.down(); await t.p.mouse.move(g.x + g.width / 2, g.y + 200, { steps: 8 }); await t.p.mouse.up(); await t.wait(400);
  t.is('the panel is pulled down', await t.n_('#con.up'), 0);
});
part('info', { calm: true }, async (t) => {
  await t.jump('info'); await t.wait(300);
  await t.tap('.cb [data-a=gside][data-v=g]'); t.has('the other side', await t.text('#stage .hd .ht'), 'あなたがやや有利'); t.has('the result turns', await t.text('.cb'), 'あなたの負け');
  await t.tap('.cb [data-a=gside][data-v=x]'); t.has('nobody', await t.text('#stage .hd .ht'), '後手がやや有利'); await t.tap('.cb [data-a=gside][data-v=s]'); t.has('and back', await t.text('#stage .hd .ht'), '相手がやや有利');
  await t.tap('.cb [data-a=resedit]'); await t.tap('#shw [data-a=gres][data-v=l]'); await t.tap('#shw .rb'); await t.wait(100); t.has('the result by hand', await t.text('.cb'), 'あなたの負け'); t.ok('and marked so', (await t.texts('.cb .hand')).length >= 1);
  await t.tap('.cb [data-a=resedit]'); await t.tap('[data-a=gresauto]'); t.has('the result of the record', await t.text('.cb'), 'あなたの勝ち');
  await t.tap('.cb [data-a=tagedit]'); await t.tap('#shw [data-a=tefam][data-v="振り飛車"]'); await t.tap('#shw [data-a=test][data-v="中飛車"]'); await t.tap('#shw [data-a=tecs][data-v="舟囲い"]'); await t.tap('#shw [data-a=tecs][data-v="美濃囲い"]'); await t.tap('#shw [data-a=tecs][data-v="高美濃"]'); await t.tap('[data-a=tesave]'); await t.wait(100);
  t.has('the strategy by hand', await t.text('.gi'), '中飛車'); t.has('the castles in order', await t.text('.gi'), '美濃囲い → 高美濃');
  await t.tap('.hl-b'); await t.tap('.hl-b'); t.is('the new name is on the cover', await t.text('.hero .ttl'), '中飛車');
  await t.tap('.hero .hop'); await t.wait(200); await t.tap('[role=tab][data-v=info]'); await t.tap('.cb [data-a=tagedit]'); await t.tap('[data-a=teauto]'); await t.wait(100); t.has('told automatically again', await t.text('.gi'), '対四間飛車急戦');
});
part('menu', { calm: true }, async (t) => {
  const menu = async (a) => { await t.tap('.hl-m'); await t.tap(`#shw [data-a=${a}]`); await t.wait(100); };
  await t.jump('game'); await t.wait(200);
  await menu('gfav'); await t.shows('#toast', 'はずしました'); await menu('gfav'); await t.shows('#toast', '入れました');
  const low = () => t.text('#stage .nm.ny'); t.has('the user sits below', await low(), 'あなた'); await menu('gflip'); t.has('the board is turned', await low(), '相手'); await menu('gflip'); t.has('and back', await low(), 'あなた');
  await menu('sound'); await t.tap('.hl-m'); t.has('the sound is off', await t.text('#shw'), '駒の音を出す'); await t.tap('#shw .rb'); await menu('sound');
  await menu('help'); t.has('how to read the numbers', await t.text('#shw'), '疑問手'); await t.tap('#shw .rb');
  await menu('kif'); await t.tap('[data-a=kifcopy]'); await t.shows('#toast', 'コピーしました'); const k = await t.p.evaluate(() => navigator.clipboard.readText()); t.has('the text on the clipboard', k, 'まで131手で先手の勝ち');
  await menu('kif'); const [d] = await Promise.all([t.p.waitForEvent('download', { timeout: 4000 }).catch(() => null), t.tap('[data-a=kiffile]')]); t.is('the file', d && d.suggestedFilename(), '2026-11-15_kawasemi.kif');
  await menu('gdel'); t.has('asked first', await t.text('#dlg'), '元には戻せません'); await t.tap('[data-a=dlgno]'); t.ok('kept', await t.seen('#game')); await menu('gdel'); await t.tap('[data-a=dlgok]'); await t.gone('#game'); t.has('one game less', await t.text('.shh h2'), '25局');
});
/* every record leaves as KIF and is recognised again when it comes back */
for (let h = 0; h < 2; h++) part(`kif-${h + 1}`, { calm: true }, async (t) => {
  await t.jump('list'); const ids = await t.p.$$eval('.rwb', (l) => l.map((x) => x.dataset.v)), out = [];
  t.is('all the games are on the list', ids.length, 26);
  for (const id of ids.filter((_, i) => i % 2 === h)) out.push(await t.p.evaluate((i) => { const q = (s) => document.querySelector(s); q(`.rwb[data-v="${i}"]`).click(); q('.hl-m').click(); q('#shw [data-a=kif]').click(); const x = q('.kif').textContent; q('#shw .rb').click(); q('.hl-b').click(); return x; }, id));
  await t.tap('#nav .add');
  for (const k of out) { const x = await t.p.evaluate((v) => { const i = document.querySelector('#imx'); i.value = v; i.dispatchEvent(new Event('input')); return document.querySelector('.sp').innerText; }, k); t.ok('recognised', x.includes('同じ棋譜が保存されています'), `${k.split('\n')[4]}: ${x.slice(0, 60)}`); }
  if (h) t.ok('a broken-off game', out.some((k) => /まで66手で中断/.test(k))); else t.ok('a draw by repetition', out.some((k) => /まで67手で千日手/.test(k)));
});

/* ---------- the analysis ---------- */
part('analyse', {}, async (t) => {
  await t.jump('im:new'); await t.tap('[data-a=imsave][data-v="1"]'); await t.shows('#rc', '精密解析しています', 4000);
  const a = await t.ply(); await t.wait(900); t.ok('the board follows the analysis', await t.ply() > a, `${a} → ${await t.ply()}`);
  await t.tap('.hl-b'); await t.gone('#game'); await t.shows('.hero .pill', '解析中'); await t.tap('#nav [data-v=stats]'); await t.tap('#nav [data-v=next]'); await t.tap('#nav [data-v=home]');
  await t.p.evaluate(() => [...document.querySelectorAll('.cvt')].find((x) => x.innerText.includes('aosagi') && x.innerText.includes('未解析')).click()); await t.wait(700);
  t.has('one game is already taken off', await t.text('#rc'), 'あと11局'); await t.tap('#rc [data-a=analyze]'); await t.shows('#rc', '解析待ち'); await t.tap('#rc [data-a=jobstop]'); await t.shows('#rc', '精密解析する'); await t.tap('.hl-b');
  await t.shows('#toast', '解析が終わりました', 25000); await t.tap('#toast [data-a=open]'); await t.until('the marks are on the graph', () => document.querySelectorAll('#scr .mk').length > 1); await t.shows('#rc', 'なら');
  await t.tap('.hl-b'); await t.gone('#game'); await t.tap('.top [data-v=settings]'); t.has('counted once', await t.text('.use'), 'あと11');
});
part('watch-it-finish', {}, async (t) => {
  await t.jump('deep'); await t.shows('#rc', '勝負所を深く読んでいます'); await t.shows('#rc', '解き直したい手が', 20000); t.ok('the longer look is marked', (await t.p.evaluate(() => document.querySelectorAll('#scr .mk').length)) > 0);
  await t.tap('#rc .go'); await t.shows('#qz', 'どう指す'); await t.tap('.hl-b'); await t.wait(200); t.ok('back in the game', await t.seen('#con'));
});
part('stop-and-net', {}, async (t) => {
  await t.jump('run'); await t.shows('#rc', '精密解析しています'); await t.tap('[data-step="-1"]'); const p = await t.ply(); await t.wait(400); t.is('looking elsewhere stops following', await t.ply(), p); await t.tap('#rc [data-a=follow]'); await t.wait(300); t.ok('and it can be taken up again', await t.ply() > p);
  await t.side('mnet', 'off'); await t.shows('#rc', '中断中'); t.ok('the bar says so', await t.seen('#net')); const n = await t.ply(); await t.wait(500); t.is('nothing moves', await t.ply(), n);
  await t.side('mnet', 'on'); await t.shows('#rc', '精密解析しています'); await t.shows('#toast', '通信がもどりました');
  await t.tap('#rc [data-a=jobstop]'); await t.tap('[data-a=dlgno]'); await t.shows('#rc', '精密解析しています'); await t.tap('#rc [data-a=jobstop]'); await t.tap('[data-a=dlgok]'); await t.shows('#rc', '精密解析する'); t.has('not counted', await t.text('#rc'), '今週あと12局');
  await t.side('mnet', 'off'); await t.tap('#rc [data-a=analyze]'); t.has('no connection', await t.text('#dlg'), '通信できません'); await t.side('mnet', 'on'); await t.tap('[data-a=dlgok]'); await t.shows('#rc', '精密解析しています');
  await t.side('mnet', 'off'); await t.shows('#rc', '中断中'); await t.tap('#rc [data-a=jobstop]'); await t.tap('[data-a=dlgok]'); await t.shows('#toast', '通信が戻ると中止します'); t.has('stopping waits for the line', await t.text('#rc'), '中止を依頼しました'); t.is('and is asked for once', await t.n_('#rc [data-a=jobstop]'), 0); await t.side('mnet', 'on'); await t.shows('#rc', '精密解析する'); t.has('then it is stopped', await t.text('#toast'), '解析を中止しました');
});
part('fail-lost-part', { calm: true }, async (t) => {
  await t.jump('fail'); await t.shows('#rc', '解析を終えられませんでした', 12000); t.has('not counted', await t.text('#rc'), '回数は減っていません'); await t.tap('[role=tab][data-v=read]'); t.has('the panel says the same', await t.text('.cb'), '解析を終えられませんでした'); await t.tap('.cb [data-a=refail]'); await t.shows('#rc', '精密解析しています'); await t.until('it finishes this time', () => document.querySelectorAll('#scr .mk').length > 0, null, 20000);
  await t.jump('lost'); await t.tap('#rc .alt'); t.has('a warning about the count', await t.text('#dlg'), '今週の回数を新たに使うことがあります'); await t.tap('[data-a=dlgok]'); await t.shows('#rc', '精密解析しています');
  await t.jump('part'); t.has('as far as it goes', await t.text('#rc'), '61手目まで'); await t.tap('[data-step="1"]'); t.has('and beyond', await t.text('#rc'), 'この局面は未解析です'); await t.tap('#rc [data-a=analyze]'); await t.shows('#rc', '精密解析しています');
  await t.jump('first'); await t.shows('#dlg', 'はじめての解析ができました', 12000); await t.tap('[data-a=dlgok]'); await t.until('straight to the marked moves', () => document.querySelector('#con.up .keys'));
});

/* ---------- the plan and its limits ---------- */
part('plan', {}, async (t) => {
  await t.jump('lim:free'); await t.shows('#dlg', '今週の解析は残り0局'); await t.tap('[data-a=dlgok]'); t.has('the plan page', await t.text('.sp'), 'もっと深く読む');
  await t.tap('.dv-b [data-a=buy]'); const s = await t.text('#shw'); for (const w of ['1か月（自動更新）', '月額780円', '2026年12月16日', '解約', 'ストア']) t.has('before paying', s, w);
  await t.tap('[data-a=buyok]'); await t.shows('.sp', 'なりました！'); await t.tap('[data-a=wgo]'); await t.shows('#rc', '精密解析しています');
  await t.jump('planin'); await t.tap('[data-a=manage]'); await t.tap('[data-a=dlgok]'); await t.shows('.sp', '解約済みです'); await t.tap('.sp [data-a=pop]'); await t.wait(300); await t.tap('.top [data-v=settings]'); t.has('and in the settings', await t.text('.use'), '12月16日まで使えます'); await t.tap('.use [data-v=plan]'); await t.tap('[data-a=manage]'); t.has('again', await t.text('#shw'), '登録する内容'); await t.tap('[data-a=buyok]');
  await t.jump('norestore'); await t.shows('#dlg', '復元できる購入が見つかりません', 4000); await t.tap('[data-a=dlgok]');
  await t.jump('plan'); await t.tap('[data-a=restore]'); await t.shows('.sp', '利用中です', 4000);
  await t.jump('plan'); await t.side('mnet', 'off'); await t.tap('[data-a=buy]'); t.has('no connection', await t.text('#dlg'), '通信できません'); await t.tap('[data-a=dlgno]'); await t.tap('.plk [data-v=terms]'); t.has('terms', await t.text('.sp-terms'), '利用規約');
});
part('free', { calm: true }, async (t) => {
  await t.jump('free'); await t.wait(200); t.is('one invitation, not more', await t.n_('.cb .ups'), 1);
  await t.tap('[role=tab][data-v=read]'); t.is('one candidate', (await t.texts('.cb .cd .rk')).filter((x) => /\d/.test(x)).length, 1); await t.tap('.cb .ups'); t.has('leads to the plan', await t.text('.sp'), 'もっと深く読む'); await t.tap('.sp [data-a=pop]');
  await t.tap('.cb .deep'); t.has('the longer look is for the paid plan', await t.text('#dlg'), '有料プラン'); await t.tap('[data-a=dlgno]'); await t.tap('.grab');
  await t.jump('home'); await t.side('mplan', 'free'); t.has('what is left', await t.text('.quota'), 'あと7局'); await t.tap('.top [data-v=settings]'); t.has('and in the settings', await t.text('.use'), 'あと7'); await t.tap('.sp [data-a=pop]');
  await t.tap('#pg-home .cvt'); await t.wait(200); t.is('what was read stays readable', await t.n_('#scr .mk') > 3, true); await t.tap('[role=tab][data-v=read]'); t.ok('with all its candidates', await t.n_('.cb .cd') >= 3);
  await t.tap('.hl-b'); await t.tap('[data-step="-1"]'); const st = await t.ply(); t.is('one before', st, 62); await t.move('9i9h').catch(() => {}); if (await t.seen('.brt')) { await t.tap('#rc .alt'); t.has('a branch without values', await t.text('#dlg'), 'リアルタイム解析は、有料プランで使えます'); await t.tap('[data-a=dlgno]'); }
});
part('limits', { calm: true }, async (t) => {
  await t.jump('lim:pre'); await t.shows('#dlg', '今週の精密解析は残り0局'); await t.tap('[data-a=dlgok]'); await t.shows('#rc', '解析しています'); t.ok('as a plain one', !(await t.text('#rc')).includes('精密'));
  await t.jump('lim:all'); await t.shows('#dlg', '今週の解析は残り0局'); await t.tap('[data-a=dlgok]'); await t.gone('#dlg');
  await t.jump('rt:low'); await t.shows('.rtc', '残り18分'); await t.jump('rt:0'); await t.shows('.rtc', '残り0分'); await t.tap('.rtc [data-a=deep]'); await t.tap('.deep'); await t.shows('#dlg', '今月のリアルタイム解析は残り0分');
  await t.jump('rt:busy'); await t.shows('.rtc', '混み合っています'); await t.tap('.rtc [data-a=rtwake]'); await t.shows('.rtc', '読み進めています');
  const whole = () => t.p.evaluate(() => { const a = document.querySelector('#cb').getBoundingClientRect(), b = document.querySelector('.rtc').getBoundingClientRect(); return b.bottom <= a.bottom + 1 && b.top >= a.top - 1; });
  await t.jump('read'); await t.tap('#cb .deep'); await t.shows('.rtc', '深く読んだ結果'); await t.wait(500); t.ok('the whole card is in sight after pressing 深く読む', await whole());
  await t.jump('hold'); await t.shows('.rtc', '深く読んだ結果'); await t.wait(500); t.ok('and when it is opened from the list', await whole());
  await t.jump('rt:rest'); await t.shows('.rtc', '休止中です'); await t.wait(500); t.ok('the button to go on is in sight', await t.p.evaluate(() => document.querySelector('.rtc [data-a=rtwake]').getBoundingClientRect().bottom <= document.querySelector('#cb').getBoundingClientRect().bottom)); t.has('what it found stays', await t.text('.rtc'), '深く読んだ結果'); await t.tap('.rtc [data-a=rtwake]'); await t.shows('.rtc', '読み進めています'); await t.tap('.rtc [data-a=deep]'); await t.gone('.rtc');
});

/* ---------- 次の一手 ---------- */
const cands = (i) => ((BIG.dp[i - 1] || [])[1] || BIG.c[i - 1]).map((c) => c[1].split(' ')[0]);
/* any legal move that is neither the one played nor one of the candidates */
async function other(t, i) {
  const no = new Set([MV[i - 1], ...cands(i)].map((u) => u.slice(0, 4)));
  for (const q of ['9i', '1i', '7h', '5h', '2h', '8h', '6h', '9g', '1g', '5g', '6g', '7g']) {
    await t.sq(q);
    const to = await t.p.evaluate(() => { const b = +document.querySelector('#stage .co text').getAttribute('x') > 300; return [...document.querySelectorAll('.dots i')].map((e) => { const c = Math.round((parseFloat(e.style.left) - 12) / 40), r = Math.round((parseFloat(e.style.top) - 52) / 43.5); return b ? `${9 - c}${'abcdefghi'[r]}` : `${c + 1}${'abcdefghi'[8 - r]}`; }); });
    const x = to.find((y) => !no.has(q + y)); if (x) { await t.sq(x); if (await t.seen('.pro')) await t.tap('.pro button', 1); return; }
    await t.sq(q);
  }
  t.fail('no other move found');
}
part('quiz', {}, async (t) => {
  const head = (x, ms) => t.shows('#qz h2', x, ms);
  await t.jump('quiz'); await t.shows('#qz p', '43手目'); await t.wait(900);
  await t.move(MV[42]); await head('本譜と同じ手です'); await t.tap('[data-a=qretry]');
  await other(t, 43); await head('候補にない手です'); await t.tap('[data-a=qask]'); await head('この手を調べています'); await t.until('an answer', () => /もっといい手|良い手/.test(document.querySelector('#qz h2').innerText), null, 6000);
  if (await t.seen('[data-a=qretry]')) { await t.tap('[data-a=qretry]'); await t.move(cands(43)[0]); await head('正解！ 最善の手です'); }
  t.is('the first try counts', await t.n_('.pips .ng'), 1); await t.tap('[data-a=qnext]');
  await t.shows('#qz p', '63手目'); await t.wait(900); await t.tap('[data-a=qhint]'); t.is('the piece to move', await t.n_('.hint'), 1); await t.tap('[data-a=qhint]'); t.is('and where to', await t.n_('.hint'), 2); t.ok('no more hints', await t.p.locator('[data-a=qhint]').isDisabled());
  await t.move(cands(63)[0]); await head('正解！'); await t.tap('[data-a=qline]'); await t.wait(1500); await t.tap('[data-a=qnext]');
  await t.shows('#qz p', '97手目'); await t.wait(900); await t.move(cands(97)[1]); await t.until('a weaker move', () => /もっといい手|良い手/.test(document.querySelector('#qz h2').innerText));
  if (await t.seen('[data-a=qshow]')) { await t.tap('[data-a=qshow]'); await head('答えは'); await t.tap('[data-a=qretry]'); await t.move(cands(97)[0]); await head('正解！'); } await t.tap('[data-a=qnext]');
  await t.shows('#qz p', '3手詰め'); await t.wait(900); await t.move('S*8c'); await head('正解！ 3手詰めです'); await t.tap('[data-a=qnext]');
  await t.shows('.qs', '/ 4問'); const ok = +(await t.text('.qs b')); t.ok('two or three right at the first try', ok === 2 || ok === 3, ok); await t.tap('[data-a=qagain]'); await t.shows('#qz h2', 'どう指す'); await t.tap('.hl-b'); await t.wait(200); t.ok('home', await t.seen('#pg-home'));
});
part('quiz-tab', { calm: true }, async (t) => {
  await t.jump('next'); const n = async () => (await t.texts('#pg-next .chips button')).map((x) => +x.match(/\d+/)[0]), a = await n(); t.is('all = not yet + again + solved', a[4], a[0] + a[1] + a[3]); t.has('solved so far', await t.text('.nxp'), `${a[3]}問できた`);
  for (const [i, k] of [[1, 'ng'], [2, 'mate'], [3, 'ok'], [4, 'all']]) { await t.tap(`#pg-next .chips [data-v=${k}]`); t.is(`the list of ${k}`, await t.n_('.nxl li'), Math.min(10, a[i])); } await t.tap('[data-a=nxmore]'); t.is('more of them', await t.n_('.nxl li'), 25);
  await t.tap('.nxb'); await t.shows('#qz h2', 'どう指す'); await t.tap('[data-a=qshow]'); await t.wait(300); await t.tap('[data-a=qmore]'); await t.shows('#qz h2', 'どう指す'); await t.tap('.hl-b'); await t.gone('#game'); const b = await n(); t.is('one of them needs another try', b[1], a[1] + 1);
  await t.tap('[data-a=quizset]'); t.is('five in a row', await t.n_('#stage .hd .pips i'), 5); await t.tap('.hl-b');
});

/* ---------- lists, search, 戦績 ---------- */
part('list', { calm: true }, async (t) => {
  await t.jump('home'); const cnt = () => t.n_('.shelf .cov, .shelf .rw'), mine = GAMES.filter((g) => g.me && g.an !== 'import'), res = (g) => (g.w === 'd' || g.w === 'u' ? g.w : g.w === g.me ? 'w' : 'l');
  t.is('all', await cnt(), 26);
  for (const [k, n] of [['w', mine.filter((g) => res(g) === 'w').length], ['l', mine.filter((g) => res(g) === 'l').length], ['fav', GAMES.filter((g) => g.fav).length], ['none', 2]]) { await t.tap(`.shelf [data-a=hfil][data-v=${k}]`); t.is(`the ${k} ones`, await cnt(), n); }
  await t.tap('.shelf [data-a=hfil][data-v=fav]'); const f = await cnt(); await t.tap('.shelf .fvb'); await t.wait(700); t.is('one favourite less', await cnt(), f - 1);
  await t.tap('.fsum [data-a=hclear]'); t.is('all again', await cnt(), 26); await t.tap('[data-a=shelf]'); t.is('as rows', await t.n_('.shelf .rw'), 26); await t.tap('[data-a=shelf]');
  await t.tap('[data-a=filter]'); await t.tap('#shw [data-a=fwho][data-v="home:me"]'); t.has('counted while choosing', await t.text('#shw footer'), '25局'); await t.tap('#shw [data-a=ftag][data-v="home:my:四間飛車"]'); const c = +(await t.text('#shw footer .ink')).match(/\d+/)[0]; await t.tap('#shw footer .ink'); t.is('as many as promised', await cnt(), c); t.is('two conditions', await t.n_('.fchips button'), 2);
  await t.tap('.fchips button', 1); t.is('one is dropped', await cnt(), 25); await t.tap('.fchips button'); t.is('and the other', await cnt(), 26);
  await t.jump('nohit'); t.has('nothing fits', await t.text('.shelf'), '条件に合う棋譜がありません'); await t.tap('.shelf .blank .bt'); t.is('everything back', await cnt(), 26);
  await t.p.evaluate(() => { document.querySelector('.heroes').scrollLeft = 9999; }); await t.wait(150); t.ok('the dots follow the cards', await t.p.evaluate(() => document.querySelector('.hdots i:last-child').className === 'on'));
});
part('search', { calm: true }, async (t) => {
  await t.jump('home'); await t.tap('.top [data-v=search]'); await t.tap('#sr [data-a=sqt]'); t.ok('a suggestion finds something', await t.n_('#sr .rw') >= 1); await t.p.locator('#sq').fill('mozu 四間'); t.is('two words', await t.n_('#sr .rw'), 1); await t.p.locator('#sq').fill('11/1'); t.ok('a date', await t.n_('#sr .rw') >= 1); await t.p.locator('#sq').fill('ありえない'); t.has('nothing', await t.text('#sr'), 'に合う棋譜がありません'); await t.p.locator('#sq').fill('KAWASEMI'); t.is('capital letters do not matter', await t.n_('#sr .rw'), 2);
  await t.tap('#sr .rwb'); await t.wait(100); t.ok('opened', await t.seen('#game')); await t.tap('.hl-b'); t.is('back at the search', await t.p.locator('#sq').inputValue(), 'KAWASEMI'); t.is('with its results', await t.n_('#sr .rw'), 2); await t.tap('[data-a=sqx]'); t.is('cleared', await t.p.locator('#sq').inputValue(), '');
});
part('stats', {}, async (t) => {
  await t.jump('stats'); await t.wait(400); const mine = GAMES.filter((g) => g.me && g.an !== 'import'), n = (k) => mine.filter((g) => (g.w === 'd' || g.w === 'u' ? g.w : g.w === g.me ? 'w' : 'l') === k).length;
  t.is('won, lost, drawn, not known', (await t.texts('.tiles b')).join(), [n('w'), n('l'), n('d'), n('u')].join()); t.has('the rate leaves the last two out', await t.text('.sf.o .wr'), `${Math.round(n('w') / (n('w') + n('l')) * 100)}%`);
  await t.tap('.tiles .w'); await t.wait(300); t.is('their list', await t.n_('.sp .rw'), n('w')); await t.p.evaluate(() => { document.querySelector('.sp .spc').scrollTop = 420; addEventListener('click', () => { window.wasAt = document.querySelector('.sp .spc').scrollTop; }, { capture: true, once: true }); }); /* what counts is where the list was when it was tapped: the tool may move it before that */ await t.p.locator('.sp .rwb').nth(8).tap(); await t.until('the game opens', () => !document.querySelector('#game').hidden); await t.wait(600); await t.tap('.hl-b'); await t.wait(300); t.is('back at the same place of the list', await t.p.evaluate(() => Math.round(document.querySelector('.sp .spc').scrollTop)), await t.p.evaluate(() => Math.round(window.wasAt))); await t.tap('.sp [data-a=pop]'); await t.gone('.sp');
  for (const d of ['op', 'cs', 'my']) { await t.tap(`[data-a=sdim][data-v=${d}]`); t.ok(`by ${d}`, await t.n_('.vs [data-a=vsel]') > 2); }
  const v = await t.p.locator('.vs [data-a=vsel]').nth(1).innerText(), k = +v.match(/(\d+)局/)[1]; await t.tap('.vs [data-a=vsel]', 1); await t.wait(300); t.is('a bar leads to its games', await t.n_('.sp .rw'), k); await t.tap('.sp [data-a=pop]'); await t.gone('.sp');
  await t.tap('[data-a=sper][data-v="30"]'); await t.wait(200); const w = (await t.texts('.tiles b')).map(Number); t.is('the last 30 days', w[0] + w[1] + w[2] + w[3], mine.filter((g) => g.d >= '2026-10-17').length); await t.tap('.night .hs'); t.ok('one ball is one game', await t.seen('#shw .cov')); await t.tap('#shw .cvt'); await t.until('it opens', () => !document.querySelector('#game').hidden); await t.wait(500); await t.tap('.hl-b');
  await t.tap('#pg-stats [data-a=filter]'); await t.tap('#shw [data-a=fside][data-v="stats:g"]'); await t.tap('#shw footer .ink'); await t.wait(300); t.ok('the condition is shown', await t.seen('.sfc button')); await t.tap('.sfc button');
});

/* ---------- taking records in ---------- */
part('import', { calm: true }, async (t) => {
  const say = { dup: '同じ棋譜が保存されています', cut: '途中で切れています', gap: '41手目が見つかりません', ill: '31手目を読めません', non: '棋譜として読み取れませんでした' };
  for (const [k, s] of Object.entries(say)) { await t.jump(`im:${k}`); t.has(k, await t.text('.sp'), s); }
  await t.jump('im:nob'); t.ok('nobody is chosen yet', await t.p.locator('[data-a=imsave][data-v="1"]').isDisabled()); await t.tap('.who .g'); t.has('the name is learned', await t.text('#im-w'), '次から自動で見分けます'); await t.tap('[data-a=imsave][data-v=""]'); await t.shows('#toast', '保存しました'); t.has('one more', await t.text('.shh h2'), '27局');
  await t.tap('.top [data-v=settings]'); t.has('learned', await t.text('.sp'), 'uguisu_2');
  await t.jump('im:two'); await t.tap('[data-a=imside][data-v=x]'); t.has('neither', await t.text('#im-w'), '戦績には数えません'); await t.tap('[data-a=imsave][data-v=""]'); await t.wait(100); await t.tap('#nav [data-v=stats]'); t.has('the record is unchanged', (await t.texts('.tiles b')).join(), '14,9,1,1');
  await t.jump('im:new'); t.has('recognised by name', await t.text('#im-w'), '一致しました'); await t.tap('[data-a=imkind][data-v=std]'); await t.tap('[data-a=imsave][data-v="1"]'); await t.shows('#rc', '解析しています'); t.ok('a plain one', !(await t.text('#rc')).includes('精密'));
});
part('import-file', { calm: true }, async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kif-')), put = (n, b) => { const f = path.join(dir, n); fs.writeFileSync(f, b); return f; };
  const kif = ['開始日時：2026/11/16 20:10:00', '手合割：平手', '先手：tsubame', '後手：someone', '手数----指手---------消費時間--', '   1 ７六歩(77)   ( 0:02/00:00:02)', '   2 ３四歩(33)   ( 0:03/00:00:03)', '   3 ２六歩(27)', '   4 ４四歩(43)', '   5 ４八銀(39)', '   6 ４二飛(82)', '   7 投了', 'まで6手で後手の勝ち'].join('\r\n');
  await t.jump('import'); const file = async (f) => { await t.p.locator('#imf').setInputFiles(f); await t.wait(150); };
  await file(put('utf8.kif', '\ufeff' + kif)); t.has('UTF-8 with a mark at the start', await t.text('.sp'), '6手 投了'); await t.tap('[data-a=imclear]');
  /* the browser can read Shift_JIS but not write it, so the bytes come from a table made the other way round */
  const sjis = await t.p.evaluate((x) => { const m = new Map(), d = new TextDecoder('shift_jis'); for (let a = 0x81; a < 0xf0; a++) { if (a === 0xa0) a = 0xe0; for (let b = 0x40; b < 0xfd; b++) { const c = d.decode(new Uint8Array([a, b])); if (c.length === 1 && !m.has(c)) m.set(c, [a, b]); } } return [...x].flatMap((c) => (c.charCodeAt(0) < 128 ? [c.charCodeAt(0)] : m.get(c) || [63])); }, kif);
  await file(put('sjis.kif', Buffer.from(sjis))); t.has('Shift_JIS', await t.text('.sp'), '6手 投了'); t.has('with the name', await t.text('.who'), 'someone'); await t.tap('[data-a=imclear]');
  await file(put('bad.kif', Buffer.from([0xff, 0xfe, 0x00, 0x81, 0x00, 0xff]))); t.has('neither of the two', await t.text('.sp'), '文字コードを読めません');
  await file(put('big.kif', Buffer.alloc(2.2 * 1024 * 1024, 65))); t.has('too large', await t.text('.sp'), 'ファイルが大きすぎます');
  await t.p.evaluate((k) => navigator.clipboard.writeText(k), kif); await t.tap('[data-a=impaste]'); await t.shows('.sp', '読み取れました');
  /* a record nobody has analysed before gets its numbers from the small look-ahead in the page */
  await t.tap('[data-a=imsave][data-v="1"]'); await t.shows('#rc', '精密解析しています', 9000); await t.shows('#rc', '投了', 9000).catch(() => {}); await t.until('it has values', () => document.querySelector('#pcn'), null, 9000);
  fs.rmSync(dir, { recursive: true });
});

/* ---------- settings, names, backup, the first launch ---------- */
part('settings', { calm: true }, async (t) => {
  await t.jump('names'); await t.p.locator('#nin').fill('ＴＳＵＢＡＭＥ'); await t.tap('#nf button'); await t.shows('#toast', '登録済み'); await t.p.locator('#nin').fill('kiji'); await t.tap('#nf button'); await t.shows('#toast', '「kiji」を足しました'); await t.tap('.sp [data-a=pop]'); await t.tap('#nav [data-v=stats]'); t.has('that game counts now', (await t.texts('.tiles b')).join(), '15,9,1,1');
  await t.tap('#nav [data-v=home]'); await t.tap('.top [data-v=settings]'); await t.tap('.sp [data-v=names]'); await t.tap('[data-a=namedel][data-v=kiji]'); await t.tap('#toast button'); t.is('put back', await t.n_('.nlist li'), 3); await t.tap('[data-a=namedel][data-v=kiji]'); t.is('removed', await t.n_('.nlist li'), 2); await t.tap('.sp:last-child [data-a=pop]'); await t.wait(60);
  await t.tap('.sp [data-v=about]'); for (const k of ['terms', 'privacy', 'license']) { await t.tap(`.sp-about [data-v=${k}]`); t.ok(k, (await t.text(`.sp-${k}`)).length > 80); await t.tap(`.sp-${k} [data-a=pop]`); } await t.tap('[data-a=contact]'); t.has('no private data in public', await t.text('#dlg'), '個人情報を載せないで'); await t.tap('[data-a=dlgno]');
});
part('backup', { calm: true }, async (t) => {
  await t.jump('backup'); await t.tap('[data-a=bk]'); t.has('what is in it', await t.text('#shw'), '26局'); await t.tap('[data-a=bkout][data-v=save]'); t.has('the day is kept', await t.text('.sp'), '11月16日');
  for (const [k, s] of [['broken', '壊れているか'], ['newer', '新しい版']]) { await t.tap(`[data-a=bkin][data-v=${k}].chips, .chips [data-v=${k}]`); t.has(k, await t.text('.sp'), s); }
  await t.jump('bkpre'); t.has('looked at first', await t.text('.sp'), '重複7局'); await t.tap('[data-a=bkgo]'); await t.shows('.sp', '復元しました'); t.has('only what was missing', await t.text('.sp'), '棋譜12局を復元しました'); await t.tap('[data-a=bkhome]'); t.has('together', await t.text('.shh h2'), '26局');
  await t.jump('bkpre'); await t.tap('[data-a=bkhow][data-v=replace]'); await t.tap('[data-a=bkgo]'); t.has('asked twice', await t.text('#dlg'), '元には戻せません'); await t.tap('[data-a=dlgok]'); await t.shows('.sp', '復元しました'); await t.tap('[data-a=bkhome]'); t.has('only the old ones', await t.text('.shh h2'), '19局');
  await t.jump('run'); await t.tap('.hl-b'); await t.tap('.top [data-v=settings]'); await t.tap('.sp [data-v=backup]'); await t.tap('.sp-backup .bt[data-a=bkin]'); t.has('not while an analysis is running', await t.text('.sp-backup'), '解析の依頼が残っています');
});
part('first-launch', {}, async (t) => {
  await t.jump('onb'); await t.wait(400); t.has('the promise', await t.text('.sp h1'), 'どこで負けた'); await t.tap('[data-a=obnext]'); await t.wait(900);
  const s = await t.p.locator('#obs').boundingBox(); await t.p.mouse.move(s.x + 100, s.y + 300); await t.p.mouse.down(); await t.p.mouse.move(s.x + 100, s.y + 90, { steps: 6 }); await t.p.mouse.up(); const w = parseInt(await t.text('.obn'), 10); t.ok('pulled up', w > 70, w); await t.tap('[data-a=obnext]'); await t.wait(500);
  const g = await t.p.locator('#obw').boundingBox(); await t.p.touchscreen.tap(g.x + g.width * .9, g.y + g.height / 2); await t.wait(200); t.ok('the graph can be touched', +(await t.p.locator('#obw').getAttribute('aria-valuenow')) > 100); await t.tap('[data-a=obnext]'); await t.wait(300);
  await t.tap('.ot.gl'); await t.tap('.ot.best'); await t.shows('.sp h1', 'その手なら、よかった'); await t.tap('[data-a=obnext]'); await t.wait(200); await t.p.locator('#obname').fill('sora_7'); await t.tap('footer .ink'); await t.shows('.sp h1', '準備ができました'); await t.tap('[data-a=obback]'); await t.tap('footer .ink');
  await t.tap('[data-a=obgo][data-v=import]'); await t.wait(300); t.ok('straight to the first record', await t.seen('#imx')); await t.tap('[data-a=ims][data-v=new]'); t.has('known by the name just given', await t.text('#im-w'), '一致しました'); await t.tap('[data-a=imsave][data-v="1"]'); await t.shows('#dlg', 'はじめての解析ができました', 30000);
});
part('nothing-yet', { calm: true }, async (t) => {
  await t.jump('empty'); t.has('home', await t.text('#pg-home'), '最初の一局'); await t.tap('#nav [data-v=next]'); t.has('questions', await t.text('#pg-next'), 'まだありません'); await t.tap('#nav [data-v=stats]'); t.has('record', await t.text('#pg-stats'), 'これから'); await t.tap('#nav [data-v=home]');
  await t.tap('[data-a=sample]'); await t.wait(200); t.ok('a game to try', await t.seen('#scr .mk')); await t.tap('.hl-b'); t.has('marked as a sample', await t.text('.shelf'), '戦績には数えません'); await t.tap('#nav [data-v=stats]'); t.has('and not counted', await t.text('#pg-stats'), 'これから');
  await t.jump('onb'); await t.tap('[data-a=obskip]'); t.has('skipping still asks for the name', await t.text('.sp h1'), 'あなたの名前'); await t.tap('footer .tx'); await t.tap('[data-a=obgo][data-v=sample]'); await t.wait(200); t.ok('the sample opens', await t.seen('#scr')); await t.jump('onb'); await t.tap('[data-a=obrest]'); t.has('or a backup', await t.text('.sp'), 'バックアップと復元');
});

/* ---------- keyboard, focus ---------- */
part('keyboard', { size: DESK, touch: false }, async (t) => {
  const k = (x) => t.p.keyboard.press(x), at = () => t.p.evaluate(() => { const e = document.activeElement; return e.getAttribute('aria-label') || e.innerText || e.tagName; });
  await t.jump('game'); await t.stops(63); await t.p.evaluate(() => document.activeElement.blur()); await k('ArrowRight'); t.is('arrow keys step', await t.ply(), 64); await k('ArrowLeft'); t.is('back', await t.ply(), 63);
  await t.p.locator('.hl-m').focus(); await k('Enter'); t.is('the focus goes into the sheet', await at(), '閉じる'); for (let i = 0; i < 12; i++) await k('Tab'); t.ok('and stays there', await t.p.evaluate(() => !!document.activeElement.closest('#shw')), await at()); await k('Escape'); await t.gone('#shw'); t.is('then returns', await at(), 'メニュー');
  await t.tap2('#rc .alt'); await t.wait(300); await k('Escape'); await t.wait(200); t.ok('Escape leaves the game', !(await t.seen('#game')));
  await t.jump('lim:free'); await t.shows('#dlg', '残り0局'); for (let i = 0; i < 5; i++) await k('Tab'); t.ok('the dialog keeps the focus', await t.p.evaluate(() => !!document.activeElement.closest('#dlg'))); await k('Escape'); await t.gone('#dlg');
});
part('focus-ring', {}, async (t) => {
  await t.jump('game'); await t.stops(63); await t.wait(900); await t.tap('.hl-m'); await t.wait(300); t.is('no focus ring after a tap', await t.p.evaluate(() => document.activeElement.matches(':focus-visible')), false); await t.tap('#shw [data-a=gdel]'); await t.wait(200); t.is('nor in a dialog', await t.p.evaluate(() => document.activeElement.matches(':focus-visible')), false);
});

/* ---------- every state, at three sizes: errors, cut-off words, small targets, names for the screen reader ---------- */
const STATES = [...fs.readFileSync(path.join(__dirname, '../src/ushio/map.js'), 'utf8').matchAll(/\['[^']+', '([\w:]+)'\]/g)].map((m) => m[1]);
function look(anyway) {
  /* half-faded words would read as too pale: come back when everything has settled */
  if (!anyway && document.getAnimations().some((a) => a.playState === 'running' && isFinite(a.effect.getComputedTiming().endTime))) return null;
  const ph = document.querySelector('#ph').getBoundingClientRect(), out = [], add = (k, e, x = '') => out.push(`${k} "${(e.getAttribute('aria-label') || e.innerText || e.className || e.tagName).toString().trim().replace(/\s+/g, ' ').slice(0, 26)}"${x}`);
  const roll = (e, y) => { for (let q = e.parentElement; q && q.id !== 'ph'; q = q.parentElement) { const c = getComputedStyle(q); if (/auto|scroll/.test(y ? c.overflowY : c.overflowX) && (y ? q.scrollHeight > q.clientHeight + 1 : q.scrollWidth > q.clientWidth + 1)) return q; } return null; };
  const layer = document.querySelector('#dlg:not([hidden])') || document.querySelector('#shw:not([hidden])') || document.querySelector('.sp:last-child') || (document.querySelector('#game').hidden ? document.querySelector('.pg:not([hidden])') : document.querySelector('#game'));
  const ids = {}; for (const e of document.querySelectorAll('[id]')) ids[e.id] = (ids[e.id] || 0) + 1; for (const [k, n] of Object.entries(ids)) if (n > 1) out.push(`the id ${k} is used ${n} times`);
  for (const e of layer.querySelectorAll('button,h1,h2,h3,p,small,b,dd,dt,em,label,li > span')) {
    const r = e.getBoundingClientRect(), c = getComputedStyle(e);
    if (!r.width || c.visibility === 'hidden' || c.opacity === '0' || e.closest('svg,[aria-hidden=true],.ug,.vh') || !e.innerText || !e.innerText.trim()) continue;
    if ((r.right > ph.right + 1 || r.left < ph.left - 1) && !roll(e)) add('outside the screen:', e);
    if (e.tagName !== 'BUTTON' && c.display !== 'inline' && e.scrollWidth > e.clientWidth + 2 && c.overflowX !== 'visible' && c.textOverflow !== 'ellipsis' && !/auto|scroll/.test(c.overflowX)) add('cut off:', e);
    if (e.tagName !== 'BUTTON' && c.whiteSpace === 'nowrap' && c.display !== 'inline' && c.textOverflow !== 'ellipsis' && e.scrollWidth > e.clientWidth + 2) add('spills over:', e);
    if (e.tagName === 'BUTTON' && ![...e.querySelectorAll('*')].some((x) => getComputedStyle(x).textOverflow === 'ellipsis')) { const q = document.createRange(); q.selectNodeContents(e); const b = q.getBoundingClientRect(); if (b.width && (b.right > r.right + 2 || b.left < r.left - 2)) add('wider than its button:', e, ` by ${Math.round(Math.max(b.right - r.right, r.left - b.left))}px`); }
  }
  for (const e of layer.querySelectorAll('button,a[href],input,textarea,[role=slider],label')) {
    const r = e.getBoundingClientRect(), c = getComputedStyle(e);
    if (!r.width || c.visibility === 'hidden' || e.disabled || e.classList.contains('hid')) continue;
    if (!(e.getAttribute('aria-label') || e.innerText || e.placeholder || '').trim()) add('no name:', e);
    /* the area that takes a tap may be larger than what is painted: feel for it from the middle outwards */
    const x = r.left + r.width / 2, y = r.top + r.height / 2; if (x < ph.left || x > ph.right || y < ph.top + 22 || y > ph.bottom - 22) continue;
    const box = roll(e, true); if (box) { const q = box.getBoundingClientRect(); if (r.top - 4 < q.top || r.bottom + 4 > q.bottom) continue; }
    const own = (a, b) => { const h = document.elementFromPoint(a, b); return !!h && (e === h || e.contains(h)); }; if (!own(x, y)) continue;
    const reach = (dx, dy) => { let n = 0; while (n < 44 && own(x + dx * (n + 1), y + dy * (n + 1))) n++; return n; }, tall = r.height >= 43.5 ? 44 : reach(0, -1) + reach(0, 1) + 1, wide = r.width >= 43.5 ? 44 : reach(-1, 0) + reach(1, 0) + 1;
    if (tall < 44 || wide < 44) add('small target:', e, ` ${Math.min(wide, Math.max(44, Math.round(r.width)))}×${tall}`);
  }
  /* contrast: the colour of the words against the nearest painted ground, or against their own outline where they have one */
  const rgb = (x) => (x.match(/rgba?\([^)]+\)/g) || []).map((y) => y.match(/[\d.]+/g).map(Number)), lum = (c) => { const [a, b, d] = c.map((v) => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * a + .7152 * b + .0722 * d; }, ratio = (a, b) => { const x = lum(a.slice(0, 3)), y = lum(b.slice(0, 3)); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  const ground = (e) => { for (let q = e; q; q = q.parentElement) { const c = getComputedStyle(q); if (c.backgroundImage.includes('gradient')) { const g = rgb(c.backgroundImage).filter((x) => x.length < 4 || x[3] > .9); if (g.length) return g; } const b = rgb(c.backgroundColor)[0]; if (b && (b.length < 4 || b[3] > .9)) return [b]; } return [[255, 255, 255]]; };
  for (const e of layer.querySelectorAll('*')) {
    if (!(e instanceof HTMLElement) || !e.offsetParent || e.closest('[aria-hidden=true],.ug,.vh,:disabled,.kif') || ![...e.childNodes].some((x) => x.nodeType === 3 && x.data.trim())) continue;
    const c = getComputedStyle(e); if (c.visibility === 'hidden' || +c.opacity < .5) continue;
    const f = rgb(c.color)[0], k = parseFloat(c.webkitTextStrokeWidth) >= 3 ? rgb(c.webkitTextStrokeColor) : ground(e); let o = 1; for (let q = e; q && q !== layer; q = q.parentElement) o *= +getComputedStyle(q).opacity;
    const low = Math.min(...k.map((b) => ratio(f.slice(0, 3).map((v, i) => v * o + b[i] * (1 - o)), b))), px = parseFloat(c.fontSize), big = px >= 24 || (px >= 18.6 && +c.fontWeight >= 700); if (low < (big ? 3 : 4.5)) add('low contrast:', e, ` ${low.toFixed(1)}`);
  }
  return [...new Set(out)];
}
for (const [w, h] of [PHONE, SMALL, LARGE]) for (let k = 0; k < 2; k++) part(`states-${w}-${k + 1}`, { size: [w, h], calm: true }, async (t) => {
  for (const v of STATES.filter((_, i) => i % 2 === k)) { await t.jump(v); await t.wait(/^(run|deep|pause|fail|first|wait)$/.test(v) ? 260 : 170);
    let l = null; for (let i = 0; i < 40 && !l; i++) { l = await t.p.evaluate(look, i === 39); if (!l) await t.wait(75); }
    for (const x of l) t.fail(`${v}: ${x}`); t.n++; }
});

/* ---------- lines of Japanese text in browsers that cannot break between phrases by themselves (Safari, Firefox) ---------- */
function lines() {
  const F = ':is(h1,h2,p,dd,.im-n,.opt,.nt,.dk li)', out = [], ok = /[\u200b\s、。」）・！？!?…–→/]/;
  for (const el of document.querySelectorAll('#ph ' + F)) {
    if (!el.offsetParent || getComputedStyle(el).whiteSpace === 'nowrap') continue;
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let at = null, was = '', line = '', rows = 0; const end = () => { if (rows && /^[^\d]{1,2}$/.test(line.trim())) out.push(`a line with only "${line.trim()}"`); };
    for (let n; (n = w.nextNode());) {
      if (n.parentElement.closest(F) !== el) continue;
      const q = n.previousSibling, own = getComputedStyle(n.parentElement).display; if ((q && (q.nodeName === 'BR' || (q.nodeType === 1 && getComputedStyle(q).display !== 'inline'))) || !/^inline$/.test(own) && n.parentElement !== el) { end(); at = null; was = line = ''; rows = 0; }
      for (let i = 0; i < n.data.length; i++) {
        const g = document.createRange(); g.setStart(n, i); g.setEnd(n, i + 1); const b = g.getClientRects()[0], c = n.data[i];
        if (b && b.width) { if (at && b.left < at.left && b.top > at.top + b.height * .5) { if (!ok.test(was)) out.push(`breaks inside a phrase: "${line.slice(-8)}|${n.data.slice(i, i + 6)}"`); line = ''; rows++; } at = b; line += c; }
        was = c;
      }
    }
    end();
  }
  return [...new Set(out)];
}
for (const [w, h] of [PHONE, SMALL]) part(`fold-${w}`, { size: [w, h], calm: true, init: () => { const s = CSS.supports.bind(CSS); CSS.supports = (...a) => (/auto-phrase/.test(a.join(' ')) ? false : s(...a)); } }, async (t) => {
  t.ok('the page marks the phrases itself', await t.p.evaluate(() => document.documentElement.classList.contains('fold') && document.querySelector('.dk li').textContent.includes('\u200b')));
  for (const v of STATES.filter((x) => !/^(run|deep|wait|list|filter|search|record|first)$/.test(x))) { await t.jump(v); await t.wait(120); for (const x of await t.p.evaluate(lines)) t.fail(`${v}: ${x}`); t.n++; }
});

/* ---------- the page as a file ---------- */
part('file', { calm: true }, async (t) => {
  const html = fs.readFileSync(FILE, 'utf8'), src = html.replace(/data:[\w/+-]+;base64,[\w+/=]+/g, '');
  for (const w of ['やねうら', '水匠', 'YaneuraOu', 'Suisho', 'NNUE', '将棋ウォーズ', '将棋クエスト', '棋桜', 'GPT-', 'DeepSeek', 'コーチ', 'coach']) t.ok(`the word ${w} does not appear`, !src.includes(w));
  t.is('nothing is loaded from elsewhere', [...src.matchAll(/(?:src|href)=["']?(?:https?:)?\/\/[^"'\s>]+|url\((?!["']?(?:data:|#|\)))[^)]*\)|\bfetch\(|XMLHttpRequest|WebSocket\(/g)].map((m) => m[0]).join(' '), '');
  const acts = new Set([...src.matchAll(/\bA\.(\w+) = /g)].map((m) => m[1])), used = new Set([...src.matchAll(/data-a="(\w+)"/g)].map((m) => m[1])); used.delete('name'); for (const a of used) t.ok(`the button "${a}" does something`, acts.has(a));
  const icons = new Set([...src.matchAll(/<symbol id="u-(\w+)"/g)].map((m) => m[1])), want = new Set([...src.matchAll(/\bic\('(\w+)'/g)].map((m) => m[1])); for (const i of want) t.ok(`the icon ${i} is drawn`, icons.has(i));
  const pics = new Set(Object.keys(JSON.parse(html.match(/const IMG = (\{.*?\});/)[1]))), need = new Set([...src.matchAll(/'((?:face|sys|onb|peek|learn|goal|app-icon|chat)[\w-]*)'/g)].map((m) => m[1]).filter((x) => /-|goal/.test(x))); for (const i of need) t.ok(`the picture ${i} is there`, pics.has(i)); for (const i of pics) t.ok(`the picture ${i} is used`, need.has(i));
  /* a letter that is missing from the cut-down fonts is drawn by the fallback font, so it looks exactly like one drawn without them */
  const dir = path.join(__dirname, '../src'), all = [...fs.readdirSync(path.join(dir, 'ushio')).map((f) => path.join(dir, 'ushio', f)), path.join(dir, 'app-ushio.html'), path.join(dir, 'app/shogi.js'), path.join(dir, '../data/ushio-games.json')].map((f) => fs.readFileSync(f, 'utf8')).join('');
  const miss = await t.p.evaluate(async (l) => { const c = Object.assign(document.createElement('canvas'), { width: 32, height: 32 }), x = c.getContext('2d', { willReadFrequently: true }), draw = (font, s) => { x.clearRect(0, 0, 32, 32); x.font = font; x.fillText(s, 2, 26); return x.getImageData(0, 0, 32, 32).data.join(); }; const f2 = ['--u', '--d'].map((v) => getComputedStyle(document.documentElement).getPropertyValue(v).split(',')[0].trim()); await Promise.all(f2.map((f) => document.fonts.load(`24px ${f}`))); return f2.map((f) => { return [f, l.filter((s) => draw(`24px ${f}, monospace`, s) === draw('24px monospace', s)).join('')]; }); }, [...new Set(all.match(/[ぁ-ヿ一-鿿]/g))]);
  for (const [f, l] of miss) t.is(`every letter is in ${f}`, l, '');
  await t.p.goto(`file://${FILE}#stats`); await t.p.reload(); await t.wait(400); t.ok('a link can lead to a state', await t.seen('#pg-stats .tiles'));
  await t.jump('im:cut'); t.is('and the address follows', await t.p.evaluate(() => location.hash), '#im-cut'); await t.p.evaluate(() => { location.hash = '#plan'; }); await t.shows('.sp', 'もっと深く読む');
});
/* the way it is shown as an artifact: inside a frame that may neither save files nor look at the clipboard */
part('in-a-frame', { calm: true, quiet: /^Permissions policy violation/ }, async (t) => {
  const html = fs.readFileSync(FILE, 'utf8');
  await t.p.route('https://*.test/**', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: new URL(r.request().url()).hostname === 'inner.test' ? html : '<!doctype html><body style="margin:0"><iframe sandbox="allow-scripts allow-same-origin" allow="clipboard-write" src="https://inner.test/#kif" style="border:0;position:fixed;inset:0;width:100%;height:100%"></iframe>' }));
  await t.p.goto('https://outer.test/'); const f = new Page(await (await t.p.waitForSelector('iframe')).contentFrame(), t.name);
  await f.shows('#shw', 'KIFを書き出す'); await f.tap('[data-a=kiffile]'); await f.shows('#toast', 'ファイルを作れません'); f.ok('the text can still be copied', await f.seen('[data-a=kifcopy]'));
  await f.jump('import'); await f.tap('[data-a=impaste]'); await f.shows('.sp', '読み取れました'); f.has('it says that this is a sample', await f.text('#toast'), '見本を入れました'); await f.tap('#toast [data-a=imown]');
  f.is('and leads to the field', await f.p.evaluate(() => `${document.activeElement.id} ${document.activeElement.value.length}`), 'imx 0');
  t.n += f.n;
});

(async () => {
  const arg = process.argv.slice(2);
  if (arg.includes('--list')) { console.log(PARTS.map((p) => p.name).join(' ')); return; }
  const todo = PARTS.filter((p) => !arg.length || arg.some((a) => p.name.includes(a))), b = await chromium.launch(), t0 = Date.now(); let total = 0;
  const one = async (p) => {
    const c = await b.newContext({ viewport: { width: p.size[0], height: p.size[1] }, hasTouch: p.touch !== false, isMobile: p.touch !== false, reducedMotion: p.calm ? 'reduce' : 'no-preference', acceptDownloads: true });
    await c.grantPermissions(['clipboard-read', 'clipboard-write']);
    const g = await c.newPage(); if (p.init) await g.addInitScript(p.init); const t = new Page(g, p.name), s = Date.now(); g.setDefaultTimeout(5000);
    t.tap2 = async (x) => { await g.locator(x).first().click(); };
    g.on('pageerror', (e) => t.fail(`error after ${t.at}: ${e.message.split('\n')[0]} ${((e.stack || '').split('\n')[1] || '').trim()}`)); g.on('console', (m) => { if (m.type() === 'error' && !(p.quiet && p.quiet.test(m.text()))) t.fail(`console after ${t.at}: ${m.text()}`); });
    try { await g.goto('file://' + FILE); await g.waitForFunction(() => document.querySelector('#pg-home').children.length); await p.run(t); } catch (e) { t.fail(`stopped at ${t.at}: ${e.message.split('\n')[0]}`); }
    total += t.n; console.log(`${p.name.padEnd(16)} ${String(t.n).padStart(4)} checks ${((Date.now() - s) / 1000).toFixed(1)} s`); await c.close();
  };
  await Promise.all(Array.from({ length: Math.min(4, todo.length) }, async () => { while (todo.length) await one(todo.shift()); }));
  await b.close();
  console.log(bad.length ? `\n${[...new Set(bad)].join('\n')}\n\n${bad.length} problems` : `\nok: ${total} checks, nothing found`, `(${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  process.exit(bad.length ? 1 : 0);
})();
