/* Self-play for the sample games: both sides first follow a plan (a real opening set-up), as long as the engine
   does not object, then play on with human-sized errors at a few chosen moments.
   node play.mjs <first> <step> <tries>   → out/<key>.json (every attempt, best first) */
import fs from 'fs';
import { engine } from './engine.mjs';
import { classifyMoves, winRate, T } from './app.mjs';
import { PLANS, SPECS } from './specs.mjs';
const [first, stepN, tries, only] = [+process.argv[2], +process.argv[3], +process.argv[4] || 4, process.argv[5]];
fs.mkdirSync('out', { recursive: true });
const eng = await engine({ MultiPV: 1, USI_Hash: 128 });
const rot = (u) => u.replace(/[1-9][a-i]/g, (s) => `${10 - Number(s[0])}${String.fromCharCode(202 - s.charCodeAt(1))}`);
const rngOf = (seed) => { let h = 2166136261; for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; }; };
/* the last full set of lines the engine printed, best first; cp is seen from the side to move */
export async function search(moves, nodes, multipv = 1) {
  eng.set('MultiPV', multipv);
  const o = await eng.go(`startpos moves ${moves.join(' ')}`, `nodes ${nodes}`), by = {};
  for (const l of o) {
    const m = /^info .*?depth (\d+).*? score (cp|mate) (-?\+?\d+|-|\+)( lowerbound| upperbound)?(?: multipv (\d+))?.* pv (.+)$/.exec(l);
    if (!m || m[4]) continue;
    const k = +(m[5] || 1), v = +m[3];
    by[k] = { d: +m[1], cp: m[2] === 'cp' ? Math.max(-2990, Math.min(2990, v)) : (v > 0 ? 3000 : -3000), mate: m[2] === 'mate' ? v : null, pv: m[6].trim().split(/\s+/) };
  }
  return Object.keys(by).map(Number).sort((a, b) => a - b).map((k) => ({ ...by[k], usi: by[k].pv[0] })).filter((x) => /^[1-9PLNSGBR]/.test(x.usi));
}
const wr = (cp) => winRate(cp);
function newPos(moves) { const p = new T.Position(); for (const u of moves) p.doMove(p.createMoveByUSI(u)); return p; }
const legal = (p, u) => { const m = p.createMoveByUSI(u); return m && p.isValidMove(m) ? m : null; };

async function attempt(sp, seed) {
  const r = rngOf(sp.key + ':' + seed), moves = [], p = new T.Position(), log = [], res = sp.res;
  const me = sp.side || 's', win = sp.side ? (res === 'w' ? me : res === 'l' ? (me === 's' ? 'g' : 's') : null) : res;
  const plan = {}; plan[me] = (PLANS[sp.me] || '').split(' ').filter(Boolean); plan[me === 's' ? 'g' : 's'] = (PLANS[sp.op] || '').split(' ').filter(Boolean);
  const free = sp.me === 'free';
  const doM = (u) => { p.doMove(p.createMoveByUSI(u)); moves.push(u); };
  for (const u of sp.open) { if (!legal(p, u)) throw new Error(`${sp.key}: ${moves.length + 1} ${u} is not legal\n${p.sfen}`); doM(u); log.push([null, 0]); }
  const ev = [[36 + r() * 8, 'any', 11 + r() * 8], [45 + r() * 10, 'lead', 22 + r() * 18], [58 + r() * 10, 'lead', 24 + r() * 22], [72 + r() * 12, 'loser', 28 + r() * 22], [88 + r() * 10, 'loser', 28 + r() * 20]];
  if (sp.mood === 'draw' || sp.mood === 'cut') ev.length = 1;
  const op = me === 's' ? 'g' : 's';
  if (sp.mood === 'story') ev.splice(0, 9, [40 + r() * 3, me, 11 + r() * 6], [49 + r() * 4, op, 20 + r() * 12], [59 + r() * 4, me, 30 + r() * 12], [74 + r() * 6, op, 38 + r() * 12], [84 + r() * 5, op, 22 + r() * 20]);
  let ei = 0, low = 0, missed = false, wait = 0, end = null, rep = null;
  for (let ply = moves.length; ply < 150; ply++) {
    const side = ply % 2 ? 'g' : 's', left = plan[side];
    let pick = null, drop = 0;
    if (left.length && ply < 46) {
      const b = (await search(moves, 20000))[0], floor = b.cp < -330 ? 70 : ply < 14 ? 200 : 140;
      if (b.mate == null) for (const m of left.slice(0, 7)) {
        const u = side === 's' ? m : rot(m);
        if (!legal(p, u)) continue;
        const a = (await search([...moves, u], 20000))[0];
        if (a && a.mate == null && -a.cp >= b.cp - floor) { pick = u; left.splice(left.indexOf(m), 1); drop = 0; break; }
      }
      if (!pick) pick = b.usi;
      log.push([Math.round((side === 's' ? 1 : -1) * b.cp), 0]);
    } else {
      const e = ev[ei], due = e && ply >= e[0];
      const c = await search(moves, due ? 90000 : 45000, due ? 24 : 6);
      if (!c.length) { end = '詰み'; break; }
      const w0 = wr(c[0].cp), leader = w0 >= 50 ? side : side === 's' ? 'g' : 's';
      const sd = !e ? null : e[1].length === 1 ? e[1] : e[1] === 'loser' ? (win ? (win === 's' ? 'g' : 's') : null) : e[1] === 'lead' ? leader : side;
      pick = c[0].usi;
      if (sp.mood === 'draw' && ply >= 52 && Math.abs(c[0].cp) < 220 && !rep) {
        /* both sides shuffle a piece to and fro until the position has come up four times */
        const quiet = (q, l) => l.map((x) => x.usi).find((u) => { const m = q.createMoveByUSI(u); return u[1] !== '*' && !u.endsWith('+') && m && !m.capturedPieceType && 'gold silver king rook'.split(' ').includes(m.pieceType) && (() => { return true; })(); });
        const a = quiet(p, c);
        if (a) {
          const q = newPos([...moves, a]), c2 = await search([...moves, a], 45000, 10), b = quiet(q, c2);
          const back = (u) => u.slice(2, 4) + u.slice(0, 2);
          if (b) {
            const cyc = [a, b, back(a), back(b)], seq = [...cyc, ...cyc, ...cyc], t = newPos(moves);
            let ok = true; for (const u of seq) { const m = legal(t, u); if (!m) { ok = false; break; } t.doMove(m); }
            if (ok) rep = seq;
          }
        }
        if (rep) { for (const u of rep) { doM(u); log.push([Math.round((side === 's' ? 1 : -1) * c[0].cp), 0]); } end = '千日手'; break; }
      }
      if (sp.mood === 'cut' && ply >= 66) { end = '中断'; break; }
      const low3 = c[0].mate != null && c[0].mate > 0 && c[0].mate <= 3;
      if (low3 && (sp.mood === 'miss' || sp.mood === 'story') && !missed && side === me) {
        const alt = (await search(moves, 90000, 12)).find((x) => x.mate == null && x.cp > 700);
        if (alt) { missed = true; pick = alt.usi; drop = -1; }
      } else if (due && sd === side && w0 >= e[2] * .9 + 4) {
        const t = c.map((x) => ({ u: x.usi, d: w0 - wr(x.cp), mate: x.mate })).filter((x) => x.mate == null && Math.abs(x.d - e[2]) < 9).sort((a, b) => Math.abs(a.d - e[2]) - Math.abs(b.d - e[2]));
        if (t.length) { const x = t[Math.floor(r() * Math.min(3, t.length))]; pick = x.u; drop = x.d; ei++; wait = 0; } else if (++wait > 7) { ei++; wait = 0; }
      } else if (due && e[1] === 'loser' && win && (win === side ? w0 : 100 - w0) > 90) { ei++; }
      else if (w0 < 88 && w0 > 12) {
        const tol = free && ply < 40 ? 7 : 3.6, pool = c.filter((x) => w0 - wr(x.cp) <= tol && x.mate == null), ws = pool.map((x) => Math.exp(-(w0 - wr(x.cp)) / (free ? 4 : 1.5)));
        let z = r() * ws.reduce((a, b) => a + b, 0);
        for (let i = 0; i < pool.length; i++) { z -= ws[i]; if (z <= 0) { pick = pool[i].usi; drop = w0 - wr(pool[i].cp); break; } }
      }
      log.push([Math.round((side === 's' ? 1 : -1) * c[0].cp), Math.round(drop)]);
      if (w0 < 3.2 && ply > 60) { if (++low >= 2 && sp.end !== '詰み' && low >= 2 + Math.floor(r() * 3)) { end = '投了'; break; } }
    }
    doM(pick);
  }
  if (!end) return null;
  if (end === '詰み' && sp.end !== '詰み') end = '詰み';
  const loser = end === '千日手' || end === '中断' ? null : moves.length % 2 ? 'g' : 's', got = loser ? (loser === 's' ? 'g' : 's') : null;
  const c = classifyMoves(new T.Position(), (() => { const q = new T.Position(), out = []; for (const u of moves) { const m = q.createMoveByUSI(u); out.push(m); q.doMove(m); } return out; })());
  const tg = (x) => ({ fam: x.family, st: [...new Set(x.strategies.map((s) => s.name))], cs: x.castles.map((s) => s.name) });
  const tags = { s: tg(c.sides.black), g: tg(c.sides.white) };
  const big = { s: 0, g: 0 }; log.forEach(([, d], i) => { if (i > 30 && (d >= 10 || d === -1)) big[i % 2 ? 'g' : 's']++; });
  const ws = log.filter((x) => x[0] != null).map((x) => wr(x[0])); let turns = 0, last = 0;
  for (const w of ws) { const s = w > 64 ? 1 : w < 36 ? -1 : 0; if (s && s !== last) { if (last) turns++; last = s; } }
  const want = 1000 * (got === win || !win) - Math.max(0, moves.length - 128) * 4 - Math.max(0, 72 - moves.length) * 5 + Math.min(4, big[me]) * 30 + Math.min(3, turns) * (sp.mood === 'drama' ? 60 : 25) + (tags[me].st.length + tags[me].cs.length + tags[me === 's' ? 'g' : 's'].st.length + tags[me === 's' ? 'g' : 's'].cs.length) * 14 + (missed ? 80 : 0) + (end === sp.end ? 60 : 0);
  return { seed, moves, end, win: got, tags, big, turns, n: moves.length, score: Math.round(want), log };
}
for (let i = first; i < SPECS.length; i += stepN) {
  const sp = { ...SPECS[i], ...(process.env.MOOD ? { mood: process.env.MOOD } : {}) }, from = +process.env.FROM || 1;
  if (only && !only.split(',').includes(sp.key)) continue;
  const all = [];
  for (let s = from; s < from + tries; s++) {
    const t = Date.now();
    try { const a = await attempt(sp, s); if (a) { all.push(a); console.log(`${sp.key} #${s} n=${a.n} ${a.end} win=${a.win} big=${a.big.s}/${a.big.g} turns=${a.turns} score=${a.score} me=${JSON.stringify(a.tags[sp.side || 's'])} op=${JSON.stringify(a.tags[sp.side === 'g' ? 's' : 'g'])} ${((Date.now() - t) / 1000).toFixed(0)}s`); } else console.log(`${sp.key} #${s} no end`); } catch (e) { console.log(`${sp.key} #${s} ERR ${e.message}`); if (/not legal/.test(e.message)) break; }
    fs.writeFileSync(`out/${sp.key}${process.env.OUT || ''}.json`, JSON.stringify(all.sort((a, b) => b.score - a.score)));
  }
}
process.exit(0);
