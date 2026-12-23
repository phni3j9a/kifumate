/* ---------- one game, one picture: the win rate over the whole game, drawn as sea and mountains ---------- */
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
/* the picture's vertical scale: room for sky above 100% and water below 0% */
const artY = (w) => 88 - w * .74;
function ridge(ws, lift = 0) {
  const n = ws.length - 1, pts = ws.map((w, i) => [i / n * 100, artY(w) - lift]);
  let d = `M0 ${pts[0][1].toFixed(2)}`;
  for (let i = 1; i < pts.length; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], m = (x0 + x1) / 2; d += `C${m.toFixed(2)} ${y0.toFixed(2)} ${m.toFixed(2)} ${y1.toFixed(2)} ${x1.toFixed(2)} ${y1.toFixed(2)}`; }
  return d + 'L100 101L0 101Z';
}
const soften = (ws, k) => ws.map((_, i) => { let s = 0, c = 0; for (let j = Math.max(0, i - k); j <= Math.min(ws.length - 1, i + k); j++) { s += ws[j]; c++; } return s / c; });
/* the paler ridge behind: it follows the curve loosely but never strays far from it */
const rim = (ws) => soften(ws, 6).map((s, i) => ws[i] + clamp(s + 8 - ws[i], 3, 15));
/* the part of the picture below the ridge, near its left edge: lettering that crosses it changes colour there */
function under(g) {
  const ws = series(g);
  if (!ws) return '';
  const n = ws.length - 1, m = Math.ceil(n * .32), r = rim(ws);
  return `clip-path:polygon(${r.slice(0, m + 1).map((w, i) => `${(i / n * 100).toFixed(1)}% ${artY(w).toFixed(1)}%`).join(',')},${(m / n * 100).toFixed(1)}% 100%,0 100%)`;
}
const lettering = (g, t) => `<span class="vw"><span class="vt" style="--n:${t.length}">${t}</span></span><span class="vw up" aria-hidden="true" style="${under(g)}"><span class="vt" style="--n:${t.length}">${t}</span></span>`;
/* the move that swung the game most: the sun stands there */
function pivot(ws) { let b = 1, m = 0; for (let i = 20; i < ws.length; i++) { const d = Math.abs(ws[i] - ws[i - 1]); if (d > m) { m = d; b = i; } } return { i: b, d: m }; }
function art(g, cls = '') {
  const ws = series(g);
  if (!ws) return `<div class="art flat ${cls}"><i class="hz"></i></div>`;
  if (g._art) return g._art.replace('class="art', `class="art ${cls}`);
  const pv = pivot(ws), me = g.self || 's', won = g.win === me, n = ws.length - 1, big = clamp(34 + pv.d * .5, 38, 62);
  const top = artY(Math.max(ws[pv.i], ws[pv.i - 1]));
  g._art = `<div class="art${won ? ' won' : ' lost'}"><i class="sun" style="left:${(pv.i / n * 100).toFixed(1)}%;top:${top.toFixed(1)}%;width:${big.toFixed(0)}%"></i>
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="far" d="${ridge(rim(ws))}"/><path class="near" d="${ridge(ws)}"/></svg></div>`;
  return g._art.replace('class="art', `class="art ${cls}`);
}

/* ---------- a small still board ---------- */
const PCD = 'M20 2.500 L32 7.500 L36.500 40 L3.500 40 L8 7.500Z';
function miniBoard(state, bottom, mark) {
  const X = (f) => (bottom === 's' ? 9 - f : f - 1) * 40, Y = (r) => (bottom === 's' ? r - 1 : 9 - r) * 43.5;
  let h = '';
  for (let i = 1; i < 9; i++) h += `<path d="M${i * 40} 0V391.500M0 ${i * 43.5}H360"/>`;
  const ps = state.filter((p) => !p.hand).map((p) => `<g transform="translate(${X(p.f)} ${Y(p.r)})${p.side !== bottom ? ' rotate(180 20 21.750)' : ''}"><path class="${p.side === bottom ? 'a' : 'b'}" d="${PCD}"/><text x="20" y="32"${p.prom ? ' class="r"' : ''}>${face(p, bottom)}</text></g>`).join('');
  return `<svg class="mb" viewBox="-3 -3 366 397.500" aria-hidden="true"><g class="g">${h}<rect x="0" y="0" width="360" height="391.500"/></g>${mark ? `<rect class="hl" x="${X(mark[0])}" y="${Y(mark[1])}" width="40" height="43.500"/>` : ''}${ps}</svg>`;
}
const face = (p, bottom) => (p.k === 'K' ? (p.side === bottom ? '玉' : '王') : p.prom ? KJP[p.k] : KJ[p.k]);
