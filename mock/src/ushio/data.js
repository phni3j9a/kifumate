/* ---------- app data: names, results, limits and prices are made up for the mock ---------- */
const TODAY = '2026-11-16';
/* character images (assets/crew), embedded by the build as name → data URI */
const IMG = /*__IMAGES__*/{};
const pic = (name, cls, alt) => `<img class="${cls}" src="${IMG[name] || ''}" alt="${alt || ''}" draggable="false">`;
const I = '居飛車', F = '振り飛車';
/* the app's own list of strategies and castles; a castle may grow out of another one */
const ST_MASTER = {
  [I]: ['矢倉', '角換わり', '相掛かり', '横歩取り', '雁木', '棒銀', '早繰り銀', '腰掛け銀', '右四間飛車', '袖飛車', '対四間飛車急戦', '対振り持久戦'],
  [F]: ['四間飛車', '三間飛車', '中飛車', '向かい飛車', '角交換振り飛車', '相振り飛車'],
};
const CS_MASTER = ['美濃囲い', '高美濃', '銀冠', '舟囲い', 'エルモ囲い', '金矢倉', '雁木囲い', '左美濃', '居飛車穴熊', '振り飛車穴熊', '中住まい'];
const CS_PARENT = { '高美濃': '美濃囲い', '銀冠': '高美濃' };

const DB = { plan: 'free', first: false, celebrated: true, online: true, names: [], usage: {}, games: [], backup: null, renew: '2026-12-16' };
/* There is one kind of analysis. Free: one game a day, and five tickets a month for more. Paid: ten games a day.
   The day starts again at midnight, tickets and the 300 minutes of real-time analysis on the first of the month
   (Japan time); tickets are not carried over. The minutes stay out of sight until less than a tenth is left.
   day: games counted today, tix: tickets left, rt: minutes used */
const TIX = 5;
const usageOf = (o) => ({ day: 0, tix: TIX, rt: 0, rtMax: 300, ...o });
/* what somebody on this plan has typically used by now */
const usageInUse = () => usageOf(paid() ? { day: 3, tix: 3, rt: 48 } : { tix: 3 });
/* when things come back, seen from TODAY */
const BACK = { day: 'あす0:00', month: '12月1日 0:00', left: '14時間19分' };
const nb = (t) => `<span class="nb">${t}</span>`;   // a date and its time stay on one line
let GSEQ = 0, GAME1 = null;

/* ---------- records are kept small (moves as text, numbers only) and unfolded when somebody looks at them ----------
   raw: { m: moves in USI, e: value of each position for sente, c: candidates [[value, line, mate?]…], x: { ply: 1|3 } proven mates,
          dp: { ply: [depth, candidates] } what a longer look finds, ks: marks, kp: marks of an analysis made by an older version,
          which had three candidates and longer looks of its own (g.an is 'pre'; it can still be read, but no longer made) } */
const MARKS = [null, '悪手', '疑問手', '詰み逃し'];
const tagOf = (t) => ({ st: t[0] ? [t[0], ...t[1]] : [], cs: t[2].slice() });
const copyTags = (t) => ({ s: { st: t.s.st.slice(), cs: t.s.cs.slice() }, g: { st: t.g.st.slice(), cs: t.g.cs.slice() } });
function gameOf(R, o = {}) {
  const me = DB.names[0] || 'tsubame', two = R.o.split('/'), tags = { s: tagOf(R.t.s), g: tagOf(R.t.g) };
  return {
    id: 'g' + (++GSEQ), key: R.k, date: R.d, sente: !R.me ? two[0] : R.me === 's' ? me : R.o, gote: !R.me ? two[1] : R.me === 'g' ? me : R.o,
    self: R.me, win: R.w, plies: R.m.split(' ').length, end: R.end, tags, auto: copyTags(tags), an: R.an, fav: !!R.fav, raw: R,
    by: {}, note: null, ...o,   // by: what the user has corrected by hand (res, side, s, g)
  };
}
const usisOf = (g) => g._u || (g._u = g.raw.m.split(' '));
/* pieces on the board after i moves */
function stAt(g, i) {
  const s = g._st || (g._st = [startState('lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1')]), U = usisOf(g);
  for (let k = s.length; k <= i; k++) s.push(play(s[k - 1], U[k - 1], moverSide(k)));
  return s[i];
}
const lazy = (o, k, f) => Object.defineProperty(o, k, { configurable: true, enumerable: true, get() { const v = f(); Object.defineProperty(o, k, { value: v, enumerable: true, configurable: true }); return v; } });
/* move texts of a line that starts at some position */
function jaLine(st, side, usis, last) {
  return usis.map((u) => { const t = jaIn(posOf(st), side, u, last); st = play(st, u, side); last = u.slice(2, 4); side = flip(side); return t; });
}
function candOf(g, i, c) {
  const pv = c[1].split(' '), o = { usi: pv[0], cp: c[0], mate: c[2] || null, pvUsi: pv };
  lazy(o, 'pv', () => jaLine(stAt(g, i), turnSide(i), pv, i ? usisOf(g)[i - 1].slice(2, 4) : null));
  lazy(o, 'ja', () => o.pv[0]);
  return o;
}
/* every position of a game with its value, candidates and mark; the analysis of an older version puts its longer looks in front.
   cands holds up to three moves because the real-time analysis needs them: what has been saved is only shown(g, i) */
function positions(g) {
  const key = g.an === 'pre' ? 'pre' : 'std';
  if (g._p && g._pk === key) return g._p;
  const R = g.raw, U = usisOf(g), deep = (key === 'pre' && R.dp) || {}, mk = (key === 'pre' ? R.kp : R.ks) || {};
  g._pk = key;
  g._p = Array.from({ length: U.length + 1 }, (_, i) => {
    const d = deep[i], cs = d ? d[1] : (R.c && R.c[i]) || [], p = { ply: i, deep: d ? d[0] : 0, cp: d ? cs[0][0] : R.e ? R.e[i] : null, mark: MARKS[mk[i] || 0] };
    if (i) { p.move = { ...moveOfUsi(U[i - 1], '') }; lazy(p.move, 'ja', () => jaIn(posOf(stAt(g, i - 1)), moverSide(i), U[i - 1], i > 1 ? U[i - 2].slice(2, 4) : null)); }
    lazy(p, 'cands', () => cs.map((c) => candOf(g, i, c)));
    p.tsume = (R.x && R.x[i]) || 0;
    p.shallow = d && R.e ? R.e[i] : null;
    return p;
  });
  return g._p;
}
const shown = (g, i) => positions(g)[i].cands.slice(0, g.an === 'pre' ? 3 : 1);
/* forget what was worked out for a game, after its analysis, its result or the user's side has changed */
function renew(g) { g._w = g._art = g._p = null; }

/* the state the mock normally opens in: an app that has been used for a few months */
function seedData() {
  DB.first = false; DB.celebrated = true;
  DB.names = ['tsubame', 'つばめ'];
  DB.usage = usageInUse();
  DB.backup = '2026-10-31';
  DB.games = window.GAMES.filter((R) => R.an !== 'import').map((R) => gameOf(R));
  GAME1 = DB.games[0];
}
/* a first launch: nothing saved, no names registered, nothing analysed yet */
function clearData() {
  DB.first = true; DB.celebrated = false;
  DB.names = []; DB.usage = usageOf(); DB.games = []; DB.backup = null; GAME1 = null;
}
const rawOf = (key) => window.GAMES.find((R) => R.k === key) || window.GAMES[0];

/* ---------- asking about a game ---------- */
const moverSide = (i) => (i % 2 ? 's' : 'g');
const turnSide = (i) => (i % 2 ? 'g' : 's');
const gameById = (id) => DB.games.find((g) => g.id === id);
const oppName = (g) => (g.self === 's' ? g.gote : g.sente);
const myTags = (g) => (g.self ? g.tags[g.self] : null);
const opTags = (g) => (g.self ? g.tags[flip(g.self)] : null);
/* the user's result in a record: 'w' won, 'l' lost, 'd' draw, 'u' not known; null when it is not the user's game */
const resOf = (g) => (!g.self ? null : g.win === 'd' ? 'd' : g.win === 'u' ? 'u' : g.win === g.self ? 'w' : 'l');
const resText = (g) => (g.win === 'd' ? '引き分け' : g.win === 'u' ? '結果は不明' : `${g.win === 's' ? '先手' : '後手'}の勝ち`);
const resW = { w: '勝ち', l: '負け', d: '引き分け', u: '結果不明' };
/* a side's strategy: the specific names, or the family when nothing more is known */
const stNames = (t) => (t.st.length > 1 ? t.st.slice(1) : t.st.length ? [t.st[0]] : []);
const csFinal = (t) => (t.cs.length ? t.cs[t.cs.length - 1] : null);
const byDate = () => DB.games.filter((g) => !g.sample).concat(DB.games.filter((g) => g.sample)).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
const tally = (l) => { const c = (k) => l.filter((g) => resOf(g) === k).length, w = c('w'), n = w + c('l'); return { w, l: n - w, d: c('d'), u: c('u'), n, r: n ? w / n * 100 : null }; };
/* the paid plan, and what is left; an analysis that is waiting or running has already put its share aside */
const paid = () => DB.plan === 'paid';
const booked = (p) => JOBS.filter((j) => j.pay === p).length;
const dayMax = () => (paid() ? 10 : 1);
const dayLeft = () => Math.max(0, dayMax() - DB.usage.day - booked('day'));
const tixLeft = () => Math.max(0, DB.usage.tix - booked('tix'));
/* what the next analysis would take: today's share first, then a ticket; null when both are gone */
const nextPay = () => (dayLeft() ? 'day' : !paid() && tixLeft() ? 'tix' : null);
const rtLeft = () => Math.max(0, DB.usage.rtMax - DB.usage.rt);
