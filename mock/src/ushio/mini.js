/* ---------- a small look-ahead that runs in the page ----------
   The saved analyses cover the moves of each game and the lines they mention. For any other move tried on the
   board, this gives a believable value and reply: it counts material a few moves deep. It stands in for the
   real-time analysis of the product and is not meant to be strong. */
const MINI = (() => {
  const K = 8, V = [0, 90, 315, 405, 495, 540, 855, 990, 15000, 540, 540, 540, 540, 0, 945, 1395], NAME = ' PLNSGBRK', WIN = 12000;
  const at = (f, r) => (r - 1) * 9 + f - 1;
  /* steps as [file, rank] for sente, slides the same; built once for both sides */
  const S = { 1: [[0, -1]], 3: [[1, -2], [-1, -2]], 4: [[0, -1], [1, -1], [-1, -1], [1, 1], [-1, 1]], 5: [[0, -1], [1, -1], [-1, -1], [1, 0], [-1, 0], [0, 1]], 8: [[0, -1], [1, -1], [-1, -1], [1, 0], [-1, 0], [0, 1], [1, 1], [-1, 1]], 14: [[0, -1], [0, 1], [1, 0], [-1, 0]], 15: [[1, -1], [-1, -1], [1, 1], [-1, 1]] };
  for (const k of [9, 10, 11, 12]) S[k] = S[5];
  const L = { 2: [[0, -1]], 6: [[1, -1], [-1, -1], [1, 1], [-1, 1]], 7: [[0, -1], [0, 1], [1, 0], [-1, 0]] }; L[14] = L[6]; L[15] = L[7];
  const B = new Int8Array(81), H = [new Int8Array(8), new Int8Array(8)], kp = [0, 0];
  let mat = 0, nodes = 0;
  function load(st) {
    B.fill(0); H[0].fill(0); H[1].fill(0); mat = 0;
    for (const p of st) {
      const k = NAME.indexOf(p.k), s = p.side === 's' ? 0 : 1, d = s ? -1 : 1;
      if (p.hand) { H[s][k]++; mat += d * V[k]; } else { const c = p.prom ? k + 8 : k; B[at(p.f, p.r)] = d * c; mat += d * V[c]; if (k === K) kp[s] = at(p.f, p.r); }
    }
  }
  const dist = (a, b) => Math.max(Math.abs(a % 9 - b % 9), Math.abs(((a / 9) | 0) - ((b / 9) | 0)));
  /* a move: from (or 81 + kind for a drop) | to << 7 | promotes << 14 */
  function gen(s, out, capt) {
    const d = s ? -1 : 1, ek = kp[1 - s], ok = kp[s];
    for (let i = 0; i < 81; i++) {
      const v = B[i] * d; if (v <= 0) continue;
      const f = i % 9, r = (i / 9) | 0, zone = s ? r >= 6 : r <= 2, can = v < K && v !== 5, put = (j, r2) => {
        const t = B[j] * d; if (t > 0) return false;
        const z = can && (zone || (s ? r2 >= 6 : r2 <= 2));
        if (capt && !t && !(z && (v === 1 || v >= 6))) return true;
        const far = s ? 8 - r2 : r2, must = (v <= 2 && !far) || (v === 3 && far < 2);
        if (z) out.push(i | j << 7 | 1 << 14);
        if (!must && !(z && (v === 1 || v >= 6))) out.push(i | j << 7);
        return !t;
      };
      for (const [x, y] of S[v] || []) { const f2 = f + x, r2 = r + y * d; if (f2 >= 0 && f2 < 9 && r2 >= 0 && r2 < 9) put(r2 * 9 + f2, r2); }
      for (const [x, y] of L[v] || []) { let f2 = f + x, r2 = r + y * d; while (f2 >= 0 && f2 < 9 && r2 >= 0 && r2 < 9 && put(r2 * 9 + f2, r2)) { f2 += x; r2 += y * d; } }
    }
    if (capt) return;
    for (let k = 1; k < 8; k++) if (H[s][k]) {
      const pf = new Uint8Array(9); if (k === 1) for (let i = 0; i < 81; i++) if (B[i] === d) pf[i % 9] = 1;
      for (let j = 0; j < 81; j++) {
        if (B[j] || pf[j % 9] && k === 1) continue;
        const r = (j / 9) | 0, far = s ? 8 - r : r; if ((k < 3 && !far) || (k === 3 && far < 2)) continue;
        const front = r - d >= 0 && r - d < 9 ? B[j - 9 * d] * d : 0;
        if (dist(j, ek) < 3 || dist(j, ok) < 2 || (front < 0 && k !== 3)) out.push(81 + k | j << 7);
      }
    }
  }
  function make(m, s) {
    const a = m & 127, j = m >> 7 & 127, d = s ? -1 : 1;
    if (a > 80) { H[s][a - 81]--; B[j] = d * (a - 81); return 0; }
    const c = B[j], v = B[a] * d, n = m >> 14 ? v + 8 : v;
    B[a] = 0; B[j] = d * n; mat += d * (V[n] - V[v]);
    if (v === K) kp[s] = j;
    if (c) { const x = Math.abs(c), b = x > 8 ? x - 8 : x; mat += d * (V[x] + (b < K ? V[b] : 0)); if (b < K) H[s][b]++; }
    return c;
  }
  function undo(m, s, c) {
    const a = m & 127, j = m >> 7 & 127, d = s ? -1 : 1;
    if (a > 80) { H[s][a - 81]++; B[j] = 0; return; }
    const n = B[j] * d, v = m >> 14 ? n - 8 : n;
    B[a] = d * v; B[j] = c; mat -= d * (V[n] - V[v]);
    if (v === K) kp[s] = a;
    if (c) { const x = Math.abs(c), b = x > 8 ? x - 8 : x; mat -= d * (V[x] + (b < K ? V[b] : 0)); if (b < K) H[s][b]--; }
  }
  /* material, and a little for pieces near either king */
  function value(s) {
    let v = mat;
    for (let i = 0; i < 81; i++) {
      const p = B[i]; if (!p) continue;
      const x = p > 0 ? p : -p; if (x < 3 || x === K) continue;
      const a = p > 0 ? 0 : 1, near = dist(i, kp[1 - a]), home = dist(i, kp[a]);
      const w = (near < 5 ? (5 - near) * (x > 8 ? 13 : 8) : 0) + (x === 4 || x === 5 ? (home < 3 ? (3 - home) * 14 : 0) : 0);
      v += p > 0 ? w : -w;
    }
    return s ? -v : v;
  }
  const gain = (m) => { const a = m & 127, c = Math.abs(B[m >> 7 & 127]); return (c ? V[c] * 10 - (a < 81 ? V[Math.abs(B[a])] : 0) : 0) + (m >> 14 ? 400 : 0); };
  function calm(s, a, b, n) {
    nodes++;
    const v = value(s); if (v >= b || n > 7) return v; if (v > a) a = v;
    const l = []; gen(s, l, true); l.sort((x, y) => gain(y) - gain(x));
    for (const m of l) { if (Math.abs(B[m >> 7 & 127]) === K) return WIN * 2; const c = make(m, s), w = -calm(1 - s, -b, -a, n + 1); undo(m, s, c); if (w > a) { a = w; if (a >= b) break; } }
    return a;
  }
  function look(s, d, a, b, n, line) {
    if (d <= 0) return calm(s, a, b, 0);
    nodes++;
    const l = []; gen(s, l); l.sort((x, y) => gain(y) - gain(x));
    let best = -WIN + n;
    for (const m of l) {
      if (Math.abs(B[m >> 7 & 127]) === K) return WIN * 2 - n;
      const c = make(m, s), sub = []; let w = -look(1 - s, d - 1, -b, -Math.max(a, best), n + 1, sub); undo(m, s, c);
      if (w < -WIN) continue;                        // the king would be taken: not a legal move
      if (w > best) { best = w; line.length = 0; line.push(m, ...sub); if (best >= b) break; }
    }
    return best;
  }
  const sq2 = (i) => `${i % 9 + 1}${String.fromCharCode(97 + ((i / 9) | 0))}`;
  const usi = (m) => { const a = m & 127, j = m >> 7 & 127; return a > 80 ? `${NAME[a - 81]}*${sq2(j)}` : sq2(a) + sq2(j) + (m >> 14 ? '+' : ''); };
  /* Looks at a position in short slices so the screen keeps moving. Resolves to { v: for sente, mate, pv } or null when told to stop.
     With n over 1 it also gives the n best moves in all, best first, each with a line of its own. */
  async function think(st, side, stop, ms = 700, n = 1) {
    const s = side === 's' ? 0 : 1, g = gridOf(posOf(st)), t0 = performance.now();
    const root = []; load(st); gen(s, root);
    const may = {}, own = (u) => { const f = u.slice(0, 2); return (may[f] || (may[f] = new Set((u[1] === '*' ? dropsOf(g, u[0], side) : legalFrom(g, +u[0], u.charCodeAt(1) - 96)).map(([a, b]) => toSq(a, b))))).has(u.slice(2, 4)); };
    let list = root.map((m) => ({ m, v: gain(m), pv: [m] })).filter((x) => own(usi(x.m))).sort((a, b) => b.v - a.v), res = null;
    if (!list.length) return { v: s ? 3000 : -3000, mate: 0, pv: [], all: [] };
    const say = (x) => { const out = Math.abs(x.v) > WIN - 50, v = out ? (x.v > 0 ? 3000 : -3000) : Math.max(-2900, Math.min(2900, Math.round(x.v * 1.25))); return { v: s ? -v : v, mate: out && x.v > 0 ? WIN - Math.abs(x.v) : null, pv: x.pv.map(usi) }; };
    for (let d = 1; d <= 3; d++) {
      const top = Array(n).fill(-WIN * 3); let done = true, mark = performance.now();
      for (let i = 0; i < list.length; i++) {
        load(st);
        const x = list[i], a = top[n - 1], c = make(x.m, s), sub = [], w = -look(1 - s, d - 1, -WIN * 3, -a, 1, sub); undo(x.m, s, c);
        x.v = w; if (w > a) { top[n - 1] = w; top.sort((p, q) => q - p); x.pv = [x.m, ...sub]; }
        const now = performance.now();
        if (now - mark > 10) { if (now - t0 > ms && d > 1) { done = i > 3; list.length = done ? i + 1 : list.length; break; } await wait(0); if (stop()) return null; mark = performance.now(); }
      }
      if (!done && res) break;
      list.sort((p, q) => q.v - p.v); res = list.slice(0, n).map(say);
      if (performance.now() - t0 > ms) break;
    }
    return { ...res[0], nodes, all: res };
  }
  return { think };
})();
