/* ---------- move texts, and reading and writing KIF ---------- */
/* The text of a move. When two pieces of a kind could go to the same square, 右 左 直 上 寄 引 (打 for a drop)
   says which one moved: the usual rules, the same as the app's. */
function jaIn(pos, side, usi, last) {
  const g = gridOf(pos), to = usi.slice(2, 4), [tf, tr] = sq(to), d = side === 's' ? 1 : -1;
  const goes = (o) => reach(g, o.f, o.r).some(([a, b]) => a === tf && b === tr);
  const head = (side === 's' ? '▲' : '△') + (last === to ? '同' : ZEN[tf] + KAN[tr]);
  if (usi[1] === '*') {
    const k = usi[0];
    return head + KJ[k] + (pos.cells.some((o) => o.side === side && o.k === k && !o.prom && goes(o)) ? '打' : '');
  }
  const [ff, fr] = sq(usi.slice(0, 2)), c = g[fr - 1][ff - 1];
  const oth = pos.cells.filter((o) => !(o.f === ff && o.r === fr) && o.side === side && o.k === c.k && o.prom === c.prom && goes(o));
  const H = (o) => Math.sign(tf - o.f) * d, V = (o) => Math.sign(tr - o.r) * d;
  const hs = oth.filter((o) => V(o) === V(c)), vs = oth.filter((o) => H(o) === H(c));
  let t = '', up = true;
  if (hs.length) {
    if (c.prom && (c.k === 'B' || c.k === 'R')) t = H(c) > 0 || (!H(c) && H(hs[0]) < 0) ? '右' : H(c) < 0 || H(hs[0]) > 0 ? '左' : '';
    else if (H(c)) t = H(c) > 0 ? '右' : '左'; else { t = '直'; up = false; }
  }
  if (up && (vs.length || (!hs.length && oth.length))) t += V(c) < 0 ? '上' : V(c) > 0 ? '引' : '寄';
  const name = c.k === 'K' ? '玉' : c.prom ? KJL[c.k] : KJ[c.k];
  return head + name + t + (usi.endsWith('+') ? '成' : canPromote(c, fr, tr) ? '不成' : '');
}

const ENDS = { '投了': 'l', '詰み': 'l', '切れ負け': 'l', '千日手': 'd', '持将棋': 'd', '中断': 'u' };
const p2 = (n) => String(n).padStart(2, '0');
/* a saved game as KIF text; the thinking times are invented */
function kifOf(g) {
  const U = usisOf(g), N = U.length, clock = (s) => `${p2(Math.floor(s / 3600))}:${p2(Math.floor(s / 60) % 60)}:${p2(s % 60)}`;
  let seed = 7; for (const c of g.key || g.id) seed = (seed * 31 + c.charCodeAt(0)) % 9973;
  const start = 19 * 3600 + seed % 7200, day = g.date.replace(/-/g, '/'), rows = [], used = [0, 0];
  for (let i = 1; i <= N; i++) {
    const u = U[i - 1], st = stAt(g, i - 1), to = u.slice(2, 4), [tf, tr] = sq(to);
    let txt = i > 1 && U[i - 2].slice(2, 4) === to ? '同　' : ZEN[tf] + KAN[tr];
    if (u[1] === '*') txt += KJ[u[0]] + '打';
    else { const [f, r] = sq(u.slice(0, 2)), p = st.find((x) => !x.hand && x.f === f && x.r === r); txt += (p.k === 'K' ? '玉' : p.prom ? { P: 'と', L: '成香', N: '成桂', S: '成銀', B: '馬', R: '龍' }[p.k] : KJ[p.k]) + (u.endsWith('+') ? '成' : '') + `(${f}${r})`; }
    const dt = 2 + ((i * 7 + (i % 5) * 3 + seed) % (i > 35 ? 24 : 6));
    used[i % 2] += dt;
    rows.push(`${String(i).padStart(4)} ${txt.padEnd(7, '　')} (${String(Math.floor(dt / 60)).padStart(2)}:${p2(dt % 60)}/${clock(used[i % 2])})`);
  }
  rows.push(`${String(N + 1).padStart(4)} ${g.end}`);
  const last = g.win === 's' || g.win === 'g' ? `まで${N}手で${g.win === 's' ? '先手' : '後手'}の勝ち` : `まで${N}手で${g.end}`;
  return [`開始日時：${day} ${clock(start)}`, `終了日時：${day} ${clock(start + used[0] + used[1])}`, '手合割：平手', `先手：${g.sente}`, `後手：${g.gote}`, '手数----指手---------消費時間--', ...rows, last].join('\n');
}

const K_FROM = { '歩': 'P', '香': 'L', '桂': 'N', '銀': 'S', '金': 'G', '角': 'B', '飛': 'R', '玉': 'K', '王': 'K', 'と': 'P', '杏': 'L', '圭': 'N', '全': 'S', '馬': 'B', '竜': 'R', '龍': 'R', '成香': 'L', '成桂': 'N', '成銀': 'S' };
/* Reads a KIF text, checking that every move is legal. Returns the record, or { bad: why } with the reason in the user's words. */
function parseKif(text) {
  const lines = text.replace(/\r/g, '').split('\n'), head = {}, moves = [];
  let end = null, expect = 1;
  for (const raw of lines) {
    const h = /^\s*([^：:\s]+)[：:](.*)$/.exec(raw);
    if (h && !/^\s*\d+\s/.test(raw)) { head[h[1]] = h[2].trim(); continue; }
    if (/^変化[：:]/.test(raw)) break;
    const m = /^\s*(\d+)\s+(\S.*?)(?:\s*\(\s*\d+:\d+.*)?$/.exec(raw);
    if (!m) continue;
    const n = +m[1], t = m[2].replace(/[\s　]+/g, '');
    if (n !== expect) return { bad: 'gap', n: expect };
    if (ENDS[t] || /^(反則|入玉|不戦|不詰)/.test(t)) { end = t; break; }
    moves.push(t); expect++;
  }
  if (!moves.length) return { bad: 'none' };
  if (head['手合割'] && !/^平手/.test(head['手合割'])) return { bad: 'handicap' };
  let st = startState('lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1'), last = null;
  const usi = [];
  for (let i = 0; i < moves.length; i++) {
    const t = moves[i], side = moverSide(i + 1), m = /^(同|[１-９1-9][一二三四五六七八九１-９1-9])(成[香桂銀]|.)(成|不成)?(打|\((\d)(\d)\))?$/.exec(t), no = () => ({ bad: 'illegal', n: i + 1, t });
    if (!m || !K_FROM[m[2]]) return i === moves.length - 1 && !end ? { bad: 'cut' } : no();
    const to = m[1] === '同' ? last : [+han(m[1][0]), KAN.indexOf(m[1][1]) > 0 ? KAN.indexOf(m[1][1]) : +han(m[1][1])], k = K_FROM[m[2]], g = gridOf(posOf(st));
    if (!to) return no();
    let u;
    if (m[5]) {
      const [f, r] = [+m[5], +m[6]], c = f && r && g[r - 1][f - 1];
      if (!c || c.side !== side || c.k !== k || !legalFrom(g, f, r).some(([a, b]) => a === to[0] && b === to[1])) return no();
      u = toSq(f, r) + toSq(...to) + (m[3] === '成' ? '+' : '');
    } else {
      if (!st.some((p) => p.hand && p.side === side && p.k === k) || !legalDrops(g, k, side).some(([a, b]) => a === to[0] && b === to[1])) return no();
      u = `${k}*${toSq(...to)}`;
    }
    st = play(st, u, side); usi.push(u); last = to;
  }
  if (!end && !/まで\d+手/.test(text)) return { bad: 'cut' };
  end = end || '投了';
  const d = /(\d{4})[/年.-](\d{1,2})[/月.-](\d{1,2})/.exec(head['開始日時'] || head['対局日'] || ''), r = ENDS[end] || 'l', N = usi.length;
  const say = /まで\d+手で(先手|後手)の勝ち/.exec(text), win = say ? (say[1] === '先手' ? 's' : 'g') : r === 'l' ? (N % 2 ? 's' : 'g') : r;
  return { m: usi.join(' '), sente: head['先手'] || head['下手'] || '先手', gote: head['後手'] || head['上手'] || '後手', date: d ? `${d[1]}-${p2(d[2])}-${p2(d[3])}` : TODAY, end, win, plies: N };
}
/* what to say about a text that could not be read, worded like the app */
const BAD = {
  none: () => ['棋譜として読み取れませんでした', 'KIFの指し手や開始局面が見つかりません。最初の行から最後の行までコピーして、貼り付けてください。'],
  cut: () => ['途中で切れています', '指し手が途中で途切れています。KIFの全文を確認してください。'],
  gap: (b) => [`${b.n}手目が見つかりません`, '手数が連続していません。途中が欠けていないか確認してください。'],
  illegal: (b) => [`${b.n}手目を読めません`, `「${esc(b.t)}」は合法手ではありません。前の手が抜けていないか確認してください。`],
  handicap: () => ['駒落ちの棋譜です', 'このモックで読めるのは、平手の棋譜だけです。'],
  code: () => ['文字コードを読めません', 'UTF-8 または Shift_JIS のKIFを選んでください。'],
  big: () => ['ファイルが大きすぎます', 'ファイルは2MB以内にしてください。'],
};
