/* ---------- 対局画面 ---------- */
const SCR = document.getElementById('scr'), $ = (id) => document.getElementById(id);
const paid = () => DB.plan === 'paid';
const pct = (w) => clamp(Math.round(w * 100), 1, 99);
const sgn = (v) => (v > 0 ? '+' + Math.round(v) : v < 0 ? '−' + Math.round(-v) : '±0');
const fmtV = (v) => (Math.abs(v) >= CAP ? (v > 0 ? '+' : '−') + '3000以上' : sgn(v));
const VERDICT = ['互角', 'やや有利', '有利', '優勢', '勝勢'];
const MK = { '悪手': 'bad', '疑問手': 'dub', '好手': 'good', '詰み逃し': 'mate' };
const ic = (n) => `<svg class="ic" aria-hidden="true"><use href="#i-${n}"/></svg>`;

const GM = { g: null, P: [], N: 0, ST: [], me: 's', own: true, ph: [], marks: [], ply: 0, br: null, pick: null, promo: null, mode: 'view', rt: null, run: null, play: 0, lapse: 0, rty: null, seq: 0 };
const moverOf = (p) => (p % 2 ? 's' : 'g'), turnAt = (p) => (p % 2 ? 'g' : 's');
const mineV = (o) => (GM.me === 's' ? 1 : -1) * cpVal(o);
const YOU = () => (GM.own ? 'あなた' : '先手'), OPP = () => (GM.own ? '相手' : '後手');
const known = () => GM.g && GM.g.an !== 'none';
const seen = (p) => known() || (GM.run && p <= GM.run.done);
const markOf = (p) => (p < 1 || p > GM.N || !seen(p) ? null : GM.P[p].mark || (GM.P[p].missedTsume ? '詰み逃し' : null));
const badge = (m) => (m ? `<em class="mk ${MK[m]}">${m}</em>` : '');
const icon = { bad: '<path d="M-3.2-3.2L3.2 3.2M3.2-3.2L-3.2 3.2"/>', dub: '<path d="M0-3.8L3.9 3H-3.9Z"/>', good: '<circle r="3.4"/><circle r=".9" class="dot"/>', mate: '<path d="M-3.4 0H3.4M0-3.4V3.4M-2.4-2.4L2.4 2.4M2.4-2.4L-2.4 2.4"/>' };

function phasesOf() {
  const { P, N, ST } = GM;
  let cap = N + 1, end = N + 1;
  for (let i = 1; i <= N; i++) { const [f, r] = sq(P[i].move.to); if (ST[i - 1].some((c) => c.f === f && c.r === r)) { cap = i; break; } }
  const o = Math.min(N, Math.max(1, cap - 1)), major = (i) => ST[i].some((c) => c.f && c.prom && (c.k === 'R' || c.k === 'B'));
  for (let i = o + 8; i + 3 <= N; i++) if (major(i) && major(i + 1) && major(i + 2) && major(i + 3)) { end = i; break; }
  return o >= N ? [['序盤', 0, N]] : end > N ? [['序盤', 0, o], ['中盤', o + 1, N]] : [['序盤', 0, o], ['中盤', o + 1, end - 1], ['終盤', end, N]];
}
/* 指し直す局面: 自分の悪手・疑問手を勝率の下がり幅の順に、詰み逃しは必ず入れて、3つまで */
function retryPlies(gm) {
  if (!gm.data || !gm.self || gm.an === 'none') return [];
  const P = gm.data.positions, sg = gm.self === 's' ? 1 : -1, w = (p) => wOf(sg * cpVal(P[p]));
  const mine = P.filter((p) => p.ply && moverOf(p.ply) === gm.self), miss = mine.filter((p) => p.missedTsume).map((p) => p.ply);
  const errs = mine.filter((p) => p.mark === '悪手' || p.mark === '疑問手').sort((a, b) => (w(b.ply - 1) - w(b.ply)) - (w(a.ply - 1) - w(a.ply))).map((p) => p.ply);
  return [...new Set([...miss, ...errs])].slice(0, 3).sort((a, b) => a - b);
}
const MARKS_OF = () => { const out = []; for (let i = 1; i <= GM.N; i++) { const m = GM.P[i].mark || (GM.P[i].missedTsume ? '詰み逃し' : null); if (m) out.push({ i, k: MK[m], m, mine: moverOf(i) === GM.me }); } return out; };

function loadGame(gm) {
  stopAll();
  const P = gm.data.positions;
  Object.assign(GM, { g: gm, P, N: P.length - 1, me: gm.self || 's', own: !!gm.self, br: null, pick: null, promo: null, mode: 'view', rt: null, rty: null });
  let st = stateOfSfen(P[0].sfen);
  GM.ST = [st];
  for (let i = 1; i <= GM.N; i++) GM.ST.push(st = stepState(st, P[i].move.usi, moverOf(i)));
  GM.ph = phasesOf(); GM.marks = MARKS_OF();
  setPieces(GM.ST[0], GM.me);
  const nm = (s) => esc(s === 's' ? gm.sente : gm.gote);
  $('oppn').innerHTML = `<i>${GM.me === 's' ? '☖' : '☗'}</i>${nm(flip(GM.me))}`;
  $('youn').innerHTML = `${nm(GM.me)}<i>${GM.me === 's' ? '☗' : '☖'}</i>`;
  $('yl').textContent = YOU(); $('ol').textContent = OPP();
}
const firstStop = () => { const m = GM.marks.find((x) => x.i > 30 && x.mine && x.k === 'bad') || GM.marks.find((x) => x.i > 30); return m ? m.i : GM.N; };

/* いま表示している局面: 本譜か分岐か */
function now() {
  const b = GM.br;
  if (b && b.at) { const e = b.line[b.at - 1]; return { st: e.st, turn: flip(e.side), last: e.usi, ja: e.ja, v: e.v, e }; }
  const p = b ? b.from : GM.ply, r = GM.P[p];
  return { st: GM.ST[p], turn: turnAt(p), last: p ? r.move.usi : null, ja: p ? r.move.ja : '開始局面', v: seen(p) ? mineV(r) : null, p };
}
/* その局面で挙げられる候補手（保存済みの解析だけ） */
function candsNow() {
  const b = GM.br, p = b ? (b.at ? -1 : b.from) : GM.ply;
  return p < 0 || !seen(p) ? [] : (GM.P[p].cands || []).slice(0, GM.g.an === 'pre' || GM.run && GM.run.kind === 'pre' ? 3 : 1);
}

/* ---------- 描画 ---------- */
function drawGame(how) {
  const v = now(), rty = GM.mode === 'retry';
  drawState(v.st, how || 'step');
  markLast(v.last);
  BD.el.setAttribute('aria-label', `${GM.br ? '分岐 ' : GM.ply + '手目 '}${v.ja}の局面`);
  SCR.dataset.mode = GM.br && !rty ? 'branch' : GM.mode;
  $('oppr').classList.toggle('on', v.turn !== GM.me); $('your').classList.toggle('on', v.turn === GM.me);
  drawRate(v); drawArrows(how === 'fast' ? [] : arrowsNow(v)); setTargets(GM.pick ? GM.pick.to : []);
  BD.prm.hidden = !GM.promo;
  if (how !== 'fast') { drawMove(v); drawCards(v); }
  else { $('mvn').textContent = GM.ply + '手目'; $('mvj').innerHTML = mv(v.ja); $('mvk').innerHTML = ''; }
  drawSun(how === 'fast'); drawEval(v);
}
function drawRate(v) {
  const has = v.v != null;
  if (has) { GM.lastW = wOf(v.v); setAir(restW(GM.lastW), GM.lapse ? 90 : 190); } else if (!GM.br) setAir(.5);
  const w = has ? GM.lastW : .5, a = Math.abs(v.v || 0), lv = a < 150 ? 0 : a < 450 ? 1 : a < 1000 ? 2 : a < 2000 ? 3 : 4;
  $('yp').innerHTML = has ? pct(w) + '<small>%</small>' : ''; $('op').innerHTML = has ? 100 - pct(w) + '<small>%</small>' : '';
  $('rate').classList.toggle('na', !has);
  $('rate').style.setProperty('--w', (w * 100).toFixed(1) + '%');
  $('vd').textContent = !has ? (GM.br ? 'この局面は未解析' : '未解析') : GM.ply === GM.N && !GM.br && GM.mode === 'view' ? '終局' : lv ? (v.v > 0 ? YOU() : OPP()) + 'が' + VERDICT[lv] : '互角';
}
function arrowsNow(v) {
  if (GM.pick) return [];
  if (GM.mode === 'retry') return GM.rty.hint ? [{ usi: GM.rty.best.usi, side: GM.me, cls: 'best' }] : [];
  const c = candsNow()[GM.sel || 0];
  if (c) return [{ usi: c.usi, side: v.turn, cls: v.turn === GM.me ? 'best' : 'opp' }];
  const b = GM.br, nx = b && b.line[b.at];
  return nx ? [{ usi: nx.usi, side: nx.side, cls: nx.side === GM.me ? 'best' : 'opp' }] : [];
}
function drawMove(v) {
  const b = GM.br, m = b ? null : markOf(GM.ply);
  $('mvn').textContent = b ? `分岐 ${b.at}手目` : GM.ply ? `${GM.ply}手目` : '対局のはじまり';
  $('mvj').innerHTML = mv(v.ja); $('mvk').innerHTML = badge(m);
  $('bprev').disabled = !b && GM.ply === 0; $('bnext').disabled = b ? b.at >= b.line.length : GM.ply >= GM.N;
  $('tpn').textContent = known() ? turnList().length : '';
  $('brk').hidden = !b; $('tpb').hidden = !!b;
}
function drawEval(v) {
  const p = GM.ply, el = $('evt');
  if (v.v == null) { el.innerHTML = GM.run ? '' : '<span>評価値はまだありません</span>'; return; }
  const from = !GM.br && p && seen(p - 1) ? fmtV(mineV(GM.P[p - 1])) + ' → ' : '';
  el.innerHTML = `<span>評価値</span> <b>${from}${fmtV(v.v)}</b>${v.e && v.e.depth ? `<span class="dp">深さ${v.e.depth}</span>` : ''}`;
}
const wTag = (w) => `<span class="wt"><i style="--p:${pct(w)}"></i>${pct(w)}%</span>`;
function pvText(c, n) { return (c.pv || []).slice(1, n || 6).map(mv).join(' '); }
function drawCards(v) {
  const el = $('cards'), b = GM.br, p = GM.ply, h = [];
  if (GM.mode === 'retry') { el.innerHTML = ''; return; }
  if (GM.run) { drawRun(); return; }
  if (!known() && !b) {
    el.innerHTML = `<div class="cd one"><p>解析すると霞が晴れて、形勢の流れが見えます。</p><button type="button" class="bt sun" data-a="analyze">この対局を解析する</button></div>`;
    return;
  }
  const mk = b ? null : markOf(p), best = !b && p ? (GM.P[p - 1].cands || [])[0] : null;
  if (mk && mk !== '好手' && best && best.usi !== GM.P[p].move.usi) {
    const mine = moverOf(p) === GM.me, ts = GM.P[p - 1].tsume;
    h.push(`<article class="cd alt"><header><b>${mine ? 'かわりの手' : '相手の最善'}</b>${ts ? `<span class="wt">${ts.len}手詰め</span>` : wTag(wOf(mineV(best)))}</header><strong>${mv(best.ja)}</strong><p>${pvText(best)}</p>
      <button type="button" class="go" data-a="${mine && GM.own ? 'retryone' : 'altline'}" data-v="${p}">${mine && GM.own ? '指し直す' : '盤で見る'}</button></article>`);
  }
  if (GM.rt && !b) h.push(`<article class="cd deep"><header><b>深く読んだ結果（深さ${GM.rt.depth}）</b>${wTag(wOf(GM.rt.v))}</header><strong>${mv(GM.rt.c.ja)}</strong><p>${pvText(GM.rt.c)}</p><button type="button" class="go" data-a="deep">終了</button></article>`);
  const cs = candsNow(), mine = v.turn === GM.me;
  cs.forEach((c, i) => {
    const played = !b && p < GM.N && GM.P[p + 1].move.usi === c.usi;
    h.push(`<article class="cd${mine ? '' : ' op'}" data-i="${i}"><header><b>${i ? `${i + 1}番目の候補` : mine ? 'おすすめの次の手' : '相手の最善の手'}</b>${wTag(wOf(mineV(c)))}</header><strong>${mv(c.ja)}${played ? '<small>本譜</small>' : ''}</strong><p>${pvText(c)}</p><button type="button" class="go" data-a="line" data-v="${i}">盤で進める</button></article>`);
  });
  if (b && b.at) {
    const e = b.line[b.at - 1], nx = b.line[b.at];
    if (nx) h.push(`<article class="cd${nx.side === GM.me ? '' : ' op'}"><header><b>読み筋の続き</b></header><strong>${mv(nx.ja)}</strong><p>${b.line.slice(b.at + 1, b.at + 6).map((x) => mv(x.ja)).join(' ')}</p><button type="button" class="go" data-a="next">次の手</button></article>`);
    else if (e.v == null) h.push(`<div class="cd one"><p>${paid() ? '読んでいます…' : 'ここから先の形勢は、有料プランのリアルタイム解析で確かめられます。'}</p>${paid() ? '' : '<button type="button" class="bt" data-a="sheet" data-v="plan">有料プランを見る</button>'}</div>`);
    else h.push(`<div class="cd one"><p>${e.depth ? `リアルタイム解析（深さ${e.depth}）` : '読み筋はここまでです'}。盤の駒を動かすと、続きを試せます。</p><button type="button" class="bt" data-a="leave">本譜に戻る</button></div>`);
  }
  if (!b && p === GM.N) {
    const r = resOf(GM.g), n = retryPlies(GM.g).length;
    h.push(`<div class="cd one"><p>${GM.N}手で${r === 'w' ? 'あなたの勝ち' : r === 'l' ? '相手の勝ち' : resText(GM.g)}（${esc(GM.g.end)}）</p>${n ? `<button type="button" class="bt sun" data-a="retry">${n}つの局面を指し直す</button>` : ''}</div>`);
  }
  el.innerHTML = h.join('');
  el.scrollLeft = 0; GM.sel = 0;
}

/* ---------- 山と海（形勢グラフ） ---------- */
const RG = { w: 393, h: 170, z: 80, x: () => 0, y: () => 0 };
function drawRidge() {
  const box = $('rdg'), W = box.clientWidth, H = box.clientHeight;
  if (!W || !H || !GM.g) return;
  const N = GM.N, px = 16, z = Math.round(H * .5), top = 20, bot = H - 20;
  Object.assign(RG, { w: W, h: H, z, x: (i) => px + (i / N) * (W - px * 2), y: (v) => z - (clamp(v, -CAP, CAP) / CAP) * (v > 0 ? z - top : bot - z) });
  /* 指し直しの間は、答えが透けないように、その先を描かない */
  const upTo = GM.mode === 'retry' ? GM.rty.ply - 1 : known() ? N : GM.run ? GM.run.done : -1;
  const vs = GM.P.slice(0, upTo + 1).map(mineV), pt = vs.map((v, i) => `${RG.x(i).toFixed(1)} ${RG.y(v).toFixed(1)}`);
  const area = pt.length ? `M${RG.x(0)} ${z}L${pt.join('L')}L${RG.x(upTo).toFixed(1)} ${z}Z` : '';
  /* 印は、自分が上、相手が下。近いものどうしは段をずらす */
  const lane = { u: [-99, -99], d: [-99, -99] };
  const ms = GM.marks.filter((m) => m.i <= upTo).map((m) => {
    const L = lane[m.mine ? 'u' : 'd'], x = RG.x(m.i), k = x - L[0] >= 17 ? 0 : 1;
    L[k] = x;
    const y = m.mine ? 9 + k * 17 : H - 9 - k * 17, cy = RG.y(mineV(GM.P[m.i]));
    return `<g class="mkk ${m.k}${m.mine ? '' : ' op'}"><path class="ld" d="M${x.toFixed(1)} ${(y + (m.mine ? 8 : -8)).toFixed(1)}V${cy.toFixed(1)}"/><g transform="translate(${x.toFixed(1)} ${y})"><circle r="7.5"/>${icon[m.k]}</g></g>`;
  }).join('');
  const ph = GM.ph.map(([n, a, b], k) => (k ? `<path class="pl" d="M${RG.x(a - .5).toFixed(1)} 18V${H - 18}"/>` : '') + `<text class="pt" x="${k ? (RG.x(a) + 5).toFixed(1) : px}" y="${z + 14}">${(RG.x(b) - RG.x(a)) > 40 ? n : ''}</text>`).join('');
  if (!box.firstChild) box.innerHTML = `<div class="sc"></div><div class="veil">${kasumi(MIST_COVER.slice(0, 7), 300, 100)}</div><div class="sunp"><b class="orb"></b></div>`;
  box.querySelector('.veil').hidden = GM.mode !== 'retry' && upTo >= N;
  box.firstChild.innerHTML = `<div class="water" style="top:${z}px">${[0, 1, 2, 3].map((k) => `<i style="top:${16 + k * k * 9 + k * 8}px;left:${[12, 56, 30, 64][k]}%;width:${[16, 22, 30, 18][k]}%"></i>`).join('')}</div>
    <svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true"><defs><clipPath id="cu"><rect width="${W}" height="${z}"/></clipPath><clipPath id="cd"><rect y="${z}" width="${W}" height="${H - z}"/></clipPath></defs>
      <path class="lu" d="${area}" clip-path="url(#cu)"/><path class="ldn" d="${area}" clip-path="url(#cd)"/><path class="zz" d="M0 ${z}H${W}"/>
      ${pt.length ? `<path class="eg" d="M${pt.join('L')}"/>` : ''}<g class="ax"><text x="4" y="${top + 4}">+3000</text><text x="4" y="${bot}">−3000</text>${ph}</g>${ms}</svg>`;
  box.setAttribute('aria-valuemax', N);
  const scr = SCR.getBoundingClientRect(), r = box.getBoundingClientRect();
  SCR.style.setProperty('--hz', (r.top - scr.top + z).toFixed(1) + 'px');
  RG.top = r.top - scr.top;
  drawSun();
}
function drawSun(fast) {
  const s = $('rdg').querySelector('.sunp');
  if (!s) return;
  const b = GM.br, p = b ? b.from : GM.ply, v = now().v, y = RG.y(v == null ? 0 : v), x = RG.x(p), up = v == null || v >= 0;
  s.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
  s.firstElementChild.className = `orb ${up ? 'sun' : 'moon'}`;
  const vl = $('rdg').querySelector('.veil'), upTo = GM.mode === 'retry' ? p : known() ? GM.N : GM.run ? GM.run.done : 0;
  vl.style.transform = `translateX(${(RG.x(upTo) + (upTo ? 8 : -20)).toFixed(1)}px)`;
  const t = p / GM.N;
  const sky = SCR.firstElementChild.style;
  sky.setProperty('--sx', x.toFixed(1) + 'px'); sky.setProperty('--sy', ((RG.top || 0) + y).toFixed(1) + 'px'); sky.setProperty('--drift', (-t * 46).toFixed(1) + 'px');
  /* 駒の影: 日は左からのぼり、右へ沈む。早送りの間は動かさない */
  if (!fast) BD.pcsEl.style.setProperty('--shx', lerp(5, -5, t).toFixed(1) + 'px');
  $('rdg').setAttribute('aria-valuenow', p); $('rdg').setAttribute('aria-valuetext', `${p}手目${v == null ? '' : `、${YOU()}の勝率${pct(wOf(v))}%`}`);
}

/* ---------- 手を進める・戻す ---------- */
function go(p, how, quiet) {
  p = clamp(p, 0, GM.N);
  const was = GM.br ? -9 : GM.ply;
  GM.br = null; GM.pick = null; GM.promo = null; GM.ply = p; GM.sel = 0;
  if (GM.rt) startDeep();
  const h = how || (Math.abs(p - was) === 1 ? 'step' : 'glide');
  drawGame(h);
  if (h === 'step' && !quiet && p > was) setTimeout(() => komaoto(), RM ? 0 : 210);
}
function step(d) {
  stopPlay();
  const b = GM.br;
  if (!b) { go(GM.ply + d); return; }
  if (b.at + d < 0 || (b.at === 0 && d < 0)) { leaveBranch(); return; }
  if (b.at + d > b.line.length) return;
  b.at += d; GM.pick = null;
  if (!b.at && !b.line.length) GM.br = null;
  drawGame('step');
  if (d > 0) setTimeout(() => komaoto(), 210);
}
function stopPlay() { clearTimeout(GM.play); GM.play = 0; cancelAnimationFrame(GM.lapse); GM.lapse = 0; $('bplay').innerHTML = ic('play') + '再生'; SCR.classList.remove('lapsing'); }
function stopAll() { stopPlay(); clearInterval(GM.runT); GM.run = null; GM.rt = null; clearInterval(GM.rtT); clearInterval(GM.brT); }
function play() {
  if (GM.play) { stopPlay(); return; }
  if (GM.br) leaveBranch();
  if (GM.ply >= GM.N) go(0, 'glide');
  $('bplay').innerHTML = ic('pause') + '停止';
  const one = () => { if (GM.ply >= GM.N) { stopPlay(); return; } go(GM.ply + 1, 'step'); GM.play = setTimeout(one, GM.marks.some((m) => m.i === GM.ply) ? 1500 : 520); };
  GM.play = setTimeout(one, 200);
}
/* 対局を開いたとき: 初手から最初の分かれ道までを、2秒弱の早送りで見せる。さわれば止まる */
function lapseTo(target, ms) {
  stopPlay();
  if (RM) { go(target, 'cut', true); return; }
  const from = GM.ply, t0 = performance.now();
  SCR.classList.add('lapsing');
  let lastP = from;
  const f = (t) => {
    const x = clamp((t - t0) / ms, 0, 1), e = x < .5 ? 2 * x * x : 1 - ((-2 * x + 2) ** 2) / 2, p = Math.round(lerp(from, target, e));
    if (p !== lastP) { lastP = p; GM.ply = p; drawGame('fast'); }
    if (x < 1) GM.lapse = requestAnimationFrame(f);
    else { stopPlay(); drawGame('step'); if (markOf(target) === '悪手') SCR.animate([{ translate: '0 0' }, { translate: '0 3px' }, { translate: '0 0' }], { duration: 240 }); }
  };
  GM.lapse = requestAnimationFrame(f);
}
function openGame(gm, o) {
  o = o || {};
  loadGame(gm);
  GM.ply = o.ply || 0;
  $('vgame').hidden = false; layoutGame();
  BD.pcsEl.classList.add('cut'); drawGame('cut'); drawRidge();
  void BD.el.offsetWidth; BD.pcsEl.classList.remove('cut');
  /* 盤の前に座ったところから、真上へ */
  if (!RM && !o.flat) $('bwrap').animate([{ transform: 'rotateX(56deg) scale(.82)' }, { transform: 'rotateX(48deg) scale(.86)', offset: .35 }, { transform: 'none' }], { duration: 1500, easing: 'cubic-bezier(.45,0,.2,1)' });
  if (o.run) { startRun(o.kind || 'pre'); return; }
  if (o.stay || !known()) return;
  setTimeout(() => { if (GM.g === gm && !GM.br && GM.mode === 'view' && !GM.play) lapseTo(o.to != null ? o.to : firstStop(), 1900); }, RM ? 0 : 420);
}
function layoutGame() {
  const W = SCR.clientWidth, H = $('vgame').clientHeight, fixed = $('gtop').offsetHeight + $('oppr').offsetHeight + $('your').offsetHeight + $('low').offsetHeight + $('evr').offsetHeight;
  if (W) sizeBoard(W, Math.max(200, H - fixed - (H < 700 ? 98 : 122)));
}

/* ---------- 分岐: 盤の上で、別の手を試す ---------- */
function brPush(usi, o) {
  const v = now(), b = GM.br || (GM.br = { from: GM.ply, at: 0, line: [] });
  b.line.length = b.at;
  const pos = posOf(v.st), side = v.turn, m = moveOfUsi(usi, '');
  m.ja = (o && o.ja) || jaOf(pos, side, m, v.last ? v.last.slice(2, 4) : null);
  const c = !b.at && candsNow().find((x) => x.usi === usi), e = { usi, ja: m.ja, side, st: stepState(v.st, usi, side), v: o && o.v != null ? o.v : c ? mineV(c) : null, prev: v.v };
  b.line.push(e); b.at++;
  return e;
}
function pvBranch(from, c) {
  stopPlay();
  GM.br = null; GM.pick = null; GM.ply = from;
  const v = mineV(c);
  c.pvUsi.forEach((u, i) => brPush(u, { ja: c.pv[i], v }));
  GM.br.at = 1;
  drawGame('step'); setTimeout(() => komaoto(), 210);
}
function leaveBranch() { clearInterval(GM.brT); const p = GM.br.from; GM.br = null; GM.pick = null; GM.promo = null; GM.ply = p; drawGame('glide'); }
/* 見本の解析にない手: リアルタイム解析のふるまいだけを見せる演出。数値は本物の解析ではない */
function simulate(e) {
  if (!paid()) return;
  clearInterval(GM.brT);
  let h = 17; for (const ch of e.usi + e.ja) h = (h * 33 + ch.charCodeAt(0)) >>> 0;
  const base = e.prev == null ? 0 : e.prev, dir = e.side === GM.me ? -1 : 1, goal = clamp(base + dir * (60 + (h % 420)), -2900, 2900);
  let d = 4;
  GM.brT = setInterval(() => {
    d += 2; e.depth = d; e.v = goal + ((h >> d) % 60 - 30) * (18 - d) / 14;
    const cur = GM.br && GM.br.line[GM.br.at - 1] === e;
    if (cur) { const v = now(); drawRate(v); drawEval(v); drawSun(); drawCards(v); }
    if (d >= 18 || !cur) clearInterval(GM.brT);
  }, 420);
}
function tapBoard(e) {
  if (GM.lapse) { const t = GM.ply; stopPlay(); go(t, 'step', true); return; }
  if (GM.run || GM.promo) { if (GM.promo && !e.target.closest('.prm')) { GM.promo = null; drawGame('cut'); } return; }
  if (GM.mode === 'retry' && GM.rty.done) return;
  stopPlay();
  const h = hitBoard(e), v = now(), pos = posOf(v.st), g = gridOf(pos);
  if (GM.pick && h && h.f && GM.pick.to.some(([f, r]) => f === h.f && r === h.r)) { drop(h.f, h.r); return; }
  const same = GM.pick && h && (h.hand ? GM.pick.hand === h.hand : GM.pick.f === h.f && GM.pick.r === h.r);
  let pick = null;
  if (!same && h && h.hand && h.side === v.turn) pick = { hand: h.hand, to: legalDrops(g, h.hand, v.turn) };
  else if (!same && h && h.f) { const c = g[h.r - 1][h.f - 1]; if (c && c.side === v.turn) pick = { f: h.f, r: h.r, c, to: legalFrom(g, h.f, h.r) }; }
  if (pick) tick();
  GM.pick = pick; showPick();
}
function showPick() {
  const p = GM.pick;
  BD.pcs.forEach((x, i) => { const s = BD.st[i]; x.el.classList.toggle('up', !!p && (p.hand ? !s.f && s.k === p.hand && s.side === now().turn : s.f === p.f && s.r === p.r && !!s.f)); });
  setTargets(p ? p.to : []); drawArrows(arrowsNow(now()));
}
function drop(f, r) {
  const p = GM.pick, to = toSq(f, r);
  if (p.hand) { played(p.hand + '*' + to); return; }
  const u = toSq(p.f, p.r) + to;
  if (canPromote(p.c, p.r, r)) {
    if (mustPromote(p.c, r)) { played(u + '+'); return; }
    GM.promo = u;
    BD.prm.hidden = false;
    BD.prm.innerHTML = `<button type="button" data-a="promo" data-v="+">${komaFace(KJP[p.c.k], true)}成る</button><button type="button" data-a="promo" data-v="">${komaFace(KFACE[p.c.k])}成らない</button>`;
    const w = BD.prm.offsetWidth, x = clamp((colOf(f) + .5) * BD.c - w / 2, -BD.c * .7, BD.c * 9.7 - w);
    BD.prm.style.transform = `translate(${x.toFixed(1)}px,${((rowOf(r) + (rowOf(r) > 4 ? -1.35 : 1.1)) * BD.h).toFixed(1)}px)`;
    return;
  }
  played(u);
}
function played(usi) {
  GM.pick = null; GM.promo = null; showPick();
  if (GM.mode === 'retry') { answer(usi); return; }
  const b = GM.br;
  if (b && b.line[b.at] && b.line[b.at].usi === usi) { step(1); return; }
  if (!b && GM.ply < GM.N && GM.P[GM.ply + 1].move.usi === usi) { step(1); toast('本譜と同じ手です'); return; }
  const e = brPush(usi);
  drawGame('step'); setTimeout(() => komaoto(), 210);
  if (e.v == null) simulate(e);
}

/* ---------- 指し直し: 自分の悪手の直前に戻って、もう一度考える ---------- */
function startRetry(list, at) {
  stopPlay(); closeSheet(); closeCoach();
  GM.rty = { list, i: at || 0, got: {} };
  GM.mode = 'retry'; GM.rt = null;
  $('rty').hidden = false; $('low').hidden = true;
  layoutGame(); askRetry();
}
function askRetry() {
  const R0 = GM.rty, p = R0.list[R0.i];
  Object.assign(R0, { ply: p, best: GM.P[p - 1].cands[0], ts: GM.P[p - 1].tsume, done: false, hint: 0, tried: null });
  GM.br = null; GM.pick = null; GM.ply = p - 1;
  drawRidge(); drawGame('glide'); drawRetry();
}
function drawRetry() {
  const q = GM.rty, w = pct(wOf(mineV(GM.P[q.ply - 1]))), wB = pct(wOf(mineV(GM.P[q.ply])));
  $('pips').innerHTML = q.list.map((p, i) => `<i class="${q.got[p] || ''}${i === q.i ? ' cur' : ''}"></i>`).join('');
  let h;
  if (q.tried === 'best') h = `<h3>見つけました</h3><p><b class="km">${mv(q.best.ja)}</b> が最善の手です。${q.ts ? `${q.ts.len}手詰めで、ここで勝ちが決まっていました。` : `勝率は${w}%のまま。本譜では${wB}%まで落ちていました。`}</p>`;
  else if (q.tried === 'good') h = `<h3>いい手です</h3><p>この手なら勝率は${q.tw}%。いちばんの手は、ほかにあります。</p>`;
  else if (q.tried === 'same') h = `<h3>本譜と同じ手です</h3><p>${q.ts ? '負けにはなりませんが、もっと早く勝てる手があります。' : `この手で勝率が ${w}% から ${wB}% に落ちました。${pvText({ pv: [''].concat(GM.P[q.ply].cands[0].pv) }, 3) ? `相手には ${mv(GM.P[q.ply].cands[0].ja)} があります。` : ''}`}</p>`;
  else if (q.tried === 'other') h = `<h3>候補にない手です</h3><p>解析が挙げた候補には入っていません。もう一度、考えてみましょう。</p>`;
  else if (q.tried === 'shown') h = `<h3>最善は <b class="km">${mv(q.best.ja)}</b></h3><p>${q.ts ? `${q.ts.len}手詰めです。` : `勝率は${w}%のままでした。`}読み筋は ${q.best.pv.map(mv).join(' ')}</p>`;
  else h = `<h3>${q.ts ? '詰みがあります' : 'あなたなら、どう指す？'}</h3><p>${q.ply}手目、あなたの番です。${q.hint ? '矢印の手を指してみましょう。' : q.ts ? `${q.ts.len}手で詰ませられます。最初の一手を指してください。` : `勝率は${w}%。盤の駒を動かして答えてください。`}</p>`;
  const end = q.tried === 'best' || q.tried === 'shown', last = q.i === q.list.length - 1;
  const a = end ? `<button type="button" class="bt" data-a="rtpv">読み筋を見る</button><button type="button" class="bt sun" data-a="rtnext">${last ? 'おわる' : 'つぎの局面'}</button>`
    : q.tried ? `<button type="button" class="bt" data-a="rtshow">答えを見る</button><button type="button" class="bt sun" data-a="rtagain">もう一度</button>`
      : `<button type="button" class="bt" data-a="rthint"${q.hint ? ' disabled' : ''}>ヒント</button><button type="button" class="bt" data-a="rtshow">答えを見る</button>`;
  $('rtb').innerHTML = `<div class="rtx ${q.tried === 'best' ? 'win' : ''}">${h}</div><div class="rta">${a}</div>`;
}
function answer(usi) {
  const q = GM.rty, cs = GM.P[q.ply - 1].cands, i = cs.findIndex((c) => c.usi === usi), same = GM.P[q.ply].move.usi === usi;
  GM.br = null;
  const e = brPush(usi, i >= 0 ? { ja: cs[i].ja, v: mineV(cs[i]) } : same ? { ja: GM.P[q.ply].move.ja, v: mineV(GM.P[q.ply]) } : null);
  q.tried = i === 0 ? 'best' : same ? 'same' : i > 0 ? 'good' : 'other'; q.hint = 0;
  if (i > 0) q.tw = pct(wOf(e.v));
  q.done = true;
  if (i === 0 && !q.got[q.ply]) { q.got[q.ply] = 'ok'; (GM.g.solved = GM.g.solved || {})[q.ply] = 1; }
  drawGame('step');
  if (i === 0) { setAir(1, 260); setTimeout(() => sunburst(), 260); }
  setTimeout(() => { komaoto(); }, 210);
  drawRetry(); drawRidge();
}
function sunburst() {
  if (RM) return;
  const s = document.createElement('div');
  s.className = 'burst'; s.innerHTML = Array.from({ length: 12 }, (_, i) => `<i style="rotate:${i * 30}deg"></i>`).join('');
  SCR.appendChild(s); setTimeout(() => s.remove(), 1100);
}
function endRetry() {
  const q = GM.rty, ok = q.list.filter((p) => q.got[p] === 'ok').length, back = q.list[q.i];
  GM.mode = 'view'; GM.rty = null; $('rty').hidden = true; $('low').hidden = false;
  layoutGame(); drawRidge(); go(back, 'glide', true);
  return [ok, q.list.length];
}

/* ---------- 解析: 霞が左から晴れていく ---------- */
function startRun(kind) {
  if (!DB.online) { toast('通信できません。解析には通信が必要です'); return; }
  stopAll(); GM.br = null;
  GM.run = { kind, done: 0, tick: 0, deep: 0, deepMax: Math.floor((GM.N + 1) * .1) };
  drawRidge(); go(0, 'glide', true);
  GM.runT = setInterval(() => {
    const r = GM.run;
    if (!r) return;
    if (r.done < GM.N) {
      r.done = Math.min(GM.N, r.done + 1); GM.ply = r.done;
      drawRidge(); drawGame('fast'); drawRun();
    } else if (kind === 'pre' && r.deep < r.deepMax) { if (r.tick++ % 5 === 0) { r.deep++; drawRun(); } } else finishRun();
  }, RM ? 15 : 62);
}
function drawRun() {
  const r = GM.run, two = r.done >= GM.N, a = two ? r.deep : r.done, b = two ? r.deepMax : GM.N;
  $('cards').innerHTML = `<div class="cd one run"><div><b>${two ? '勝負所を深く読んでいます' : '解析しています'}</b><span>${a} / ${b}${two ? '局面' : '手'}</span></div><i class="pg"><i style="width:${(a / Math.max(1, b)) * 100}%"></i></i><button type="button" class="bt sm" data-a="stoprun">中止</button></div>`;
}
function finishRun() {
  const k = GM.run.kind;
  clearInterval(GM.runT); GM.run = null; GM.g.an = k; GM.g._vals = null;
  if (paid()) { DB.usage.total++; if (k === 'pre') DB.usage.precise++; } else DB.usage.free++;
  drawRidge(); renderTabs();
  const n = retryPlies(GM.g).length;
  go(GM.N, 'glide', true);
  toast(n ? `霞が晴れました。指し直せる局面が${n}つあります` : '解析が終わりました', n ? { label: '指し直す', fn: () => startRetry(retryPlies(GM.g)) } : null);
}

/* 本譜を深く読む（有料のリアルタイム解析）。局面の移動に追従する */
function startDeep() {
  clearInterval(GM.rtT);
  const c = (GM.P[GM.ply].cands || [])[0];
  if (!c) { GM.rt = null; return; }
  GM.rt = { c, depth: 8, v: mineV(c) };
  GM.rtT = setInterval(() => { if (!GM.rt || GM.br) return; GM.rt.depth++; const h = $('cards').querySelector('.deep header b'); if (h) h.textContent = `深く読んだ結果（深さ${GM.rt.depth}）`; if (GM.rt.depth >= 24) clearInterval(GM.rtT); }, 700);
}
