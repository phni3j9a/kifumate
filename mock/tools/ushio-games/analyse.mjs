/* Analyse the chosen game of every spec: each position with three candidates, a longer look at the turning
   points, and the marks from the app's own rules.
   node analyse.mjs <first> <step> [nodes] [deepNodes] [keys]   → an/<key>.json */
import fs from 'fs';
import { engine } from './engine.mjs';
import { pointsFor, winRate, T } from './app.mjs';
import { SPECS } from './specs.mjs';
const [first, stepN, NODES, DEEP, only] = [+process.argv[2], +process.argv[3], +process.argv[4] || 350000, +process.argv[5] || 1800000, process.argv[6]];
const PICK = fs.existsSync('pick.json') ? JSON.parse(fs.readFileSync('pick.json', 'utf8')) : {};
fs.mkdirSync('an', { recursive: true });
const eng = await engine({ MultiPV: 3, USI_Hash: 256, PvInterval: 0 });
const OKM = /^(?:[1-9][a-i][1-9][a-i]\+?|[PLNSGBR]\*[1-9][a-i])$/;
async function look(moves, nodes) {
  const side = moves.length % 2 ? -1 : 1, o = await eng.go(`startpos${moves.length ? ' moves ' + moves.join(' ') : ''}`, `nodes ${nodes}`), by = {};
  for (const l of o) {
    const m = /^info .*?depth (\d+).*? score (cp|mate) (-?\+?\d+|-|\+)( lowerbound| upperbound)?(?: multipv (\d+))?.* pv (.+)$/.exec(l);
    if (!m || m[4]) continue;
    const pv = []; for (const t of m[6].trim().split(/\s+/)) { if (!OKM.test(t)) break; pv.push(t); }
    if (!pv.length) continue;
    const v = +m[3];
    by[+(m[5] || 1)] = { d: +m[1], cp: m[2] === 'cp' ? side * Math.max(-2999, Math.min(2999, v)) : side * (v > 0 ? 3000 : -3000), mate: m[2] === 'mate' ? v : null, pv };
  }
  return Object.keys(by).map(Number).sort((a, b) => a - b).map((k) => by[k]);
}
const score = (c) => (c.mate == null ? { kind: 'cp', value: c.cp } : { kind: 'mate', value: c.mate, winner: c.cp > 0 ? 'sente' : 'gote' });
const result = (ply, l) => ({ ply, score: l[0] ? score(l[0]) : null, candidates: l.map((c, i) => ({ rank: i + 1, depth: c.d, score: score(c), move: c.pv[0], pv: c.pv })), mate: l[0] && l[0].mate > 0 && l[0].mate <= 3 ? { plies: l[0].mate, pv: l[0].pv.slice(0, l[0].mate), branches: [] } : null });
for (let i = first; i < SPECS.length; i += stepN) {
  const sp = SPECS[i];
  if (only && !only.split(',').includes(sp.key)) continue;
  const all = JSON.parse(fs.readFileSync(`out/${sp.key}.json`, 'utf8')), g = PICK[sp.key] ? all.find((x) => x.seed === PICK[sp.key]) : all[0], M = g.moves, N = M.length, t0 = Date.now();
  const res = Array(N + 1);
  /* from the end to the start: what comes later is already known when an earlier position is read */
  for (let p = N; p >= 0; p--) {
    if (p === N && g.end === '詰み') { res[p] = { ply: p, score: { kind: 'mate', value: 0, winner: N % 2 ? 'sente' : 'gote' }, candidates: [], mate: null }; continue; }
    res[p] = result(p, await look(M.slice(0, p), p < 24 ? NODES * .5 : NODES));
  }
  const rec = new T.Record();
  for (const u of M) if (!rec.append(rec.position.createMoveByUSI(u))) throw new Error('append ' + u);
  const me = sp.side === 'g' ? T.Color.WHITE : T.Color.BLACK, v = (r) => (r.score.kind === 'cp' ? r.score.value : r.score.winner === 'gote' ? -3000 : 3000);
  const std = pointsFor(rec, res, me).map((x) => x.mark || null);
  /* the positions worth five more seconds: both sides of the biggest changes, eight pairs at most */
  const dr = []; for (let p = 31; p < N; p++) dr.push([Math.abs(winRate(v(res[p - 1])) - winRate(v(res[p]))), p]);
  const pl = new Set(); dr.sort((a, b) => b[0] - a[0]).slice(0, 6).filter((x) => x[0] >= 7).forEach(([, p]) => { pl.add(p - 1); pl.add(p); });
  const deep = {};
  for (const p of [...pl].sort((a, b) => b - a)) { const l = await look(M.slice(0, p), DEEP); deep[p] = result(p, l); }
  const both = res.map((r) => (deep[r.ply] ? { ...r, deep: deep[r.ply] } : r)), pre = pointsFor(rec, both, me).map((x) => x.mark || null);
  fs.writeFileSync(`an/${sp.key}.json`, JSON.stringify({ key: sp.key, seed: g.seed, moves: M, end: g.end, win: g.win, tags: g.tags, res, deep, std, pre }));
  const f = (l) => l.map((m, p) => (m ? `${p}${{ 悪手: 'x', 疑問手: '?', 好手: '!', 詰み逃し: 'M' }[m]}` : '')).filter(Boolean).join(' ');
  console.log(`${sp.key} n=${N} ${((Date.now() - t0) / 1000).toFixed(0)}s std: ${f(std)} | pre: ${f(pre)} | deep ${Object.keys(deep).length} d=${Object.values(deep)[0]?.candidates[0]?.depth} | mates ${res.filter((r) => r.mate).length}`);
}
process.exit(0);
