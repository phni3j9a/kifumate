/* ---------- backup and restore: everything in one file, looked at before anything is changed ---------- */
const BK = { st: 'idle', how: 'merge', bad: null, all: [], add: [], done: null };
const BKDAY = '2026-10-31';
const BKBAD = { broken: 'バックアップが壊れているか、対応していない内容です。端末のデータは変更していません。', newer: '新しい版のバックアップです。アプリを更新してください。端末のデータは変更していません。', busy: '解析の依頼が残っています。完了か中止を確認してから復元してください。' };
PAGES.backup = () => {
  const head = pageHead('バックアップと復元');
  if (BK.st === 'pre') {
    const dup = BK.all.length - BK.add.length, has = DB.games.length, c = (k, t, s) => `<button type="button" class="opt" data-a="bkhow" data-v="${k}" aria-pressed="${BK.how === k}"><i></i><span><b>${t}</b>${s}</span></button>`;
    return `${head}<div class="spc"><div class="bkf">${ic('file')}<p><b>${dLong(BKDAY)}のバックアップ</b>棋譜${BK.all.length}局・重複${dup}局</p></div><h3>復元する方法</h3>
      ${c('merge', '既存データと統合する', has ? `いまの棋譜${has}局は残し、ない棋譜${BK.add.length}局を足します。` : `棋譜${BK.add.length}局を入れます。`)}${c('replace', 'すべて置きかえる', `いまの棋譜${has}局と設定を消して、バックアップの内容にします。`)}
      <button type="button" class="bt ink wide" data-a="bkgo">復元する</button><button type="button" class="bt wide" data-a="bkcancel">やめる</button><p class="nt">購入の情報は、バックアップに入っていません。有料プランは「購入を復元」から戻せます。</p></div>`;
  }
  if (BK.st === 'run') return `${head}<div class="spc ctr mid">${pic('sys-backup', 'bp big')}<h2>復元しています</h2><p class="ld c">アプリを閉じずにお待ちください。</p><div class="tank pg" id="bkp" style="--w:0%"><span>棋譜</span><b>0<small>/ ${BK.all.length}局</small></b></div></div>`;
  if (BK.st === 'done') return `${head}<div class="spc ctr mid">${pic('goal', 'bp big')}<h2>復元しました</h2><p class="ld c">${BK.done}</p><button type="button" class="bt ink wide" data-a="bkhome">棋譜を見る</button></div>`;
  return `${head}<div class="spc ctr">${pic('sys-backup', 'bp big')}<p class="ld">棋譜${DB.games.length}局、解析結果、戦法と囲いの修正、設定を、1つのファイルにまとめます。iPhoneとAndroidの間でも移せます。</p>
    ${BK.bad ? `<div class="im-n" role="alert">${pic('sys-invalid', 'bp')}<p><b>復元できませんでした</b>${BKBAD[BK.bad]}</p></div>` : `<div class="il wide"><small>最後に書き出した日</small><b>${DB.backup ? dLong(DB.backup) : 'まだ書き出していません'}</b></div>`}
    <button type="button" class="bt ink wide" data-a="bk" ${DB.games.length ? '' : 'disabled'}>${ic('out')}バックアップを書き出す</button><button type="button" class="bt wide" data-a="bkin" data-v="ok">${ic('in')}ファイルから復元する</button>
    <p class="nt">ファイルには対局者名が入ります。安全な場所に置いてください。購入の情報は入りません。</p>
    <section class="mockbox"><h3>モック用：読み込むファイル</h3><div class="chips">${[['ok', '正しいファイル'], ['broken', '壊れている'], ['newer', '新しい版']].map(([k, t]) => `<button type="button" data-a="bkin" data-v="${k}">${t}</button>`).join('')}</div></section></div>`;
};
PAGES.backup.leave = () => { if (BK.st !== 'run') { BK.st = 'idle'; BK.bad = null; } };
A.bk = () => sheet('バックアップを書き出す', `<div class="bkf">${ic('file')}<p><b>kifumate_${TODAY}.kifumate</b>棋譜${DB.games.length}局・解析結果・設定</p></div><p class="nt">対局者名も入ります。渡す相手に気をつけてください。</p>`, '', `<div class="two"><button type="button" class="bt" data-a="bkout" data-v="share">${ic('share')}共有する</button><button type="button" class="bt ink" data-a="bkout" data-v="save">${ic('out')}ファイルに保存</button></div>`);
A.bkout = (v) => { DB.backup = TODAY; A.closesheet(); koma(1); redraw(); toast(v === 'save' ? 'バックアップを保存しました（モックなので、ファイルは作りません）' : '共有の画面が開きます（モックでは開きません）'); };
A.bkin = (k) => {
  BK.bad = JOBS.length ? 'busy' : k === 'ok' ? null : k;
  if (!BK.bad) { const have = new Set(DB.games.map((g) => g.key)); BK.all = window.GAMES.filter((R) => R.an !== 'import' && R.d <= BKDAY); BK.add = BK.all.filter((R) => !have.has(R.k)); BK.how = 'merge'; BK.st = 'pre'; }
  redraw(); $('.sp-backup .spc').scrollTop = 0;
};
A.bkhow = (v) => { BK.how = v; koma(.3); redraw(); };
A.bkcancel = () => { BK.st = 'idle'; redraw(); };
A.bkgo = () => { if (BK.how === 'replace' && DB.games.length) ask('すべて置きかえますか', `いまの棋譜${DB.games.length}局と設定は消えます。元には戻せません。`, '置きかえる', bkRun, { bad: true }); else bkRun(); };
async function bkRun() {
  BK.st = 'run'; redraw();
  const n = BK.all.length, t = () => $('#bkp');
  for (let i = 1; i <= n; i++) { await wait(RM.matches ? 8 : 70); const e = t(); if (e) { e.style.setProperty('--w', i / n * 100 + '%'); $('b', e).firstChild.data = i; } }
  const put = (l) => l.map((R) => gameOf(R));
  if (!DB.names.length || BK.how === 'replace') DB.names = ['tsubame', 'つばめ'];
  const add = BK.how === 'replace' ? BK.all : BK.add, dup = BK.how === 'replace' ? 0 : n - add.length;
  DB.games = BK.how === 'replace' ? put(add) : DB.games.concat(put(add));
  DB.first = false; GAME1 = DB.games.find((g) => g.key === 'kawasemi-1115') || DB.games[0];
  BK.done = `棋譜${add.length}局を復元しました。${dup ? `同じ棋譜${dup}局は省きました。` : ''}`;
  BK.st = 'done'; deskSync();
  if (onPage('backup')) { redraw(); confetti(pageTop(), 30); } else toast(BK.done);
  koma(1); chime();
}
A.bkhome = () => { BK.st = 'idle'; popAll(); if (!$('#game').hidden) closeGame(); UI.tab = 'home'; drawTabs(); };
