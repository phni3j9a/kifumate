/* ---------- the paid plan: what you pay for is time on each position ---------- */
const PRICE = '月額780円';
const CMP = [['棋譜の保存・再生・KIF', 'yes', 'yes'], ['次の一手・戦績', 'yes', 'yes'], ['バックアップ', 'yes', 'yes'], ['ふつうの解析（候補1手）', '週10局', '週100局<small>精密を含む</small>'], ['精密解析（候補3手）', '', '週20局'], ['勝負所の深読み', '', 'yes'], ['リアルタイム解析', '', '月300分']];
PAGES.plan = () => {
  const cell = (v) => (v === 'yes' ? `<i class="ok" role="img" aria-label="あり">${ic('check')}</i>` : v || '<i class="noo" role="img" aria-label="なし">–</i>');
  const time = `<ol>
      <li style="--w:7%"><b>ふつうの解析${paid() ? '' : '<small class="pill">無料</small>'}</b><em>0.25秒</em><i></i><p>1局面にかける時間です。候補の手を1つ出します。</p></li>
      <li style="--w:20%"><b>精密解析</b><em>1秒</em><i></i><p>候補の手を3つまで。</p></li>
      <li style="--w:58%"><b>勝負所の深読み</b><em>5秒</em><i></i><p>形勢が動いた局面だけを、もう一度深く読みます。</p></li>
      <li class="inf" style="--w:100%"><b>リアルタイム解析</b><em>止めるまで</em><i></i><p>いま見ている局面を読みつづけます。分岐は自動で。</p></li>
    </ol>`;
  const table = `<table class="cmp"><thead><tr><th><span class="vh">できること</span></th><th>無料</th><th>有料</th></tr></thead><tbody>${CMP.map(([t, a, b]) => `<tr><th scope="row">${t}</th><td>${cell(a)}</td><td>${cell(b)}</td></tr>`).join('')}</tbody></table>`;
  const links = `<p class="plk"><button type="button" class="tx" data-a="restore">購入を復元</button><button type="button" class="tx" data-a="push" data-v="terms">利用規約</button><button type="button" class="tx" data-a="push" data-v="privacy">プライバシーポリシー</button></p>`;
  if (paid()) return `${pageHead('有料プラン')}<div class="spc dive on"><header><h2>${DB.cancel ? '解約済みです' : '利用中です'}</h2><p>${DB.cancel ? `${dLong(DB.renew)}までは、いまのまま使えます。` : `次の更新は${dLong(DB.renew)}です。`}</p>${pic('face-good', 'dvp')}</header>
    <section class="use in2"><h3>今週の残り<small>月曜の午前0時にもどります</small></h3>${tanks()}${DB.cancel ? '<p class="nt">そのあとは無料プランに戻ります。保存した精密解析の結果は、そのまま見られます。</p>' : ''}</section>${time}
    <button type="button" class="bt wide" data-a="manage">${DB.cancel ? 'もう一度登録する' : 'ストアで管理・解約する'}</button>${links}<p class="nt">有料プランは、iPhoneとAndroidの間では引き継げません。</p></div>`;
  return `${pageHead('有料プラン')}<div class="spc dive"><header><h2>もっと深く読む</h2><p>1局面にかける時間がのびるほど、読みは深くなります。</p>${pic('face-best', 'dvp')}</header>${time}${table}
    <p class="nt">料金と期間は購入前にストアで確認できます。購入の管理・解約はストアの設定から行えます。有料プランは、iPhoneとAndroidの間では引き継げません。</p>${links}</div>
    <div class="dv-b"><p><b>${PRICE}<small>仮の価格</small></b>1か月ごとに自動更新<br>いつでも解約できます</p><button type="button" class="bt ink" data-a="buy">プランに登録する</button></div>`;
};
const offAsk = (f) => ask('通信できません', '登録と復元には、通信が必要です。つながってから、もう一度お試しください。', 'もう一度試す', f, { pic: 'sys-offline', no: 'とじる' });
/* the last look before paying: what, how long, how much, when it renews, how to stop */
A.buy = () => {
  if (!DB.online) { offAsk(A.buy); return; }
  sheet('登録する内容', `<dl class="cf"><dt>プラン</dt><dd>kifumate 有料プラン</dd><dt>期間</dt><dd>1か月（自動更新）</dd><dt>料金</dt><dd>${PRICE}（仮・税込）</dd><dt>次の更新日</dt><dd>${dYear(DB.renew)}</dd><dt>解約</dt><dd>ストアの設定から、いつでも。更新日の前日までに解約すると、次の料金はかかりません。</dd></dl><p class="nt">製品版では、このあとにストアの確認画面が出ます。モックなので、料金はかかりません。</p>`, '', `<div class="two"><button type="button" class="bt" data-a="closesheet">やめる</button><button type="button" class="bt ink" data-a="buyok">登録する</button></div>`);
};
A.buyok = () => { DB.plan = 'paid'; DB.cancel = false; A.closesheet(); const p = pageTop(); planChanged(); if (p && p.dataset.pg === 'plan') { STACK.pop(); p.remove(); } push('welcome', GM.g && !$('#game').hidden ? GM.g.id : ''); };
/* right after registering: say it worked, then offer the one thing people came for */
PAGES.welcome = (id) => { const g = id && gameById(id); return `<div class="ob w">${seaArt(raft('goal', 'body obp'))}<div class="obt"><h1>有料プランに<br>なりました！</h1><p>精密解析は今週20局、リアルタイム解析は今月300分まで使えます。</p></div><footer>${g && !jobOf(g) && g.an !== 'pre' ? `<button type="button" class="bt ink wide" data-a="wgo" data-v="${g.id}">この対局を精密解析する</button><button type="button" class="tx" data-a="pop">あとで</button>` : '<button type="button" class="bt ink wide" data-a="pop">使ってみる</button>'}</footer></div>`; };
PAGES.welcome.after = (p) => { if (!p.done) { p.done = true; confetti(p, 40); koma(1); chime([784, 988, 1175, 1568]); } };
A.wgo = (id) => { popAll(); askJob(gameById(id), 'pre'); };
A.restore = async () => {
  if (!DB.online) { offAsk(A.restore); return; }
  toast('購入を確かめています'); await wait(RM.matches ? 50 : 1000); untoast();
  if (UI.store === 'none') { ask('復元できる購入が見つかりません', '登録したときと同じストアのアカウントで、ログインしているか確認してください。', 'わかった', null, { no: '', pic: 'sys-noresults' }); return; }
  DB.plan = 'paid'; DB.cancel = false; planChanged(); redraw(); toast('購入を復元しました', null, 'chat-cheer');
};
A.manage = () => (DB.cancel ? A.buy() : ask('ストアの設定が開きます', '解約や支払い方法の変更は、ストアの設定で行います。モックでは、かわりに解約したあとの表示を見られます。', '解約後を見る', () => { DB.cancel = true; redraw(); }, { no: 'とじる' }));
/* the plan decides what several screens offer */
function planChanged() {
  if (!paid()) { RT.hold = RT.on = false; rtOff(); }
  if (GM.g && !$('#game').hidden && !GM.quiz) { const o = GM.open; drawCon(); setOpen(o); show(); } else if ($('#game').hidden) drawTabs();
  deskSync();
}
A.mplan = (v) => { DB.plan = v; DB.cancel = false; redraw(); planChanged(); };
A.mnet = (v) => { const busy = JOBS.length; setOnline(v === 'on'); redraw(); deskSync(); if (!$('#game').hidden) relayout(true); if (!busy) toast(DB.online ? '通信がもどりました' : '通信を切りました。保存した棋譜は見られます'); };
