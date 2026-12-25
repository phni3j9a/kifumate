/* Pack the analysed games into the one small file the page embeds.
   node pack.mjs <output.json>   (reads an/<key>.json) */
import fs from 'fs';
import { SPECS } from './specs.mjs';
const CODE = { 悪手: 1, 疑問手: 2, 詰み逃し: 3 }, uniq = (l) => l.filter((x, i) => l.indexOf(x) === i);
const cp = (s) => (s.kind === 'cp' ? s.value : s.winner === 'sente' ? 3000 : -3000);
const cand = (c, k) => { const o = [cp(c.score), c.pv.slice(0, k ? 5 : 7).join(' ')]; if (c.score.kind === 'mate' && c.score.value > 0 && c.score.value <= 3) { o.push(c.score.value); if (!k) o[1] = c.pv.slice(0, Math.max(3, c.score.value)).join(' '); } return o; };
const marks = (l) => Object.fromEntries(l.map((m, i) => [i, CODE[m] || 0]).filter((x) => x[1]));
const out = [];
for (const sp of SPECS) {
  const f = `an/${sp.key}.json`;
  if (!fs.existsSync(f)) { console.log('missing', sp.key); continue; }
  const a = JSON.parse(fs.readFileSync(f, 'utf8')), N = a.moves.length, t = (s) => [a.tags[s].fam || '', uniq(a.tags[s].st), uniq(a.tags[s].cs)];
  const w = a.end === '千日手' ? 'd' : a.end === '中断' ? 'u' : a.win, res = w === 'd' || w === 'u' ? w : !sp.side ? null : w === sp.side ? 'w' : 'l';
  if (sp.side && res !== sp.res) throw new Error(`${sp.key}: ${res} instead of ${sp.res}`);
  if (a.res.length !== N + 1) throw new Error(sp.key + ' length');
  out.push({ k: sp.key, d: sp.date, o: sp.opp, me: sp.side || null, w, end: a.end, an: sp.kind, ...(sp.fav ? { fav: 1 } : {}), t: { s: t('s'), g: t('g') }, m: a.moves.join(' '),
    e: a.res.map((r) => cp(r.score)), c: a.res.map((r, i) => (i === N ? [] : r.candidates.map(cand))), x: Object.fromEntries(a.res.filter((r) => r.mate && r.ply < N).map((r) => [r.ply, r.mate.plies])),
    dp: Object.fromEntries(Object.values(a.deep).sort((p, q) => p.ply - q.ply).map((r) => [r.ply, [r.candidates[0].depth, r.candidates.map(cand)]])), ks: marks(a.std), ...(sp.kind === 'pre' ? { kp: marks(a.pre) } : {}) });
}
const text = JSON.stringify(out);
fs.writeFileSync(process.argv[2], text);
console.log(out.length, 'games', (text.length / 1024).toFixed(0), 'KB');
for (const g of out) console.log(g.k.padEnd(16), g.d, g.an.padEnd(6), g.me, g.w, g.end, String(g.m.split(' ').length).padStart(3), g.t.s.flat().join('/'), 'vs', g.t.g.flat().join('/'), '| deep', Object.keys(g.dp).length, '| own', Object.entries(g.kp || g.ks).filter(([i]) => (i % 2 ? 's' : 'g') === g.me).map(([i, c]) => i + ['', 'x', '?', 'M'][c]).join(' '));
