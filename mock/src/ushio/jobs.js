/* ---------- the analysis: one game at a time, the others wait their turn ----------
   It belongs to the app, not to a screen: it goes on while other pages are open, stops when the connection is lost
   and picks up where it was. What it costs is put aside when it is asked for, counted when it is finished,
   and given back when it is stopped or fails. */
const JOBS = [];   // { id, pay: day|tix, st: wait|run|pause, at, n, was, fail, stop }
const jobOf = (g) => (g && JOBS.find((j) => j.id === g.id)) || null;
const known = (g) => g.an === 'std' || g.an === 'pre';
const live = (g) => { const j = jobOf(g); return !!j && j.st !== 'wait'; };
/* how far the values of a game are known: all of them, up to the running analysis, or up to where an old one broke off */
function evTo(g) { const j = jobOf(g); return known(g) ? g.plies : j && j.st !== 'wait' ? j.at : g.an === 'part' ? g.upto : -1; }

/* what stands in the way of starting, said once and with a way out. o.el: the button that was pressed */
function askJob(g, o = {}) {
  if (!g || jobOf(g)) return;
  if (!DB.online) { ask('通信できません', '解析には通信が必要です。保存した棋譜と解析結果は、通信がなくても見られます。', 'もう一度試す', () => askJob(g, o), { pic: 'sys-offline', no: 'とじる' }); return; }
  const pay = nextPay();
  if (!pay) { A.limit(); return; }
  g.note = null; tear(o.el);
  const j = { id: g.id, pay, st: 'wait', at: -1, n: g.plies, fail: !!o.fail };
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
  const off = JOBS.filter((x) => x.stop); if (off.length) { off.forEach((x) => { dropJob(x); jobSay(x, 'stop'); }); toast(`解析を中止しました。${paidBack(off[0])}`); jobLoop(); return; }
  if (j.st === 'pause') { j.st = j.was; toast('通信がもどりました。解析をつづけます'); jobSay(j, 'resume'); }
  if (j.st === 'wait') { j.st = 'run'; jobSay(j, 'run'); }
  j.at++;
  if (j.fail && j.at > j.n * .62) { dropJob(j); const g = gameById(j.id); g.note = 'fail'; g.pay2 = j.pay; jobSay(j, 'fail'); if (!onGame(g)) toast(`${oppOf(g)}との対局は、解析を終えられませんでした`, ['開く', 'open', g.id], 'face-oops'); jobLoop(); return; }
  if (j.at >= j.n) { endJob(j); return; }
  jobSay(j, 'step');
  jobT = setTimeout(jobLoop, RM.matches ? 8 : 36);
}
const oppOf = (g) => (g.self ? oppName(g) : g.sente);
const dropJob = (j) => { const i = JOBS.indexOf(j); if (i >= 0) JOBS.splice(i, 1); };
function endJob(j) {
  const g = gameById(j.id), u = DB.usage;
  dropJob(j);
  if (j.pay === 'day') u.day++; else u.tix--;
  g.an = 'std'; g.upto = null; g.note = null; renew(g);
  jobSay(j, 'done');
  if (!onGame(g)) toast(`${oppOf(g)}との対局の解析が終わりました`, ['開く', 'open', g.id], 'goal');
  jobLoop();
}
const onGame = (g) => GM.g === g && !$('#game').hidden && !GM.quiz && !STACK.length;
/* tell the screens; each one redraws only what it shows */
function jobSay(j, what) {
  const g = gameById(j.id);
  if (!g) return;
  if (what === 'stop' || what === 'fail') GAVE.add(g.id);
  homeJob(j, what, g);
  if (GM.g === g && !$('#game').hidden) gameJob(j, what, g);
}
A.jobstop = (id) => {
  const g = gameById(id), j = jobOf(g);
  if (!j) return;
  const later = () => { j.stop = true; jobSay(j, 'pause'); toast('中止を依頼しました。通信が戻ると中止します'); };
  if (j.st === 'wait') { if (!DB.online) { later(); return; } dropJob(j); jobSay(j, 'stop'); toast(`解析待ちをやめました。${paidBack(j)}`); return; }
  ask('解析を中止しますか', `ここまでの結果は残りません。${payName(j.pay)}は、もどります。`, '中止する', () => { if (!JOBS.includes(j)) return; if (!DB.online) { later(); return; } dropJob(j); clearTimeout(jobT); jobSay(j, 'stop'); toast(`解析を中止しました。${paidBack(j)}`); jobLoop(); }, { no: 'つづける' });
};
/* the words for each state, the same on the list, on the covers and on the game screen */
function stateOf(g) {
  const j = jobOf(g);
  if (j) return j.stop ? ['pause', '中止待ち'] : j.st === 'wait' ? ['wait', '解析待ち'] : j.st === 'pause' ? ['pause', '中断中'] : ['run', `解析中 ${Math.max(0, j.at)}/${j.n}`];
  if (g.note === 'lost') return ['ask', '要確認'];
  if (g.note === 'fail') return ['ask', '解析できませんでした'];
  return g.an === 'none' ? ['none', '未解析'] : g.an === 'part' ? ['none', '途中まで解析'] : ['std', ''];
}
function setOnline(on) {
  if (DB.online === on) return;
  DB.online = on; PH.classList.toggle('off', !on);
  if (JOBS.length) jobLoop();
  rtNet();
}
