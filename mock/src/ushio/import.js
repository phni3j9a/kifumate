/* ---------- taking a record in ---------- */
const IM = { text: '', st: 'empty', side: null, kind: 'pre', G: null };
const okKif = (t) => /先手：\S/.test(t) && /後手：\S/.test(t) && /^\s*1\s+\S+/m.test(t);
function readKif(t) {
  IM.text = t; IM.side = null; IM.G = null;
  if (!t.trim()) { IM.st = 'empty'; return; }
  if (!okKif(t)) { IM.st = 'bad'; return; }
  const own = DB.games.find((g) => g.data && !g.sample && kifText({ ...g.data, meta: { ...g.data.meta, sente: g.sente, gote: g.gote, date: g.date } }) === t);
  if (own) { IM.st = 'dup'; IM.dup = own; return; }
  IM.st = 'ok'; IM.G = window.KIFU2;
  IM.side = DB.names.includes(IM.G.meta.sente) ? 's' : DB.names.includes(IM.G.meta.gote) ? 'g' : null; IM.auto = !!IM.side;
}
let imT = 0;
PAGES.import = () => {
  const M = IM.G && IM.G.meta;
  let b;
  if (IM.st === 'ok') {
    const bn = (s, n) => `<button type="button" class="${s}" data-a="imside" data-v="${s}" aria-pressed="${IM.side === s}"><small>${s === 's' ? '☗先手' : '☖後手'}</small><b>${esc(n)}</b></button>`;
    const none = paid() ? (IM.kind === 'pre' ? preLeft() : totLeft()) <= 0 : totLeft() <= 0;
    b = `<div class="im-ok"><div class="im-b" id="im-b"></div><div class="im-t"><b>読み取れました</b><small>${dLong(M.date)}</small><small>${M.plies}手・${M.winner === 'sente' ? '先手' : '後手'}の勝ち（${M.endReason}）</small><button type="button" class="tx" data-a="imclear">別の棋譜にする</button></div></div>
      <h3>あなたはどちらですか</h3><div class="who">${bn('g', M.gote)}${bn('s', M.sente)}</div>
      <p class="nt">${IM.auto && IM.side ? `登録した名前「${esc(IM.side === 's' ? M.sente : M.gote)}」と一致しました。` : IM.side === 'x' ? '自分以外の対局として保存します。戦績には数えません。' : IM.side ? 'この名前は、次から自動で見分けます。' : '名前を押して選んでください。'}${IM.side === 'x' ? '' : '<button type="button" class="tx" data-a="imside" data-v="x">どちらも自分ではない</button>'}</p>
      ${paid() ? seg('imkind', [['pre', `精密解析（あと${preLeft()}局）`], ['std', 'ふつうの解析']], IM.kind) : ''}
      <button type="button" class="bt ink wide" data-a="imsave" data-v="1" ${IM.side && !none ? '' : 'disabled'}>保存して解析する</button><button type="button" class="bt wide" data-a="imsave" data-v="" ${IM.side ? '' : 'disabled'}>保存だけする</button>`;
  } else {
    b = `<textarea id="imx" class="in${IM.st === 'bad' ? ' ng' : ''}" rows="7" placeholder="ここにKIF形式の棋譜を貼り付けます" aria-label="棋譜の文字">${esc(IM.st === 'dup' ? '' : IM.text)}</textarea>
      ${IM.st === 'bad' ? `<div class="im-n">${pic('sys-invalid', 'bp')}<p><b>棋譜として読み取れませんでした</b>KIF形式の文字を、最初の行から最後までコピーして貼り付けてください。</p></div>` : IM.st === 'dup' ? `<div class="im-n">${pic('sys-duplicate', 'bp')}<p><b>同じ棋譜が保存されています</b>${dLong(IM.dup.date)}の ${esc(oppName(IM.dup))} との対局です。<button type="button" class="tx" data-a="open" data-v="${IM.dup.id}">ひらく</button></p></div>` : ''}
      <button type="button" class="bt ink wide" data-a="impaste">${ic('paste')}コピーした棋譜を貼り付ける</button><button type="button" class="bt wide" data-a="imfile">${ic('file')}ファイルを選ぶ</button>
      <p class="nt">このモックでは、「貼り付ける」で新しい対局、「ファイルを選ぶ」で保存済みの対局の見本が入ります。</p>${IM.st === 'empty' ? shore('onb-2') : ''}`;
  }
  return `${pageHead('棋譜を取り込む')}<div class="spc im">${b}</div>`;
};
/* the whole record plays through once, as proof that it was read */
PAGES.import.after = (p) => {
  clearInterval(imT);
  const x = $('#imx', p);
  if (x) x.oninput = () => { const was = IM.st; readKif(x.value); if (IM.st === 'ok' || (IM.st === 'dup')) redraw(); else if (was !== IM.st && IM.st === 'empty') x.classList.remove('ng'); else IM.st = was === 'bad' ? 'bad' : 'empty'; };
  if (x) x.onblur = () => { if (x.value.trim() && !okKif(x.value)) { IM.text = x.value; IM.st = 'bad'; if (x.isConnected) redraw(); } };
  const b = $('#im-b', p);
  if (!b) return;
  const P = IM.G.positions, bot = IM.side === 'g' ? 'g' : 's', all = [startState(P[0].sfen)];
  for (let i = 1; i < P.length; i++) all.push(play(all[i - 1], P[i].move.usi, moverSide(i)));
  let i = IM.seen || RM.matches ? P.length - 1 : 0;
  const d = () => { b.innerHTML = `${miniBoard(all[i], bot, i ? sq(P[i].move.to) : null)}<small>${i}手目</small>`; };
  d();
  if (i === 0) imT = setInterval(() => { if (!b.isConnected || i >= P.length - 1) { clearInterval(imT); IM.seen = true; return; } i++; d(); }, 34);
};
A.impaste = () => { IM.seen = false; readKif(kifText(window.KIFU2)); koma(1); redraw(); };
A.imfile = () => { const g = GAME1 || DB.games.find((x) => x.data && !x.sample); IM.seen = false; readKif(kifText(g ? { ...g.data, meta: { ...g.data.meta, sente: g.sente, gote: g.gote, date: g.date } } : window.KIFU2)); redraw(); };
A.imclear = () => { readKif(''); redraw(); };
A.imside = (v) => { IM.side = v; IM.auto = false; redraw(); };
A.imkind = (v) => { IM.kind = v; redraw(); };
A.imsave = (an) => {
  const g = gameFromData(IM.G, 'none'), n = IM.side === 's' ? g.sente : g.gote;
  g.self = IM.side === 'x' ? null : IM.side;
  if (g.self && !DB.names.includes(n)) DB.names.push(n);
  const kind = paid() ? IM.kind : 'std';
  DB.games.push(g); readKif(''); popAll(); UI.tab = 'home'; HM.f = 'all'; drawTabs();
  if (!an) { toast('保存しました'); return; }
  openGame(g.id, { ply: 0 }); setTimeout(() => startRun(g, kind), 700);
};
