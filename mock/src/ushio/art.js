/* ---------- one game, one picture: the win rate over the whole game, as a graph ---------- */
const wrOf = (cp) => 100 / (1 + Math.exp(-cp / 600));
/* win rates (0–100) seen from the user's side; from first (sente) in a game between others. A game that is only partly
   analysed gives a shorter list; one without any value gives null. */
function series(g) {
  const to = evTo(g);
  if (to < 0) return null;
  if (!g._w) {
    const me = g.self || 's', P = positions(g), N = P.length - 1;
    g._w = P.map((p, i) => { const w = i === N && (g.win === 's' || g.win === 'g') ? (g.win === 's' ? 100 : 0) : wrOf(p.cp || 0); return me === 's' ? w : 100 - w; });
  }
  return to >= g.plies ? g._w : g._w.slice(0, to + 1);
}
/* where 100% and 0% sit in each kind of graph, as a share of its height */
const SC = { strip: [4, 96], hero: [38, 74], cover: [38, 90], row: [12, 88], end: [8, 60] };
const gy = (w, k = 'strip') => SC[k][1] - w * (SC[k][1] - SC[k][0]) / 100;
/* one smooth line through every move that never overshoots a value (monotone cubic); n: how many moves the full width stands for */
const curve = (ws, k, N) => { const h = 100 / (N || ws.length - 1 || 1); return wave(ws.map((w, i) => [i * h, gy(w, k)])); };
function wave(p) {
  const n = p.length - 1, f = (v) => v.toFixed(2);
  if (n < 1) return n < 0 ? '' : `M${f(p[0][0])} ${f(p[0][1])}h.01`;
  const d = p.slice(1).map((q, i) => (q[1] - p[i][1]) / Math.max(1e-6, q[0] - p[i][0]));
  const m = p.map((_, i) => (i === 0 ? d[0] : i === n ? d[n - 1] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i])));
  let s = `M${f(p[0][0])} ${f(p[0][1])}`;
  for (let i = 0; i < n; i++) { const h = (p[i + 1][0] - p[i][0]) / 3; s += `C${f(p[i][0] + h)} ${f(p[i][1] + m[i] * h)} ${f(p[i + 1][0] - h)} ${f(p[i + 1][1] - m[i + 1] * h)} ${f(p[i + 1][0])} ${f(p[i + 1][1])}`; }
  return s;
}
/* the space between a line and the middle: yellow above it, blue below */
function tint(p, m) {
  if (p.length < 2) return '';
  const c = wave(p), a = p[0][0].toFixed(2), b = p[p.length - 1][0].toFixed(2);
  return `<svg width="100" height="${m}" viewBox="0 0 100 ${m}" preserveAspectRatio="none"><path class="g-yy" d="${c}L${b} 101L${a} 101Z"/></svg><svg y="${m}" width="100" height="${100 - m}" viewBox="0 ${m} 100 ${100 - m}" preserveAspectRatio="none"><path class="g-oo" d="${c}L${b} -1L${a} -1Z"/></svg>`;
}
/* The graph: one ink line, the even line across the middle, and the space between the two filled with the
   colour of whoever is ahead. Yellow above the middle is the user's lead, blue below it the opponent's. */
function graph(ws, k = 'strip', N = 0) {
  const c = curve(ws, k, N), m = gy(50, k), x = N ? (ws.length - 1) / N * 100 : 100, X = x.toFixed(2), h = 100 / (N || ws.length - 1 || 1);
  return `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><rect class="g-o" width="${X}" height="100"/><path class="g-y" d="${c}L${X} 101L0 101Z"/>
    ${tint(ws.map((w, i) => [i * h, gy(w, k)]), m)}
    <path class="g-m" d="M0 ${m}H100"/><path class="g-l" d="${c}"/></svg>`;
}
/* a game as a picture. Where nothing is known yet the paper stays hatched */
function art(g, cls = '', k = 'strip') {
  const ws = series(g);
  if (!ws) return `<div class="art flat ${cls}" data-art="${g.id}" data-k="${k}"></div>`;
  const part = ws.length <= g.plies;
  g._art = g._art || {};
  const h = part ? graph(ws, k, g.plies) : g._art[k] = g._art[k] || graph(ws, k);
  return `<div class="art ${part ? 'part ' : ''}${cls}" data-art="${g.id}" data-k="${k}"${part ? ` style="--to:${((ws.length - 1) / g.plies * 100).toFixed(2)}%"` : ''}>${h}</div>`;
}
/* the picture grows while its game is being analysed */
function artGrow(el, g) {
  const ws = series(g), k = el.dataset.k;
  if (!ws) return;
  el.classList.remove('flat'); el.classList.add('part');
  el.style.setProperty('--to', ((ws.length - 1) / g.plies * 100).toFixed(2) + '%');
  el.innerHTML = graph(ws, k, g.plies);
}
/* the mark of a move; a missed mate counts as its own kind */
const markIn = (g, i) => (i && known(g) ? positions(g)[i].mark : null);
/* the user's own mistakes, pinned to the line where the drop starts. Where two would touch, the heavier one stays */
const HEAVY = ['詰み逃し', '悪手', '疑問手'];
function pins(g, k = 'strip', gap = 0, width = 0) {
  if (!g.self || !known(g)) return '';
  const ws = series(g), N = g.plies, x = (i) => i / N * width, on = [];
  for (const m of HEAVY) for (let i = 1; i <= N; i++) if (moverSide(i) === g.self && markIn(g, i) === m && !on.some((q) => Math.abs(x(q) - x(i)) < gap)) on.push(i);
  return on.sort((a, b) => a - b).map((i, n) => `<span class="mk" data-i="${i}" style="left:${(i / N * 100).toFixed(2)}%;top:${gy(Math.max(ws[i], ws[i - 1]), k).toFixed(1)}%;--i:${n}">${stamp(markIn(g, i))}</span>`).join('');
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
