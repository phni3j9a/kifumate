/* ---------- one game, one picture: the win rate over the whole game, as a graph ---------- */
const wrOf = (cp) => 100 / (1 + Math.exp(-cp / 600));
function rng(seed) { let h = 2166136261; for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; }; }
/* win rates (0–100) seen from the user's side; from first (sente) in a game between others */
function series(g) {
  if (g.an === 'none') return null;
  if (g._w) return g._w;
  const me = g.self || 's';
  if (g.data) {
    const P = g.data.positions, last = P.length - 1;
    return (g._w = P.map((p, i) => { const w = i === last && g.win !== 'd' ? (g.win === 's' ? 100 : 0) : wrOf(p.cp); return me === 's' ? w : 100 - w; }));
  }
  /* games the mock has no moves for: a made-up curve that ends the way the game ended */
  const r = rng(g.id + g.date + g.plies), n = g.plies, won = g.win === me, out = [];
  const turns = [0, 26 + r() * 8, n * (.42 + r() * .12), n * (.6 + r() * .1), n * (.8 + r() * .08), n];
  const lv = [0, (r() - .5) * 120, (r() - .42) * 1500, (r() - .5) * 1700 + (won ? 250 : -250), won ? 700 + r() * 900 : -700 - r() * 900, won ? 3000 : -3000];
  let cp = 0;
  for (let i = 0; i <= n; i++) {
    let k = 0; while (k < 4 && i > turns[k + 1]) k++;
    const t = (i - turns[k]) / (turns[k + 1] - turns[k]), s = k === 0 ? t : 1 / (1 + Math.exp(-(t - .5) * 14));
    cp = lv[k] + (lv[k + 1] - lv[k]) * s + (i > 26 ? (r() - .5) * 60 : (r() - .5) * 26);
    out.push(wrOf(cp));
  }
  out[n] = won ? 100 : 0;
  return (g._w = out);
}
/* where 100% and 0% sit in each kind of graph, as a share of its height */
const SC = { strip: [4, 96], hero: [38, 74], cover: [38, 90], row: [12, 88], end: [8, 60] };
const gy = (w, k = 'strip') => SC[k][1] - w * (SC[k][1] - SC[k][0]) / 100;
/* one smooth line through every move that never overshoots a value (monotone cubic) */
function curve(ws, k) {
  const n = ws.length - 1, h = 100 / n, y = ws.map((w) => gy(w, k)), d = y.slice(1).map((v, i) => v - y[i]), f = (v) => v.toFixed(2);
  const m = y.map((_, i) => (i === 0 ? d[0] : i === n ? d[n - 1] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i])));
  let s = `M0 ${f(y[0])}`;
  for (let i = 0; i < n; i++) s += `C${f((i + 1 / 3) * h)} ${f(y[i] + m[i] / 3)} ${f((i + 2 / 3) * h)} ${f(y[i + 1] - m[i + 1] / 3)} ${f((i + 1) * h)} ${f(y[i + 1])}`;
  return s;
}
/* The graph: one ink line, the even line across the middle, and the space between the two filled with the
   colour of whoever is ahead. Yellow above the middle is the user's lead, blue below it the opponent's. */
function graph(ws, k = 'strip') {
  const c = curve(ws, k), m = gy(50, k);
  return `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><rect class="g-o" width="100" height="100"/><path class="g-y" d="${c}L100 101L0 101Z"/>
    <svg width="100" height="${m}" viewBox="0 0 100 ${m}" preserveAspectRatio="none"><path class="g-yy" d="${c}L100 101L0 101Z"/></svg><svg y="${m}" width="100" height="${100 - m}" viewBox="0 ${m} 100 ${100 - m}" preserveAspectRatio="none"><path class="g-oo" d="${c}L100 -1L0 -1Z"/></svg>
    <path class="g-m" d="M0 ${m}H100"/><path class="g-l" d="${c}"/></svg>`;
}
function art(g, cls = '', k = 'strip') {
  const ws = series(g);
  if (!ws) return `<div class="art flat ${cls}"></div>`;
  g._art = g._art || {};
  return `<div class="art ${cls}">${g._art[k] = g._art[k] || graph(ws, k)}</div>`;
}
/* the user's own mistakes, pinned to the line where the drop starts */
function pins(g, k = 'strip', gap = 0, width = 0) {
  if (!g.data || !g.self || g.an === 'none') return '';
  const P = g.data.positions, ws = series(g), N = P.length - 1;
  let h = '', last = -99;
  for (let i = 1; i <= N; i++) {
    const m = P[i].missedTsume ? '詰み逃し' : P[i].mark;
    if (moverSide(i) !== g.self || !m || m === '好手' || i / N * width - last < gap) continue;
    last = i / N * width;
    h += `<span class="mk" data-i="${i}" style="left:${(i / N * 100).toFixed(2)}%;top:${gy(Math.max(ws[i], ws[i - 1]), k).toFixed(1)}%">${stamp(m)}</span>`;
  }
  return h;
}

/* ---------- a small still board ---------- */
const PCD = 'M20 2.500 L32 7.500 L36.500 40 L3.500 40 L8 7.500Z';
function miniBoard(state, bottom, mark) {
  const X = (f) => (bottom === 's' ? 9 - f : f - 1) * 40, Y = (r) => (bottom === 's' ? r - 1 : 9 - r) * 43.5;
  let h = '';
  for (let i = 1; i < 9; i++) h += `<path d="M${i * 40} 0V391.500M0 ${i * 43.5}H360"/>`;
  const ps = state.filter((p) => !p.hand).map((p) => `<g transform="translate(${X(p.f)} ${Y(p.r)})${p.side !== bottom ? ' rotate(180 20 21.750)' : ''}"><path class="${p.side === bottom ? 'a' : 'b'}" d="${PCD}"/><text x="20" y="32"${p.prom ? ' class="r"' : ''}>${face(p, bottom)}</text></g>`).join('');
  return `<svg class="mb" viewBox="-3 -3 366 397.500" aria-hidden="true"><g class="g"><rect x="0" y="0" width="360" height="391.500" rx="9"/>${h}</g>${mark ? `<rect class="hl" x="${X(mark[0])}" y="${Y(mark[1])}" width="40" height="43.500"/>` : ''}${ps}</svg>`;
}
const face = (p, bottom) => (p.k === 'K' ? (p.side === bottom ? '玉' : '王') : p.prom ? KJP[p.k] : KJ[p.k]);
