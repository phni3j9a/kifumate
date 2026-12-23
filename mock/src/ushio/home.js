/* ---------- 棋譜: the newest games as full-size graphs, the rest as a wall of small ones ---------- */
const HM = { k: 'all', q: '', f: newF(), at: 0 };
/* the quick choices beside the full set of conditions, with what to say when nothing fits */
const FIL = [['all', 'すべて', () => true], ['w', '勝ち', (g) => resOf(g) === 'w', '勝った対局はまだありません'], ['l', '負け', (g) => resOf(g) === 'l', '負けた対局はありません'], ['fav', 'お気に入り', (g) => g.fav, 'お気に入りの棋譜はまだありません'], ['none', '未解析', (g) => !known(g), '未解析の棋譜はありません']];
FCTX.home = { f: () => HM.f, set: (f) => { HM.f = f; drawHome(); }, base: byDate, own: false };
const titleOf = (g) => stNames(g.tags[g.self || 's'])[0] || '未分類';
const whoOf = (g) => (g.self ? oppName(g) : `${g.sente} 対 ${g.gote}`);
const dayOf = (g) => (g.sample ? '見本' : dShort(g.date));
const words = (g) => [g.sente, g.gote, ...g.tags.s.st, ...g.tags.g.st, ...g.tags.s.cs, ...g.tags.g.cs, dShort(g.date)];
const found = (g, q) => q.toLowerCase().split(/[\s　]+/).filter(Boolean).every((x) => words(g).some((w) => w.toLowerCase().includes(x)));
/* how it ended, as a sticker on the graph */
const stk = (g) => { const r = resOf(g); return r === 'w' || r === 'l' ? `<span class="stk ${r}">${resW[r]}</span>` : r === 'd' ? '<span class="stk d">引き分け</span>' : ''; };
const star3 = (g) => { const r = resOf(g); return `<i class="hs ${r || 'x'}" role="img" aria-label="${r ? resW[r] : '自分以外の対局'}"></i>`; };
const starB = (g, c = '') => `<button type="button" class="fvb ${c}" data-a="fav" data-v="${g.id}" aria-pressed="${!!g.fav}" aria-label="お気に入り">${ic(g.fav ? 'starf' : 'star')}</button>`;
const pill = (g) => { const [k, t] = stateOf(g); return t && k !== 'pre' ? `<span class="pill ${k}" data-st="${g.id}">${t}</span>` : ''; };
const wlText = (t) => `${t.w}勝${t.l}敗${t.d ? `${t.d}分` : ''}`;

function heroCard(g) {
  const j = jobOf(g), run = j && j.st !== 'wait' && !known(g), qs = j ? [] : questionsOf(g), t = titleOf(g), r = resOf(g), ws = run ? series(g) : null;
  const sub = `${g.plies}手で${r === 'w' || r === 'l' ? resW[r] : g.win === 'd' || g.win === 'u' ? g.end : resText(g)}`;
  const btn = j ? `<button type="button" class="bt ink" data-a="open" data-v="${g.id}">ひらく</button>` : g.note ? `<button type="button" class="bt ink" data-a="open" data-v="${g.id}">たしかめる</button>` : !known(g) ? `<button type="button" class="bt ink" data-a="hanalyze" data-v="${g.id}">解析する</button>` : qs.length ? `<button type="button" class="bt ink" data-a="quiz" data-v="${g.id}">ふりかえる<small>${qs.length}問</small></button>` : `<button type="button" class="bt ink" data-a="open" data-v="${g.id}">ひらく</button>`;
  return `<article class="hero ${evTo(g) < 0 ? 'un' : ''}" data-cover data-g="${g.id}"><div class="hgr">${art(g, '', 'hero')}${pins(g, 'hero', 30, PH.clientWidth)}${run ? `<div class="hrs" style="${ws ? hrPos(g, ws) : ''}">${raft(j.st === 'deep' ? 'face-best' : 'face-work', 'hrf')}</div>` : ''}</div>
    <button type="button" class="hop" data-a="open" data-v="${g.id}" aria-label="${esc(whoOf(g))}との対局を開く"></button>
    <h2 class="ttl" style="--n:${Math.max(4, t.length)}">${t}</h2>
    <div class="hin"><small>${g.sample ? '見本の対局' : dLong(g.date)}</small><b class="${whoOf(g).length > 9 ? 'lng' : ''}">${esc(whoOf(g))}</b><span>${sub}</span>${pill(g)}</div>
    ${run ? '' : pic(!known(g) ? 'face-float' : 'peek-side', !known(g) ? 'pk' : 'pk sd')}${btn}
  </article>`;
}
const hrPos = (g, ws) => `left:${clamp((ws.length - 1) / g.plies * 100, 12, 88).toFixed(2)}%;top:${gy(ws[ws.length - 1], 'hero').toFixed(1)}%`;
A.hanalyze = (id, el) => { openGame(id, { ply: 0, from: el.closest('[data-cover]') }); setTimeout(() => { if (GM.g && GM.g.id === id) A.analyze(paid() && preLeft() ? 'pre' : 'std'); }, RM.matches ? 0 : 620); };
A.fav = (id, el) => { const g = gameById(id); g.fav = !g.fav; koma(.4); $$(`.fvb[data-v="${id}"]`).forEach((b) => { b.setAttribute('aria-pressed', g.fav); b.innerHTML = ic(g.fav ? 'starf' : 'star'); if (g.fav && !RM.matches) b.firstChild.animate([{ scale: '.4', rotate: '-60deg' }, { scale: '1.4', rotate: '12deg', offset: .55 }, { scale: '1' }], { duration: 420, easing: 'ease-out' }); }); toast(g.fav ? 'お気に入りに入れました' : 'お気に入りからはずしました'); if (HM.k === 'fav' && !STACK.length) setTimeout(drawHome, 500); };
const cover = (g) => { const t = titleOf(g); return `<div class="cov" data-cover><button type="button" class="cvt" data-a="open" data-v="${g.id}"><span class="cvb">${art(g, '', 'cover')}<span class="ttl" style="--n:${Math.max(4, t.length)}">${t}</span>${pill(g)}${stk(g)}</span><span class="cap"><b class="${whoOf(g).length > 9 ? 'lng' : ''}">${esc(whoOf(g))}</b><small>${dayOf(g)}・${g.plies}手${g.an === 'pre' ? '・精密' : ''}</small></span></button>${starB(g)}</div>`; };
/* both sides' strategies, the user's first */
const vsText = (g) => { const a = titleOf(g), b = stNames(g.tags[flip(g.self || 's')])[0] || '未分類'; return a === b ? a : `${a} 対 ${b}`; };
const row = (g) => `<div class="rw" data-cover><button type="button" class="rwb" data-a="open" data-v="${g.id}">${art(g, '', 'row')}<span><b>${star3(g)}<i>${esc(whoOf(g))}</i></b><small>${vsText(g)}</small><small>${dayOf(g)}・${g.plies}手${g.an === 'pre' && !jobOf(g) ? '・精密' : ''}${pill(g)}</small></span></button>${starB(g)}</div>`;
function shelf(list, cls) {
  const by = {}, sm = list.filter((g) => g.sample);
  list.filter((g) => !g.sample).forEach((g) => { (by[g.date.slice(0, 7)] = by[g.date.slice(0, 7)] || []).push(g); });
  const box = (l) => `<div class="${cls}">${l.map(cls === 'wall' ? cover : row).join('')}</div>`;
  return Object.entries(by).map(([k, l]) => { const t = tally(l); return `<h3>${+k.slice(5)}月<small>${l.length}局${t.n || t.d ? `・${wlText(t)}` : ''}</small></h3>${box(l)}`; }).join('') + (sm.length ? `<h3>見本<small>戦績には数えません</small></h3>${box(sm)}` : '');
}
const listNow = () => { const t = FIL.find((x) => x[0] === HM.k)[2]; return byDate().filter((g) => t(g) && hitF(g, HM.f)); };
function heroes() {
  const all = byDate(), run = JOBS.map((j) => gameById(j.id)).filter(Boolean), ask2 = all.filter((g) => g.note);
  return [...new Set([...run.slice(0, 1), ...ask2, ...all])].slice(0, 5);
}
function drawHome() {
  const pg = $('#pg-home'), y = pg.scrollTop, all = byDate(), hs = heroes(), hx = $('.heroes', pg) ? $('.heroes', pg).scrollLeft : 0, sx = $('.chips.sc', pg) ? $('.chips.sc', pg).scrollLeft : 0;
  const top = `<header class="top"><b class="wm">kifumate</b><button type="button" class="rb" data-a="push" data-v="search" aria-label="検索">${ic('search')}</button><button type="button" class="rb" data-a="push" data-v="settings" aria-label="設定">${ic('gear')}</button></header>`;
  if (!all.length) {
    pg.classList.remove('pale');
    pg.innerHTML = `${top}<div class="empty">${seaArt(raft('sys-empty', 'body emp'))}<h1>最初の一局を入れよう！</h1><p>KIF形式の棋譜を貼り付けると、勝負の流れがグラフになります。</p><button type="button" class="bt ink wide" data-a="push" data-v="import">棋譜を取り込む</button><button type="button" class="bt wide" data-a="sample">見本の対局を見る</button></div>`;
    return;
  }
  const list = listNow(), n = fList(HM.f).length, t = tally(list), why = n ? '条件に合う棋譜がありません' : (FIL.find((x) => x[0] === HM.k)[3] || '条件に合う棋譜がありません');
  const quota = paid() ? '' : `<button type="button" class="quota" data-a="push" data-v="plan" style="--w:${totLeft() / DB.usage.freeMax * 100}%"><span>今週の解析</span><b>あと${totLeft()}局</b>${ic('next')}</button>`;
  pg.innerHTML = `${top}<div class="heroes" tabindex="0" aria-label="新しい対局">${hs.map(heroCard).join('')}</div>
    ${hs.length > 1 ? `<div class="hdots" aria-hidden="true">${hs.map((_, i) => `<i${i ? '' : ' class="on"'}></i>`).join('')}</div>` : ''}
    <section class="shelf">${quota}<div class="shh"><h2>棋譜<small>${all.length}局</small></h2><button type="button" class="rb" data-a="shelf" aria-label="${UI.shelf === 'art' ? '一覧で見る' : 'カードで見る'}">${ic(UI.shelf === 'art' ? 'list' : 'grid')}</button></div>
    <div class="chips sc"><button type="button" class="flt" data-a="filter" data-v="home" aria-pressed="${!!n}">${ic('filter')}絞り込み${n ? `<small>${n}</small>` : ''}</button>${FIL.map(([k, x]) => `<button type="button" data-a="hfil" data-v="${k}" aria-pressed="${HM.k === k}">${x}</button>`).join('')}</div>
    ${fChips(HM.f, 'home')}${(n || HM.k !== 'all') && list.length ? `<p class="fsum"><b>${list.length}局</b>${t.n || t.d ? `・${wlText(t)}${t.r == null ? '' : `・勝率${Math.round(t.r)}%`}` : ''}<button type="button" class="tx" data-a="hclear">すべて表示</button></p>` : ''}
    ${list.length ? shelf(list, UI.shelf === 'art' ? 'wall' : 'rows') : blank(why, '<button type="button" class="bt" data-a="hclear">すべての棋譜を表示</button>', 'sys-noresults')}</section>`;
  pg.scrollTop = y;
  const bx = $('.heroes', pg);
  bx.scrollLeft = hx; $('.chips.sc', pg).scrollLeft = sx;
  const mark = () => { const k = Math.round(bx.scrollLeft / Math.max(1, bx.clientWidth)); HM.at = k; $$('.hdots i', pg).forEach((d, i) => d.classList.toggle('on', i === k)); };
  bx.onscroll = mark; mark();
}
A.hfil = (v) => { HM.k = v; koma(.12); drawHome(); };
A.hclear = () => { HM.k = 'all'; HM.f = newF(); drawHome(); };
A.shelf = () => { UI.shelf = UI.shelf === 'art' ? 'list' : 'art'; drawHome(); };
/* the running analysis, wherever its game shows up on the list: the graph grows and the raft moves along */
function homeJob(j, what, g) {
  if (!$('#game').hidden) return;
  if (what === 'step' || what === 'hop') {
    const [, t] = stateOf(g);
    $$(`[data-st="${g.id}"]`).forEach((n) => { n.textContent = t; });
    if (known(g) || UI.tab !== 'home') return;
    if (what === 'step') $$(`[data-art="${g.id}"]`).forEach((n) => artGrow(n, g));
    const h = $(`.hero[data-g="${g.id}"] .hrs`), ws = h && series(g);
    if (ws && what === 'step') h.style.cssText = hrPos(g, ws);
    if (ws && what === 'hop') { const p = j.deep[j.dk - 1]; h.style.cssText = `left:${clamp(p / g.plies * 100, 12, 88)}%;top:${gy(ws[p], 'hero')}%`; }
    return;
  }
  drawTabs();
  const p = pageTop(); if (p && ['list', 'search'].includes(p.dataset.pg)) redraw();
}
A.sample = () => {
  let g = DB.games.find((x) => x.sample);
  if (!g) { g = gameOf({ ...rawOf('kawasemi-1115'), fav: 0 }, { sente: 'あなた', gote: '相手', sample: true, an: 'pre', date: TODAY }); DB.games.push(g); }
  drawTabs(); openGame(g.id);
};

/* ---------- search ---------- */
const uniq = (l) => Object.entries(l.reduce((m, x) => { m[x] = (m[x] || 0) + 1; return m; }, {})).sort((a, b) => b[1] - a[1]);
PAGES.search = () => `${pageHead('さがす')}<div class="srb"><span class="ini">${ic('search')}<input id="sq" class="in" type="search" placeholder="相手・戦法・囲い・日付" value="${esc(HM.q)}" autocomplete="off" aria-label="検索する言葉"><button type="button" class="rb" data-a="sqx" aria-label="消す">${ic('close')}</button></span></div><div class="spc"><div id="sr"></div></div>`;
PAGES.search.after = (p) => {
  const i = $('#sq', p), box = $('#sr', p), own = byDate().filter((g) => g.self && !g.sample);
  const f = () => {
    HM.q = i.value.trim(); p.classList.toggle('has', !!HM.q);
    if (!HM.q) {
      const c = (t, l) => (l.length ? `<h3>${t}</h3><div class="chips">${l.map(([x, n]) => `<button type="button" data-a="sqt" data-v="${esc(x)}">${esc(x)}<small>${n}</small></button>`).join('')}</div>` : '');
      box.innerHTML = own.length ? c('相手', uniq(own.map(oppName)).slice(0, 8)) + c('戦法', uniq(own.flatMap((g) => [...new Set([...stNames(g.tags.s), ...stNames(g.tags.g)])])).slice(0, 12)) + c('囲い', uniq(own.flatMap((g) => [...new Set([...g.tags.s.cs, ...g.tags.g.cs])])).slice(0, 10)) : blank('棋譜を取り込むと、相手や戦法でさがせます。', '', 'sys-empty');
      return;
    }
    const l = byDate().filter((g) => found(g, HM.q)), t = tally(l);
    box.innerHTML = l.length ? `<p class="fsum"><b>${l.length}局</b>${t.n || t.d ? `・${wlText(t)}${t.r == null ? '' : `・勝率${Math.round(t.r)}%`}` : ''}</p><div class="rows">${l.map(row).join('')}</div>` : blank(`「${esc(HM.q)}」に合う棋譜がありません`, '<button type="button" class="bt" data-a="sqx">言葉を消す</button>', 'sys-noresults');
  };
  i.oninput = f; f();
};
A.sqt = (v) => { const i = $('#sq'); i.value = v; i.oninput(); };
A.sqx = () => { const i = $('#sq'); i.value = ''; i.oninput(); i.focus({ preventScroll: true }); };

/* ---------- a plain list of games: where every number in 戦績 leads ---------- */
PAGES.list = (o) => {
  const l = o.ids.map(gameById).filter(Boolean), t = tally(l);
  return `${pageHead(o.t)}<div class="spc">${l.length ? `<div class="lsum">${o.sub ? `<small>${o.sub}</small>` : ''}<p><b>${l.length}</b>局${t.n || t.d ? `<b>${t.w}</b>勝<b>${t.l}</b>敗${t.d ? `<b>${t.d}</b>分` : ''}` : ''}</p>${t.r == null ? '' : `<span class="hb2"><i class="w" style="flex:${t.w || .001}"></i><i class="l" style="flex:${t.l || .001}"></i></span><em>勝率 ${Math.round(t.r)}%</em>`}</div><div class="rows">${l.map(row).join('')}</div>` : blank('この条件の対局はありません', '', 'sys-noresults')}</div>`;
};
