/* ---------- 棋譜: the newest games as full-size graphs, the rest as a wall of small ones ---------- */
const HM = { f: 'all', q: '', st: '' };
const FIL = [['all', 'すべて'], ['w', '勝ち'], ['l', '負け'], ['fav', 'お気に入り'], ['none', '未解析']];
const resW = { w: '勝ち', l: '負け', d: '引き分け', u: '結果不明' };
const titleOf = (g) => stNames(g.tags[g.self || 's'])[0] || '未分類';
const whoOf = (g) => (g.self ? oppName(g) : `${g.sente} 対 ${g.gote}`);
const hit = (g, f) => f === 'all' || (f === 'fav' ? g.fav : f === 'none' ? g.an === 'none' : resOf(g) === f);
const found = (g, q) => !q || [g.sente, g.gote, ...g.tags.s.st, ...g.tags.g.st, ...g.tags.s.cs, ...g.tags.g.cs].some((x) => x.toLowerCase().includes(q.toLowerCase()));
/* how it ended, as a sticker on the graph */
const stk = (g) => { const r = resOf(g); return r === 'w' || r === 'l' ? `<span class="stk ${r}">${resW[r]}</span>` : ''; };
const star3 = (g) => { const r = resOf(g); return `<i class="hs ${r || 'x'}" aria-label="${r ? resW[r] : '自分以外の対局'}"></i>`; };

function heroCard(g) {
  const run = isRun(g), qs = questionsOf(g), t = titleOf(g), r = resOf(g);
  const sub = run ? '解析しています' : g.an === 'none' ? 'まだ解析していません' : `${g.plies}手で${r ? resW[r] : resText(g)}`;
  return `<article class="hero ${g.an === 'none' ? 'un' : ''}" data-cover>${art(g, '', 'hero')}${pins(g, 'hero', 30, PH.clientWidth)}
    <button type="button" class="hop" data-a="open" data-v="${g.id}" aria-label="${esc(whoOf(g))}との対局を開く"></button>
    <h2 class="ttl" style="--n:${Math.max(4, t.length)}">${t}</h2>
    <div class="hin"><small>${g.sample ? '見本の対局' : dLong(g.date)}</small><b>${esc(whoOf(g))}</b><span>${sub}</span></div>
    ${run ? '' : pic('face-float', 'pk')}${run ? '' : g.an === 'none' ? `<button type="button" class="bt ink" data-a="hanalyze" data-v="${g.id}">解析する</button>` : qs.length ? `<button type="button" class="bt ink" data-a="quiz" data-v="${g.id}">ふりかえる<small>${qs.length}問</small></button>` : `<button type="button" class="bt ink" data-a="open" data-v="${g.id}">ひらく</button>`}
  </article>`;
}
A.hanalyze = (id, el) => { openGame(id, { ply: 0, from: el.closest('[data-cover]') }); setTimeout(() => A.analyze(paid() ? 'pre' : 'std'), 620); };
const cover = (g) => `<button type="button" class="cov" data-a="open" data-v="${g.id}" data-cover><span class="cvb">${art(g, '', 'cover')}<span class="ttl" style="--n:${Math.max(4, titleOf(g).length)}">${titleOf(g)}</span>${stk(g)}</span>${g.fav ? ic('star', 'fv') : ''}<span class="cap"><b>${esc(whoOf(g))}</b><small>${g.sample ? '見本' : dShort(g.date)}・${g.plies}手${g.an === 'pre' ? '・精密' : g.an === 'none' ? '・未解析' : ''}</small></span></button>`;
const row = (g) => `<button type="button" class="rw" data-a="open" data-v="${g.id}" data-cover>${art(g, '', 'row')}<span><b>${star3(g)}${esc(whoOf(g))}</b><small>${titleOf(g)}${csFinal(g.tags[g.self || 's']) ? `・${csFinal(g.tags[g.self || 's'])}` : ''}</small></span><small class="r">${g.sample ? '見本' : dShort(g.date)}<br>${g.plies}手</small></button>`;
function shelf(list, cls) {
  const by = {};
  list.forEach((g) => { (by[g.date.slice(0, 7)] = by[g.date.slice(0, 7)] || []).push(g); });
  return Object.entries(by).map(([k, l]) => `<h3>${+k.slice(5)}月<small>${l.length}局</small></h3><div class="${cls}">${l.map(cls === 'wall' ? cover : row).join('')}</div>`).join('');
}
const byDate = () => DB.games.slice().sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
function drawHome() {
  const pg = $('#pg-home'), y = pg.scrollTop, all = byDate(), heroes = all.filter((g) => g.data).slice(0, 4), hx = $('.heroes', pg) ? $('.heroes', pg).scrollLeft : 0;
  const top = `<header class="top"><b class="wm">kifumate</b><button type="button" class="rb" data-a="push" data-v="search" aria-label="検索">${ic('search')}</button><button type="button" class="rb" data-a="push" data-v="settings" aria-label="設定">${ic('gear')}</button></header>`;
  if (!all.length) {
    pg.classList.remove('pale');
    pg.innerHTML = `${top}<div class="empty">${seaArt(raft('sys-empty', 'body emp'))}<h1>最初の一局を入れよう！</h1><p>KIF形式の棋譜を貼り付けると、勝負の流れがグラフになります。</p><button type="button" class="bt ink wide" data-a="push" data-v="import">棋譜を取り込む</button><button type="button" class="bt wide" data-a="sample">見本の対局を見る</button></div>`;
    return;
  }
  const list = all.filter((g) => hit(g, HM.f));
  pg.innerHTML = `${top}<div class="heroes">${heroes.map(heroCard).join('')}</div>
    ${heroes.length > 1 ? `<div class="hdots">${heroes.map((_, i) => `<i${i ? '' : ' class="on"'}></i>`).join('')}</div>` : ''}
    <section class="shelf"><div class="shh"><h2>棋譜<small>${DB.games.length}局</small></h2><button type="button" class="rb" data-a="shelf" aria-label="${UI.shelf === 'art' ? '一覧で見る' : 'カードで見る'}">${ic(UI.shelf === 'art' ? 'list' : 'grid')}</button></div>
    <div class="chips sc">${FIL.map(([k, t]) => `<button type="button" data-a="hfil" data-v="${k}" aria-pressed="${HM.f === k}">${t}</button>`).join('')}</div>
    ${list.length ? shelf(list, UI.shelf === 'art' ? 'wall' : 'rows') : blank('この条件の棋譜はありません。')}</section>`;
  pg.scrollTop = y;
  const hs = $('.heroes', pg);
  hs.scrollLeft = hx;
  const mark = () => { const n = Math.round(hs.scrollLeft / hs.clientWidth); $$('.hdots i', pg).forEach((d, i) => d.classList.toggle('on', i === n)); pg.classList.toggle('pale', !!heroes[n] && heroes[n].an === 'none'); };
  hs.onscroll = mark; mark();
}
A.hfil = (v) => { HM.f = v; drawHome(); };
A.shelf = () => { UI.shelf = UI.shelf === 'art' ? 'list' : 'art'; drawHome(); };
A.sample = () => {
  let g = DB.games.find((x) => x.sample);
  if (!g) { g = gameFromData({ ...window.KIFU, meta: { ...window.KIFU.meta, sente: 'あなた', gote: '相手' } }, 'std'); g.sample = true; DB.games.push(g); }
  drawTabs(); openGame(g.id);
};

PAGES.search = () => {
  const ts = [...new Set(DB.games.filter((g) => g.self).flatMap((g) => stNames(g.tags[g.self])))];
  return `${pageHead('さがす')}<div class="spc"><input id="sq" class="in" type="search" placeholder="対局者名・戦法・囲い" value="${esc(HM.q)}" autocomplete="off" aria-label="検索する言葉"><div class="chips">${ts.map((t) => `<button type="button" data-a="sqt" data-v="${t}">${t}</button>`).join('')}</div><div id="sr"></div></div>`;
};
PAGES.search.after = (p) => { const i = $('#sq', p), f = () => { HM.q = i.value.trim(); const l = byDate().filter((g) => found(g, HM.q)); $('#sr', p).innerHTML = l.length ? `<p class="nt">${l.length}局</p><div class="rows">${l.map(row).join('')}</div>` : `<div class="blank">${pic('sys-noresults', 'bp')}<p>「${esc(HM.q)}」に合う棋譜はありません。</p></div>`; }; i.oninput = f; f(); };
A.sqt = (v) => { const i = $('#sq'); i.value = v; i.oninput(); };
