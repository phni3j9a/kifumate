/* ---------- 画面の枠: タブ、シート、知らせ、画面の行き来 ---------- */
const UI = { tab: 'list', quick: 'all', q: '', search: false, only: null, dim: 'st', per: '', strip: -1, view: 'root', sheet: null };
const A = {};
let toastT = 0, toastFn = null;
function toast(msg, o) {
  const t = $('toast');
  t.textContent = msg; toastFn = o ? o.fn : null;
  if (o) { const b = document.createElement('button'); b.type = 'button'; b.dataset.a = 'toastact'; b.textContent = o.label; t.appendChild(b); }
  t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, o ? 7000 : 2600);
}
A.toastact = () => { const f = toastFn; $('toast').hidden = true; if (f) f(); };
function openSheet(id, title, html, tall) {
  UI.sheet = id; $('toast').hidden = true;
  $('sht').textContent = title; $('shc').innerHTML = html; $('shb').classList.toggle('tall', !!tall);
  $('sheet').hidden = false; $('shc').scrollTop = 0;
}
function closeSheet() { $('sheet').hidden = true; UI.sheet = null; }
A.closesheet = closeSheet;

const md = (d) => { const [, m, x] = d.split('-'); return `${+m}/${+x}`; };
const dow = (d) => '日月火水木金土'[new Date(d + 'T12:00:00').getDay()];
const res = { w: '勝ち', l: '負け', d: '引き分け', u: '結果不明' };
const FACE = (n, c) => `<img class="${c || 'fc'}" src="${IMG['chat-' + n] || ''}" alt="">`;
const mas = (n, c) => `<img class="${c}" src="${IMG[n] || ''}" alt="" draggable="false">`;

function show(view) {
  UI.view = view; closeSheet(); closeCoach();
  for (const v of ['root', 'game', 'imp', 'onb']) $('v' + v).hidden = v !== view;
  SCR.dataset.view = view;
  if (view !== 'game') stopAll();
  repaintAir();
  if (view === 'root') { renderTabs(); setAir(UI.tab === 'stats' ? .72 : .6, 420); }
}

/* ---------- 棋譜の一覧: 一局が、一枚の空 ---------- */
const QUICK = [['all', 'すべて'], ['fav', 'お気に入り'], ['w', '勝ち'], ['l', '負け'], ['none', '未解析']];
const inQuick = (g) => { const q = UI.quick; return q === 'all' || (q === 'fav' ? g.fav : q === 'none' ? g.an === 'none' : resOf(g) === q); };
const listed = () => DB.games.filter((g) => inQuick(g) && (!UI.only || UI.only.fn(g)) && (!UI.q || (g.sente + g.gote + stNames(g.tags.s).join() + stNames(g.tags.g).join()).toLowerCase().includes(UI.q.toLowerCase())));
function cardHTML(g) {
  const r = resOf(g), t = myTags(g) || g.tags.s, vals = valsOf(g), end = vals ? wOf(vals[vals.length - 1]) : .5;
  const nm = g.self ? esc(oppName(g)) : `${esc(g.sente)} 対 ${esc(g.gote)}`, st = [...stNames(t), csFinal(t)].filter(Boolean).slice(0, 2).join('・') || '未分類';
  const tail = g.an === 'none' ? '未解析' : r ? res[r] : '観戦';
  return `<button type="button" class="gc${isNight(end) ? ' ng' : ''}${g.an === 'none' ? ' un' : ''}" data-a="open" data-v="${g.id}" aria-label="${md(g.date)} ${nm}、${r ? res[r] : resText(g)}、${st}${g.an === 'none' ? '、未解析' : ''}">
    ${panorama(vals, { hz: 68, pre: .36, amp: .37 })}<span class="tx"><b>${nm}</b><span>${st}</span><small>${md(g.date)}（${dow(g.date)}） ${g.plies}手</small></span><span class="rs">${g.fav ? ic('starf') : ''}${tail}</span></button>`;
}
function renderList() {
  if (!DB.games.length) {
    $('tab').innerHTML = `<div class="hd"><h1>棋譜</h1></div><div class="empty">${mas('sys-empty', 'mi')}<h2>まだ棋譜がありません</h2><p>対局アプリなどから書き出したKIF形式の棋譜を貼り付けると、ここに一局ずつ並びます。</p><button type="button" class="bt sun wide" data-a="import">棋譜を取り込む</button><button type="button" class="bt wide" data-a="sample">見本の対局を見る</button></div>`;
    return;
  }
  const rows = listed(), hero = !UI.only && UI.quick === 'all' && !UI.q && DB.games.find((g) => g.data && g.self && retryPlies(g).length), groups = [];
  rows.forEach((g) => { const m = g.date.slice(0, 7); if (!groups.length || groups[groups.length - 1][0] !== m) groups.push([m, []]); groups[groups.length - 1][1].push(g); });
  let h = `<div class="hd"><h1>棋譜</h1><span class="n">${DB.games.length}局</span><button type="button" class="rb" data-a="search" aria-label="検索" aria-pressed="${UI.search}">${ic('search')}</button></div>`;
  if (UI.search) h += `<label class="sr">${ic('search')}<input id="q" type="search" placeholder="相手の名前・戦法でさがす" value="${esc(UI.q)}" autocomplete="off"></label>`;
  if (hero) {
    const ps = retryPlies(hero), ok = ps.filter((p) => (hero.solved || {})[p]).length;
    h += `<button type="button" class="hero" data-a="heroretry" data-v="${hero.id}">${panorama(valsOf(hero), { hz: 66, pre: .3, sw: 2.5 })}<span class="tx"><small>${md(hero.date)} ${esc(oppName(hero))} 戦</small><b>${ok === ps.length ? 'ぜんぶ指し直せました' : `あと${ps.length - ok}局面、<br>指し直せます`}</b></span><span class="bt ink">${ok ? 'つづける' : 'はじめる'}</span><span class="pp">${ps.map((p) => `<i class="${(hero.solved || {})[p] ? 'ok' : ''}">${p}手目</i>`).join('')}</span></button>`;
  }
  h += `<div class="chs" role="group" aria-label="絞り込み">${UI.only ? `<button type="button" class="ch" aria-pressed="true" data-a="clearonly">${esc(UI.only.label)}${ic('close')}</button>` : ''}${QUICK.map(([k, t]) => `<button type="button" class="ch" data-a="quick" data-v="${k}" aria-pressed="${UI.quick === k}">${t}</button>`).join('')}</div>`;
  h += rows.length ? groups.map(([m, gs]) => `<h2 class="mo">${+m.slice(0, 4)}年${+m.slice(5)}月</h2>${gs.map(cardHTML).join('')}`).join('') : `<div class="empty">${mas('sys-noresults', 'mi')}<h2>見つかりませんでした</h2><p>条件をゆるめると、見つかるかもしれません。</p><button type="button" class="bt" data-a="resetlist">すべて表示</button></div>`;
  $('tab').innerHTML = h;
}
A.quick = (v) => { UI.quick = v; const y = $('tab').scrollTop; renderList(); $('tab').scrollTop = Math.min(y, 330); };
A.search = () => { UI.search = !UI.search; UI.q = ''; renderList(); $('tab').scrollTop = 0; const q = $('q'); if (q) q.focus(); };
A.clearonly = () => { UI.only = null; renderList(); };
A.resetlist = () => { UI.only = null; UI.quick = 'all'; UI.q = ''; UI.search = false; renderList(); };
/* カードの場所から、空が画面いっぱいに開く */
function growFrom(el, view) {
  show(view);
  const v = $('v' + view);
  if (RM || !el || !v.animate) return;
  const s = SCR.getBoundingClientRect(), r = el.getBoundingClientRect ? el.getBoundingClientRect() : el;
  v.animate([{ clipPath: `inset(${Math.max(0, r.top - s.top)}px ${s.right - r.right}px ${Math.max(0, s.bottom - r.bottom)}px ${r.left - s.left}px round 22px)` }, { clipPath: 'inset(0 0 0 0 round 0)' }], { duration: 460, easing: 'cubic-bezier(.3,.9,.2,1)' });
  v.classList.add('grow'); $('vroot').hidden = false; setTimeout(() => { v.classList.remove('grow'); if (UI.view === view) $('vroot').hidden = true; }, 470);
}
A.open = (id, el) => {
  const g = gameById(id);
  if (!g.data) { toast('このモックで中まで開けるのは、kawasemi 戦と tsugumi 戦です'); return; }
  const r = el && el.getBoundingClientRect(); growFrom(r, 'game'); openGame(g);
};
A.heroretry = (id, el) => {
  const g = gameById(id), r = el.getBoundingClientRect(), ps = retryPlies(g), at = Math.max(0, ps.findIndex((p) => !(g.solved || {})[p]));
  growFrom(r, 'game'); openGame(g, { ply: ps[at] - 1, stay: true, flat: false }); startRetry(ps, at);
};
A.back = () => { if (GM.br) { leaveBranch(); return; } UI.tab = 'list'; show('root'); };

/* ---------- 戦績: 指してきた対局の空を、一列に並べる ---------- */
const own = () => DB.games.filter((g) => g.self && (!UI.per || g.date >= UI.per) && 'wld'.includes(resOf(g)));
const wl = (gs) => { const w = gs.filter((g) => resOf(g) === 'w').length, l = gs.filter((g) => resOf(g) === 'l').length; return { w, l, n: gs.length, p: w + l ? w / (w + l) : 0 }; };
const bar = (r) => `<i class="wb" aria-hidden="true"><i style="flex:${r.w}"></i><i class="l" style="flex:${r.l}"></i></i>`;
function dimRows() {
  const map = new Map(), add = (k, g) => { if (!map.has(k)) map.set(k, []); if (!map.get(k).includes(g)) map.get(k).push(g); };
  own().forEach((g) => { const t = UI.dim === 'op' ? opTags(g) : myTags(g), ks = UI.dim === 'cs' ? [csFinal(t)].filter(Boolean) : stNames(t); (ks.length ? ks : ['未分類']).forEach((k) => add(k, g)); });
  return [...map].map(([k, gs]) => [k, wl(gs), gs]).sort((a, b) => b[1].n - a[1].n || b[1].p - a[1].p);
}
function renderStats() {
  const gs = own();
  if (!gs.length) { $('tab').innerHTML = `<div class="hd"><h1>戦績</h1></div><div class="empty">${mas('sys-empty', 'mi')}<h2>まだ対局がありません</h2><p>棋譜を取り込むと、勝率や戦法ごとの成績をここで見られます。</p><button type="button" class="bt sun wide" data-a="import">棋譜を取り込む</button></div>`; return; }
  const a = wl(gs), s = wl(gs.filter((g) => g.self === 's')), t = wl(gs.filter((g) => g.self === 'g')), last = [...gs].reverse(), r10 = wl(gs.slice(0, 10));
  if (UI.strip < 0 || UI.strip >= last.length) UI.strip = last.length - 1;
  $('tab').innerHTML = `<div class="hd"><h1>戦績</h1><div class="seg" role="group" aria-label="期間">${[['', '全期間'], ['2026-08-18', '90日'], ['2026-10-17', '30日']].map(([k, n]) => `<button type="button" data-a="per" data-v="${k}" aria-pressed="${UI.per === k}">${n}</button>`).join('')}</div></div>
    <section class="tot"><div class="big">${a.w}<small>勝</small>${a.l}<small>敗</small></div><div class="pc1"><b>${Math.round(a.p * 100)}%</b><span>直近10局は${r10.w}勝${r10.l}敗</span></div></section>
    <section class="strips"><h2>${a.n}局の空</h2><div class="sts" id="sts" role="group" aria-label="対局ごとの形勢。左が古い対局">${last.map((g, i) => {
    const v = valsOf(g), K = 14, bg = v ? `linear-gradient(0deg,${Array.from({ length: K + 1 }, (_, k) => skyAt(wOf(v[Math.round((k / K) * (v.length - 1))]))[k > K * .8 ? 0 : 1]).join(',')})` : '';
    return `<button type="button" data-a="strip" data-v="${i}" aria-pressed="${i === UI.strip}" class="${v ? '' : 'un'}" style="${v ? `background:${bg}` : ''}" aria-label="${md(g.date)} ${esc(oppName(g))} 戦、${res[resOf(g)]}"></button>`;
  }).join('')}</div><div class="axx"><span>${md(last[0].date)}</span><span>一本が一局。下が初手、上が終局</span><span>${md(last[last.length - 1].date)}</span></div><div class="scap" id="scap"></div></section>
    <section class="two"><div><h3>☗ 先手</h3><b>${s.w}勝 ${s.l}敗</b>${bar(s)}</div><div><h3>☖ 後手</h3><b>${t.w}勝 ${t.l}敗</b>${bar(t)}</div></section>
    <section class="dims"><div class="seg wide" role="group" aria-label="集計の切り口">${[['st', '自分の戦法'], ['op', '相手の戦法'], ['cs', '自分の囲い']].map(([k, n]) => `<button type="button" data-a="dim" data-v="${k}" aria-pressed="${UI.dim === k}">${n}</button>`).join('')}</div>
    ${dimRows().map(([k, r]) => `<button type="button" class="dr" data-a="only" data-v="${esc(k)}"><b>${esc(k)}</b><span>${r.w}勝 ${r.l}敗</span><em>${Math.round(r.p * 100)}%</em>${bar(r)}</button>`).join('')}
    <p class="fn">行を押すと、その対局の一覧が開きます。複数の戦法に当てはまる対局は、それぞれの行に数えます。自分以外の対局は含みません。</p></section>`;
  drawStrip();
}
function drawStrip() {
  const last = [...own()].reverse(), g = last[UI.strip];
  [...$('sts').children].forEach((b, i) => b.setAttribute('aria-pressed', i === UI.strip));
  $('scap').innerHTML = `<div><b>${esc(oppName(g))} 戦</b><span>${md(g.date)} ${res[resOf(g)]} ${g.plies}手 ${stNames(myTags(g)).join('・') || '未分類'}</span></div><button type="button" class="bt sm" data-a="open" data-v="${g.id}">開く</button>`;
}
A.strip = (v) => { UI.strip = +v; drawStrip(); };
A.per = (v) => { UI.per = v; UI.strip = -1; renderStats(); };
A.dim = (v) => { UI.dim = v; const y = $('tab').scrollTop; renderStats(); $('tab').scrollTop = y; };
A.only = (k) => {
  const ids = new Set(dimRows().find((r) => r[0] === k)[2].map((g) => g.id));
  UI.only = { label: (UI.dim === 'op' ? '相手が' : '') + k, fn: (g) => ids.has(g.id) }; UI.quick = 'all'; A.tab('list');
};

/* ---------- 設定 ---------- */
const row = (i, t, d, a, v) => `<button type="button" class="rw" data-a="${a}" data-v="${v}">${ic(i)}<span><b>${t}</b>${d ? `<small>${d}</small>` : ''}</span>${ic('chev')}</button>`;
const gauge = (t, n, m, u) => `<div class="gg"><span>${t}</span><b>${n == null ? '' : `${n} / ${m}${u}`}</b><i class="pg"><i style="width:${((n == null ? u : n) / m) * 100}%"></i></i></div>`;
function renderSettings() {
  const u = DB.usage, pr = DB.profile;
  $('tab').innerHTML = `<div class="hd"><h1>設定</h1></div>
    <section class="plan ${paid() ? 'on' : ''}"><h2>${paid() ? '有料プランを利用中' : '無料プラン'}</h2>${paid() ? gauge('今週の精密解析', u.precise, u.preciseMax, '局') + gauge('今週の解析（合計）', u.total, u.totalMax, '局') + gauge('AIコーチの今週の残り', null, u.aiMax, u.aiMax - u.ai) : gauge('今週の解析', u.free, u.freeMax, '局')}
      <p>毎週月曜の午前0時に、もとに戻ります。</p><button type="button" class="bt ${paid() ? '' : 'sun'}" data-a="sheet" data-v="plan">${paid() ? 'プランの内容' : '有料プランを見る'}</button></section>
    <h2 class="mo">対局と解説</h2><div class="ls">${row('user', '自分の対局者名', DB.names.map(esc).join('、') || 'まだ登録していません', 'sheet', 'names')}${row('flag', '学習プロフィール', pr.practice.length ? '練習中：' + pr.practice.join('・') : 'まだ決めていません', 'sheet', 'profile')}
      <label class="rw">${ic('sound')}<span><b>駒音</b><small>指したときに鳴らします</small></span><input id="snd" type="checkbox" role="switch" data-c="snd"${SND.on ? ' checked' : ''}></label></div>
    <h2 class="mo">データ</h2><div class="ls">${row('box', 'バックアップと復元', '機種変更のときはここから', 'sheet', 'backup')}</div>
    <h2 class="mo">このアプリ</h2><div class="ls">${row('play', 'はじめの紹介をもう一度見る', '', 'onb', '')}${row('info', 'このアプリについて', '利用規約・ライセンス', 'sheet', 'about')}</div>`;
}

const TABS = { list: renderList, stats: renderStats, set: renderSettings };
function renderTabs() { TABS[UI.tab](); document.querySelectorAll('.tb [data-a=tab]').forEach((b) => b.setAttribute('aria-current', b.dataset.v === UI.tab ? 'page' : 'false')); }
A.tab = (v) => { if (UI.tab === 'list' && v === 'list' && UI.view === 'root' && !UI.only) $('tab').scrollTop = 0; UI.tab = v; show('root'); $('tab').scrollTop = 0; if (!RM) $('tab').animate([{ opacity: 0, translate: '0 8px' }, { opacity: 1, translate: '0 0' }], { duration: 220, easing: 'ease-out' }); };

/* ---------- シートの中身 ---------- */
const SHEETS = {
  plan: () => ['プラン', `<div class="cmp"><div></div><b>無料</b><b class="p">有料</b>${[['棋譜の保存・再生・戦績', '無制限', '無制限'], ['解析', '週10局', '週100局'], ['うち精密解析', 'なし', '週20局'], ['候補の数', '1手', '3手'], ['指し直し', 'できる', 'できる'], ['リアルタイム解析', 'なし', '月300分'], ['AIコーチ', 'なし', 'あり']].map(([a, b, c]) => `<span>${a}</span><span>${b}</span><span class="p">${c}</span>`).join('')}</div>
    <p class="fn">月額780円（仮の価格です）。有料プランをやめても、保存した解析結果とAIコーチの文章は読めます。iPhoneとAndroidの間では引き継げません。</p><button type="button" class="bt sun wide" data-a="plan" data-v="${paid() ? 'free' : 'paid'}">${paid() ? '無料プランの表示に切り替える（モック）' : '有料プランにする（モック）'}</button>`],
  names: () => ['自分の対局者名', `<p class="ld">棋譜の対局者名と照らし合わせて、どちらがあなたかを判定します。いくつでも登録できます。</p><div class="chw">${DB.names.map((n) => `<button type="button" class="ch" aria-pressed="true" data-a="delname" data-v="${esc(n)}" aria-label="${esc(n)}を外す">${esc(n)}${ic('close')}</button>`).join('')}</div><form class="inl" data-f="name"><input id="nm" placeholder="名前を追加" autocomplete="off" aria-label="名前を追加"><button class="bt ink">追加</button></form>`],
  profile: () => ['学習プロフィール', `<p class="ld">AIコーチの助言に反映します。どちらも、いつでも変えられます。</p><h3>練習したい戦法</h3>${pracChips()}<h3>目標</h3><textarea id="goal" rows="3" placeholder="例：初段になりたい" data-c="goal">${esc(DB.profile.goal)}</textarea>`],
  backup: () => ['バックアップと復元', `<div class="mid">${mas('sys-backup', 'mi')}<p class="ld">棋譜・解析結果・解説・設定を、ひとつのファイルにまとめます。iPhoneとAndroidの間でも移せます。有料プランは含みません。</p></div><button type="button" class="bt sun wide" data-a="say" data-v="このモックでは、ファイルの書き出しはできません">バックアップを作る</button><button type="button" class="bt wide" data-a="say" data-v="このモックでは、復元はできません">バックアップから復元する</button>`],
  about: () => ['このアプリについて', `<p class="ld">kifumate は、指した将棋の棋譜を取り込み、形勢がどこで動いたかを振り返るアプリです。</p><p class="fn">これはデザイン検討用のモックです。対局者名・戦績・価格は架空で、評価値は見本用に作った値です。</p>`],
  moves: () => ['棋譜', `<div class="mvs">${GM.P.slice(1).map((p, i) => `<button type="button" data-a="jump" data-v="${i + 1}" aria-current="${i + 1 === GM.ply}"><i>${i + 1}</i><b>${mv(p.move.ja)}</b>${badge(markOf(i + 1))}${known() ? wTag(wOf(mineV(p))) : ''}</button>`).join('')}</div>`, true],
  turns: () => {
    const ts = turnList(), ps = GM.own ? retryPlies(GM.g) : [];
    if (!known()) return ['勝負所', `<p class="ld">${GM.run ? '解析が終わると、印の付いた手がここに並びます。' : '解析すると、悪手・疑問手・好手など印の付いた手がここに並びます。'}</p>`];
    return [`勝負所（${ts.length}手）`, `${ps.length ? `<button type="button" class="rtc" data-a="retry"><span><b>${ps.length}つの局面を指し直す</b><small>${ps.map((p) => p + '手目').join('・')}</small></span>${ic('chev')}</button>` : ''}${GM.g.deep ? '' : `<button type="button" class="note" data-a="sheet" data-v="plan">${ic(paid() ? 'bolt' : 'lock')}${paid() ? '精密解析では、勝負所を5秒ずつ深く読みます' : '有料プランでは、勝負所を5秒ずつ深く読みます'}</button>`}
      <div class="tph">${YOU()}の勝率</div>${ts.map(turnRow).join('')}`, true];
  },
  menu: () => ['この対局', `<div class="ls">${row('star', GM.g.fav ? 'お気に入りから外す' : 'お気に入りに入れる', '', 'fav', '')}${row('list', '棋譜（指し手の一覧）', `${GM.N}手`, 'sheet', 'moves')}${row('info', '対局情報', `${GM.g.date.replace(/-/g, '/')} ${esc(GM.g.sente)} 対 ${esc(GM.g.gote)}`, 'sheet', 'ginfo')}${row('turn', '盤の向きを変える', '', 'turnb', '')}${row('share', 'KIFを書き出す', '', 'sheet', 'kif')}
      <label class="rw">${ic('sound')}<span><b>駒音</b></span><input id="snd2" type="checkbox" role="switch" data-c="snd"${SND.on ? ' checked' : ''}></label></div>`],
  ginfo: () => ['対局情報', `<dl class="gi">${[['日付', GM.g.date.replace(/-/g, '/')], ['先手', esc(GM.g.sente)], ['後手', esc(GM.g.gote)], ['結果', `${GM.N}手で${resText(GM.g)}（${esc(GM.g.end)}）`], ['先手の戦法', stNames(GM.g.tags.s).join('・') || '未分類'], ['先手の囲い', GM.g.tags.s.cs.join(' → ') || '未分類'], ['後手の戦法', stNames(GM.g.tags.g).join('・') || '未分類'], ['後手の囲い', GM.g.tags.g.cs.join(' → ') || '未分類']].map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl><p class="fn">戦法と囲いは自動で判定しています。</p>`],
  kif: () => ['KIFを書き出す', `<textarea id="kft" rows="12" readonly>${esc(kifText(GM.g.data))}</textarea><button type="button" class="bt sun wide" data-a="copykif">コピーする</button>`],
};
A.sheet = (v) => { const [t, h, tall] = SHEETS[v](); openSheet(v, t, h, tall); if (v === 'moves') { const c = $('shc').querySelector('[aria-current=true]'); if (c) c.scrollIntoView({ block: 'center' }); } };
A.say = (v) => toast(v);
A.plan = (v) => { DB.plan = v; closeSheet(); renderTabs(); syncCtl(); if (UI.view === 'game') { GM.rt = null; drawGame('cut'); } toast(v === 'paid' ? '有料プランの表示にしました' : '無料プランの表示にしました'); };
A.delname = (v) => { DB.names = DB.names.filter((n) => n !== v); A.sheet('names'); renderTabs(); };
const pracChips = () => `<div class="chw">${PRACTICE.map((x) => `<button type="button" class="ch" data-a="prac" data-v="${x}" aria-pressed="${DB.profile.practice.includes(x)}">${x}</button>`).join('')}</div>`;
A.prac = (v, el) => { const p = DB.profile.practice, i = p.indexOf(v); if (i < 0) p.push(v); else p.splice(i, 1); el.setAttribute('aria-pressed', i < 0); if (UI.view === 'root') renderTabs(); };
A.fav = () => { GM.g.fav = !GM.g.fav; closeSheet(); toast(GM.g.fav ? 'お気に入りに入れました' : 'お気に入りから外しました'); };
A.turnb = () => { closeSheet(); BD.flip = !BD.flip; BD.bot = flip(BD.bot); const f = BD.flip, b = BD.bot; const st = BD.st; setPieces(GM.ST[0], b); BD.flip = f; BD.st = null; drawState(st, 'cut'); drawGame('cut'); const o = $('oppn').innerHTML, y = $('youn').innerHTML; $('oppn').innerHTML = y; $('youn').innerHTML = o; };
A.copykif = async () => { try { await navigator.clipboard.writeText($('kft').value); toast('コピーしました'); } catch (e) { $('kft').select(); toast('選択しました。長押しでコピーできます'); } };

/* 勝負所: 印の付いた手と、前後とも深く読んだ手。手数順 */
const deepBoth = (i) => !!GM.g.deep && GM.g.deep.includes(i) && GM.g.deep.includes(i - 1);
const turnList = () => GM.P.filter((p) => p.ply && (markOf(p.ply) || deepBoth(p.ply))).map((p) => p.ply);
function turnRow(i) {
  const p = GM.P[i], q = GM.P[i - 1], a = wOf(mineV(q)), b = wOf(mineV(p)), mine = moverOf(i) === GM.me, best = (q.cands || [])[0], m = markOf(i), same = best && best.usi === p.move.usi;
  const s = q.tsume && p.missedTsume ? `${q.tsume.len}手詰めあり` : same ? (deepBoth(i) && !m ? '最善の手' : '') : best ? `${mine ? 'おすすめは' : '最善は'} ${mv(best.ja)}` : '';
  return `<button type="button" class="tp" data-a="jump" data-v="${i}" aria-current="${i === GM.ply}"><i class="who ${mine ? '' : 'op'}"></i><span class="no">${i}</span><span class="m"><b>${mv(p.move.ja)}</b>${badge(m)}${s ? `<small>${deepBoth(i) ? '<em>深読み</em>' : ''}${s}</small>` : ''}</span><span class="ch2"><i style="background:linear-gradient(90deg,${skyAt(a)[1]},${skyAt(b)[1]})"></i>${pct(a)} → <b>${pct(b)}%</b></span></button>`;
}
A.jump = (v) => { closeSheet(); if (GM.mode === 'retry') return; if (CO.full) sizeCoach(false); go(+v, 'glide', true); };

/* ---------- 対局画面のボタン ---------- */
A.prev = () => step(-1); A.next = () => step(1); A.play = play; A.leave = leaveBranch;
A.line = (v) => pvBranch(GM.br ? GM.br.from : GM.ply, candsNow()[+v]);
A.altline = (v) => pvBranch(+v - 1, GM.P[+v - 1].cands[0]);
A.retry = () => startRetry(retryPlies(GM.g));
A.retryone = (v) => startRetry([+v]);
A.promo = (v) => { const u = GM.promo; GM.promo = null; BD.prm.hidden = true; played(u + v); };
A.analyze = () => startRun(paid() ? 'pre' : 'std');
A.stoprun = () => { stopAll(); drawRidge(); go(0, 'glide', true); toast('解析を中止しました。回数には数えません'); };
A.deep = () => {
  if (!paid()) { A.sheet('plan'); return; }
  if (!known()) { toast('先に、この対局を解析してください'); return; }
  if (GM.rt) { GM.rt = null; clearInterval(GM.rtT); } else { startDeep(); if (!GM.rt) toast('終局の局面です'); }
  $('deepb').setAttribute('aria-pressed', !!GM.rt); drawGame('cut');
};
A.rthint = () => { GM.rty.hint = 1; drawGame('cut'); drawRetry(); };
A.rtshow = () => { const q = GM.rty; GM.br = null; GM.pick = null; q.tried = 'shown'; q.done = true; q.got[q.ply] = q.got[q.ply] || 'seen'; brPush(q.best.usi, { ja: q.best.ja, v: mineV(q.best) }); drawGame('step'); setTimeout(() => komaoto(), 210); drawRetry(); };
A.rtagain = () => { const q = GM.rty; clearInterval(GM.brT); GM.br = null; q.done = false; q.tried = null; drawGame('glide'); drawRetry(); };
A.rtnext = () => {
  const q = GM.rty;
  clearTimeout(q.t);
  if (q.i < q.list.length - 1) { q.i++; askRetry(); return; }
  const one = q.list.length === 1, [ok, n] = endRetry();
  if (one) { toast(ok ? '指し直せました' : '読み筋を確かめました'); return; }
  openSheet('done', '指し直しの結果', `<div class="mid">${mas('learn-first', 'mi')}<h2 class="dn">${n}つのうち${ok}つ、見つけました</h2><p class="ld">${ok === n ? 'どの局面も、もう指せる手になりました。' : '見つけられなかった局面は、一覧からいつでも指し直せます。'}</p></div><button type="button" class="bt sun wide" data-a="closesheet">対局に戻る</button>`);
};
A.rtpv = () => {
  const q = GM.rty, c = q.best; let i = 1;
  clearTimeout(q.t); GM.br = null; GM.ply = q.ply - 1; c.pvUsi.forEach((u, k) => brPush(u, { ja: c.pv[k], v: mineV(c) })); GM.br.at = 1; drawGame('cut');
  const f = () => { if (GM.rty !== q || i >= c.pvUsi.length) return; i++; GM.br.at = i; drawGame('step'); setTimeout(() => komaoto(), 210); q.t = setTimeout(f, 760); };
  q.t = setTimeout(f, 300);
};
A.rtclose = () => { clearTimeout(GM.rty.t); endRetry(); };

/* ---------- 取り込み ---------- */
const IM = { text: '', ok: false, side: 'g', kind: 'pre' };
const GAME2 = () => IM.g || (IM.g = gameFromData(window.KIFU2, 'none'));
A.import = (v, el) => { Object.assign(IM, { text: '', ok: false, g: null, kind: paid() ? 'pre' : 'std' }); growFrom(el && el.getBoundingClientRect(), 'imp'); setAir(.5, 300); renderImp(); };
A.impback = () => show('root');
function renderImp() {
  const c = $('impc');
  if (!IM.ok) {
    c.innerHTML = `<div class="i1">${mas('onb-2', 'im')}<h1>棋譜を取り込む</h1><p>KIF形式の棋譜を、そのまま貼り付けてください。</p></div>
      <div class="ipb"><textarea id="kif" rows="5" placeholder="開始日時：2026/11/15&#10;手合割：平手&#10;先手：…" aria-label="KIF形式の棋譜" data-c="kif">${esc(IM.text)}</textarea><button type="button" class="bt sun wide" data-a="imppaste">見本の棋譜を貼り付ける</button><button type="button" class="bt wide" data-a="imppaste">ファイルを選ぶ</button><p class="fn">モックでは、どちらを押しても見本の棋譜が入ります。</p></div>`;
    return;
  }
  const g = GAME2(), P = g.data.positions; let st = stateOfSfen(P[0].sfen);
  P.slice(1).forEach((p, i) => { st = stepState(st, p.move.usi, moverOf(i + 1)); });
  const left = paid() ? DB.usage.preciseMax - DB.usage.precise : DB.usage.freeMax - DB.usage.free;
  c.innerHTML = `<div class="i2"><div class="mbw">${miniBoard(st, { flip: IM.side === 'g', label: '終局の局面' })}</div><div><h1>読み取れました</h1><p>${g.date.replace(/-/g, '/')}（${dow(g.date)}）<br>${g.plies}手で${resText(g)}（${esc(g.end)}）</p><p class="okk">${ic('check')}同じ棋譜はありません</p></div></div>
    <div class="ipb"><h2>あなたは、どちらですか</h2><div class="sd" role="group">${[['s', '☗', g.sente], ['g', '☖', g.gote], ['', '', '自分ではない']].map(([k, m, n]) => `<button type="button" data-a="impside" data-v="${k}" aria-pressed="${IM.side === k}">${m ? `<i>${m}</i>` : ''}${esc(n)}${k === 'g' ? '<small>登録した名前と一致</small>' : ''}</button>`).join('')}</div>
    ${paid() ? `<h2>解析の深さ</h2><div class="seg wide" role="group">${[['pre', '精密解析'], ['std', 'ふつうの解析']].map(([k, n]) => `<button type="button" data-a="impkind" data-v="${k}" aria-pressed="${IM.kind === k}">${n}</button>`).join('')}</div>` : ''}
    <p class="fn">${paid() ? (IM.kind === 'pre' ? `候補を3手まで挙げ、勝負所を深く読みます。今週はあと${left}局。` : `候補は1手です。今週の解析は、あと${DB.usage.totalMax - DB.usage.total}局。`) : `今週はあと${left}局、解析できます。`}</p>
    <button type="button" class="bt sun wide" data-a="impsave" data-v="1">保存して解析する</button><button type="button" class="bt wide" data-a="impsave" data-v="">保存だけする</button></div>`;
}
A.imppaste = () => {
  const t = kifText(window.KIFU2), ta = $('kif'); let i = 0;
  const done = () => { IM.text = t; IM.ok = true; IM.side = DB.names.includes('tsubame') || DB.first ? 'g' : ''; renderImp(); if (!RM) $('impc').animate([{ opacity: 0, translate: '0 14px' }, { opacity: 1, translate: '0 0' }], { duration: 320, easing: 'ease-out' }); };
  if (RM) { done(); return; }
  const f = () => { if (UI.view !== 'imp' || !ta.isConnected) return; i += 190; ta.value = t.slice(0, i); ta.scrollTop = 1e6; if (i < t.length) requestAnimationFrame(f); else setTimeout(done, 160); };
  f();
};
A.impside = (v) => { IM.side = v; renderImp(); }; A.impkind = (v) => { IM.kind = v; renderImp(); };
A.impsave = (v) => {
  const g = GAME2();
  g.self = IM.side || null;
  if (IM.side && !DB.names.length) DB.names.push(IM.side === 's' ? g.sente : g.gote);
  if (!DB.games.includes(g)) DB.games.unshift(g);
  DB.first = false; show('game'); openGame(g, { run: !!v, kind: IM.kind });
  if (!v) toast('保存しました');
};
A.sample = (v, el) => { const g = gameFromData(window.KIFU, 'std'); DB.games = [g]; const r = el.getBoundingClientRect(); growFrom(r, 'game'); openGame(g); };

/* ---------- はじめの紹介: 夜明けから日の出まで、ひと続きの景色 ---------- */
const OB = { w: .78, at: 0 };
A.onb = () => { show('onb'); renderOnb(); $('obs').scrollLeft = 0; OB.at = 0; airOnb(); };
const HILL = 'M0 300V196C60 176 120 120 196 118S330 196 393 206 520 238 590 214 700 150 786 168 900 246 980 244 1090 158 1178 132 1300 178 1360 196 1420 120 1572 104V300Z';
function renderOnb() {
  $('obs').innerHTML = `<svg class="hill" viewBox="0 0 1572 300" preserveAspectRatio="none" aria-hidden="true"><path class="bk" d="M0 300V170C140 90 260 200 420 150S700 60 860 120 1130 60 1290 90 1480 40 1572 70V300Z"/><path class="ft" d="${HILL}"/></svg>
    <section>${mas('onb-1', 'om')}<div><h1>指した将棋を、<br>空にして残す。</h1><p>棋譜を取り込むと、一局の形勢が景色になります。どこで晴れて、どこで曇ったか。ひと目で分かります。</p></div></section>
    <section class="o2"><div><h1>有利なら日がのぼり、<br>不利なら日が沈む。</h1><p>つまみを動かしてみてください。</p><output id="obw">${pct(OB.w)}<small>%</small></output><input id="obr" type="range" min="2" max="98" value="${pct(OB.w)}" aria-label="勝率" data-c="obr"></div></section>
    <section>${mas('onb-4', 'om')}<div><h1>負けた局面も、<br>もう一度指せる。</h1><p>形勢を落とした手の直前に戻って、答えを探します。正しい手が見つかれば、夜が明けます。</p></div></section>
    <section class="o4">${mas('onb-6', 'om')}<div><h1>何を練習しますか</h1><p>選ばなくても、はじめられます。</p>${pracChips()}</div></section>`;
}
function airOnb() {
  const s = $('obs'), x = s.scrollLeft / (s.clientWidth || 1), at = Math.round(x), W4 = [.5, OB.w, .1, .93], i = clamp(Math.floor(x), 0, 3), j = Math.min(3, i + 1);
  setAir(lerp(W4[i], W4[j], x - i), 120);
  if (at !== OB.at || !s.dataset.init) { OB.at = at; s.dataset.init = 1; $('obd').innerHTML = [0, 1, 2, 3].map((k) => `<i class="${k === at ? 'cur' : ''}"></i>`).join(''); $('obn').textContent = at === 3 ? 'はじめる' : 'つぎへ'; }
}
A.obnext = () => { if (OB.at >= 3) { UI.tab = 'list'; show('root'); return; } const s = $('obs'); s.scrollTo({ left: (OB.at + 1) * s.clientWidth, behavior: RM ? 'auto' : 'smooth' }); };
A.obskip = () => { UI.tab = 'list'; show('root'); };

/* ---------- AIコーチ ---------- */
const CO = { open: false, full: false, chat: [], id: null };
const refB = (i) => `<button type="button" class="mr ${moverOf(i) === GM.me ? '' : 'op'}" data-a="jump" data-v="${i}">${i}手目 ${mv(GM.P[i].move.ja)}</button>`;
const SRC1 = '解析結果にもとづく説明', SRC2 = '学習プロフィールにもとづく助言';
const say = (src, h) => `<section class="sy ${src === SRC2 ? 'ad' : ''}">${h}<small class="src">${src}</small></section>`;
function moment(i) {
  const q = GM.P[i - 1], best = (q.tsume ? q.tsume.line[0] : q.cands[0]), a = pct(wOf(mineV(q))), b = pct(wOf(mineV(GM.P[i])));
  return `<div class="mm"><button type="button" class="mbw" data-a="jump" data-v="${i - 1}" aria-label="${i - 1}手目の局面を盤で見る">${miniBoard(GM.ST[i - 1], { flip: BD.flip, box: cropAround(best.usi), arrow: best.usi, label: `${i}手目の直前` })}</button><div>${refB(i)}<p>${q.tsume ? `ここで${q.tsume.len}手詰めがありました。${q.tsume.line.map((x) => mv(x.ja)).join(' ')}` : `勝率が ${a}% から ${b}% へ。おすすめは <b class="km">${mv(best.ja)}</b> でした。`}</p><button type="button" class="bt sm" data-a="retryone" data-v="${i}">指し直す</button></div></div>`;
}
function coachHTML() {
  if (!paid()) return `<div class="mid">${mas('onb-5', 'mi')}<h2 class="dn">AIコーチは有料プランの機能です</h2><p class="ld">解析結果をもとに、対局の流れと直したい手を文章で説明します。続けて質問もできます。</p><button type="button" class="bt sun wide" data-a="sheet" data-v="plan">有料プランを見る</button></div>`;
  if (GM.g.an !== 'pre') return `<div class="mid">${mas('onb-5', 'mi')}<h2 class="dn">精密解析した対局で使えます</h2><p class="ld">評価値・候補手・詰みをもとに説明するため、先に精密解析が必要です。</p></div>`;
  const all = GM.marks, my = retryPlies(GM.g), their = all.filter((m) => !m.mine && m.k === 'bad').map((m) => m.i), good = all.filter((m) => m.mine && m.k === 'good').map((m) => m.i), pr = DB.profile, r = resOf(GM.g), o = GM.ph[0][2];
  const goal = pr.goal ? `目標は「${esc(pr.goal.split('。')[0])}」でしたね。` : '';
  return `<div class="hi">${FACE('explaining')}<p>${GM.N}手、${r === 'w' ? 'おつかれさまでした。勝ち切りましたね' : 'おつかれさまでした'}。盤を見ながら振り返りましょう。手数を押すと、その局面が開きます。</p></div>
    ${say(SRC1, `<p>${o}手目までは、ほぼ互角でした。${my[0] ? `最初に大きく動いたのは ${refB(my[0])} です。` : ''}${their.length ? `相手にも ${their.slice(0, 2).map(refB).join(' ')} のミスがあり、形勢は何度も入れかわりました。` : ''}</p>`)}
    ${my.length ? say(SRC1, `<h3>直したい手</h3>${my.map(moment).join('')}`) : ''}
    ${good.length ? say(SRC1, `<h3>良かった手</h3><p>${good.map(refB).join(' ')} は、解析のおすすめと同じ手です。</p>`) : ''}
    ${say(SRC2, `<h3>つぎの一局へ</h3><p>${goal}${GM.P.some((p) => p.missedTsume && moverOf(p.ply) === GM.me) ? 'この対局では詰みを1回逃しました。3手詰めを毎日数問解くと、終盤で勝ち切りやすくなります。' : '形勢を落とした手を、一局にひとつ減らすところから始めましょう。'}</p>`)}
    ${CO.chat.map(([q, a]) => `<p class="cq">${esc(q)}</p><div class="hi">${FACE('idea')}<div>${a}</div></div>`).join('')}
    <p class="fn">モックの文章は、解析データから組み立てた見本です。</p>`;
}
const COACHQ = () => {
  const my = retryPlies(GM.g), out = [], p0 = my.find((i) => !GM.P[i].missedTsume);
  if (p0) { const q = GM.P[p0 - 1], n = GM.P[p0].cands[0]; out.push([`${p0}手目は、なぜ悪かった？`, `<p>${refB(p0)} のあと、相手に <b class="km">${mv(n.ja)}</b> があります。読み筋は ${n.pv.map(mv).join(' ')} です。先に <b class="km">${mv(q.cands[0].ja)}</b> と指しておけば、勝率は${pct(wOf(mineV(q)))}%のままでした。</p>`]); }
  const t = GM.P.find((p) => p.tsume && turnAt(p.ply) === GM.me);
  if (t) out.push(['詰みがあった局面は？', `<p>${t.ply}手目の局面に、${t.tsume.len}手詰めがありました。${t.tsume.line.map((x) => mv(x.ja)).join(' ')} です。</p>`]);
  const m = GM.marks.filter((x) => !x.mine && x.k === 'bad')[0];
  if (m) out.push([`相手のミスはどこ？`, `<p>${refB(m.i)} が大きなミスでした。相手の最善は <b class="km">${mv(GM.P[m.i - 1].cands[0].ja)}</b> です。</p>`]);
  return out;
};
A.coach = () => { if (!known()) { toast('解析が終わると、AIコーチに聞けます'); return; } stopPlay(); if (CO.id !== GM.g.id) { CO.id = GM.g.id; CO.chat = []; } CO.open = true; $('coach').hidden = false; $('coc').innerHTML = coachHTML(); $('coc').scrollTop = 0; coachAsk(); sizeCoach(false); };
/* 質問は、いつも手の届くところに置く */
function coachAsk() { const qs = paid() && GM.g.an === 'pre' ? COACHQ().filter(([q]) => !CO.chat.some((c) => c[0] === q)) : []; $('coi').hidden = !qs.length; $('coi').innerHTML = qs.map(([q]) => `<button type="button" class="ch" data-a="cask" data-v="${esc(q)}">${esc(q)}</button>`).join(''); }
function closeCoach() { CO.open = false; $('coach').hidden = true; }
A.coclose = closeCoach;
function sizeCoach(full) { CO.full = full; const s = SCR.getBoundingClientRect(), y = $('your').getBoundingClientRect(); $('coach').style.top = (full ? $('gtop').offsetHeight + $('gtop').offsetTop + 4 : Math.min(y.bottom - s.top + 2, s.height - 260)) + 'px'; $('cofull').setAttribute('aria-label', full ? '小さくする' : '大きくする'); $('cofull').innerHTML = ic(full ? 'down' : 'up'); }
A.cofull = () => sizeCoach(!CO.full);
A.cask = (q) => { const f = COACHQ().find((x) => x[0] === q); CO.chat.push([q, f ? f[1] : '<p>このモックでは、下に出ている質問にだけ答えられます。</p>']); $('coc').innerHTML = coachHTML(); coachAsk(); const l = $('coc').querySelectorAll('.cq'); l[l.length - 1].scrollIntoView({ block: 'start', behavior: RM ? 'auto' : 'smooth' }); };
