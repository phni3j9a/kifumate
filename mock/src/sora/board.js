/* ---------- 盤: 40枚の駒を最初から最後まで同じ要素のまま動かす ----------
   局面の「差し替え」はしない。どの手数へ飛んでも、40枚それぞれが行き先まで滑る（持ち駒は駒台へ、
   成るときは裏返る）。state は [{ id, k, side, prom, f, r }]。持ち駒は f = 0。 */
const KOMA = 'M50 6L78 20 90 99 10 99 22 20Z';
const KFACE = { ...KJ, K: '玉' };
const HAND_ORDER = 'RBGSNLP';

function stateOfSfen(sfen) { return parseSfen(sfen).cells.map((c, id) => ({ id, k: c.k, side: c.side, prom: c.prom, f: c.f, r: c.r })); }
function stepState(st, usi, side) {
  const next = st.map((x) => x), [tf, tr] = sq(usi.slice(2, 4)), set = (i, o) => { next[i] = { ...next[i], ...o }; };
  if (usi[1] === '*') { set(st.findIndex((x) => !x.f && x.side === side && x.k === usi[0]), { f: tf, r: tr }); return next; }
  const [ff, fr] = sq(usi), ti = st.findIndex((x) => x.f === tf && x.r === tr), mi = st.findIndex((x) => x.f === ff && x.r === fr);
  if (ti >= 0) set(ti, { side, prom: false, f: 0, r: 0 });
  set(mi, { f: tf, r: tr, prom: st[mi].prom || usi.endsWith('+') });
  return next;
}
function posOf(st) {
  const hands = { s: {}, g: {} }, cells = [];
  for (const x of st) if (x.f) cells.push({ f: x.f, r: x.r, k: x.k, side: x.side, prom: x.prom }); else hands[x.side][x.k] = (hands[x.side][x.k] || 0) + 1;
  return { cells, hands };
}
const komaFace = (ch, red) => `<svg viewBox="0 0 100 108" aria-hidden="true"><path class="k2" d="${KOMA}" transform="translate(0 5)"/><path class="k1" d="${KOMA}"/><path class="k3" d="M50 6L22 20 10 99"/><text x="50" y="80"${red ? ' class="rd"' : ''}>${ch}</text></svg>`;

const BD = { el: null, pcs: [], st: null, flip: false, bot: 's', c: 36, h: 38 };
function buildBoard(el) {
  BD.el = el;
  const lines = [];
  for (let i = 1; i < 9; i++) lines.push(`M${i * 100} 0V900M0 ${i * 100}H900`);
  el.innerHTML = `<div class="slab"><i class="edge"></i><i class="top"></i></div>
    <div class="cf"></div><div class="cr"></div>
    <div class="gr"><svg class="ln" viewBox="0 0 900 900" preserveAspectRatio="none" aria-hidden="true"><path d="${lines.join('')}"/><rect width="900" height="900"/></svg>
      <i class="st" style="left:33.33%;top:33.33%"></i><i class="st" style="left:66.66%;top:33.33%"></i><i class="st" style="left:33.33%;top:66.66%"></i><i class="st" style="left:66.66%;top:66.66%"></i>
      <i class="hl fr" hidden></i><i class="hl to" hidden></i><div class="tg"></div></div>
    <div class="stand o"></div><div class="stand m"></div><div class="pcs"></div><svg class="arw" aria-hidden="true"></svg><div class="cnt"></div><div class="prm" hidden></div>`;
  const q = (s) => el.querySelector(s);
  Object.assign(BD, { pcsEl: q('.pcs'), cf: q('.cf'), cr: q('.cr'), fr: q('.hl.fr'), to: q('.hl.to'), tg: q('.tg'), arw: q('.arw'), cnt: q('.cnt'), prm: q('.prm'), so: q('.stand.o'), sm: q('.stand.m') });
}
function setPieces(st0, bot) {
  BD.bot = bot; BD.flip = bot === 'g'; BD.st = null;
  BD.pcsEl.innerHTML = st0.map((x) => `<div class="pc" data-k="${x.k}"><i class="sh"><svg viewBox="0 0 100 108"><path d="${KOMA}"/></svg></i><div class="bd"><div class="f1">${komaFace(x.k === 'K' && x.side !== bot ? '王' : KFACE[x.k])}</div>${KJP[x.k] ? `<div class="f2">${komaFace(KJP[x.k], true)}</div>` : ''}</div></div>`).join('');
  BD.pcs = [...BD.pcsEl.children].map((el, i) => ({ el, bd: el.lastElementChild, k: st0[i].k, key: '' }));
  const fs = [9, 8, 7, 6, 5, 4, 3, 2, 1], rs = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  BD.cf.innerHTML = (BD.flip ? fs.reverse() : fs).map((n) => `<i>${n}</i>`).join('');
  BD.cr.innerHTML = (BD.flip ? rs.reverse() : rs).map((n) => `<i>${KAN[n]}</i>`).join('');
}
const colOf = (f) => (BD.flip ? f - 1 : 9 - f), rowOf = (r) => (BD.flip ? 9 - r : r - 1);
/* 駒台の上での位置（マス単位）。相手は左上、自分は右下。向かい合って座った並びのまま */
function handSpots(st) {
  const spots = {}, counts = [];
  for (const mine of [false, true]) {
    let slot = 0;
    for (const k of HAND_ORDER) {
      const ids = st.filter((x) => !x.f && (x.side === BD.bot) === mine && x.k === k).map((x) => x.id);
      if (!ids.length) continue;
      const y = mine ? 8 - slot * .92 : slot * .92, x = mine ? BD.sr : BD.sl;
      ids.forEach((id, n) => { spots[id] = [x, y - Math.min(n, 2) * .05, n]; });
      if (ids.length > 1) counts.push([x, y, ids.length, mine]);
      slot++;
    }
  }
  return [spots, counts];
}
/* how: 'step' 1手（音と持ち上げつき） / 'glide' 離れた手数へ / 'fast' 早送り / 'cut' 動かさない */
function drawState(st, how) {
  const prev = BD.st, [spots, counts] = handSpots(st), dur = RM || how === 'cut' ? 0 : how === 'step' ? 300 : how === 'fast' ? 190 : 430;
  if (BD.dur !== dur) { BD.dur = dur; BD.pcsEl.style.setProperty('--dur', dur + 'ms'); }
  st.forEach((x, i) => {
    const p = BD.pcs[i], hand = !x.f, [cx, cy, z] = hand ? spots[i] : [colOf(x.f), rowOf(x.r), 0], mine = x.side === BD.bot;
    const key = `${cx.toFixed(2)},${cy.toFixed(2)},${x.prom},${mine},${hand}`;
    if (key === p.key && how !== 'cut') return;
    const moved = p.key !== '' && prev && how === 'step';
    p.key = key;
    p.el.style.transform = `translate3d(${(cx * BD.c).toFixed(1)}px,${(cy * BD.h).toFixed(1)}px,0) scale(${hand ? .78 : 1})`;
    p.el.className = `pc${mine ? '' : ' op'}${x.prom ? ' pr' : ''}${hand ? ' hd' : ''}`;
    p.el.style.zIndex = hand ? 2 + z : moved ? 9 : 1;
    if (moved && !hand && dur) p.bd.animate([{ scale: 1 }, { scale: 1.2, offset: .4 }, { scale: 1.12, offset: .72 }, { scale: 1 }], { duration: dur + 40, easing: 'ease-out' });
  });
  const kinds = (mine) => new Set(st.filter((x) => !x.f && (x.side === BD.bot) === mine).map((x) => x.k)).size;
  [[BD.so, false], [BD.sm, true]].forEach(([el, mine]) => { const n = Math.max(2, kinds(mine)) + ''; if (el.dataset.n !== n) { el.dataset.n = n; el.style.setProperty('--kn', n); } });
  BD.cnt.innerHTML = counts.map(([x, y, n, mine]) => `<b class="${mine ? 'm' : 'o'}" style="transform:translate(${(x * BD.c).toFixed(1)}px,${(y * BD.h).toFixed(1)}px)">${n}</b>`).join('');
  BD.st = st;
}
function sizeBoard(w, maxH) {
  /* 盤9マス＋左右の駒台（各0.9マス弱）＋右の段の文字と余白 */
  const c = Math.min((w - 21) / 10.78, (maxH - 26) / 9 / 1.07), h = Math.round(c * 1.07 * 10) / 10;
  Object.assign(BD, { c, h, sl: -1.02, sr: 9.02 + 11 / c });
  const st = BD.el.style;
  st.setProperty('--c', c + 'px'); st.setProperty('--h', h + 'px');
  st.setProperty('--gx', ((w - (c * 10.78 + 11)) / 2 + c * .9).toFixed(1) + 'px');
  st.height = (h * 9 + 26).toFixed(1) + 'px';
  if (BD.st) drawState(BD.st, 'cut');
}
function markLast(mvUsi) {
  const put = (el, s) => { if (!s) { el.hidden = true; return; } const [f, r] = sq(s); el.hidden = false; el.style.transform = `translate(${colOf(f) * 100}%,${rowOf(r) * 100}%)`; };
  put(BD.to, mvUsi ? mvUsi.slice(2, 4) : null);
  put(BD.fr, mvUsi && mvUsi[1] !== '*' ? mvUsi.slice(0, 2) : null);
}
/* 矢印。駒打ちは駒台から伸ばす */
function arrowPath(usi, side, st) {
  const c = BD.c, h = BD.h, [tf, tr] = sq(usi.slice(2, 4)), tx = (colOf(tf) + .5) * c, ty = (rowOf(tr) + .5) * h;
  let fx, fy;
  if (usi[1] === '*') {
    const x = st.find((y) => !y.f && y.side === side && y.k === usi[0]), sp = x && handSpots(st)[0][x.id];
    [fx, fy] = sp ? [(sp[0] + .5) * c, (sp[1] + .5) * h] : [tx, ty + 2 * h];
  } else { const [ff, fr] = sq(usi); fx = (colOf(ff) + .5) * c; fy = (rowOf(fr) + .5) * h; }
  const dx = tx - fx, dy = ty - fy, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, px = -uy, py = ux;
  const a = c * .1, b = c * .16, hw = c * .36, hl = c * .46, s = Math.min(c * .3, L * .2), e = L + c * .12;
  const P2 = (t, o) => `${(fx + ux * t + px * o).toFixed(1)} ${(fy + uy * t + py * o).toFixed(1)}`;
  return `M${P2(s, a)}L${P2(e - hl, b)}L${P2(e - hl, hw)}L${P2(e, 0)}L${P2(e - hl, -hw)}L${P2(e - hl, -b)}L${P2(s, -a)}Z`;
}
function drawArrows(list) { BD.arw.innerHTML = (list || []).map((a) => `<path class="${a.cls}" d="${arrowPath(a.usi, a.side, BD.st)}"/>`).join(''); }
function setTargets(list) { BD.tg.innerHTML = (list || []).map(([f, r]) => `<i class="${BD.st.some((x) => x.f === f && x.r === r) ? 'cap' : ''}" style="transform:translate(${colOf(f) * 100}%,${rowOf(r) * 100}%)"></i>`).join(''); }
/* 盤をさわった位置 → 升か、自分側・相手側の持ち駒 */
function hitBoard(e) {
  const g = BD.pcsEl.getBoundingClientRect(), x = (e.clientX - g.left) / BD.c, y = (e.clientY - g.top) / BD.h;
  if (x >= 0 && x < 9 && y >= 0 && y < 9) { const cx = Math.floor(x), cy = Math.floor(y); return { f: BD.flip ? cx + 1 : 9 - cx, r: BD.flip ? 9 - cy : cy + 1 }; }
  const [spots] = handSpots(BD.st);
  for (const p of BD.st) { const s = spots[p.id]; if (s && x >= s[0] - .1 && x < s[0] + 1.1 && y >= s[1] && y < s[1] + 1) return { hand: p.k, side: p.side }; }
  return null;
}

/* 小さな盤（解説・取り込みの確認用）。box: [左の筋, 右の筋, 上の段, 下の段] */
function miniBoard(st, o) {
  const [fl, fr, rt, rb] = o.box || [9, 1, 1, 9], fx = !!o.flip, W = fl - fr + 1, H = rb - rt + 1;
  const X = (f) => (fx ? f - fr : fl - f) * 100, Y = (r) => (fx ? rb - r : r - rt) * 107, lines = [];
  for (let i = 1; i < W; i++) lines.push(`M${i * 100} 0V${H * 107}`);
  for (let i = 1; i < H; i++) lines.push(`M0 ${i * 107}H${W * 100}`);
  const pcs = st.filter((x) => x.f && x.f <= fl && x.f >= fr && x.r >= rt && x.r <= rb).map((x) => {
    const up = (x.side === 'g') === fx;
    return `<g transform="translate(${X(x.f)} ${Y(x.r)})${up ? '' : ' rotate(180 50 53.5)'}" class="${up ? '' : 'op'}"><path class="k2" d="${KOMA}" transform="translate(0 4)"/><path class="k1" d="${KOMA}"/><text x="50" y="80"${x.prom ? ' class="rd"' : ''}>${x.prom ? KJP[x.k] : KFACE[x.k]}</text></g>`;
  }).join('');
  let ar = '';
  if (o.arrow) {
    const [tf, tr] = sq(o.arrow.slice(2, 4)), tx = X(tf) + 50, ty = Y(tr) + 53;
    ar = `<rect class="tgt" x="${X(tf) + 3}" y="${Y(tr) + 3}" width="94" height="101" rx="10"/>`;
    if (o.arrow[1] !== '*') {
      const [ff, r0] = sq(o.arrow), a = X(ff) + 50, b = Y(r0) + 53, L = Math.hypot(tx - a, ty - b), ux = (tx - a) / L, uy = (ty - b) / L;
      ar += `<path class="ar" d="M${a + ux * 34} ${b + uy * 34}L${tx - ux * 40} ${ty - uy * 40}"/><path class="ah" d="M${tx + ux * 10} ${ty + uy * 10}L${tx - ux * 40 - uy * 34} ${ty - uy * 40 + ux * 34}L${tx - ux * 40 + uy * 34} ${ty - uy * 40 - ux * 34}Z"/>`;
    }
  }
  return `<svg class="mb" viewBox="-6 -6 ${W * 100 + 12} ${H * 107 + 12}" role="img" aria-label="${o.label || '局面図'}"><rect class="wd" x="-6" y="-6" width="${W * 100 + 12}" height="${H * 107 + 12}" rx="14"/><path class="gl" d="${lines.join('')}"/><rect class="bx" width="${W * 100}" height="${H * 107}"/>${pcs}${ar}</svg>`;
}
/* 指し手のまわり5×4マスを切り取る */
function cropAround(usi) {
  const [f, r] = sq(usi.slice(2, 4)), src = usi[1] !== '*' ? sq(usi) : [f, r];
  const cf = Math.round((f + src[0]) / 2), cr = Math.round((r + src[1]) / 2), fr = clamp(cf - 2, 1, 5), rt = clamp(cr - 2, 1, 6);
  return [fr + 4, fr, rt, rt + 3];
}

/* ---------- 駒音: その場で合成する（音声ファイルなし） ---------- */
const SND = { on: true, ctx: null };
function komaoto(soft) {
  if (!SND.on) return;
  try {
    const C = SND.ctx || (SND.ctx = new (window.AudioContext || window.webkitAudioContext)()), t = C.currentTime, out = C.createGain();
    if (C.state === 'suspended') C.resume();
    out.gain.value = soft ? .1 : .34; out.connect(C.destination);
    const nb = C.createBuffer(1, C.sampleRate * .03, C.sampleRate), d = nb.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (C.sampleRate * .0035));
    const n = C.createBufferSource(), bp = C.createBiquadFilter();
    n.buffer = nb; bp.type = 'bandpass'; bp.frequency.value = 2600; bp.Q.value = .8; n.connect(bp).connect(out); n.start(t);
    for (const [fq, g, dc] of [[930, .55, .045], [1720, .3, .028], [410, .4, .07]]) {
      const o = C.createOscillator(), a = C.createGain();
      o.frequency.setValueAtTime(fq * (.98 + Math.random() * .04), t); a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(.001, t + dc);
      o.connect(a).connect(out); o.start(t); o.stop(t + dc + .02);
    }
  } catch (e) { SND.on = false; }
}
const tick = () => { try { navigator.vibrate && navigator.vibrate(6); } catch (e) { /* 端末が対応していない */ } };
