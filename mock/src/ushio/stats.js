/* ---------- 戦績: the same tide, its level set by every game so far ---------- */
const SS = { f: newF(), dim: 'my' };
let seaT = null;
const ownGames = () => byDate().filter((g) => g.self && !g.sample);
FCTX.stats = { f: () => SS.f, set: (f) => { SS.f = f; drawStats(); }, base: ownGames, own: true };
const DIM = [['my', '自分の戦法'], ['op', '相手の戦法'], ['cs', '自分の囲い']];
const statGames = () => ownGames().filter((g) => hitF(g, SS.f));
const listArg = (t, l, sub) => ({ t, sub: sub || fList(SS.f).map((x) => x[2]).join('・'), ids: l.map((g) => g.id) });
/* families with the strategies they hold, castles with what they grew into; what could not be told apart comes last */
function breakdown(l) {
  const out = [], none = [], tg = (g) => (SS.dim === 'op' ? opTags(g) : myTags(g));
  const put = (k, d, gs) => { if (gs.length) out.push({ k, d, gs, t: tally(gs) }); };
  if (SS.dim === 'cs') {
    const kids = (x) => CS_MASTER.filter((y) => CS_PARENT[y] === x), has = (x) => l.filter((g) => tg(g).cs.includes(x));
    const walk = (x, d) => { put(x, d, has(x)); kids(x).forEach((y) => walk(y, d + 1)); };
    CS_MASTER.filter((x) => !CS_PARENT[x]).sort((a, b) => has(b).length - has(a).length).forEach((x) => walk(x, 0));
    none.push(...l.filter((g) => !tg(g).cs.length));
  } else {
    [I, F].map((fam) => [fam, l.filter((g) => tg(g).st[0] === fam)]).sort((a, b) => b[1].length - a[1].length).forEach(([fam, gs]) => {
      put(fam, 0, gs);
      ST_MASTER[fam].map((x) => [x, gs.filter((g) => tg(g).st.includes(x))]).filter((x) => x[1].length).sort((a, b) => b[1].length - a[1].length).forEach(([x, xs]) => put(x, 1, xs));
    });
    none.push(...l.filter((g) => !tg(g).st.length));
  }
  put('未分類', 0, none);
  return out;
}
const bar2 = (t, mx) => `<span class="hb2" style="--n:${(Math.max(1, t.n) / Math.max(1, mx) * 100).toFixed(1)}%">${t.w ? `<i class="w" style="flex:${t.w}">${t.w}</i>` : ''}${t.l ? `<i class="l" style="flex:${t.l}">${t.l}</i>` : ''}${t.n ? '' : '<i class="z"></i>'}</span>`;
/* the average of the last ten games after each game; stretched so that a change of a few points can be seen */
function trend(l) {
  const old = l.slice().reverse().filter((g) => 'wl'.includes(resOf(g)));
  if (old.length < 5) return `<section class="trend"><h2>勝率の移り変わり</h2><p class="nt pad">勝ち負けが5局そろうと、ここにグラフが出ます。いま${old.length}局です。</p></section>`;
  const run = old.map((_, i) => { const s = old.slice(Math.max(0, i - 9), i + 1); return s.filter((g) => resOf(g) === 'w').length / s.length * 100; }).slice(4), dev = Math.max(...run.map((w) => Math.abs(w - 50)), 12), k = 44 / dev, z = (w) => 50 + (w - 50) * k, st = dev > 24 ? 20 : 10, last = run[run.length - 1];
  const grid = [50 + st, 50, 50 - st].map((v) => `<i class="half" style="top:${gy(z(v), 'row').toFixed(1)}%">${v}%</i>`).join('');
  return `<section class="trend"><h2>勝率の移り変わり<small>直近10局ごと</small></h2><div class="art">${graph(run.map(z), 'row')}${grid}<b class="tip" style="top:${gy(z(last), 'row').toFixed(1)}%"></b></div><p class="tl"><span>${dShort(old[4].date)}</span><span>いま <b>${Math.round(last)}%</b></span></p></section>`;
}
function drawStats() {
  const pg = $('#pg-stats'), y = pg.scrollTop, all = ownGames();
  if (!all.length) {
    if (seaT) { cancelAnimationFrame(seaT.raf); seaT = null; }
    pg.innerHTML = `<div class="empty">${seaArt(raft('face-tea', 'emp'))}<h1>戦績は、これからです</h1><p>自分の対局を取り込むと、勝率や得意な戦法がここに出ます。</p><button type="button" class="bt ink wide" data-a="push" data-v="import">棋譜を取り込む</button></div>`;
    return;
  }
  const l = statGames(), t = tally(l), r = t.r == null ? 50 : t.r, n = fList(SS.f).filter((x) => x[0] !== 'per').length;
  const num = `<h1>戦績</h1><p class="wl${`${t.w}${t.l}`.length > 3 ? ' many' : ''}"><b>${t.w}</b>勝<b>${t.l}</b>敗</p><p class="wr">勝率 <b>${t.n ? Math.round(r) + '<small>%</small>' : '–'}</b></p>`;
  const by = {}; l.forEach((g) => { (by[g.date.slice(0, 7)] = by[g.date.slice(0, 7)] || []).push(g); });
  let run = 0; const k0 = l.find((g) => 'wl'.includes(resOf(g))); for (const g of l) { const s = resOf(g); if (s === 'd' || s === 'u') continue; if (s === resOf(k0)) run++; else break; }
  const bd = breakdown(l), mx = Math.max(1, ...bd.map((x) => x.t.n)), half = ['s', 'g'].map((s) => [s, tally(l.filter((g) => g.self === s))]), hm = Math.max(1, ...half.map((x) => x[1].n));
  const tile = (k, w, c) => `<button type="button" class="${k}" data-a="stres" data-v="${k}" ${c ? '' : 'disabled'}><small>${w}</small><b>${c}</b></button>`;
  pg.innerHTML = `<div class="sea" id="sea"><div class="sf o">${num}</div><div class="sf m"></div><div class="sf y" aria-hidden="true">${num}</div>${raft(r >= 60 ? 'face-good' : r < 40 ? 'face-hmm' : 'face-float', 'sr')}
      <div class="sg"><div class="tiles">${tile('w', '勝ち', t.w)}${tile('l', '負け', t.l)}${tile('d', '引き分け', t.d)}${tile('u', '不明', t.u)}</div><div class="sgr">${seg('sper', PERS.map(([k, x]) => [k, k === 'all' ? '全期間' : x]), SS.f.per, '期間')}<button type="button" class="rb ftb" data-a="filter" data-v="stats" aria-label="絞り込み">${ic('filter')}${n ? `<small>${n}</small>` : ''}</button></div></div></div>
    ${n ? `<div class="sfc">${fChips({ ...SS.f, per: 'all' }, 'stats')}</div>` : ''}
    ${l.length ? `<section class="night"><h2>最近の勝ち負け${run > 1 ? `<em class="${resOf(k0)}">${run}連${resOf(k0) === 'w' ? '勝' : '敗'}中</em>` : ''}</h2>${Object.entries(by).slice(0, 6).map(([k, gs]) => `<div class="ns"><small>${+k.slice(5)}月</small><div>${gs.slice().reverse().map((g) => `<button type="button" class="hs ${resOf(g)}" data-a="stgame" data-v="${g.id}" aria-label="${dShort(g.date)} ${esc(oppName(g))} ${resW[resOf(g)]}"></button>`).join('')}</div></div>`).join('')}<p class="lg"><i class="hs w"></i>勝ち<i class="hs l"></i>負け<i class="hs d"></i>引き分け・不明</p></section>
    <section class="ves"><h2>先手と後手</h2><div class="vs">${half.map(([s, h]) => `<button type="button" data-a="stside" data-v="${s}" ${h.n || h.d || h.u ? '' : 'disabled'}><b>${s === 's' ? '☗先手' : '☖後手'}</b><em>${h.r == null ? '–' : `${Math.round(h.r)}%`}</em>${bar2(h, hm)}</button>`).join('')}</div></section>
    ${trend(l)}
    <section class="ves"><h2>なにで勝っているか</h2>${seg('sdim', DIM, SS.dim, '内訳')}<div class="vs">${bd.map((v) => `<button type="button" class="d${v.d}" data-a="vsel" data-v="${v.k}" aria-label="${v.k} ${wlText(v.t)}"><b>${v.k}<small>${v.gs.length}局</small></b><em>${v.t.r == null ? '–' : `${Math.round(v.t.r)}%`}</em>${bar2(v.t, mx)}</button>`).join('')}</div><p class="lg"><i class="hs w"></i>勝ち<i class="hs l"></i>負け</p><p class="nt">棒の長さは対局の数です。押すと、その対局が並びます。複数の戦法や囲いに当てはまる対局は、それぞれの行に数えます。引き分けと不明は、勝率に数えません。</p></section>` : `<section class="night">${blank('この条件の対局はありません', '<button type="button" class="bt" data-a="fclear" data-v="stats">条件をはずす</button>', 'sys-noresults')}</section>`}`;
  pg.scrollTop = y;
  const box = $('#sea'), H = box.clientHeight, w = box.clientWidth, from = seaT ? seaT.l : null, yy = H - H * clamp(r, 6, 94) / 100, yv = $('.sf.y', box), md = $('.sf.m', box), sr = $('.sr', box);
  if (seaT) cancelAnimationFrame(seaT.raf);
  seaT = new Tide((l0, a, k) => { float(sr, w, l0, a, k, w - (w < 375 ? 40 : 46)); yv.style.clipPath = `path('${wavePath(w, H + 40, l0, a, k)}')`; md.style.clipPath = `path('${wavePath(w, H + 40, l0 - 3, a, k)}')`; });
  seaT.set(from == null ? H * .96 : from, true); seaT.set(yy);
}
A.sper = (v) => { SS.f = { ...SS.f, per: v }; koma(.12); drawStats(); };
A.sdim = (v) => { SS.dim = v; koma(.12); drawStats(); };
A.vsel = (v) => { const c = fList(SS.f).map((x) => x[2]); push('list', listArg(v, breakdown(statGames()).find((x) => x.k === v).gs, [DIM.find((x) => x[0] === SS.dim)[1], ...c].join('・'))); };
A.stres = (v) => push('list', listArg({ w: '勝った対局', l: '負けた対局', d: '引き分けた対局', u: '結果が不明の対局' }[v], statGames().filter((g) => resOf(g) === v)));
A.stside = (v) => push('list', listArg(v === 's' ? '先手の対局' : '後手の対局', statGames().filter((g) => g.self === v)));
A.stgame = (id) => { const g = gameById(id); sheet(`${esc(oppName(g))} 戦`, `<div class="wall one">${cover(g)}</div>`); };
