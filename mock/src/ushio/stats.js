/* ---------- 戦績: the same sea, its level set by every game so far ---------- */
const SS = { per: 'all', side: 'b', dim: 'my' };
let seaT = null;
const DIM = [['my', '自分の戦法'], ['op', '相手の戦法'], ['cs', '自分の囲い']];
function statGames() {
  const from = SS.per === 'all' ? null : new Date(dObj(TODAY).getTime() - (SS.per === '90' ? 90 : 30) * 864e5);
  return byDate().filter((g) => g.self && !g.sample && (!from || dObj(g.date) >= from) && (SS.side === 'b' || g.self === SS.side));
}
const keysOf = (g) => [...new Set(SS.dim === 'cs' ? myTags(g).cs : stNames(SS.dim === 'my' ? myTags(g) : opTags(g)))];
function drawStats() {
  const pg = $('#pg-stats'), y = pg.scrollTop, l = statGames(), W = l.filter((g) => resOf(g) === 'w').length, L = l.filter((g) => resOf(g) === 'l').length, n = W + L, r = n ? W / n * 100 : 50;
  const face1 = `<h1>戦績</h1><p class="wl${`${W}${L}`.length > 3 ? ' lg' : ''}"><b>${W}</b>勝<b>${L}</b>敗</p><p class="wr">勝率 ${n ? Math.round(r) + '%' : '–'}</p>`;
  const by = {}, tally = {};
  l.forEach((g) => { (by[g.date.slice(0, 7)] = by[g.date.slice(0, 7)] || []).push(g); keysOf(g).forEach((k) => { const t = tally[k] = tally[k] || [0, 0]; const s = resOf(g); if (s === 'w') t[0]++; else if (s === 'l') t[1]++; }); });
  const ves = Object.entries(tally).map(([k, [a, b]]) => ({ k, n: a + b, w: a + b ? a / (a + b) * 100 : 0 })).filter((x) => x.n).sort((a, b) => b.n - a.n || b.w - a.w), mx = ves.length ? ves[0].n : 1;
  const old = l.slice().reverse().filter((g) => 'wl'.includes(resOf(g))), run = old.map((_, i) => { const s = old.slice(Math.max(0, i - 9), i + 1); return s.filter((g) => resOf(g) === 'w').length / s.length * 100; }).slice(Math.min(4, Math.max(0, old.length - 3)));
  pg.innerHTML = `<div class="sea" id="sea"><div class="sf o">${face1}</div><div class="sf m"></div><div class="sf y" aria-hidden="true">${face1}</div>${raft(r >= 60 ? 'face-good' : 'face-float', 'sr')}
      <div class="sg">${seg('sper', [['all', '全期間'], ['90', '90日'], ['30', '30日']], SS.per)}${seg('sside', [['b', '両方'], ['s', '☗先手'], ['g', '☖後手']], SS.side)}</div></div>
    <section class="night"><h2>星取表</h2>${Object.keys(by).length ? Object.entries(by).map(([k, gs]) => `<div class="ns"><small>${+k.slice(5)}月</small><div>${gs.slice().reverse().map((g) => `<button type="button" class="hs ${resOf(g)}" data-a="stgame" data-v="${g.id}" aria-label="${dShort(g.date)} ${esc(oppName(g))} ${resW[resOf(g)]}"></button>`).join('')}</div></div>`).join('') : '<p>この条件の対局はありません。</p>'}<p class="lg"><i class="hs w"></i>勝ち<i class="hs l"></i>負け</p></section>
    <section class="ves"><h2>なにで勝っているか</h2>${seg('sdim', DIM, SS.dim)}${ves.length ? `<div class="vs">${ves.map((v) => `<button type="button" data-a="vsel" data-v="${v.k}" aria-label="${v.k} ${v.n}局 勝率${Math.round(v.w)}%"><small>${Math.round(v.w)}%</small><span class="vb" style="--h:${(100 + v.n / mx * 110).toFixed(0)}px;--w:${v.w.toFixed(0)}%"><i></i><b>${v.k}</b><b class="up" aria-hidden="true">${v.k}</b></span><small>${v.n}局</small></button>`).join('')}</div><p class="nt">高さが対局数、水位が勝率です。押すと、その対局が並びます。</p>` : blank('戦法が分類された対局はありません。')}</section>
    ${run.length > 2 ? `<section class="trend"><h2>勝率の移り変わり<small>直近10局ごと</small></h2><div class="art won"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="far" d="${ridge(rim(run))}"/><path class="near" d="${ridge(run)}"/></svg><i class="half" style="top:${artY(50)}%">50%</i><span>${dShort(old[0].date)}</span><span>いま ${Math.round(run[run.length - 1])}%</span></div></section>` : ''}`;
  pg.scrollTop = y;
  const sea = $('#sea'), H = sea.clientHeight, w = sea.clientWidth, from = seaT ? seaT.l : null, yy = H - H * r / 100;
  const yv = $('.sf.y', sea), md = $('.sf.m', sea);
  if (seaT) cancelAnimationFrame(seaT.raf);
  const sr = $('.sr', sea);
  seaT = new Tide((l0, a, t) => { float(sr, w, l0, a, t, w - (w < 375 ? 47 : 62)); yv.style.clipPath = `path('${wavePath(w, H + 40, l0, a, t)}')`; md.style.clipPath = `path('${wavePath(w, H + 40, l0 - a * .7, a * 1.25, t * .8, 1.9)}')`; });
  seaT.set(from == null ? H * .96 : from, true); seaT.set(yy);
}
A.sper = (v) => { SS.per = v; drawStats(); };
A.sside = (v) => { SS.side = v; drawStats(); };
A.sdim = (v) => { SS.dim = v; drawStats(); };
A.vsel = (v) => { const l = statGames().filter((g) => keysOf(g).includes(v)); sheet(v, `<div class="rows">${l.map(row).join('')}</div>`); };
A.stgame = (id) => { const g = gameById(id); sheet(`${esc(oppName(g))} 戦`, `<div class="wall one">${cover(g)}</div>`); };
const openRaw = A.open;
A.open = (id, el) => { if (!$('#shw').hidden) A.closesheet(); openRaw(id, el); };
