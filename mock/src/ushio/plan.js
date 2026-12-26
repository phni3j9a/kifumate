/* ---------- the paid plan: read any position deeper on the spot, and ten games a day ---------- */
const PRICE = '月額480円';
const CMP = [['棋譜の保存・再生と戦績', 'yes', 'yes'], ['対局の解析', '1日1局<small>＋チケット月5枚</small>', '1日10局'], ['勝負所の一覧', 'yes<small>一覧と最善手</small>', 'yes<small>深く読める</small>'], ['分岐で手を試す', 'yes<small>自動の解析なし</small>', 'yes<small>自動で解析</small>'], ['リアルタイム解析', '', '月300分']];

/* the thing itself, small: one position of a sample game, first at a glance and then after a longer look. Both sets of numbers
   come from the analysis of that game */
const DEMO = { k: 'shijukara-1020', i: 71, d: [8, 9, 10, 11, 12, 13, 14, 15, 15, 15] };
function demoAt(n) {
  const R = rawOf(DEMO.k), me = R.me === 'g' ? -1 : 1, A = R.c[DEMO.i], B = R.dp[DEMO.i][1], w = (cp) => wrOf(me * cp), of = (l, u) => l.find((x) => x[1].startsWith(u));
  const t = clamp((n - 2) / 5, 0, 1) ** 1.4;
  return B.map((b) => { const u = b[1].split(' ')[0], a = of(A, u) || b; return { u, w: w(a[0]) + (w(b[0]) - w(a[0])) * t }; }).sort((p, q) => q.w - p.w).slice(0, n ? 3 : 1);
}
const demoG = () => DEMO.g || (DEMO.g = gameOf(rawOf(DEMO.k)));
function demoRows(n) {
  const g = demoG(), st = stAt(g, DEMO.i), last = usisOf(g)[DEMO.i - 1].slice(2, 4), l = demoAt(n);
  return `<div class="dpt ${n < DEMO.d.length - 1 ? 'run' : 'rest'}" style="--d:${(DEMO.d[n] / 17 * 100).toFixed(0)}%"><i></i><b>深さ${DEMO.d[n]}</b></div><ol class="lvl">${l.map((x, k) => `<li class="${k ? '' : 'on'}" data-u="${x.u}"><div class="lvr"><span class="lvn">${k + 1}</span><span class="lvm"><b>${mv(jaIn(posOf(st), turnSide(DEMO.i), x.u, last))}</b><i class="lvb" style="--w:${pct(x.w)}%"></i></span><span class="lvp"><b>${pct(x.w)}%</b></span></div></li>`).join('')}${'<li class="gh"><i></i><i></i></li>'.repeat(3 - l.length)}</ol>`;
}
/* arrows on the still board, from the user's side */
function demoArrows(n) {
  const b = rawOf(DEMO.k).me, c = (s) => { const [f, r] = sq(s); return [(b === 's' ? 9 - f : f - 1) * 40 + 20, (b === 's' ? r - 1 : 9 - r) * 43.5 + 21.75]; };
  return demoAt(n).map((x, i) => ({ ...x, i })).reverse().map(({ u, i }) => {
    const f = c(u), t = c(u.slice(2, 4)), L = Math.hypot(t[0] - f[0], t[1] - f[1]), a = Math.atan2(t[1] - f[1], t[0] - f[0]) * 180 / Math.PI, k = i ? .6 : 1.15, e = L - 5;
    return `<g transform="translate(${f[0]} ${f[1]}) rotate(${a.toFixed(1)})"><path class="${i ? 'alt3' : 'soft'}" d="M8 ${-4 * k}L${e - 20} ${-5 * k}L${e - 23} ${-15 * k}L${e} 0L${e - 23} ${15 * k}L${e - 20} ${5 * k}L8 ${4 * k}Z"/></g>`;
  }).join('');
}
const demoHtml = () => { const g = demoG(), i = DEMO.i, n = RM.matches ? DEMO.d.length - 1 : 0; return `<figure class="dmo" aria-label="深く読むの見本。${i}手目の局面で、読むうちに1位の手が入れかわります"><div class="dmb" aria-hidden="true">${miniBoard(stAt(g, i), g.self, sq(usisOf(g)[i - 1].slice(2, 4)))}<svg class="arr" viewBox="-3 -3 366 397.500">${demoArrows(n)}</svg></div><div class="dml" aria-hidden="true">${demoRows(n)}</div><figcaption><span class="pill">見本</span>読むうちに、1位が入れかわることも</figcaption></figure>`; };
/* plays twice, then rests on the answer */
function demoRun(p) {
  const f = $('.dmo', p);
  if (!f || RM.matches) return;
  let n = 0, turn = 0;
  const tick2 = () => {
    if (!f.isConnected) return;
    if (++n >= DEMO.d.length) { if (++turn > 1) return; n = 0; }
    slide($('.dml', f), () => patch($('.dml', f), demoRows(n))); $('.arr', f).innerHTML = demoArrows(n);
    setTimeout(tick2, n === 0 ? 1300 : n === DEMO.d.length - 1 ? 2600 : 520);
  };
  setTimeout(tick2, 1500);
}

PAGES.plan = () => {
  const cell = (v) => { const y = v.startsWith('yes'); return y ? `<i class="ok" role="img" aria-label="使えます">${ic('check')}</i>${v.slice(3)}` : v || '<i class="noo">対象外</i>'; };
  const table = `<table class="cmp"><thead><tr><th><span class="vh">できること</span></th><th>無料</th><th>有料</th></tr></thead><tbody>${CMP.map(([t, a, b]) => `<tr><th scope="row">${t}</th><td>${cell(a)}</td><td>${cell(b)}</td></tr>`).join('')}</tbody></table>`;
  const links = `<p class="plk"><button type="button" class="tx" data-a="restore">購入を復元</button><button type="button" class="tx" data-a="push" data-v="terms">利用規約</button><button type="button" class="tx" data-a="push" data-v="privacy">プライバシーポリシー</button></p>`;
  const k = (n) => `<span class="kms">${`<svg class="kmt s on" viewBox="0 0 40 44"><path d="${KMT}"/></svg>`.repeat(n)}</span>`;
  const day = `<section class="vsq" aria-label="解析できる対局の数"><div><h3>無料</h3><p>1日<b>1</b>局</p><span aria-hidden="true">${k(1)}<span class="tix">${ticketT(true).repeat(TIX)}</span></span><small>＋月5枚の解析チケット</small></div><div><h3>有料</h3><p>1日<b>10</b>局</p><span aria-hidden="true">${k(10)}</span></div></section>`;
  if (paid()) return `${pageHead('有料プラン')}<div class="spc dive on"><header><h2>${DB.cancel ? '解約済みです' : '利用中です'}</h2><p>${DB.cancel ? `${nb(dLong(DB.renew))}までは、いまのまま使えます。` : `次の更新は${nb(dLong(DB.renew))}です。`}</p>${pic('face-good', 'dvp')}</header>
    <section class="use in2"><h3>解析できる回数</h3>${quotaCard()}${rtLow() || !rtLeft() ? `<p class="nt">リアルタイム解析は、今月あと${rtMin()}分です。${nb(BACK.month)}に${DB.usage.rtMax}分へもどります。</p>` : ''}</section>
    ${DB.cancel ? `<section class="use in2"><h3>${dLong(DB.renew)}のあと</h3><ul class="dotl"><li>無料プランにもどります。解析は1日1局と、月5枚のチケットです。</li><li>保存した棋譜と解析結果は、すべてそのまま見られます。</li><li>「深く読む」と、分岐の自動の解析は使えなくなります。</li></ul></section>` : `<section class="use in2"><h3>使えること</h3><ul class="dotl"><li><b>深く読む</b>　対局の「読み」と「勝負所」から。</li><li><b>分岐の解析</b>　駒を動かして、リアルタイム解析をオンに。</li><li><b>1日10局の解析</b>　続けて頼むと、順番に進みます。</li></ul></section>`}
    <button type="button" class="bt wide" data-a="manage">${DB.cancel ? 'もう一度登録する' : 'ストアで管理・解約する'}</button>${links}<p class="nt">有料プランは、iPhoneとAndroidの間では引き継げません。</p></div>`;
  return `${pageHead('有料プラン')}<div class="spc dive"><header><h2>気になる手を、<br>その場で深く</h2><p>読むのは、止めるまで。候補は3つまで並びます。</p>${pic('face-best', 'dvp')}</header>${demoHtml()}${day}${table}
    <p class="nt">回数は毎日0:00、チケットとリアルタイム解析の時間は毎月1日0:00（日本時間）にもどります。有料プランのあいだ、チケットは使いません。</p><p class="nt">料金と期間は購入前にストアで確認できます。購入の管理・解約はストアの設定から行えます。有料プランは、iPhoneとAndroidの間では引き継げません。</p>${links}</div>
    <div class="dv-b"><p><b>${PRICE}<small>仮の価格</small></b>1か月ごとに自動更新<br>いつでも解約できます</p><button type="button" class="bt ink" data-a="buy">プランに登録する</button></div>`;
};
PAGES.plan.after = demoRun;
/* a lock was pressed: what it would have opened, on a sample, and the way to the plan. What was wanted is remembered */
A.rtinfo = (v) => {
  UI.want = GM.g && !$('#game').hidden ? GM.quiz ? { id: GM.g.id, ask: true } : { id: GM.g.id, ply: v === undefined || v === '' ? GM.ply : +v, row: v > 0 || v === 0 } : null;
  sheet('リアルタイム解析は、有料プランで使えます', `${demoHtml()}<p>${GM.quiz ? '候補にない手も、その場で評価値を調べられます。' : ''}本譜の「深く読む」や分岐で、その局面の評価値・最善手・読み筋が出ます。</p>`, 'lk', '<div class="two"><button type="button" class="bt" data-a="closesheet">とじる</button><button type="button" class="bt ink" data-a="push" data-v="plan">有料プランを見る</button></div>');
  demoRun($('#shw'));
};
const offAsk = (f) => ask('通信できません', '登録と復元には、通信が必要です。つながってから、もう一度お試しください。', 'もう一度試す', f, { pic: 'sys-offline', no: 'とじる' });
/* the last look before paying: what, how long, how much, when it renews, how to stop */
A.buy = () => {
  if (!DB.online) { offAsk(A.buy); return; }
  sheet('登録する内容', `<dl class="cf"><dt>プラン</dt><dd>kifumate 有料プラン</dd><dt>期間</dt><dd>1か月（自動更新）</dd><dt>料金</dt><dd>${PRICE}（仮・税込）</dd><dt>支払い</dt><dd>ストアのアカウントに請求。登録したときと、毎月の更新日です。</dd><dt>次の更新日</dt><dd>${dYear(DB.renew)}</dd><dt>解約</dt><dd>ストアの設定から、いつでも。更新日の前日までに解約すると、次の料金はかかりません。</dd></dl><p class="nt">製品版では、このあとにストアの確認画面が出ます。モックなので、料金はかかりません。</p>`, '', `<div class="two"><button type="button" class="bt" data-a="closesheet">やめる</button><button type="button" class="bt ink" data-a="buyok">登録する</button></div>`);
};
A.buyok = () => { DB.plan = UI.plan = 'paid'; DB.cancel = false; A.closesheet(); const p = pageTop(); planChanged(); if (p && p.dataset.pg === 'plan') { STACK.pop(); p.remove(); } push('welcome', GM.g && !$('#game').hidden ? GM.g.id : ''); };
/* right after registering: say it worked, then go back to what was wanted when the lock was pressed */
PAGES.welcome = (id) => {
  const g = id && gameById(id), w = UI.want && UI.want.id === id && (UI.want.ask || UI.want.ply < g.plies) ? UI.want : null;
  const main3 = w && w.ask ? '<button type="button" class="bt ink wide" data-a="wgo" data-v="ask">さっきの手を調べる</button>' : w ? `<button type="button" class="bt ink wide" data-a="wgo" data-v="deep">${ic('bolt')}${w.row ? `${w.ply + 1}手目の前から` : w.ply ? `${w.ply}手目を` : 'さっきの局面を'}深く読む</button>` : g && !known(g) && !jobOf(g) && nextPay() ? '<button type="button" class="bt ink wide" data-a="wgo" data-v="run">この対局を解析する</button>' : '';
  return `<div class="ob w">${seaArt(raft('goal', 'body obp'))}<div class="obt"><h1>有料プランに<br>なりました！</h1><p>解析は1日10局、リアルタイム解析は今月300分まで使えます。</p></div><footer>${main3 ? `${main3}<button type="button" class="tx" data-a="pop">あとで</button>` : '<button type="button" class="bt ink wide" data-a="pop">使ってみる</button>'}</footer></div>`;
};
PAGES.welcome.after = (p) => { if (!p.done) { p.done = true; confetti(p, 40); koma(1); chime([784, 988, 1175, 1568]); } };
A.wgo = (v) => { const w = UI.want; UI.want = null; popAll(); if (v === 'deep') deepFrom(w.ply); else if (v === 'ask') { if (GM.quiz && QZ.v && QZ.v.kind === 'none') A.qask(); } else A.analyze(); };
A.restore = async () => {
  if (!DB.online) { offAsk(A.restore); return; }
  toast('購入を確かめています'); await wait(RM.matches ? 50 : 1000); untoast();
  if (UI.store === 'none') { ask('復元できる購入が見つかりません', '登録したときと同じストアのアカウントで、ログインしているか確認してください。', 'わかった', null, { no: '', pic: 'sys-noresults' }); return; }
  DB.plan = UI.plan = 'paid'; DB.cancel = false; planChanged(); redraw(); toast('購入を復元しました', null, 'chat-cheer');
};
A.manage = () => (DB.cancel ? A.buy() : ask('ストアの設定が開きます', '解約や支払い方法の変更は、ストアの設定で行います。モックでは、かわりに解約したあとの表示を見られます。', '解約後を見る', () => { DB.cancel = true; redraw(); }, { no: 'とじる' }));
/* the plan decides what several screens offer. What has been used today stays used, whichever plan it was on */
function planChanged() {
  if (!paid()) { RT.hold = RT.on = false; rtOff(); }
  if (GM.g && !$('#game').hidden && !GM.quiz) { const o = GM.open; drawCon(); setOpen(o); relayout(true); show(); } else if ($('#game').hidden) drawTabs(); else if (GM.quiz && QZ.step === 'said') drawQuiz();
  deskSync();
}
/* the switches of the mock: a typical month on either plan */
A.mplan = (v) => { UI.plan = v; if (DB.plan === v) return; DB.plan = v; DB.cancel = false; const rt = DB.usage.rt; DB.usage = usageInUse(); if (rt > DB.usage.rt) DB.usage.rt = rt; redraw(); planChanged(); };
A.mnet = (v) => { const busy = JOBS.length; setOnline(v === 'on'); redraw(); deskSync(); if (!$('#game').hidden) relayout(true); if (!busy) toast(DB.online ? '通信がもどりました' : '通信を切りました。保存した棋譜は見られます'); };
