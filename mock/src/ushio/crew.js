/* ---------- the crew: a meerkat holding on to a raft made of one shogi piece ----------
   The raft always sits on the waterline, so wherever the meerkat is, that is the win rate.
   One per screen, and always on the water or behind an edge: never loose in the middle of the text. */
const HULL = '<svg class="hull" viewBox="-3 -1 116 36" aria-hidden="true"><path class="h1" d="M3 20L80 20L106 11V18L80 30H5Z"/><path class="h0" d="M8 4L78 2L106 11L80 20H3Z"/></svg>';
/* body: a standing or sitting figure on top of the raft; otherwise the raft hides where the bust ends */
const raft = (face, cls = '') => `<span class="crew ${cls}" aria-hidden="true"><span class="bob">${[].concat(face).map((f, i) => pic(f, `cf ${f}${i ? '' : ' on'}`)).join('')}${HULL}</span></span>`;
const FACES = ['face-float', 'face-good', 'face-oops', 'face-hmm', 'face-turn', 'face-miss', 'face-mate', 'face-work', 'face-tea', 'face-best', 'face-even', 'face-book'];
function setFace(el, f) {
  if (!el || el._f === f) return;
  el._f = f;
  $$('.cf', el).forEach((n) => n.classList.toggle('on', n.classList.contains(f)));
  if (!RM.matches) $('.bob', el).animate([{ scale: '1.12 .84' }, { scale: '.92 1.12', offset: .4 }, { scale: '1' }], { duration: 340, easing: 'ease-out' });
}
/* how the user is doing right now, said with a face instead of a sentence */
const MFACE = { '悪手': 'face-oops', '疑問手': 'face-hmm', '詰み逃し': 'face-miss' };
function faceOf(c) {
  const g = GM.g, j = jobOf(g);
  if (!known(g) && j) return j.st === 'run' ? 'face-work' : 'face-tea';
  if (!known(g) && g.note) return 'face-hmm';
  if (rtBusy()) return 'face-best';
  if (c.br) return c.mate ? (c.by === GM.self ? 'face-mate' : 'face-oops') : GM.br.moves[GM.br.at - 1].line ? 'face-book' : c.w == null ? 'face-float' : c.w > 66 ? 'face-good' : c.w < 30 ? 'face-oops' : 'face-float';
  if (c.w == null) return 'face-float';
  if (c.i === GM.N) return !GM.own || g.win === 'd' || g.win === 'u' ? 'face-float' : g.win === GM.self ? 'face-mate' : 'face-tea';
  const m = markOf(c.i);
  if (m && c.by === GM.self) return MFACE[m];
  if (m || (GM.P[c.i].tsume && c.side === GM.self)) return 'face-turn';
  return c.w > 82 ? 'face-good' : c.i >= 24 && Math.abs(c.w - 50) < 5 ? 'face-even' : 'face-float';
}

/* the raft in the strip under the board. It is the handle for moving through the game, so x follows the
   finger closely; height and tilt are loose springs, and a big drop makes it plunge. */
const Rider = {
  el: null, x: 0, y: 0, a: 0, vy: 0, va: 0, tx: 0, ty: 0, ta: 0, h: 0, raf: 0, ft: 0, w: null,
  mount(el) { cancelAnimationFrame(this.raf); this.raf = 0; clearTimeout(this.ft); this.el = el; this.w = null; this.x = -1; },
  to(c, at) {
    const el = this.el;
    if (!el || !el.isConnected) return;
    const box = el.parentElement, W = box.clientWidth, H = box.clientHeight, half = parseFloat(getComputedStyle(el).getPropertyValue('--rz')) * .6, first = this.x < 0;
    this.h = H;
    this.tx = clamp(Live.x(at) * W, half, W - half + 1); this.ty = gy(restW(c)) / 100 * H;
    let s = 0;
    if (c.w != null) { const r = c.br ? 1 : 2, v = (i) => { const w = Live.w(Math.max(0, i)); return w == null ? c.w : w; }; s = (v(at - r) - v(at + r)) * .92 / 100 * H / ((Live.x(at + r) - Live.x(at - r)) * W || 1); }
    this.ta = clamp(Math.atan(s) * 40, -13, 13);
    const fast = Stage.el.classList.contains('fast'), was = this.w; this.w = restW(c);
    clearTimeout(this.ft);
    const face = () => { if (GM.g && el.isConnected && !(c.br && !GM.br)) setFace(el, faceOf(c)); };   // the game may have been closed in the meantime
    if (fast) this.ft = setTimeout(face, 110); else face();
    if (first || RM.matches) { this.x = this.tx; this.y = this.ty; this.a = this.ta; this.draw(); return; }
    if (!fast && was != null && Math.abs(this.w - was) > 14) this.splash(this.w < was);
    this.run();
  },
  /* the strip changed size: go straight to the new spot */
  fit() { if (this.el && GM.g && topNow && this.x >= 0) { this.x = -1; this.vy = this.va = 0; Live.aim(true); this.to(topNow, atNow(topNow)); } },
  /* the strip is changing its height: stay on the line, which grows and shrinks with it */
  follow() {
    if (!this.el || !GM.g || !topNow || this.x < 0) return;
    const H = this.el.parentElement.clientHeight;
    if (this.h) this.y *= H / this.h;
    this.to(topNow, atNow(topNow));
  },
  run() {
    if (this.raf) return;
    let last = performance.now();
    const f = (now) => {
      const dt = Math.min(.032, (now - last) / 1000); last = now;
      const px = this.x;
      this.x += (this.tx - this.x) * (1 - Math.exp(-dt * 26));
      this.vy += ((this.ty - this.y) * 210 - this.vy * 15) * dt; this.y += this.vy * dt;
      const lean = clamp((this.x - px) / Math.max(dt, .001) * .02, -12, 12);
      this.va += ((this.ta + lean - this.a) * 130 - this.va * 11) * dt; this.a += this.va * dt;
      this.draw();
      this.raf = Math.abs(this.tx - this.x) + Math.abs(this.ty - this.y) + Math.abs(this.ta - this.a) < .5 && Math.abs(this.vy) + Math.abs(this.va) < 3 ? 0 : requestAnimationFrame(f);
    };
    this.raf = requestAnimationFrame(f);
  },
  draw() { this.el.style.transform = `translate(${this.x.toFixed(1)}px,${this.y.toFixed(1)}px) rotate(${this.a.toFixed(1)}deg)`; },
  splash(down) {
    if (RM.matches) return;
    const s = document.createElement('span');
    s.className = 'spl'; s.style.cssText = `left:${this.tx}px;top:${this.ty}px`;
    s.innerHTML = [-34, -20, -7, 9, 22, 36].map((x, i) => `<i style="--x:${x}px;--y:${-(down ? 30 : 20) + (i % 2) * 11}px"></i>`).join('');
    this.el.parentElement.append(s); setTimeout(() => s.remove(), 700);
    chap(down ? 1 : .5);
  },
  /* tapping the meerkat itself */
  hop() { this.vy = -210; this.va = 60; this.run(); koma(.7); setFace(this.el, 'face-good'); clearTimeout(this.ft); this.ft = setTimeout(() => { if (GM.g && !$('#game').hidden) setFace(this.el, faceOf(topNow)); }, 900); },
};
/* the same raft on a full-size tide (first launch, 戦績): it rides the actual wave */
function float(el, W, l, a, t, x, ph = 0) {
  const y = waveAt(x, l, a, t, ph), d = waveAt(x + 20, l, a, t, ph) - waveAt(x - 20, l, a, t, ph);
  el.style.transform = `translate(${x}px,${y.toFixed(1)}px) rotate(${clamp(Math.atan(d / 40) * 50, -16, 16).toFixed(1)}deg)`;
}
/* still water at the foot of a quiet page */
const shore = (face) => `<div class="shore" aria-hidden="true"><svg viewBox="0 0 393 60" preserveAspectRatio="none"><path class="far" d="M0 24C50 6 96 6 150 20S260 40 310 22 370 8 393 14V61H0Z"/></svg>${raft(face, 'body')}<svg viewBox="0 0 393 60" preserveAspectRatio="none"><path class="near" d="M0 34C60 46 110 46 170 34S290 20 393 38V61H0Z"/></svg></div>`;
/* a sea with nothing recorded on it yet */
const sea = (a, b, r) => `<div class="em-art"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><path class="far" d="${a}L103 104L-3 104Z"/><path class="near" d="${b}L103 104L-3 104Z"/></svg>${r}</div>`;
const seaArt = (r) => sea('M-3 60C18 60 30 44 48 48S80 68 103 50', 'M-3 74C24 74 34 60 52 64S82 82 103 70', r);
