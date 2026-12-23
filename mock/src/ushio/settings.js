/* ---------- settings and the pages below ---------- */
const lvl = (t, a, m) => `<div class="tank" style="--w:${(m - a) / m * 100}%"><span>${t}</span><b>あと${m - a}<small>/ ${m}局</small></b></div>`;
PAGES.settings = () => {
  const u = DB.usage, p = DB.profile;
  return `${pageHead('設定')}<div class="spc">
    <section class="use"><h3>今週の解析<small>月曜の午前0時にもどります</small></h3>${paid() ? lvl('精密解析', u.precise, u.preciseMax) + lvl('合計', u.total, u.totalMax) : lvl('ふつうの解析', u.free, u.freeMax)}
      ${mrow('push', 'star', paid() ? '有料プランを利用中' : '有料プランを見る', paid() ? '内容を確認する' : `精密解析・リアルタイム解析${UI.coach ? '・AIコーチ' : ''}`, 'plan')}</section>
    <h3>あなたのこと</h3>${mrow('push', 'info', '自分の対局者名', DB.names.map(esc).join('、') || '未登録', 'names')}${UI.coach ? mrow('push', 'bulb', '学習プロフィール', p.practice.join('・') || p.goal ? esc([p.practice.join('・'), p.goal].filter(Boolean).join(' / ')).slice(0, 42) : '練習中の戦法と目標', 'profile') : ''}
    <h3>アプリ</h3>${mrow('sound', 'sound', '駒の音', UI.sound ? 'オン' : 'オフ')}${mrow('crew', 'boat', 'グラフに乗るキャラクター', UI.crew ? 'オン' : 'オフ（つまみだけにします）')}${mrow('push', 'file', 'バックアップと復元', '機種変更のときはここから', 'backup')}${mrow('push', 'info', 'このアプリについて', '', 'about')}${mrow('onb', 'play', '使い方をもう一度見る')}
    <section class="mockbox"><h3>このモックの切り替え</h3>${seg('mplan', [['free', '無料'], ['paid', '有料']], DB.plan)}${seg('mstate', [['lived', '利用中'], ['first', '初回起動']], DB.first ? 'first' : 'lived')}${seg('mnet', [['on', '通信あり'], ['off', '通信なし']], DB.online ? 'on' : 'off')}${seg('med', [['inv', '招待版'], ['store', 'ストア版']], UI.coach ? 'inv' : 'store')}</section></div>`;
};
PAGES.names = () => `${pageHead('自分の対局者名')}<div class="spc"><p class="ld">棋譜の中のこの名前を、あなたとして数えます。いくつでも登録できます。</p><ul class="nlist">${DB.names.map((n) => `<li><b>${esc(n)}</b><button type="button" class="rb" data-a="namedel" data-v="${esc(n)}" aria-label="${esc(n)}を削除">${ic('close')}</button></li>`).join('')}</ul><form id="nf" class="inl"><input id="nin" class="in" type="text" placeholder="名前を追加" autocomplete="off" aria-label="追加する名前"><button type="submit" class="bt ink">追加</button></form></div>`;
PAGES.names.after = (p) => { $('#nf', p).onsubmit = (e) => { e.preventDefault(); const n = $('#nin', p).value.trim(); if (!n) return; if (DB.names.includes(n)) { toast('その名前は登録済みです'); return; } DB.names.push(n); redraw(); toast(`「${n}」を登録しました`); }; };
A.namedel = (n) => { DB.names = DB.names.filter((x) => x !== n); redraw(); };
PAGES.profile = () => `${pageHead('学習プロフィール')}<div class="spc"><p class="ld">AIコーチの助言に使います。</p><h3>練習している戦法</h3><div class="chips">${PRACTICE.map((x) => `<button type="button" data-a="prac" data-v="${x}" aria-pressed="${DB.profile.practice.includes(x)}">${x}</button>`).join('')}</div><h3>目標</h3><textarea id="goal" class="in" rows="4" placeholder="例：終盤で詰みを逃さないようにしたい" aria-label="目標">${esc(DB.profile.goal)}</textarea></div>`;
PAGES.profile.after = (p) => { $('#goal', p).oninput = (e) => { DB.profile.goal = e.target.value; }; };
A.prac = (v) => { const l = DB.profile.practice; if (l.includes(v)) l.splice(l.indexOf(v), 1); else l.push(v); redraw(); };
PAGES.backup = () => `${pageHead('バックアップと復元')}<div class="spc ctr">${pic('sys-backup', 'bp big')}<p class="ld">棋譜・解析結果・${UI.coach ? 'コーチの解説・' : ''}設定を、1つのファイルにまとめます。iPhoneとAndroidの間でも移せます。</p><button type="button" class="bt ink wide" data-a="bk">バックアップを書き出す</button><button type="button" class="bt wide" data-a="bkin">ファイルから復元する</button><p class="nt">有料プランは、iPhoneとAndroidの間では引き継げません。</p></div>`;
A.bk = () => toast(`${DB.games.length}局をまとめました（モックでは書き出しません）`);
A.bkin = () => ask('いまのデータと置きかえますか', 'この端末にある棋譜と設定は、バックアップの内容に置きかわります。', '復元する', () => toast('モックでは復元しません'), { bad: true });
PAGES.about = () => `${pageHead('このアプリについて')}<div class="spc ctr"><img class="appi" src="${IMG['app-icon']}" alt=""><h2 class="wm">kifumate</h2><p class="nt">対局者名はサーバーに送りません。解析には、指し手だけを使います。</p>${mrow('soon', 'file', '利用規約')}${mrow('soon', 'file', 'プライバシーポリシー')}${mrow('soon', 'file', 'ライセンス', '書体：Mochiy Pop One・M PLUS Rounded 1c（SIL OFL 1.1）')}</div>`;
A.soon = () => toast('モックでは開きません');

/* the plan page: what you pay for is time on each position, so each row shows it as a bar */
PAGES.plan = () => `${pageHead('有料プラン')}<div class="spc dive">
    <header><h2>もっと深く読む</h2><p>1局面にかける時間がのびるほど、読みは深くなります。</p></header>
    <ol>
      <li style="--w:7%"><b>ふつうの解析</b><em>0.25秒</em><i></i><p>候補の手を1つ。週10局まで。</p><small>無料</small></li>
      <li style="--w:20%"><b>精密解析</b><em>1秒</em><i></i><p>候補の手を3つまで。週20局、ふつうの解析と合わせて週100局。</p></li>
      <li style="--w:58%"><b>勝負所の深読み</b><em>5秒</em><i></i><p>形勢が動いた局面だけを、もう一度深く読みます。</p></li>
      <li class="inf" style="--w:100%"><b>リアルタイム解析</b><em>止めるまで</em><i></i><p>いま見ている局面を読みつづけます。分岐も自動で。月300分。</p></li>
    </ol>
    ${UI.coach ? `<div class="dv-c">${pic('chat-explaining', 'cav')}<p><b>AIコーチ</b>精密解析した対局について、ことばで説明します。質問もできます。</p></div>` : ''}
    <div class="dv-b">${paid() ? '<b>利用中です</b><button type="button" class="bt" data-a="soon">ストアで管理する</button>' : '<b>月額780円<small>仮の価格です</small></b><button type="button" class="bt mint" data-a="buy">はじめる</button>'}</div></div>`;
A.buy = () => { DB.plan = 'paid'; A.pop(); if (!$('#game').hidden) { drawCon(); setOpen(GM.open); show(); } deskSync(); toast('有料プランになりました（モックでは課金されません）'); };
A.med = (v) => { UI.coach = v === 'inv'; if (!UI.coach && GM.tab === 'coach') GM.tab = 'read'; A.mplan(DB.plan); toast(UI.coach ? '招待版：AIコーチがあります' : 'ストア版：AIコーチはありません'); };
/* the raft on the wave is for fun as much as for use: anyone who wants a plain knob can have one */
A.crew = () => { UI.crew = !UI.crew; redraw(); if (GM.g && !$('#game').hidden && !GM.quiz) { drawCon(); relayout(true); show(true); } toast(UI.crew ? 'キャラクターがグラフに乗ります' : 'グラフの上は、つまみだけにします'); };
A.mplan = (v) => { DB.plan = v; redraw(); if (GM.g && !$('#game').hidden && !GM.quiz) { GM.rt = null; drawCon(); setOpen(GM.open); show(); } deskSync(); };
A.mnet = (v) => { DB.online = v === 'on'; redraw(); deskSync(); toast(DB.online ? '通信がもどりました' : '通信を切りました。保存した対局は見られます'); };
A.mstate = (v) => { popAll(); if (!$('#game').hidden) closeGame(); clearInterval(runT); RUN = null; if (v === 'first') { clearData(); Object.keys(DONE).forEach((k) => delete DONE[k]); UI.tab = 'home'; drawTabs(); push('onb'); } else { fill(); UI.tab = 'home'; drawTabs(); } deskSync(); };
