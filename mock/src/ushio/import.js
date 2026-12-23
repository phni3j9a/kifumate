/* ---------- taking a record in: paste or a file, whose game it is, save, analyse ---------- */
const IM = { text: '', st: 'empty', side: null, why: '', kind: 'pre', rec: null, bad: null, dup: null, seen: false };
const hitName = (n) => DB.names.some((x) => x.normalize('NFKC').toLowerCase() === n.normalize('NFKC').toLowerCase());
function readKif(t) {
  Object.assign(IM, { text: t, side: null, why: '', rec: null, bad: null, dup: null, seen: false });
  if (!t.trim()) { IM.st = 'empty'; return; }
  if (t.length > 2 * 1024 * 1024) { IM.st = 'bad'; IM.bad = { bad: 'big' }; return; }
  const r = parseKif(t);
  if (r.bad) { IM.st = 'bad'; IM.bad = r; return; }
  IM.dup = DB.games.find((g) => !g.sample && g.raw.m === r.m && g.sente === r.sente && g.gote === r.gote);
  if (IM.dup) { IM.st = 'dup'; return; }
  IM.st = 'ok'; IM.rec = r;
  const a = hitName(r.sente), b = hitName(r.gote);
  if (a && !b) { IM.side = 's'; IM.why = 'name'; } else if (b && !a) { IM.side = 'g'; IM.why = 'name'; } else IM.why = a ? 'both' : DB.names.length ? 'none' : 'empty';
}
const whyText = () => {
  const r = IM.rec, n = IM.side === 'g' ? r.gote : r.sente;
  if (IM.side === 'x') return '自分以外の対局です。保存・再生・解析はできます。戦績には数えません。';
  if (IM.why === 'hand') return hitName(n) ? '手で指定しました。' : `手で指定しました。「${esc(n)}」は、次から自動で見分けます。`;
  return { name: `登録した名前「${esc(n)}」と一致しました。`, both: '先手と後手のどちらも、登録した名前に当てはまります。押して選んでください。', none: '登録した名前に当てはまる対局者がいません。押して選んでください。', empty: '対局者名がまだ登録されていません。あなたの名前を押してください。' }[IM.why];
};
let imT = 0;
PAGES.import = () => {
  let b;
  if (IM.st === 'ok') {
    const r = IM.rec, side = (s, n) => `<button type="button" class="${s}" data-a="imside" data-v="${s}" aria-pressed="${IM.side === s}"><small>${s === 's' ? '☗先手' : '☖後手'}</small><b>${esc(n)}</b>${IM.side === s ? `<em>${ic('check')}あなた</em>` : ''}</button>`;
    const pre = paid() && IM.kind === 'pre', left = pre ? preLeft() : totLeft(), over = left <= 0;
    b = `<div class="im-ok"><div class="im-b" id="im-b"></div><div class="im-t"><b>読み取れました</b><small>${dLong(r.date)}</small><small>${r.plies}手 ${esc(r.end)}</small><small>${resText(r)}</small><button type="button" class="tx" data-a="imclear">別の棋譜にする</button></div></div>
      <h3>あなたはどちらですか</h3><div class="who">${side('g', r.gote)}${side('s', r.sente)}</div>
      <p class="nt" id="im-w">${whyText()}</p>${IM.side === 'x' ? '' : '<button type="button" class="tx lft" data-a="imside" data-v="x">どちらも自分ではない</button>'}
      ${paid() ? `<h3>解析の種類</h3>${seg('imkind', [['pre', `精密解析<small>あと${preLeft()}局</small>`], ['std', `ふつう<small>あと${totLeft()}局</small>`]], IM.kind, '解析の種類')}` : ''}
      ${over ? `<p class="nt">${pre ? '今週の精密解析は残り0局です。ふつうの解析は使えます。' : '今週の解析は残り0局です。月曜の午前0時に、また使えます。'}</p>` : ''}
      <button type="button" class="bt ink wide" data-a="imsave" data-v="1" ${IM.side && !over ? '' : 'disabled'}>保存して解析する${paid() ? '' : `<small>今週あと${totLeft()}局</small>`}</button><button type="button" class="bt wide" data-a="imsave" data-v="" ${IM.side ? '' : 'disabled'}>保存だけする</button>`;
  } else {
    const [h, s] = IM.st === 'bad' ? BAD[IM.bad.bad](IM.bad) : [];
    b = `<textarea id="imx" class="in${IM.st === 'bad' ? ' ng' : ''}" rows="6" placeholder="ここにKIF形式の棋譜を貼り付けます" aria-label="棋譜の文字" spellcheck="false">${esc(IM.st === 'dup' ? '' : IM.text)}</textarea>
      ${IM.st === 'bad' ? `<div class="im-n" role="alert">${pic('sys-invalid', 'bp')}<p><b>${h}</b>${s}</p></div>` : ''}${IM.st === 'dup' ? `<div class="im-n" role="alert">${pic('sys-duplicate', 'bp')}<p><b>同じ棋譜が保存されています</b>${dLong(IM.dup.date)}の${esc(oppOf(IM.dup))}との対局です。二重に保存すると戦績も二重に数えられるため、取り込みません。</p></div><button type="button" class="bt wide" data-a="open" data-v="${IM.dup.id}">保存済みの棋譜を開く</button>` : ''}
      <button type="button" class="bt ink wide" data-a="impaste">${ic('paste')}コピーした棋譜を貼り付ける</button><label class="bt wide">${ic('file')}ファイルを選ぶ<input type="file" id="imf" accept=".kif,.kifu,.txt,text/plain" class="hid"></label>
      <p class="nt">対局サービスへのログインや連携は要りません。<button type="button" class="tx" data-a="kifinfo">KIFとは</button></p>
      <section class="mockbox"><h3>モック用の見本を入れる</h3><div class="chips">${KSAMPLE.map(([k, t]) => `<button type="button" data-a="ims" data-v="${k}">${t}</button>`).join('')}</div></section>`;
  }
  return `${pageHead('棋譜を取り込む')}<div class="spc im">${b}</div>`;
};
/* the whole record plays through once, as proof that it was read */
PAGES.import.after = (p) => {
  clearInterval(imT);
  const x = $('#imx', p), f = $('#imf', p);
  if (x) {
    x.oninput = () => { const v = x.value, was = IM.st; readKif(v); if (IM.st === 'ok' || IM.st === 'dup') { koma(1); redraw(); return; } if (was === 'bad' && IM.st === 'empty') redraw(); else { x.classList.toggle('ng', false); if (IM.st === 'bad') IM.st = was === 'bad' ? 'bad' : 'empty'; } };
    x.onblur = () => { if (x.value.trim() && x.isConnected) { readKif(x.value); redraw(); } };
    x.onpaste = () => setTimeout(() => { if (x.isConnected && x.value.trim()) { readKif(x.value); koma(1); redraw(); } }, 0);
  }
  if (f) f.onchange = async () => { const u = f.files[0]; if (!u) return; if (u.size > 2 * 1024 * 1024) { IM.st = 'bad'; IM.bad = { bad: 'big' }; redraw(); return; } const t = decodeKif(new Uint8Array(await u.arrayBuffer())); if (t == null) { IM.text = ''; IM.st = 'bad'; IM.bad = { bad: 'code' }; } else readKif(t); redraw(); };
  const b = $('#im-b', p);
  if (!b) return;
  const U = IM.rec.m.split(' '), bot = IM.side === 'g' ? 'g' : 's', all = [startState('lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1')];
  U.forEach((u, i) => all.push(play(all[i], u, moverSide(i + 1))));
  let i = IM.seen || RM.matches ? U.length : 0;
  const d = () => { b.innerHTML = `${miniBoard(all[i], bot, i ? sq(U[i - 1].slice(2, 4)) : null)}<small>${i}手目</small>`; };
  d();
  if (i === 0) imT = setInterval(() => { if (!b.isConnected || i >= U.length) { clearInterval(imT); IM.seen = true; return; } i++; d(); }, 30);
};
/* files come in UTF-8 or in Shift_JIS */
function decodeKif(u) { for (const c of ['utf-8', 'shift_jis']) { try { const t = new TextDecoder(c, { fatal: true }).decode(u); if (!t.includes('\0')) return t.replace(/^\uFEFF/, ''); } catch (e) { /* try the next one */ } } return null; }

/* ready-made texts for the mock, one for each answer the page can give */
const KSAMPLE = [['new', '新しい対局'], ['dup', '保存済みと同じ'], ['cut', '途中で切れた'], ['gap', '手数が飛んだ'], ['ill', '指せない手'], ['non', '棋譜でない文字'], ['nob', '名前が当てはまらない'], ['two', 'どちらも自分の名前']];
function sampleKif(k) {
  const R = window.GAMES.find((x) => x.an === 'import'), T = gameOf(R), g = k === 'dup' ? byDate().find((x) => !x.sample) || T : T, t = kifOf(g), L = t.split('\n'), at = L.findIndex((x) => /^\s*1\s/.test(x)), self = DB.names[0] || 'tsubame';
  if (k === 'cut') return L.slice(0, at + 57).join('\n').slice(0, -14);
  if (k === 'gap') { L.splice(at + 40, 1); return L.join('\n'); }
  if (k === 'ill') { L[at + 30] = '  31 ５五飛(28)   ( 0:08/00:01:58)'; return L.join('\n'); }
  if (k === 'non') return '今日は四間飛車で勝てました！\n次は急戦をためしたいです。';
  if (k === 'nob') return t.replace(new RegExp(self, 'g'), 'uguisu_2').replace(/開始日時：\S+/, '開始日時：2026/11/12');
  if (k === 'two') return t.replace(/先手：.*/, `先手：${DB.names[1] || 'つばめ'}`).replace(/後手：.*/, `後手：${self}`);
  return t;
}
A.ims = (k) => { readKif(sampleKif(k)); koma(1); redraw(); const s = $('.sp-import .spc'); if (s) s.scrollTop = 0; };
A.impaste = async () => {
  let t = '', shut = false;
  try { t = await navigator.clipboard.readText(); } catch (e) { shut = true; /* the page may not be allowed to look */ }
  if (/^\s*\d+\s+\S+/m.test(t)) { readKif(t); koma(1); redraw(); return; }
  A.ims('new');
  if (shut) toast('ここではクリップボードを読めないので、見本を入れました', ['自分で貼る', 'imown']); else toast('クリップボードに棋譜がないので、見本の棋譜を入れました');
};
A.imown = () => { untoast(); A.imclear(); const x = $('#imx'); if (x) x.focus(); };
A.imclear = () => { readKif(''); redraw(); };
A.imside = (v) => { IM.side = v; IM.why = 'hand'; IM.seen = true; koma(.6); redraw(); };
A.imkind = (v) => { IM.kind = v; IM.seen = true; redraw(); };
A.kifinfo = () => sheet('KIFについて', `<p>KIFは、将棋の棋譜を文字で書いた形式です。対局サービスや将棋ソフトの多くで、「KIFをコピー」や「棋譜を書き出す」から取り出せます。</p><pre class="kif sm">開始日時：2026/11/16
手合割：平手
先手：hiyodori
後手：tsubame
手数----指手---------消費時間--
   1 ７六歩(77)   ( 0:02/00:00:02)
   2 ３四歩(33)   ( 0:03/00:00:03)</pre><p class="nt">文字コードは UTF-8 と Shift_JIS、大きさは2MBまで。変化の手順は読まず、本譜だけを取り込みます。</p>`);
/* a record the mock has no analysis for gets one from the small look-ahead, a few positions at a time */
async function readAhead(g) {
  const N = g.plies, step2 = 3, e = Array(N + 1).fill(0), pv = {};
  let n = 0;
  for (let i = 0; i <= N; i += step2) { const r = await MINI.think(stAt(g, i), turnSide(i), () => false, 70); e[i] = Math.abs(r.v) < 3000 ? Math.round(r.v * .8) : r.v; if (r.pv.length) pv[i] = r.pv; n = i; await wait(0); }
  for (let i = 0; i <= N; i++) { const a = i - i % step2, b = Math.min(n, a + step2); e[i] = Math.round(e[a] + (e[b] - e[a]) * (b > a ? (i - a) / (b - a) : 0)); }
  g.raw.e = e; g.raw.c = e.map((v, i) => (pv[i] ? [[v, pv[i].join(' ')]] : []));
  const ks = {}; for (let i = 31; i <= N; i++) { const d = (wrOf(e[i - 1]) - wrOf(e[i])) * (i % 2 ? 1 : -1); if (pv[i - 1] && pv[i - 1][0] !== usisOf(g)[i - 1] && d >= 10) ks[i] = d >= 20 ? 1 : 2; }
  g.raw.ks = g.raw.kp = ks; g.made = true; renew(g); g._q = null;
}
A.imsave = async (an) => {
  const r = IM.rec, known2 = window.GAMES.find((x) => x.m === r.m), kind = paid() ? IM.kind : 'std';
  const R = known2 ? { ...known2, d: r.date, an: 'none', fav: 0 } : { k: 'x' + GSEQ, d: r.date, o: '', me: null, m: r.m, w: r.win, end: r.end, an: 'none', e: null, c: null, t: { s: ['', [], []], g: ['', [], []] } };
  const g = gameOf(R, { sente: r.sente, gote: r.gote, self: IM.side === 'x' ? null : IM.side, win: r.win, end: r.end, plies: r.plies, date: r.date });
  if (!known2) guessTags(g);
  const n = IM.side === 's' ? r.sente : IM.side === 'g' ? r.gote : null;
  if (n && !hitName(n)) DB.names.push(n);
  DB.games.push(g); DB.first = false; readKif(''); popAll(); UI.tab = 'home'; HM.k = 'all'; HM.f = newF(); drawTabs(); deskSync();
  if (!an) { toast('保存しました', ['開く', 'open', g.id]); $('#pg-home').scrollTop = 0; return; }
  if (!known2) { toast('モックの簡単な読みで数字を作っています'); await readAhead(g); }
  openGame(g.id, { ply: 0 }); setTimeout(() => { if (gameById(g.id)) askJob(g, kind); }, RM.matches ? 0 : 700);
};
/* strategies and castles of a pasted record, told from where the rook and the king went */
function guessTags(g) {
  for (const s of ['s', 'g']) {
    const st = stAt(g, Math.min(40, g.plies)), m = (p) => (s === 's' ? [p.f, p.r] : [10 - p.f, 10 - p.r]), of = (k) => st.filter((p) => !p.hand && p.side === s && p.k === k).map(m), rk = of('R')[0], kg = of('K')[0];
    const sw = rk && rk[1] >= 7 && rk[0] >= 5, t = { st: [], cs: [] };
    if (sw) { t.st = [F, { 5: '中飛車', 6: '四間飛車', 7: '三間飛車', 8: '向かい飛車' }[rk[0]]].filter(Boolean); if (kg && kg[0] <= 3) t.cs = [kg[0] === 1 ? '振り飛車穴熊' : '美濃囲い']; } else { t.st = [I]; if (kg && kg[0] === 9 && kg[1] === 9) t.cs = ['居飛車穴熊']; else if (kg && kg[0] >= 7) t.cs = ['舟囲い']; }
    g.tags[s] = t;
  }
  g.auto = copyTags(g.tags);
}
