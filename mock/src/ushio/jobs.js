/* ---------- the analysis: one game at a time, the others wait their turn ----------
   It belongs to the app, not to a screen: it goes on while other pages are open, stops when the connection is lost
   and picks up where it was. Only a finished analysis is counted. */
const JOBS = [];   // { id, kind: std|pre, st: wait|run|deep|pause, at, n, deep: [plies], dk, was, fail, stop }
const jobOf = (g) => (g && JOBS.find((j) => j.id === g.id)) || null;
const known = (g) => g.an === 'std' || g.an === 'pre';
const live = (g) => { const j = jobOf(g); return !!j && j.st !== 'wait'; };
/* how far the values of a game are known: all of them, up to the running analysis, or up to where an old one broke off */
function evTo(g) { const j = jobOf(g); return known(g) ? g.plies : j && j.st !== 'wait' ? j.at : g.an === 'part' ? g.upto : -1; }
const deepOf = (g) => Object.keys(g.raw.dp || {}).map(Number).sort((a, b) => a - b);

/* what stands in the way of starting, said once and with a way out */
function askJob(g, kind, o = {}) {
  if (!g || jobOf(g)) return;
  if (!DB.online) { ask('通信できません', '解析には通信が必要です。保存した棋譜と解析結果は、通信がなくても見られます。', 'もう一度試す', () => askJob(g, kind, o), { pic: 'sys-offline', no: 'とじる' }); return; }
  if (kind === 'pre' && !paid()) { ask('精密解析は、有料プランで使えます', '候補の手が3つになり、勝負所を5秒ずつ深く読みます。', 'プランを見る', () => push('plan'), { pic: 'face-turn', no: 'とじる' }); return; }
  if (totLeft() <= 0) {
    const m = paid() ? 100 : 10;
    ask('今週の解析は残り0局', `月曜の午前0時に、また${m}局使えます。${paid() ? '' : '有料プランでは、週100局まで解析できます。'}保存と再生は、いまもできます。`, paid() ? 'わかった' : 'プランを見る', paid() ? null : () => push('plan'), { pic: 'sys-limit', no: paid() ? '' : 'とじる' });
    return;
  }
  if (kind === 'pre' && preLeft() <= 0) { ask('今週の精密解析は残り0局', '月曜の午前0時に、また20局使えます。ふつうの解析（候補1手）は使えます。', 'ふつうで解析', () => askJob(g, 'std', o), { pic: 'sys-limit' }); return; }
  g.note = null;
  const j = { id: g.id, kind, st: 'wait', at: -1, n: g.plies, deep: kind === 'pre' ? deepOf(g) : [], dk: 0, fail: !!o.fail };
  JOBS.push(j);
  if (JOBS.length > 1) toast('いまの解析が終わると、続けて始まります');
  jobSay(j, 'new');
  if (JOBS.length === 1) jobLoop();
}
let jobT = 0;
function jobLoop() {
  clearTimeout(jobT);
  const j = JOBS[0];
  if (!j) return;
  if (!DB.online) { if (j.st !== 'pause') { j.was = j.st === 'wait' ? 'run' : j.st; j.st = 'pause'; jobSay(j, 'pause'); } return; }
  const off = JOBS.filter((x) => x.stop); if (off.length) { off.forEach((x) => { dropJob(x); jobSay(x, 'stop'); }); toast('解析を中止しました'); jobLoop(); return; }
  if (j.st === 'pause') { j.st = j.was; toast('通信がもどりました。解析をつづけます'); jobSay(j, 'resume'); }
  if (j.st === 'wait') { j.st = 'run'; jobSay(j, 'run'); }
  let ms = 50;
  if (j.st === 'run') {
    j.at++;
    if (j.fail && j.at > j.n * .62) { dropJob(j); const g = gameById(j.id); g.note = 'fail'; g.lastKind = j.kind; jobSay(j, 'fail'); if (!onGame(g)) toast(`${oppOf(g)}との対局は、解析を終えられませんでした`, ['開く', 'open', g.id], 'face-oops'); jobLoop(); return; }
    if (j.at >= j.n) { if (j.deep.length) { j.st = 'deep'; j.dk = 0; jobSay(j, 'deep'); ms = 700; } else { endJob(j); return; } } else jobSay(j, 'step');
  } else if (j.st === 'deep') {
    if (++j.dk > j.deep.length) { endJob(j); return; }
    jobSay(j, 'hop'); ms = 620;
  }
  jobT = setTimeout(jobLoop, RM.matches ? Math.min(ms, 60) / 5 : ms);
}
const oppOf = (g) => (g.self ? oppName(g) : g.sente);
const dropJob = (j) => { const i = JOBS.indexOf(j); if (i >= 0) JOBS.splice(i, 1); };
function endJob(j) {
  const g = gameById(j.id), u = DB.usage;
  dropJob(j);
  if (paid() || j.kind === 'pre') { u.total++; if (j.kind === 'pre') u.precise++; } else u.free++;
  g.an = j.kind; g.upto = null; g.note = null; renew(g);
  jobSay(j, 'done');
  if (!onGame(g)) toast(`${oppOf(g)}との対局の解析が終わりました`, ['開く', 'open', g.id], 'chat-cheer');
  jobLoop();
}
const onGame = (g) => GM.g === g && !$('#game').hidden && !GM.quiz && !STACK.length;
/* tell the screens; each one redraws only what it shows */
function jobSay(j, what) {
  const g = gameById(j.id);
  if (!g) return;
  homeJob(j, what, g);
  if (GM.g === g && !$('#game').hidden) gameJob(j, what, g);
}
A.jobstop = (id) => {
  const g = gameById(id), j = jobOf(g);
  if (!j) return;
  const later = () => { j.stop = true; jobSay(j, 'pause'); toast('中止を依頼しました。通信が戻ると中止します'); };
  if (j.st === 'wait') { if (!DB.online) { later(); return; } dropJob(j); jobSay(j, 'stop'); toast('解析待ちをやめました'); return; }
  ask('解析を中止しますか', 'ここまでの結果は残りません。中止した解析は、回数に数えません。', '中止する', () => { if (!JOBS.includes(j)) return; if (!DB.online) { later(); return; } dropJob(j); clearTimeout(jobT); jobSay(j, 'stop'); toast('解析を中止しました'); jobLoop(); }, { no: 'つづける' });
};
/* the words for each state, the same on the list, on the covers and on the game screen */
function stateOf(g) {
  const j = jobOf(g);
  if (j) return j.stop ? ['pause', '中止待ち'] : j.st === 'wait' ? ['wait', '解析待ち'] : j.st === 'pause' ? ['pause', '中断中'] : j.st === 'deep' ? ['run', `深読み中 ${Math.min(j.dk, j.deep.length)}/${j.deep.length}`] : ['run', `解析中 ${Math.max(0, j.at)}/${j.n}`];
  if (g.note === 'lost') return ['ask', '要確認'];
  if (g.note === 'fail') return ['ask', '解析できませんでした'];
  return g.an === 'none' ? ['none', '未解析'] : g.an === 'part' ? ['none', '途中まで解析'] : g.an === 'pre' ? ['pre', '精密解析'] : ['std', ''];
}
function setOnline(on) {
  if (DB.online === on) return;
  DB.online = on; PH.classList.toggle('off', !on);
  if (JOBS.length) jobLoop();
  rtNet();
}
