/* ---------- the graph follows what is on the board ----------
   The saved analysis draws the graph of the game. Two things rewrite it for as long as they last, and only on the screen:
   a branch, which takes over everything to the right of the move it leaves from, and 深く読む, which moves the line to the
   value it has found at every position it was asked about. What the game itself looked like stays behind it as a pale line,
   and comes back by itself.
   A branch is a few moves in a game of a hundred, so the part to the right of it is given a scale of its own, wide enough to
   see each move; a line with the number of the move it starts from stands where the scale changes. */
const Live = {
  /* s: what is drawn now, t: where it is going.
     b: move the branch leaves from, X: its place (0–1), u: width of one move after it, c: how far the game's own colours reach
     into the right part (1: the whole graph as saved), n: moves of the branch, k: how far the branch has values, m: win rates of
     the game, v: of the branch */
  s: null, t: null, raf: 0, id: null, W: 393,
  /* place of a move once everything has settled, and the move at a place */
  x(i) { const t = this.t; return !t || t.c ? i / GM.N : i <= t.b ? (t.b ? i / t.b * t.X : 0) : t.X + (i - t.b) * t.u; },
  at(x) { const t = this.t; return Math.round(!t || t.c ? x * GM.N : x <= t.X ? (t.X ? x / t.X * t.b : 0) : t.b + (x - t.X) / t.u); },
  /* the value there; past the last one that is known in a branch, that one */
  w(i) { const t = this.t; return !t ? null : t.c || i <= t.b ? t.m[i] : t.v[i - t.b - 1]; },
  /* what the graph should show by now */
  aim(snap) {
    const el = $('#scr .vgr'), g = GM.g, b = GM.br && GM.br.at ? GM.br : null, N = GM.N;
    if (!el) { this.s = this.t = null; return; }
    if (snap || el !== this.el) { this.el = el; this.W = $('#scr').clientWidth || 393; }
    const W = this.W, to = evTo(g), old = series(g) || [], re = rereads(), m = old.map((w, i) => (re.has(i) ? wSelf(re.get(i)) : w)), own = b ? b.moves.map((x) => (x.mate ? (x.side === GM.self ? 100 : 0) : x.cp == null ? null : wSelf(x.cp))) : [];
    const on = b && (b.base <= to || own.some((w) => w != null));
    let t;
    if (on) {
      /* at least 150 px for the branch; a step is 26 px until there are too many of them */
      const X = Math.min(b.base / N, 1 - 150 / W), n = own.length, first = own.findIndex((w) => w != null), all = [b.base <= to ? m[b.base] : null, ...own], next = (i) => all.findIndex((w, k) => k > i && w != null);
      /* a move nobody has read lies on the straight line between the ones that were */
      let p = b.base <= to ? 0 : first + 1; const v = own.map((w, i) => { if (w != null) { p = i + 1; return w; } const q = next(i + 1); return q < 0 || i + 1 < p ? all[p] : all[p] + (all[q] - all[p]) * (i + 1 - p) / (q - p); });
      t = { b: b.base, X, u: Math.min(26 / W, (1 - X - 16 / W) / (n + .6)), c: 0, n, k: own.reduce((k, w, i) => (w == null ? k : i + 1), 0), m, v, own, first: b.base <= to ? 0 : first + 1 };
    } else { const q = this.s && this.s.c < 1 ? this.s.b : 0; t = { b: q, X: q / N, u: 1 / N, c: 1, n: 0, k: 0, m, v: [], own: [], first: 0 }; }
    t.old = old; t.re = [...re.keys()]; t.live = !!on || re.size > 0;
    if (!this.s || this.id !== g.id || this.s.m.length !== m.length || snap || RM.matches) { this.s = { ...t, m: m.slice(), v: t.v.slice() }; }
    const s = this.s; this.t = t; this.id = g.id;
    /* a branch grows out of the line of the game, a new move out of the one before it */
    if (on && s.b !== t.b) Object.assign(s, { b: t.b, X: t.b / N, u: 1 / N, c: 1, n: 0, k: 0, v: [] });
    while (s.v.length < t.v.length) s.v.push(s.v.length ? s.v[s.v.length - 1] : t.b <= to ? m[t.b] : t.v[0]);
    this.marks(W);
    if (RM.matches || snap) { this.draw(true); return; }
    if (!this.raf) this.run();
  },
  run() {
    let last = performance.now();
    const f = (now) => {
      const s = this.s, t = this.t, k = 1 - Math.exp(-Math.min(.04, (now - last) / 1000) * 11); last = now;
      if (!s || !$('#scr .vgr')) { this.raf = 0; return; }
      let far = 0;
      const to = (a, b, e) => { const d = b - a; if (Math.abs(d) < e) return b; far++; return a + d * k; };
      s.X = to(s.X, t.X, .0008); s.u = to(s.u, t.u, .0002); s.c = to(s.c, t.c, .004); s.n = to(s.n, t.n, .02); s.k = to(s.k, t.k, .02);
      for (let i = 0; i < s.m.length; i++) if (s.m[i] !== t.m[i]) s.m[i] = to(s.m[i], t.m[i], .15);
      for (let i = 0; i < t.v.length; i++) if (s.v[i] !== t.v[i]) s.v[i] = to(s.v[i], t.v[i], .15);
      if (!far) s.v.length = t.v.length;
      this.draw(!far);
      this.raf = far ? requestAnimationFrame(f) : 0;
    };
    this.raf = requestAnimationFrame(f);
  },
  /* the drawing is made once and only its lines are changed: this runs on every frame while something moves */
  draw(done) {
    const el = $('#scr .vgr'), s = this.s, t = this.t;
    if (!el || !s) return;
    const busy = t.live || !(done || RM.matches) || s.c < 1, wv = el.parentElement;
    if (wv.classList.contains('vg') !== busy) wv.classList.toggle('vg', busy);
    if (!busy) return;
    const X = (i) => 100 * (i <= s.b ? (s.b ? i / s.b * s.X : 0) : s.X + (i - s.b) * s.u), P = s.m.map((w, i) => [X(i), gy(w)]), base = P[s.b], tip = X(s.b + s.k), cut = 100 * (s.X + (1 - s.X) * s.c);
    /* the branch as far as it has values: whole moves, and the piece of the one that is still growing */
    const B = base && !t.first ? [base] : [];
    for (let k = Math.max(1, t.first); k < s.k + 1 && k <= s.v.length; k++) { const p = Math.min(1, s.k - k + 1), a = B[B.length - 1], y = gy(s.v[k - 1]); if (p < .02) break; B.push([X(s.b + k - 1 + p), a ? a[1] + (y - a[1]) * p : y]); }
    /* in colour: the game up to where the branch leaves it, the branch, and what the branch has not reached yet; a pale line for the rest */
    const left = between(P, 0, 100 * s.X), right = cut - tip > .05 ? between(P, tip, cut) : [], own = B.length > 1 || !base;
    const lines = (!own ? [left.concat(right.slice(1))] : base && !t.first ? [left.concat(B.slice(1)), right] : [left, B, right]).filter((l) => l.length > 1);
    const pale = s.c < 1 && base ? between(P, 100 * s.X, 100) : [], re = t.re.filter((i) => Math.abs(t.old[i] - t.m[i]) > .6);
    const dots = t.re.map((i) => P[i]).concat(s.u * this.W > 12 ? B.filter((p, k) => k + (t.first || 0) > 0 && t.own[k + (t.first ? t.first - 1 : -1)] != null) : []).filter(Boolean).map(([x, y]) => `M${x.toFixed(2)} ${y.toFixed(2)}h.01`).join('');
    const set = (q, d, a = 'd') => { const n = el._n[q]; if (n['_' + a] !== d) { n['_' + a] = d; n.setAttribute(a, d); } };
    if (!el._n) el._n = Object.fromEntries(['.g-yy', '.g-oo', '.g-l', '.vg-g', '.vg-r', '.vg-o', '.vg-d'].map((q) => [q, $(q, el)]));
    const w = lines.map(wave), shut = (y) => w.map((d, i) => `${d}L${lines[i][lines[i].length - 1][0].toFixed(2)} ${y}L${lines[i][0][0].toFixed(2)} ${y}Z`).join('');
    set('.g-yy', shut(101)); set('.g-oo', shut(-1)); set('.g-l', w.join(''));
    set('.vg-g', pale.length > 1 ? wave(pale) : ''); set('.vg-g', (1 - s.c).toFixed(2), 'opacity');
    set('.vg-r', re.map((i) => wave([i - 1, i, i + 1].filter((k) => t.old[k] != null).map((k) => [X(k), gy(t.old[k])]))).join(''));
    set('.vg-o', dots); set('.vg-d', dots);
    /* hatched, like everything that has no value: a game that was not analysed, and moves of a branch nobody is reading */
    const known = s.m.length - 1, open = known < s.b ? Math.max(t.first, t.k) : t.k;
    [[X(Math.max(0, known)), known < s.b ? X(s.b + Math.max(0, t.first - 1)) : 0], [X(s.b + open), t.k < t.n && !rtBusy() ? X(s.b + s.n) : 0]].forEach(([a, b], k) => {
      const n = el.children[k], c = b - a > .3 ? `left:${a.toFixed(2)}%;width:${(b - a).toFixed(2)}%` : 'display:none';
      if (n._c !== c) { n._c = c; n.style.cssText = c; }
    });
  },
  /* marks and move numbers: those of the game to the right of the branch step aside for numbers on its own scale */
  marks(W) {
    const sc = $('#scr'), t = this.t, br = !t.c, key = [t.c, t.b, t.X, t.u, t.n, t.k, W, $('#con').className].join() + (br ? t.v.map(Math.round) : '');
    if (this.key === key && this.sc === sc) return;
    this.key = key; this.sc = sc;
    /* the name at the lower left gives way when the branch leaves the game there */
    $('.wv', sc).classList.toggle('lo', br && t.X * W < 122);
    const H = br ? graphH() - parseFloat(getComputedStyle(sc).getPropertyValue('--sky')) - 5 : 0;
    for (const k of $$('.mk,.tk', sc)) { const i = +(k.dataset.i || k.textContent); k.classList.toggle('off', br && i > t.b - (k.matches('.tk') ? 14 / W / Math.max(1e-4, t.b ? t.X / t.b : 1) : 0)); k.style.left = (this.x(i) * 100).toFixed(2) + '%'; }
    let h = '';
    if (br) {
      const e = [1, 2, 5, 10, 20].find((q) => q * t.u * W >= 25) || 50, half = (i) => String(i).length * 3.4, from = Math.max(12, t.X * W) + half(t.b) + 9, px = (w) => gy(w) / 100 * H, end = Math.floor(this.at(.95)), y = t.old[end], mid = H / 2;
      /* a number the line runs through is left out */
      const hit = (i) => [i <= t.b + t.n ? this.w(i) : null, t.old[i]].some((w) => w != null && px(w) > H - 21);
      h = `<i class="vg-b" style="left:${(t.X * 100).toFixed(2)}%"></i><span class="vg-k b" data-i="${t.b}" style="left:max(12px,${(t.X * 100).toFixed(2)}%)">${t.b}</span>`;
      for (let i = t.b + 1; this.x(i) < .975; i++) if (i % e === 0 && this.x(i) * W - half(i) > from && !hit(i)) h += `<span class="vg-k" data-i="${i}" style="left:${(this.x(i) * 100).toFixed(2)}%">${i}</span>`;
      /* its name stands clear of the pale line, of the middle, and of the branch once that has come so far */
      if (y != null && this.x(t.b + t.n) < 1 - 62 / W) { const l = px(y); h += `<span class="vg-n" style="top:${(l - mid > 25 ? l - 11 : Math.min(l, mid) - 11).toFixed(1)}px">本譜</span>`; }
    }
    const n = $('.vgn', sc); if (n._h !== h) { n.classList.toggle('fresh', !n._h); n._h = h; n.innerHTML = h; }   // they fade in once, not with every new value
  },
};
/* the part of a line between two places, cut where they fall between its points */
function between(p, a, b) {
  const l = [], at = (x, q, r) => [x, q[1] + (r[1] - q[1]) * (x - q[0]) / (r[0] - q[0])];
  p.forEach((q, i) => {
    const o = p[i - 1];
    if (o && o[0] < a - 1e-6 && q[0] > a + 1e-6) l.push(at(a, o, q));
    if (o && o[0] < b - 1e-6 && q[0] > b + 1e-6) l.push(at(b, o, q)); else if (q[0] >= a - 1e-6 && q[0] <= b + 1e-6) l.push(q);
  });
  return l;
}
/* positions of the game that are being read again, with the values found so far; empty as soon as the reading has ended */
const rereads = () => (RT.hold && !GM.br ? RT.re : NONE_READ);
const NONE_READ = new Map();
