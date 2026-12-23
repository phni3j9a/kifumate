// Runs the main flows of the 潮案 mock and reports script errors, failed steps, cut-off text and forbidden names.
// node check-ushio.js [standalone.html] [outDir|-] [393x852,360x640 …]   (needs Playwright; outDir also saves a picture of each step)
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const file = path.resolve(process.argv[2] || path.join(__dirname, '../dist/app-ushio.standalone.html'));
const out = process.argv[3] === '-' ? null : process.argv[3];
if (out) fs.mkdirSync(out, { recursive: true });
const bad = [];
const html = fs.readFileSync(file, 'utf8');
for (const w of ['やねうら', '水匠', 'YaneuraOu', 'Suisho', 'NNUE', '将棋ウォーズ', '将棋クエスト', '棋桜', 'GPT-', 'DeepSeek']) if (html.includes(w)) bad.push(`forbidden name in the page: ${w}`);

(async () => {
  const browser = await chromium.launch();
  const run = async (name, [w, h], fn) => {
    const p = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true });
    const tag = `${name} ${w}x${h}`;
    p.setDefaultTimeout(5000);
    p.on('pageerror', (e) => bad.push(`${tag}: ${e.message}`));
    p.on('console', (m) => { if (m.type() === 'error') bad.push(`${tag}: ${m.text()}`); });
    let step = 'open';
    const t = {
      p,
      ok: (c, m) => { if (!c) bad.push(`${tag}: ${m}`); },
      tap: async (s, n = 0) => { step = s; await p.locator(s).nth(n).click(); await p.waitForTimeout(120); },
      wait: (ms) => p.waitForTimeout(ms),
      text: async (s) => { step = s; return (await p.locator(s).first().innerText()).replace(/\s+/g, ' '); },
      /* tap a square, from the side of whoever sits at the bottom */
      sq: async (f, r, gote) => { const b = await p.evaluate(() => { const x = document.querySelector('#ugp').getBoundingClientRect(); return [x.left, x.top, x.width / 384]; }); const cx = gote ? f - 1 : 9 - f, cy = gote ? 9 - r : r - 1; await p.touchscreen.tap(b[0] + (12 + cx * 40 + 20) * b[2], b[1] + (52 + cy * 43.5 + 21) * b[2]); await p.waitForTimeout(160); },
      look: async (n) => {
        await p.waitForTimeout(260);
        if (out) await p.screenshot({ path: path.join(out, `${name}-${w}-${n}.png`) });
        const iss = await p.evaluate(() => {
          const ph = document.querySelector('#ph').getBoundingClientRect(), o = new Set();
          const side = (e) => { for (let q = e.parentElement; q && q.id !== 'ph'; q = q.parentElement) if (/auto|scroll|hidden/.test(getComputedStyle(q).overflowX) && q.scrollWidth > q.clientWidth + 1 && q.clientWidth) return true; return false; };
          for (const e of document.querySelectorAll('#ph button,#ph h1,#ph h2,#ph h3,#ph p,#ph small,#ph b')) {
            const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
            if (!r.width || cs.visibility === 'hidden' || e.closest('.ug,svg,.vb,.sf,[aria-hidden=true]') || !e.textContent.trim()) continue;
            const id = `"${e.textContent.trim().replace(/\s+/g, ' ').slice(0, 24)}"`;
            if ((r.right > ph.right + 1 || r.left < ph.left - 1) && !side(e)) o.add(`outside ${id}`);
            if (cs.whiteSpace === 'nowrap' && cs.textOverflow !== 'ellipsis' && cs.display !== 'inline' && e.scrollWidth > e.clientWidth + 2) o.add(`spills ${id}`);
          }
          return [...o];
        });
        iss.forEach((x) => bad.push(`${tag} ${n}: ${x}`));
      },
    };
    await p.goto('file://' + file); await p.waitForTimeout(700);
    try { await fn(t); } catch (e) { bad.push(`${tag}: stopped at ${step}: ${e.message.split('\n')[0]}`); }
    await p.close();
  };

  const review = async (t) => {
    await t.look('home');
    await t.tap('.hero .hop'); await t.wait(3300);
    t.ok((await t.text('#ra')).includes('▲2二歩成'), 'the game does not stop at the first own mistake');
    t.ok((await t.text('#ra')).includes('17'), 'the win rate after the mistake is not 17%');
    await t.look('mistake');
    await t.tap('#rc .alt'); await t.wait(2600);
    t.ok((await t.text('#ra')).includes('分岐'), 'the better line is not played as a branch');
    t.ok((await t.text('#ra')).includes('76'), 'the better line does not keep 76%');
    await t.look('better-line'); await t.wait(2400); await t.tap('.ret'); await t.wait(500);
    t.ok((await t.text('#ra')).includes('48手目'), 'leaving the branch does not return to the game');
    for (const k of ['read', 'key', 'kifu']) { await t.tap(`[role=tab][data-v=${k}]`); await t.wait(450); await t.look(k); }
    await t.tap('.mvs [data-v="66"]'); await t.wait(1500); t.ok((await t.text('#ra')).includes('66手目'), 'a move in the list does not open its position');
    await t.tap('[role=tab][data-v=coach]'); await t.wait(450); await t.look('coach-setup');
    await t.tap('[data-a=cogo]'); await t.wait(2900); await t.look('coach');
    await t.tap('.asks button'); await t.wait(1500); t.ok((await t.p.locator('.me').count()) === 1, 'the question is not shown'); await t.look('coach-answer');
    await t.tap('.chat .ref.y'); await t.wait(1300);
    await t.tap('[data-a=back]'); await t.wait(400);
    const s = await t.p.locator('#scr').boundingBox();
    await t.p.mouse.click(s.x + s.width - 1, s.y + 30); await t.wait(1900);
    t.ok((await t.text('#stage .ht')).includes('あなたの勝ち'), 'the last position does not say who won'); await t.look('end');
  };
  const quiz = async (t) => {
    await t.tap('.hero [data-a=quiz]'); await t.wait(1300); await t.look('ask');
    await t.sq(2, 3); t.ok((await t.p.locator('.dots i').count()) === 1, 'legal squares are not shown'); await t.sq(2, 2); await t.tap('.pro button'); await t.wait(700);
    t.ok((await t.text('#qz h2')).includes('本譜と同じ手'), 'the game move is not recognised'); await t.look('same');
    await t.tap('[data-a=qretry]'); await t.wait(400); await t.sq(2, 8); await t.sq(1, 8); await t.wait(700);
    t.ok((await t.text('#qz h2')).includes('正解'), 'the best move is not accepted'); await t.look('right');
    await t.tap('[data-a=qnext]'); await t.wait(1200); await t.tap('[data-a=qhint]'); await t.tap('[data-a=qshow]'); await t.look('answer');
    await t.tap('[data-a=qnext]'); await t.wait(1200); t.ok((await t.text('#qz h2')).includes('詰み'), 'the missed mate is not asked');
    await t.tap('[data-a=qshow]'); await t.tap('[data-a=qnext]'); await t.wait(500); t.ok((await t.p.locator('.qd li').count()) === 3, 'the result does not list three moves'); await t.look('result');
    await t.tap('[data-a=qquit]'); await t.tap('[data-a=tab][data-v=next]'); await t.look('next'); await t.tap('.nxl button'); await t.wait(1000); t.ok(await t.p.locator('#qz h2').isVisible(), 'a question in the list does not open');
  };
  /* inside the graph, the two names, the move numbers and the marks must stay clear of each other */
  const graph = async (t) => {
    const hit = await t.p.evaluate(() => {
      const l = [...document.querySelectorAll('#scr .ax, #scr .tk:not(.under), #scr .mk:not(.under) .stp')].map((e) => [e.textContent || e.getAttribute('aria-label'), e.getBoundingClientRect()]).filter(([, r]) => r.width), out = [];
      l.forEach(([a, r], i) => l.slice(i + 1).forEach(([b, q]) => { if (r.left < q.right - 1 && q.left < r.right - 1 && r.top < q.bottom - 1 && q.top < r.bottom - 1) out.push(`${a} and ${b}`); }));
      return (l.length < 5 ? ['labels are missing'] : []).concat(out).join(', ');
    });
    t.ok(!hit, `in the graph: ${hit}`);
  };
  const take = async (t) => {
    await t.tap('.add'); await t.wait(400); await t.look('import');
    await t.p.fill('#imx', 'これは棋譜ではありません'); await t.p.locator('#imx').blur(); await t.wait(200); t.ok((await t.text('.im-n')).includes('読み取れません'), 'a text that is not a record is not refused'); await t.look('invalid');
    await t.tap('[data-a=imfile]'); await t.wait(200); t.ok((await t.text('.im-n')).includes('同じ棋譜'), 'a saved record is not recognised'); await t.look('same');
    await t.tap('[data-a=impaste]'); await t.wait(600); t.ok((await t.text('.im')).includes('一致しました'), 'the user is not recognised by name'); await t.look('ok');
    await t.tap('[data-a=imsave]'); await t.wait(2600); t.ok((await t.text('#rc')).includes('解析しています'), 'the analysis does not start'); await t.look('running');
    /* about six seconds; longer when several sizes are checked at once */
    const ended = await t.p.waitForFunction(() => document.querySelector('#rc').textContent.includes('見つかりました'), null, { timeout: 15000 }).then(() => true, () => false);
    t.ok(ended, 'the analysis does not end with the moves to try again'); await graph(t); await t.look('done');
    await t.tap('#rc .alt'); await t.wait(1200); t.ok(await t.p.locator('#qz h2').isVisible(), 'the review does not start');
  };
  const rest = async (t) => {
    await t.tap('[data-a=tab][data-v=stats]'); await t.wait(1300);
    const gap = await t.p.evaluate(() => { const g = document.createRange(); g.selectNodeContents(document.querySelector('.sf.o .wl')); return document.querySelector('.sr .hull').getBoundingClientRect().left - g.getBoundingClientRect().right; });
    t.ok(gap >= 3, `the raft is ${gap.toFixed(1)}px from the wins and losses`); await t.look('stats'); await t.tap('[data-a=sper][data-v="30"]'); await t.tap('[data-a=sdim][data-v=cs]'); await t.look('stats-30');
    await t.tap('.vs button'); await t.look('stats-list'); await t.tap('[data-a=closesheet].rb');
    await t.tap('[data-a=tab][data-v=home]'); await t.tap('[data-a=shelf]'); await t.look('rows'); await t.tap('[data-a=hfil][data-v=none]'); await t.look('filter');
    await t.p.evaluate(() => { document.querySelector('#pg-home').scrollTop = 0; });
    await t.tap('[data-v=search]'); await t.wait(400); await t.p.fill('#sq', 'zzz'); await t.look('search-none'); await t.tap('.sp [data-a=pop]');
    await t.tap('.top [data-v=settings]'); await t.wait(400); await t.look('settings');
    for (const k of ['names', 'profile', 'backup', 'about', 'plan']) { await t.tap(`.sp-settings [data-v=${k}]`); await t.wait(420); await t.look(k); await t.tap(`.sp-${k} [data-a=pop]`); }
    await t.tap('.mockbox [data-a=mplan][data-v=free]'); await t.look('settings-free'); await t.tap('.sp [data-a=pop]');
    await t.tap('.hero .hop'); await t.wait(3200); await t.tap('[role=tab][data-v=coach]'); await t.wait(450); await t.look('coach-free'); await t.tap('.cbox .bt'); await t.wait(450); await t.tap('[data-a=buy]'); await t.wait(300);
    t.ok((await t.text('#cb')).includes('どこを中心に'), 'buying the plan does not open the coach');
    await t.tap('[data-a=back]'); await t.wait(450); await t.tap('.hl-m'); await t.look('menu'); await t.tap('[data-a=ginfo]'); await t.look('info'); await t.tap('.sh .rb'); await t.tap('.hl-m'); await t.tap('[data-a=kif]'); await t.look('kif');
  };
  const first = async (t) => {
    await t.p.goto('file://' + file + '#first-run'); await t.p.reload(); await t.wait(700); await t.look('1');
    for (let i = 2; i < 5; i++) { await t.tap('[data-a=obnext]'); await t.wait(800); await t.look(String(i)); }
    await t.p.fill('#obname', 'tsubame'); await t.tap('[data-a=obnext]'); await t.look('empty');
    await t.tap('[data-a=tab][data-v=stats]'); await t.wait(700); await t.look('empty-stats'); await t.tap('[data-a=tab][data-v=next]'); await t.look('empty-next');
    await t.tap('[data-a=tab][data-v=home]'); await t.tap('[data-a=sample]'); await t.wait(3000); t.ok((await t.text('#ra')).includes('49手目'), 'the sample game does not open');
  };
  /* the raft on the wave: it is the handle, so it must never hide the figures or leave the screen */
  const crew = async (t) => {
    await t.tap('.hero .hop'); await t.wait(3200); await graph(t);
    const over = () => t.p.evaluate(() => {
      const R = (e) => e.getBoundingClientRect(), hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
      const f = R(document.querySelector('.rider .cf.on')), h = R(document.querySelector('.rider .hull')), ph = R(document.querySelector('#ph')), out = [];
      const range = document.createRange(); range.selectNodeContents(document.querySelector('#pcn')); if (hit(f, { left: R(range).left, right: R(range).right, top: R(range).top, bottom: R(range).bottom - 6 })) out.push('win rate');
      for (const s of ['.mv b', '.bar', '#rc']) { const e = document.querySelector(s), r = R(e); if (r.width && getComputedStyle(e).display !== 'none' && (hit(f, r) || hit(h, r))) out.push(s); }
      if (h.left < ph.left - 4 || h.right > ph.right + 4) out.push('screen edge');
      return out.join(', ');
    });
    for (const open of [false, true]) {
      if (open) { await t.tap('[role=tab][data-v=read]'); await t.wait(700); }
      const s = await t.p.locator('#scr').boundingBox();
      for (const x of [.004, .3, .57, .75, .9, .998]) {
        await t.p.mouse.click(s.x + s.width * x, s.y + s.height - 4); await t.wait(x === .004 ? 2100 : 1500);
        const o = await over(); t.ok(!o, `the raft covers ${o} at ${x}${open ? ' with the panel open' : ''}`);
      }
      await t.look(open ? 'open' : 'closed');
    }
    /* hold and let go: a hop, not a move. Hold and pull: it follows */
    const ply = () => t.p.evaluate(() => +document.querySelector('#scr').getAttribute('aria-valuenow')), at = async () => { const b = await t.p.locator('.rider .hull').boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
    let [x, y] = await at(); const p0 = await ply();
    await t.p.mouse.move(x, y); await t.p.mouse.down(); await t.p.mouse.up(); await t.wait(1100); t.ok((await ply()) === p0, 'tapping the raft changes the move');
    [x, y] = await at(); await t.p.mouse.move(x, y); await t.p.mouse.down(); await t.p.mouse.move(x - 60, y, { steps: 6 }); await t.wait(120); await t.look('drag'); await t.p.mouse.up(); await t.wait(500);
    t.ok((await ply()) < p0, 'pulling the raft does not move through the game');
    await t.tap('[data-a=back]'); await t.wait(450); await t.tap('[data-a=back]'); await t.wait(400);
    await t.tap('.top [data-v=settings]'); await t.wait(400); await t.tap('[data-a=crew]'); await t.tap('.sp [data-a=pop]'); await t.tap('.hero .hop'); await t.wait(3000);
    t.ok(!(await t.p.locator('.rider').count()) && (await t.p.locator('.head i').count()) === 1, 'turning the crew off does not bring the plain knob back'); await t.look('off');
  };
  /* the store edition: the word must be gone everywhere, and three tabs must still fill the bar */
  const store = async (t) => {
    const gone = async (n) => { await t.look(n); t.ok(!(await t.p.evaluate(() => [...document.querySelectorAll('#ph > :not(#toast)')].map((e) => e.innerText).join())).includes('コーチ'), `${n}: the store edition still names the coach`); };
    await t.tap('.top [data-v=settings]'); await t.wait(400); await t.tap('.mockbox [data-a=med][data-v=store]'); await t.wait(2600); await gone('settings');
    for (const k of ['backup', 'plan']) { await t.tap(`.sp-settings [data-v=${k}]`); await t.wait(420); await gone(k); await t.tap(`.sp-${k} [data-a=pop]`); }
    await t.tap('.mockbox [data-a=mplan][data-v=free]'); await gone('settings-free'); await t.tap('.sp [data-a=pop]');
    await t.tap('.hero .hop'); await t.wait(3200); t.ok((await t.p.locator('#con [role=tab]').count()) === 3, 'the store edition does not have three tabs'); await gone('game');
    for (const k of ['read', 'key', 'kifu']) { await t.tap(`[role=tab][data-v=${k}]`); await t.wait(450); await gone(k); }
    await t.tap('[data-a=back]'); await t.wait(450); await t.tap('.hl-m'); await t.tap('[data-a=gdel]'); await gone('delete');
  };
  const sizes = (process.argv[4] || '393x852,360x640,430x932').split(',').map((s) => s.split('x').map(Number));
  for (const z of sizes) await Promise.all([run('review', z, review), run('quiz', z, quiz), run('import', z, take), run('rest', z, rest), run('first', z, first), run('store', z, store), run('crew', z, crew)]);
  await browser.close();
  console.log(bad.length ? [...new Set(bad)].join('\n') : 'ok: no errors, no failed steps, nothing cut off');
  process.exit(bad.length ? 1 : 0);
})();
