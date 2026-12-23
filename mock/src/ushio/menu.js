/* ---------- the game's menu, KIF, and how to read the numbers ---------- */
A.gmenu = () => {
  const g = GM.g, j = jobOf(g);
  sheet(`${esc(g.sente)} 対 ${esc(g.gote)}`, `<p class="nt">${g.sample ? '見本の対局' : dLong(g.date)}・${GM.N}手 ${esc(g.end)}・${resText(g)}</p>
    ${mrow('gfav', g.fav ? 'starf' : 'star', g.fav ? 'お気に入りからはずす' : 'お気に入りに入れる')}${mrow('gflip', 'flip', '盤を上下に回す')}${mrow('sound', UI.sound ? 'sound' : 'mute', `駒の音を${UI.sound ? '消す' : '出す'}`)}${mrow('help', 'info', '評価値と印の見かた')}${mrow('kif', 'out', 'KIFを書き出す')}${g.an === 'std' && !j ? mrow('redo', paid() ? 'bulb' : 'lock', '精密解析でやり直す', paid() ? `今週あと${preLeft()}局` : '有料プラン') : ''}${mrow('gdel', 'trash', 'この棋譜を削除する')}`);
};
A.gfav = () => { const g = GM.g; g.fav = !g.fav; A.closesheet(); toast(g.fav ? 'お気に入りに入れました' : 'お気に入りからはずしました'); };
A.gflip = () => { A.closesheet(); Stage.flip(flip(Stage.bottom)); names(); show(); if (Stage.bottom !== GM.self) toast('盤だけを回しました。色と数字は、そのままです'); };
A.sound = () => { UI.sound = !UI.sound; if (sheetOn()) A.closesheet(); else redraw(); koma(1); toast(UI.sound ? '駒の音を出します' : '駒の音を消しました'); };
A.redo = () => {
  if (sheetOn()) A.closesheet();
  if (!paid()) { push('plan'); return; }
  const g = GM.g; if (jobOf(g)) return;
  if (preLeft() <= 0 || !DB.online) { askJob(g, 'pre'); return; }
  ask('精密解析でやり直しますか', '精密解析を1局分使います。新しい解析に成功すると、いまの結果に置きかわります。', 'やり直す', () => askJob(g, 'pre'), { pic: 'face-best' });
};
A.gdel = () => {
  A.closesheet();
  ask('この棋譜を削除しますか', '解析結果もいっしょに消えます。戦績からも外れます。元には戻せません。使った回数は戻りません。', '削除する', () => {
    const g = GM.g, j = jobOf(g);
    if (j) { dropJob(j); setTimeout(jobLoop, 0); }
    DB.games = DB.games.filter((x) => x !== g); closeGame(); toast('棋譜を削除しました');
  }, { bad: true });
};
A.kif = () => sheet('KIFを書き出す', `<pre class="kif" tabindex="0">${esc(kifOf(GM.g))}</pre><p class="nt">対局者名も入ります。渡す相手に気をつけてください。</p>`, '', `<div class="two"><button type="button" class="bt" data-a="kiffile">${ic('out')}ファイル</button><button type="button" class="bt ink" data-a="kifcopy">${ic('copy')}コピーする</button></div>`);
A.kifcopy = () => { const t = $('.kif').textContent; (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => { A.closesheet(); toast('KIFをコピーしました'); }, () => toast('コピーできませんでした。文字を長押しして選んでください')); };
A.kiffile = () => { if (FRAMED) { toast('このページの中では、ファイルを作れません。コピーは使えます'); return; } save(`${GM.g.date}_${oppOf(GM.g)}.kif`, $('.kif').textContent); A.closesheet(); toast('KIFを書き出しました'); };
/* shown inside another page, this one may not hand over files: then it says so */
const FRAMED = (() => { try { return window.self !== window.top; } catch (e) { return true; } })();
/* hands the text over as a file; where the page may not do that, nothing else breaks */
function save(name, text) { try { const a = document.createElement('a'), u = URL.createObjectURL(new Blob([text], { type: 'text/plain' })); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 2000); } catch (e) { /* not allowed here */ } }

A.help = () => {
  const y = GM.g ? youN() : 'あなた', o = GM.g ? oppN() : '相手';
  const row = (m, t) => `<li>${stamp(m)}<span><b>${m === '詰み逃し' ? '詰み逃し' : m}</b>${t}</span></li>`;
  sheet('評価値と印の見かた', `<div class="hp-g"><svg viewBox="0 0 300 96" aria-hidden="true"><path class="g-yy" d="M0 48C40 48 60 20 104 18S168 34 190 48Z"/><path class="g-oo" d="M190 48C206 58 226 80 254 78S286 60 300 48Z"/><path class="g-m" d="M0 48H300"/><path class="g-l" d="M0 48C40 48 60 20 104 18S168 34 190 48 226 80 254 78 286 60 300 48"/></svg><span class="a">${y}が優勢</span><span class="b">${o}が優勢</span></div>
    <p>評価値は、解析が出した形勢の点数です。<b>プラスは${y}が有利</b>、マイナスは${o}が有利です。</p>
    <ol class="hp-l"><li><b>±150</b><span>くらいまで</span><em>ほぼ互角</em></li><li><b>500</b><span>前後</span><em>有利</em></li><li><b>1000</b><span>以上</span><em>大きな差</em></li></ol>
    <p>「62%」のような数字は、評価値から見積もった勝つ見込みです。戦績の勝率とは別のものです。</p>
    <ul class="hp-m">${row('好手', 'おすすめと同じで、ほかの手より良かった手')}${row('疑問手', '勝率が10ポイント以上下がった手')}${row('悪手', '勝率が20ポイント以上下がった手')}${row('詰み逃し', '詰みがあったのに、ほかの手を指した場面')}</ul>
    <p class="nt">グラフの印は、${y}の手だけに付きます。相手の手の印は「勝負所」に並びます。深く読んだ局面は、その評価値が優先して出ます。3000を超える大きな差は、「3000以上」と表します。</p>`);
};
