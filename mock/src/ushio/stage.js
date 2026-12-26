/* ---------- the stage: the board standing in the tide ----------
   Two full-size fields carry the same grid, one in the opponent's blue and one in the user's yellow;
   names and buttons stand in front of both. The yellow one is clipped along the waterline, so everything drawn on it changes
   colour exactly where the water reaches. The waterline is the win rate. */
/* the pieces in hand stand in a column on either side of the board: the opponent's at the upper left, the user's at the lower
   right. The names are one line each, above and below. All the height that is left goes to the graph.
   tr: where the two stands begin, hs: from one piece in hand to the next, nm: the line of a name */
const U = { x: 41, y: 34, cw: 40, ch: 43.5, w: 450, h: 450, tr: [4, 413], tw: 33, hs: 41, nm: 20 };
const HAND = 'RBGSNLP';

/* a spring for the level, plus waves that swell with the change and die away */
class Tide {
  constructor(draw) { this.cb = draw; this.l = null; this.to = 0; this.v = 0; this.a = 0; this.t = 0; this.raf = 0; }
  set(y, still) {
    this.to = y;
    if (this.l === null || still || RM.matches) { this.l = y; this.v = 0; this.a = 0; this.cb(this.l, 0, this.t); return; }
    this.a = Math.min(24, this.a + Math.abs(y - this.l) * .085);
    this.run();
  }
  run() {
    if (this.raf) return;
    let last = performance.now();
    const f = (now) => {
      const dt = Math.min(.032, (now - last) / 1000); last = now;
      this.v += ((this.to - this.l) * 95 - this.v * 13) * dt; this.l += this.v * dt;
      this.a *= Math.exp(-dt * 1.25); this.t += dt;
      if (Math.abs(this.to - this.l) < .3 && Math.abs(this.v) < 3 && this.a < .35) { this.l = this.to; this.a = 0; this.v = 0; this.raf = 0; } else this.raf = requestAnimationFrame(f);
      this.cb(this.l, this.a, this.t);
    };
    this.raf = requestAnimationFrame(f);
  }
}
/* the curve --ez of the style sheet, for what has to be drawn frame by frame beside a transition */
function easeAt(x) {
  const [a, b, c, d] = [.22, .9, .28, 1], at = (p, q, t) => 3 * p * t * (1 - t) ** 2 + 3 * q * t * t * (1 - t) + t ** 3;
  let lo = 0, hi = 1;
  for (let i = 0; i < 20; i++) { const m = (lo + hi) / 2; if (at(a, c, m) < x) lo = m; else hi = m; }
  return x <= 0 ? 0 : x >= 1 ? 1 : at(b, d, lo);
}
const waveAt = (x, y, a, t, ph = 0) => y + a * (Math.sin(x * .016 + t * 4.2 + ph) * .62 + Math.sin(x * .031 - t * 5.6 + ph * 2) * .38);
function wavePath(W, H, y, a, t, ph = 0, close = true) {
  let d = '';
  for (let x = 0; x <= W + 7; x += 8) d += (d ? 'L' : 'M') + x + ' ' + waveAt(x, y, a, t, ph).toFixed(1);
  return close ? `${d}L${W + 8} ${H}L0 ${H}Z` : d;
}

/* ---------- pieces keep their identity through the whole game, so every step can be animated ---------- */
/* where a piece in hand may be put: a pawn may not be dropped to give mate */
function dropsOf(g, k, side) {
  const l = legalDrops(g, k, side), foe = flip(side), e = k === 'P' && kingOf(g, foe), r = e && e[1] + (side === 's' ? 1 : -1);
  if (!e || !l.some(([a, b]) => a === e[0] && b === r)) return l;
  g[r - 1][e[0] - 1] = { k, side, prom: false };
  let out = false;
  for (let y = 1; y <= 9 && !out; y++) for (let x = 1; x <= 9 && !out; x++) { const c = g[y - 1][x - 1]; out = !!c && c.side === foe && legalFrom(g, x, y).length > 0; }
  g[r - 1][e[0] - 1] = null;
  return out ? l : l.filter(([a, b]) => a !== e[0] || b !== r);
}
const startState = (sfen) => parseSfen(sfen).cells.map((c) => ({ k: c.k, side: c.side, f: c.f, r: c.r, prom: c.prom, hand: false }));
function play(st, usi, side) {
  const n = st.slice(), [tf, tr] = sq(usi.slice(2, 4));
  if (usi[1] === '*') {
    const i = n.findIndex((p) => p.hand && p.side === side && p.k === usi[0]);
    n[i] = { ...n[i], hand: false, f: tf, r: tr, prom: false };
  } else {
    const [ff, fr] = sq(usi.slice(0, 2)), hit = n.findIndex((p) => !p.hand && p.f === tf && p.r === tr), i = n.findIndex((p) => !p.hand && p.f === ff && p.r === fr);
    if (hit >= 0) n[hit] = { ...n[hit], hand: true, side, prom: false, f: 0, r: 0 };
    n[i] = { ...n[i], f: tf, r: tr, prom: n[i].prom || usi.endsWith('+') };
  }
  return n;
}
function posOf(st) {
  const cells = [], hands = { s: {}, g: {} };
  for (const p of st) { if (p.hand) hands[p.side][p.k] = (hands[p.side][p.k] || 0) + 1; else cells.push({ f: p.f, r: p.r, k: p.k, side: p.side, prom: p.prom }); }
  return { cells, hands };
}

const Stage = {
  bottom: 's', st: null, w: 50, s: 1, p: 0, top: 0, el: null, nodes: [],
  init() {
    const lines = Array.from({ length: 8 }, (_, i) => `M${U.x + (i + 1) * U.cw} ${U.y}v${U.ch * 9}M${U.x} ${U.y + (i + 1) * U.ch}h${U.cw * 9}`).join('');
    const dots = [[3, 3], [6, 3], [3, 6], [6, 6]].map(([a, b]) => `<circle cx="${U.x + a * U.cw}" cy="${U.y + b * U.ch}" r="2.600"/>`).join('');
    const field = (c) => `<div class="fld ${c}">
      <svg class="gauge"></svg>
      <div class="ug"><svg class="grid" viewBox="0 0 ${U.w} ${U.h}"><rect x="${U.x}" y="${U.y}" width="${U.cw * 9}" height="${U.ch * 9}" rx="9"/><path d="${lines}"/>${dots}<g class="co"></g><rect class="ty"/><rect class="ty"/></svg></div></div>`;
    $('#stage').innerHTML = `${field('opp')}<div class="fld mid"></div>${field('own')}<svg class="foam"><path/><path/></svg>
      <div class="ug"><div class="nm no" data-nm="o"></div><div class="nm ny" data-nm="y"></div></div>
      <div class="hd"><span class="hb">${ic('back')}</span><span class="ht" data-nm="t"></span><span class="hb">${ic('more')}</span></div>
      <div class="ug" id="ugp"><div class="hls"></div><div class="pcs"></div><svg class="arr" viewBox="0 0 ${U.w} ${U.h}"></svg><div class="dots"></div><div class="pro" hidden></div></div>
      <button type="button" class="hit hl-b" data-a="back" aria-label="戻る"></button><button type="button" class="hit hl-m" data-a="gmenu" aria-label="メニュー"></button>`;
    this.el = $('#stage');
    this.tide = new Tide((l, a, t) => this.paint(l, a, t));
    const box = $('.pcs', this.el);
    for (let i = 0; i < 40; i++) {
      const d = document.createElement('div');
      d.className = 'pc'; d.innerHTML = `<svg viewBox="0 0 40 43.500"><path class="sh" d="${PCD}"/><path class="fc" d="${PCD}"/></svg><b></b>`;
      box.append(d); this.nodes.push(d);
    }
    for (const s of ['s', 'g']) for (const k of HAND) { const c = document.createElement('i'); c.className = 'cnt'; c.dataset.k = s + k; box.append(c); }
    $('#ugp').addEventListener('click', (e) => this.tap(e));
  },
  say(k, html) { for (const n of $$(`[data-nm="${k}"]`, this.el)) if (n._h !== html) { n._h = html; n.innerHTML = html; } },
  xy(f, r) { const b = this.bottom === 's'; return [U.x + (b ? 9 - f : f - 1) * U.cw, U.y + (b ? r - 1 : 9 - r) * U.ch]; },
  /* where each piece in hand stands, rook first, pawns last: the opponent's from the top down, the user's down to the last rank */
  slots(st) {
    const out = {};
    for (const s of ['s', 'g']) {
      const ks = [...HAND].filter((k) => st.some((p) => p.hand && p.side === s && p.k === k)), own = s === this.bottom, x = U.tr[+own] + U.tw / 2 - U.cw / 2, y = own ? U.y + U.ch * 9 - ks.length * U.hs - 4 : U.y + 4;
      ks.forEach((k, i) => { out[s + k] = [x, y + i * U.hs - 1]; });
    }
    return out;
  },
  place(st, last) {
    this.st = st;
    const sl = this.slots(st), n = {};
    this.lastTo = last ? last.to : null;
    st.forEach((p, i) => {
      const d = this.nodes[i], own = p.side === this.bottom, sz = SZ[p.k], b = d.lastChild, t = face(p, this.bottom);
      let x, y, s = sz;
      if (p.hand) { [x, y] = sl[p.side + p.k]; s = .86; n[p.side + p.k] = (n[p.side + p.k] || 0) + 1; } else [x, y] = this.xy(p.f, p.r);
      d.style.transform = `translate(${x}px,${y}px) rotate(${own ? 0 : 180}deg) scale(${s})`;
      if (b.textContent !== t) b.textContent = t;
      d.className = `pc ${own ? 'a' : 'b'}${p.prom ? ' pr' : ''}${last && !p.hand && last.to === toSq(p.f, p.r) ? ' last' : ''}`;
    });
    for (const c of $$('.cnt', this.el)) { const k = c.dataset.k, v = n[k]; c.hidden = !(v > 1); if (v > 1) { c.textContent = v; c.style.transform = `translate(${sl[k][0] + 23}px,${sl[k][1] + (k[0] === this.bottom ? 28 : -1)}px)`; } }
    this.stands(sl);
    let h = '';
    if (last) { for (const q of [last.from, last.to]) if (q) { const [x, y] = this.xy(...sq(q)); h += `<i class="${q === last.to ? 'to' : 'fr'}" style="transform:translate(${x}px,${y}px)"></i>`; } }
    $('.hls', this.el).innerHTML = h;
    this.arrow(null); this.badge(null); this.dots(null);
  },
  /* a stand is as long as it has to be; without pieces there is none */
  stands(sl) {
    for (const g of $$('.grid', this.el)) $$('.ty', g).forEach((r, own) => {
      const n = Object.keys(sl).filter((k) => (k[0] === this.bottom) === !!own).length, h = n * U.hs + 8;
      if (r._n === n) return;
      r._n = n; r.style.display = n ? '' : 'none';
      for (const [a, v] of Object.entries({ x: U.tr[own], y: own ? U.y + U.ch * 9 - h : U.y, width: U.tw, height: h, rx: 9 })) r.setAttribute(a, v);
    });
  },
  /* a stamp on the piece that just moved */
  badge(m) {
    $$('.bdg', this.el).forEach((x) => x.remove());
    if (!m || !this.lastTo) return;
    const [x, y] = this.xy(...sq(this.lastTo)), d = document.createElement('span');
    d.className = 'bdg'; d.style.transform = `translate(${x + 23}px,${y - 7}px)`; d.innerHTML = stamp(m); $('.pcs', this.el).append(d);
  },
  /* where a move starts and where it lands; null when the piece is not in hand */
  ends(usi, side) {
    const c = ([x, y]) => [x + U.cw / 2, y + U.ch / 2], h = usi[1] === '*' ? this.slots(this.st)[side + usi[0]] : null;
    return usi[1] === '*' && !h ? null : [h ? c(h) : c(this.xy(...sq(usi.slice(0, 2)))), c(this.xy(...sq(usi.slice(2, 4))))];
  },
  /* the outline of an arrow for one move; k0: how thick */
  arrowD(usi, side, k0 = 1) {
    const e = this.ends(usi, side);
    if (!e) return '';
    const [fr, to] = e, dx = to[0] - fr[0], dy = to[1] - fr[1], L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, tip = [to[0] - ux * 7, to[1] - uy * 7], nk = [tip[0] - ux * 17, tip[1] - uy * 17];
    const p = (q, k, o) => `${(q[0] + ux * o - uy * k * k0).toFixed(1)} ${(q[1] + uy * o + ux * k * k0).toFixed(1)}`;
    return `M${p(fr, 3.5, 6)}L${p(nk, 4.5, 0)}L${p(nk, 13, -2)}L${p(tip, 0, 2)}L${p(nk, -13, -2)}L${p(nk, -4.5, 0)}L${p(fr, -3.5, 6)}Z`;
  },
  arrow(usi, side, soft) { const d = usi ? this.arrowD(usi, side) : ''; $('.arr', this.el).innerHTML = d && `<path class="${soft ? 'soft' : ''}" d="${d}"/>`; },
  /* up to three at once: the chosen move in full colour, the others thin and pale. Each has its rank where it lands;
     moves that land on the same square wear it on the way there */
  arrows(l, side) {
    const same = (x) => l.filter((y) => y.usi.slice(2, 4) === x.usi.slice(2, 4)).length > 1;
    $('.arr', this.el).innerHTML = l.map((x, i) => ({ ...x, i })).sort((p, q) => p.on - q.on).map((x) => {
      const e = this.ends(x.usi, side);
      if (!e) return '';
      const [f, t] = e, k = .28 + x.i * .06, [a, b] = same(x) ? [f[0] + (t[0] - f[0]) * k, f[1] + (t[1] - f[1]) * k] : [t[0] - U.cw / 2 + 4, t[1] - U.ch / 2 + 5];
      return `<path class="${x.on ? 'soft' : 'alt3'}" d="${this.arrowD(x.usi, side, x.on ? 1 : .6)}"/>${l.length > 1 ? `<g class="rkd${x.on ? ' on' : ''}" transform="translate(${a.toFixed(1)} ${b.toFixed(1)})"><g><circle r="8.500"/><text y="4">${x.i + 1}</text></g></g>` : ''}`;
    }).join('');
  },
  dots(list) {
    $('.dots', this.el).innerHTML = (list || []).map(([f, r]) => { const [x, y] = this.xy(f, r), hit = this.st.some((p) => !p.hand && p.f === f && p.r === r); return `<i class="${hit ? 'hit' : ''}" style="left:${x}px;top:${y}px"></i>`; }).join('');
    if (!list) $$('.pc.pick', this.el).forEach((n) => n.classList.remove('pick'));
  },
  level(w, still) { this.w = w; this.tide.set(this.yOf(w), still); document.documentElement.style.setProperty('--sea', w.toFixed(1) + '%'); },
  yOf(w) { return w >= 50 ? this.y50 - (w - 50) / 50 * (this.y50 + 26) : this.y50 + (50 - w) / 50 * (this.H - this.y50 + 26); },
  wOf(y) { return y <= this.y50 ? 50 + (this.y50 - y) / (this.y50 + 26) * 50 : 50 - (y - this.y50) / (this.H - this.y50 + 26) * 50; },
  paint(l, a, t) {
    const W = this.W, H = this.H + 40;
    $('.fld.own', this.el).style.clipPath = `path('${wavePath(W, H, l, a, t)}')`;
    const mid = $('.fld.mid', this.el);
    mid.style.clipPath = `path('${wavePath(W, H, l - a * .7, a * 1.25, t * .8, 1.9)}')`;
    const d = wavePath(W, H, l, a, t, 0, false);
    for (const f of $$('.foam path', this.el)) f.setAttribute('d', d);
    /* the figure in the panel rolls with the water */
    const n = $('#pcn');
    if (n) n.firstChild.data = clamp(Math.round(!this.tide || Math.abs(l - this.tide.to) < .3 ? this.w : this.wOf(l)), 0, 100);
  },
  /* the height the stage would like to have: the board as wide as the screen allows */
  want: () => U.h * (PH.clientWidth - 2) / U.w,
  /* p: 0 = the board fills the stage, 1 = the panel is pulled up and the board steps back; when it gets small, the two lines
     with the names make way */
  layout(H, consoleTop, p, still) {
    this.W = PH.clientWidth; this.p = p;
    const hd = $('.hd', this.el).offsetHeight, room = consoleTop - hd - 4;
    const k = clamp((.7 - room / U.h) / .08, 0, 1), h = U.h - 2 * U.nm * k;
    this.s = Math.min((this.W - 2) / U.w, room / h);
    const x = (this.W - U.w * this.s) / 2, y = hd + Math.max(0, (room - h * this.s) / 2) - U.nm * k * this.s;
    const to = [consoleTop + 24, y + (U.y + U.ch * 4.5) * this.s];
    for (const g of $$('.ug', this.el)) g.style.transform = `translate(${x}px,${y}px) scale(${this.s})`;
    this.el.classList.toggle('far', k > 0);
    cancelAnimationFrame(this.geo);
    if (still || RM.matches || this.H == null || Math.abs(to[0] - this.H) + Math.abs(to[1] - this.y50) < 1) { this.shape(...to); this.tide.set(this.yOf(this.w), still); return; }
    /* the water goes along with the board: while the board changes its size, the win rate stays what it is */
    const fr = [this.H, this.y50], t0 = performance.now();
    this.tide.a = Math.min(24, this.tide.a + 5);
    const f = (now) => {
      const t = clamp((now - t0) / 420, 0, 1), k = easeAt(t), w = this.wOf(this.tide.l);
      this.shape(fr[0] + (to[0] - fr[0]) * k, fr[1] + (to[1] - fr[1]) * k);
      this.tide.l = this.yOf(w); this.tide.to = this.yOf(this.w); this.paint(this.tide.l, this.tide.a, this.tide.t);
      if (t < 1) this.geo = requestAnimationFrame(f);
    };
    f(t0); this.tide.run();
  },
  /* the height of the stage and the line of 50%, which everything about the water is measured from */
  shape(H, y50) {
    this.H = H; this.y50 = y50; this.el.style.height = H + 'px';
    let g = '';
    for (let i = 1; i < 20; i++) { const yy = this.yOf(i * 5).toFixed(1); g += `<path d="M0 ${yy}h${i === 10 ? 13 : i % 2 ? 2.5 : 4.5}" ${i === 10 ? 'class="c"' : ''}/>`; }
    for (const s of $$('.gauge', this.el)) s.innerHTML = g;
  },
  flip(bottom) {
    this.bottom = bottom;
    const b = bottom === 's';
    let h = '';
    for (let i = 1; i <= 9; i++) { h += `<text x="${U.x + (b ? 9 - i : i - 1) * U.cw + 20}" y="${U.y - 3.500}">${i}</text><text class="k" x="${U.x + 366}" y="${U.y + (b ? i - 1 : 9 - i) * U.ch + 25}">${KAN[i]}</text>`; }
    for (const g of $$('.co', this.el)) g.innerHTML = h;
  },

  /* ---------- touching the board ---------- */
  pick: null, onmove: null, rest: null,   // rest: a piece was put down again without a move
  side: () => 's',
  tap(e) {
    if (e.target.closest('.pro')) return;
    if (!this.onmove) return;
    const r = $('#ugp').getBoundingClientRect(), x = (e.clientX - r.left) / this.s, y = (e.clientY - r.top) / this.s, side = this.side();
    const col = Math.floor((x - U.x) / U.cw), row = Math.floor((y - U.y) / U.ch), b = this.bottom === 's';
    this.closePro();
    if (col >= 0 && col < 9 && row >= 0 && row < 9) {
      const f = b ? 9 - col : col + 1, rk = b ? row + 1 : 9 - row;
      if (this.pick && this.pick.to.some(([a, c]) => a === f && c === rk)) { this.drop(f, rk); return; }
      const i = this.st.findIndex((p) => !p.hand && p.f === f && p.r === rk && p.side === side);
      if (i >= 0 && !(this.pick && this.pick.i === i)) this.take(i); else this.unpick();
      return;
    }
    const sl = this.slots(this.st), low = side === this.bottom, hit = Object.entries(sl).find(([k, [, c]]) => k[0] === side && (low ? x > U.x + 364 : x < U.x - 1) && y >= c + 1 && y < c + 1 + U.hs);
    if (hit) { const i = this.st.findIndex((p) => p.hand && p.side === side && p.k === hit[0][1]); if (this.pick && this.pick.i === i) this.unpick(); else this.take(i); } else this.unpick();
  },
  take(i) {
    this.unpick();
    const p = this.st[i], g = gridOf(posOf(this.st));
    this.pick = { i, to: p.hand ? dropsOf(g, p.k, p.side) : legalFrom(g, p.f, p.r) };
    this.arrow(null);
    this.nodes[i].classList.add('pick');
    this.dots(this.pick.to);
    koma(.12);
  },
  unpick() { const was = this.pick; this.pick = null; this.dots(null); if (was && this.rest) this.rest(); },
  closePro() { $('.pro', this.el).hidden = true; },
  drop(f, r) {
    const p = this.st[this.pick.i], to = toSq(f, r), done = (usi) => { this.unpick(); this.closePro(); this.onmove(usi); };
    if (p.hand) { done(p.k + '*' + to); return; }
    const c = { k: p.k, side: p.side, prom: p.prom }, base = toSq(p.f, p.r) + to;
    if (!canPromote(c, p.r, r)) { done(base); return; }
    if (mustPromote(c, r)) { done(base + '+'); return; }
    const w = $('.pro', this.el), [x, y] = this.xy(f, r);
    w.innerHTML = `<button type="button" aria-label="成る"><span class="r">${KJP[p.k]}</span>成る</button><button type="button" aria-label="成らない"><span>${KJ[p.k]}</span>不成</button>`;
    w.style.left = clamp(x - 42, 6, U.w - 136) + 'px'; w.style.top = (y > 200 ? y - 78 : y + 50) + 'px'; w.hidden = false;
    w.firstChild.onclick = () => done(base + '+'); w.lastChild.onclick = () => done(base);
  },
};
