/* ---------- settings, the user's names, about, legal pages ---------- */
const lvl = (t, a, m, u = '局') => `<div class="tank" style="--w:${Math.max(0, (m - a) / m * 100)}%"><span>${t}</span><b>あと${Math.max(0, Math.ceil(m - a))}<small>${u === '分' ? '分' : `/ ${m}${u}`}</small></b></div>`;
const tanks = () => { const u = DB.usage; return (paid() ? lvl('精密解析', u.precise, u.preciseMax) + lvl('合計', u.total, u.totalMax) + (rtLeft() < u.rtMax * .1 ? lvl('リアルタイム解析', u.rt, u.rtMax, '分') : '') : lvl('ふつうの解析', u.free, u.freeMax)); };
PAGES.settings = () => `${pageHead('設定')}<div class="spc">
    <section class="use"><h3>今週の解析<small>月曜の午前0時にもどります</small></h3>${tanks()}
      ${mrow('push', 'star', paid() ? '有料プランを利用中' : '有料プラン', paid() ? (DB.cancel ? `${dYear(DB.renew)}まで使えます` : `次の更新は${dLong(DB.renew)}`) : '精密解析・リアルタイム解析', 'plan', go2)}</section>
    <h3>あなたのこと</h3>${mrow('push', 'person', '自分の対局者名', DB.names.map(esc).join('、') || 'まだ登録していません', 'names', go2)}
    <h3>アプリ</h3>${mrow('sound', UI.sound ? 'sound' : 'mute', '駒の音', '', '', swit(UI.sound))}${mrow('crew', 'boat', 'グラフに乗るキャラクター', UI.crew ? '' : 'つまみだけにしています', '', swit(UI.crew))}${mrow('push', 'file', 'バックアップと復元', DB.backup ? `最後に書き出した日：${dLong(DB.backup)}` : 'まだ書き出していません', 'backup', go2)}${mrow('onb', 'play', '使い方をもう一度見る', '', '', go2)}${mrow('push', 'info', 'このアプリについて', '', 'about', go2)}
    <section class="mockbox"><h3>このモックの切り替え</h3>${seg('mplan', [['free', '無料'], ['paid', '有料']], DB.plan, 'プラン')}${seg('mnet', [['on', '通信あり'], ['off', '通信なし']], DB.online ? 'on' : 'off', '通信')}<button type="button" class="bt wide" data-a="push" data-v="map">画面と状態の一覧</button></section></div>`;
/* the raft on the wave is for fun as much as for use: anyone who wants a plain knob can have one */
A.crew = () => { UI.crew = !UI.crew; koma(.4); redraw(); if (GM.g && !$('#game').hidden && !GM.quiz) { drawCon(); relayout(true); show(true); } toast(UI.crew ? 'キャラクターがグラフに乗ります' : 'グラフの上は、つまみだけにします'); };
const dYear = (s) => { const d = dObj(s); return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`; };

/* names: what the app looks for in a record to tell which side was the user */
function rejudge() {
  for (const g of DB.games) {
    if (g.sample || g.by.side) continue;
    const a = hitName(g.sente), b = hitName(g.gote), s = a === b ? null : a ? 's' : 'g';
    if (s !== g.self) { g.self = s; renew(g); g._q = null; }
  }
}
PAGES.names = () => `${pageHead('自分の対局者名')}<div class="spc"><p class="ld">棋譜の中のこの名前を、あなたとして数えます。いくつでも登録できます。</p>${DB.names.length ? `<ul class="nlist">${DB.names.map((n) => `<li><b>${esc(n)}</b><small>${DB.games.filter((g) => !g.sample && (g.sente === n || g.gote === n)).length}局</small><button type="button" class="rb" data-a="namedel" data-v="${esc(n)}" aria-label="${esc(n)}を外す">${ic('close')}</button></li>`).join('')}</ul>` : blank('対局者名がまだ登録されていません', '', 'onb-6')}<form id="nf" class="inl"><input id="nin" class="in" type="text" placeholder="名前を足す" autocomplete="off" autocapitalize="off" aria-label="足す名前"><button type="submit" class="bt ink">足す</button></form>
    <p class="nt">名前を足したり外したりすると、自動で見分けた棋譜は判定し直します。手で直した先後と結果は変わりません。全角と半角、大文字と小文字のちがいは、同じ名前として扱います。</p></div>`;
PAGES.names.after = (p) => { $('#nf', p).onsubmit = (e) => { e.preventDefault(); const n = $('#nin', p).value.trim(); if (!n) { toast('名前を入れてください'); return; } if (hitName(n)) { toast('その名前は登録済みです'); return; } DB.names.push(n); rejudge(); koma(1); redraw(); toast(`「${n}」を足しました`); }; };
let nameBack = null;
A.namedel = (n) => { nameBack = [n, DB.names.indexOf(n)]; DB.names = DB.names.filter((x) => x !== n); rejudge(); koma(.5); redraw(); toast(`「${n}」を外しました`, ['元に戻す', 'nameback']); };
A.nameback = () => { if (!nameBack) return; DB.names.splice(nameBack[1], 0, nameBack[0]); nameBack = null; rejudge(); untoast(); if (onPage('names')) redraw(); };

PAGES.about = () => `${pageHead('このアプリについて')}<div class="spc"><div class="abt">${pic('app-icon', 'appi', 'kifumateのアイコン')}<div><h2 class="wm">kifumate</h2><p>棋譜の記録と振り返り</p><small>バージョン 1.0.0</small></div></div>
    ${mrow('push', 'file', '利用規約', '', 'terms', go2)}${mrow('push', 'lock', 'プライバシーポリシー', '', 'privacy', go2)}${mrow('contact', 'mail', 'お問い合わせ', '', '', go2)}${mrow('push', 'list', 'ライセンス', 'このアプリに含まれるソフトウェア', 'license', go2)}${shore('onb-2')}</div>`;
A.contact = () => ask('お問い合わせ', '不具合は公開の報告先にも送れますが、棋譜や名前などの個人情報を載せないでください。', '報告先を開く', () => toast('モックでは開きません'), { no: 'とじる' });
const doc = (t, l) => `${pageHead(t)}<div class="spc doc"><p class="nt">モックの文面です。公開前に確かめます。</p>${l.map(([h, x]) => `<h3>${h}</h3>${x.map((s) => `<p>${s}</p>`).join('')}`).join('')}</div>`;
PAGES.terms = () => doc('利用規約', [
  ['棋譜とバックアップ', ['棋譜と解析結果は、この端末の中に保存します。端末をなくしたときや、アプリを消したときに備えて、バックアップを書き出してください。', '取り込む棋譜は、あなたが使ってよいものに限ります。']],
  ['解析', ['解析は振り返りを助けるもので、正確性を保証するものではありません。', '通信と回数の上限があります。通信できなくても、保存した結果は読めます。', '対局中の使用は、対局サービスの規約で禁じられていることがあります。対局が終わってから使ってください。']],
  ['有料プラン', ['1か月ごとに自動で更新します。解約は、ストアの設定からいつでもできます。解約しても、次の更新日の前日までは使えます。', '料金と期間は、購入前にストアで確認できます。', 'iPhoneとAndroidの間では、有料プランを引き継げません。']],
]);
PAGES.privacy = () => doc('プライバシーポリシー', [
  ['端末の中に保存するもの', ['棋譜、対局者名、解析結果、戦法と囲いの修正、設定。']],
  ['通信するときに送るもの', ['解析には開始局面と指し手を送ります。KIFヘッダー・対局者名・登録名は送りません。', '有料プランの確認には、ストアが発行した購入の情報を使います。']],
  ['端末の登録と利用権', ['回数を数えるために、アプリを入れた端末ごとの番号を使います。名前やメールアドレスは求めません。']],
  ['ファイルの取り扱い', ['バックアップとKIFには、対局者名が入ります。渡す相手に気をつけてください。']],
]);
PAGES.license = () => doc('ライセンス', [['書体', ['Mochiy Pop One（SIL Open Font License 1.1）', 'M PLUS Rounded 1c（SIL Open Font License 1.1）']], ['ソフトウェア', ['製品版では、含まれるソフトウェアの一覧をここに出します。']]]);
