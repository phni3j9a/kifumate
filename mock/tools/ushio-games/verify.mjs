/* Checks the packed games and the mock's own shogi code against tsshogi: every move and every line in the saved analyses is legal
   and is written the way the library writes it, the legal moves offered on the board are the right ones, KIF goes out and comes
   back unchanged, and the small look-ahead that stands in for the real-time analysis only suggests legal moves.
   node verify.mjs            about 40 s; reads ../../dist/app-ushio.standalone.html, needs Playwright */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import * as T from 'tsshogi';

const { chromium } = createRequire(import.meta.url)('playwright');
const here = path.dirname(fileURLToPath(import.meta.url)), FILE = path.join(here, '../../dist/app-ushio.standalone.html');
const bad = [], count = {}, say = (k, x) => { bad.push(`${k}: ${x}`); }, n = (k, x = 1) => { count[k] = (count[k] || 0) + x; };

/* the page keeps its functions to itself: open the block that holds them for this check */
const html = fs.readFileSync(FILE, 'utf8'), end = html.lastIndexOf('}\n</script>');
if (end < 0) throw new Error('the end of the script was not found');
const page0 = `${html.slice(0, end)};globalThis.UT = { DB, stAt, posOf, gridOf, positions, usisOf, kifOf, parseKif, legalFrom, dropsOf, toSq, turnSide, play, MINI };\n${html.slice(end)}`;

const plain = (s) => s.replace(/[☗]/g, '▲').replace(/[☖]/g, '△').replace(/[\s　]/g, '');
const legalOf = (p) => {                                   // every legal move of a position, by the library
  const out = [], own = p.board.listNonEmptySquares().filter((s) => p.board.at(s).color === p.color);
  for (const f of own) for (const t of T.Square.all) { const m = p.createMove(f, t); if (!m) continue; if (p.isValidMove(m)) out.push(m.usi); const q = m.withPromote(); if (q !== m && T.isPromotableRank(p.color, f.rank) | T.isPromotableRank(p.color, t.rank) && p.isValidMove(q)) out.push(q.usi); }
  for (const k of ['pawn', 'lance', 'knight', 'silver', 'gold', 'bishop', 'rook']) if (p.hand(p.color).count(k)) for (const t of T.Square.all) { const m = p.createMove(k, t); if (m && p.isValidMove(m)) out.push(m.usi); }
  return [...new Set(out)].sort();
};

const b = await chromium.launch(), t0 = Date.now();
const open = async () => { const p = await b.newPage({ viewport: { width: 393, height: 852 }, reducedMotion: 'reduce' }); p.on('pageerror', (e) => say('page', e.message)); await p.setContent(page0); await p.waitForFunction(() => window.UT && UT.DB.games.length > 20); return p; };

/* ---------- the saved games: legality, notation, KIF ---------- */
async function games() {
  const p = await open();
  const all = await p.evaluate(() => {
    const { DB, positions, usisOf, kifOf, parseKif } = UT, line = (c) => [c.pvUsi, c.pv, c.mate];
    return DB.games.map((g) => { const P = positions(g); return { key: g.key, u: usisOf(g), ja: P.map((x) => (x.move ? x.move.ja : '')), c: P.map((x) => x.cands.map(line)), tsume: P.map((x) => x.tsume), kif: kifOf(g), back: parseKif(kifOf(g)).m }; });
  });
  const lib = [];
  for (const g of all) {
    const pos = new T.Position(); let last = null;
    for (let i = 0; i <= g.u.length; i++) {
      for (const [us, ja, mate] of g.c[i]) {
        const q = pos.clone(); let l = last;
        for (let k = 0; k < us.length; k++) {
          const m = q.createMoveByUSI(us[k]); if (!m || !q.isValidMove(m)) { say('line', `${g.key} ${i}: ${us[k]} is not legal`); break; }
          const want = plain(T.formatMove(q, m, l ? { lastMove: l } : {})), got = plain(ja[k]); n('moves in lines'); if (want !== got) say('line', `${g.key} ${i}: ${got} should be ${want}`);
          q.doMove(m); l = m;
          if (mate && k === mate - 1) { n('mates'); if (legalOf(q).length || !q.checked) say('mate', `${g.key} ${i}: not mate after ${ja.slice(0, mate).join(' ')}`); }
        }
      }
      if (i === g.u.length) break;
      const m = pos.createMoveByUSI(g.u[i]); if (!m || !pos.isValidMove(m)) { say('game', `${g.key} ${i + 1}: ${g.u[i]} is not legal`); break; }
      const want = plain(T.formatMove(pos, m, last ? { lastMove: last } : {})), got = plain(g.ja[i + 1]); n('moves of the games'); if (want !== got) say('game', `${g.key} ${i + 1}: ${got} should be ${want}`);
      if (i % 6 === 3) lib.push([g.key, i, legalOf(pos).join(' ')]);
      pos.doMove(m); last = m;
    }
    const r = T.importKIF(g.kif); if (r instanceof Error) say('KIF', `${g.key}: ${r.message}`); else { const u = r.moves.filter((x) => x.move instanceof T.Move).map((x) => x.move.usi); n('KIF files'); if (u.join() !== g.u.join()) say('KIF', `${g.key}: the library reads other moves`); }
    if (g.back !== g.u.join(' ')) say('KIF', `${g.key}: the mock does not read its own file back`);
  }
  /* a file written by another program is read too */
  for (const g of all.slice(0, 8)) {
    const r = T.importKIF(g.kif), text = T.exportKIF(r), u = await p.evaluate((t) => { const x = UT.parseKif(t); return x.m || JSON.stringify(x); }, text); n('KIF files by the library'); if (u !== g.u.join(' ')) say('KIF', `${g.key}: a file by the library is read as ${u.slice(0, 80)}`);
  }
  /* what the board offers */
  const mine = await p.evaluate((l) => {
    const { DB, stAt, posOf, gridOf, legalFrom, dropsOf, toSq, turnSide } = UT, far = (s, r) => (s === 's' ? r <= 3 : r >= 7);
    return l.map(([key, i]) => {
      const g = DB.games.find((x) => x.key === key), pos = posOf(stAt(g, i)), G = gridOf(pos), side = turnSide(i), out = [];
      for (const c of pos.cells) if (c.side === side) for (const [f, r] of legalFrom(G, c.f, c.r)) { const u = toSq(c.f, c.r) + toSq(f, r), can = !c.prom && 'PLNSBR'.includes(c.k) && (far(side, c.r) || far(side, r)), e = side === 's' ? r : 10 - r, must = ((c.k === 'P' || c.k === 'L') && e === 1) || (c.k === 'N' && e <= 2); if (!must || c.prom) out.push(u); if (can) out.push(u + '+'); }
      for (const k of Object.keys(pos.hands[side])) for (const [f, r] of dropsOf(G, k, side)) out.push(`${k}*${toSq(f, r)}`);
      return [...new Set(out)].sort().join(' ');
    });
  }, lib);
  lib.forEach(([key, i, want], j) => { n('positions with all legal moves'); if (mine[j] !== want) { const A = new Set(mine[j].split(' ')), B = new Set(want.split(' ')); say('legal', `${key} ${i}: too many ${[...A].filter((x) => !B.has(x))} missing ${[...B].filter((x) => !A.has(x))}`); } });
  /* a pawn may not be dropped to give mate */
  const q = await p.evaluate(() => { const S = (k, side, f, r, prom) => ({ k, side, f, r, prom: !!prom, hand: false }), st = [S('K', 'g', 1, 1), S('L', 'g', 2, 1), S('G', 's', 1, 3), S('N', 'g', 3, 1), S('G', 's', 3, 2), S('K', 's', 5, 9), { k: 'P', side: 's', hand: true }], G = UT.gridOf(UT.posOf(st)); return UT.dropsOf(G, 'P', 's').some(([f, r]) => f === 1 && r === 2); });
  n('pawn drop mate'); if (q) say('legal', 'a pawn can be dropped for mate');
  await p.close();
}

/* ---------- the stand-in for the real-time analysis ---------- */
async function mini(part, of) {
  const p = await open();
  const l = await p.evaluate(async ([part, of]) => {
    const { DB, stAt, posOf, gridOf, legalFrom, dropsOf, toSq, turnSide, positions, play, usisOf, MINI } = UT, out = [], games = DB.games.filter((g) => g.raw.e); let seed = 77 + part; const rnd = (k) => { seed = (seed * 16807) % 2147483647; return seed % k; };
    for (let j = 0; j < 32; j++) {
      const g = games[(j * of + part) % games.length], i = 12 + rnd(g.plies - 14), side = turnSide(i), st = stAt(g, i), pos = posOf(st), G = gridOf(pos), mv = [];
      for (const c of pos.cells) if (c.side === side) for (const [f, r] of legalFrom(G, c.f, c.r)) mv.push(toSq(c.f, c.r) + toSq(f, r));
      const u = j % 2 ? usisOf(g)[i] : mv[rnd(mv.length)], own = positions(g)[i + 1]; if (/^[1-9]/.test(u) && !u.endsWith('+')) { const c = G[u.charCodeAt(1) - 97][u[0] - 1], r = u.charCodeAt(3) - 96, e = side === 's' ? r : 10 - r; if (!c.prom && (((c.k === 'P' || c.k === 'L') && e === 1) || (c.k === 'N' && e <= 2))) continue; }
      const t = performance.now(), r = await MINI.think(play(st, u, side), side === 's' ? 'g' : 's', () => false);
      out.push({ key: g.key, i, u, r, ms: performance.now() - t, saved: j % 2 ? own.cp : null, moves: usisOf(g).slice(0, i) });
    }
    return out;
  }, [part, of]);
  for (const x of l) {
    const pos = new T.Position(); for (const u of x.moves) pos.doMove(pos.createMoveByUSI(u)); const m = pos.createMoveByUSI(x.u); if (!m || !pos.isValidMove(m)) continue; pos.doMove(m); n('positions looked at');
    if (!x.r.pv.length) { if (legalOf(pos).length) say('mini', `${x.key} ${x.i} ${x.u}: no move, although there is one`); continue; }
    const q = pos.clone(); x.r.pv.forEach((u, k) => { const m2 = q.createMoveByUSI(u); if (!m2 || !q.isValidMove(m2)) say('mini', `${x.key} ${x.i} ${x.u}: ${u} (${k + 1} of ${x.r.pv}) is not legal`); else q.doMove(m2); });
    if (x.r.mate && (legalOf(q).length || !q.checked)) say('mini', `${x.key} ${x.i} ${x.u}: says mate in ${x.r.mate}, but ${x.r.pv} is not`);
    if (x.ms > 1600) say('mini', `${x.key} ${x.i}: ${Math.round(x.ms)} ms`);
    if (x.saved != null && Math.abs(x.saved) < 3000) pairs.push([x.saved, x.r.v]);
  }
  await p.close();
}
const pairs = [];
await games();
await Promise.all([0, 1, 2].map((k) => mini(k, 3)));
await b.close();
/* how often it agrees about who is ahead, where the saved analysis sees a clear lead */
const clear = pairs.filter(([a]) => Math.abs(a) > 500), same = clear.filter(([a, v]) => Math.sign(a) === Math.sign(v)).length;
console.log(Object.entries(count).map(([k, v]) => `${k}: ${v}`).join('\n')); console.log(`agrees about who is ahead: ${same} of ${clear.length} clear positions`);
console.log(bad.length ? `\n${bad.slice(0, 60).join('\n')}\n\n${bad.length} problems` : '\nok: nothing found', `(${((Date.now() - t0) / 1000).toFixed(0)} s)`);
process.exit(bad.length ? 1 : 0);
