/* ---------- the coach. The board stays in view above: a move named in the text can be shown on it.
   The text is assembled from the analysis data; the real app has a language model write it. ---------- */
const CO = { gen: false, busy: false, focus: '総合', detail: 'ふつう' };
const ref = (i) => `<button type="button" class="ref ${moverSide(i) === GM.self ? 'y' : 'o'}" data-a="jump" data-v="${i}">${i}手目 ${mv(GM.P[i].move.ja)}</button>`;
const refB = (i) => `<button type="button" class="ref b" data-a="alt" data-v="${i}">${ic('play')}${mv(bestBefore(i).ja)}</button>`;
const say = (t, src) => ({ who: 'c', t, src });
const ENG = '解析結果から', ADV = '学習プロフィールから';
function facts() {
  const P = GM.P, my = [], th = [], good = [], miss = [];
  for (let i = 1; i <= GM.N; i++) { const m = markOf(i), mine = moverSide(i) === GM.self; if (m === '詰み逃し') { if (mine) miss.push(i); } else if (m === '好手') { if (mine) good.push(i); } else if (m) (mine ? my : th).push(i); }
  const by = (a, b) => Math.abs(wAt(b) - wAt(b - 1)) - Math.abs(wAt(a) - wAt(a - 1));
  return { P, my: my.sort(by), th: th.sort(by), good, miss };
}
const sw = (i) => `${pct(wAt(i - 1))}% → ${pct(wAt(i))}%`;
function review(focus, detail) {
  const f = facts(), g = GM.g, won = g.win === GM.self, k = detail === 'かんたん' ? 1 : detail === 'くわしく' ? 4 : 2, out = [];
  const calm = Math.max(...series(g).slice(0, 28).map((w) => Math.abs(w - 50))) < 12;
  const fix = (n) => f.my.slice(0, n).sort((a, b) => a - b).forEach((i) => out.push(say(`${ref(i)} で勝率が ${sw(i)} と下がりました。解析のおすすめは ${refB(i)} です。押すと、つづきを盤で見られます。`, ENG)));
  const mate = () => f.miss.forEach((i) => out.push(say(`${i - 1}手目の局面には${GM.P[i - 1].tsume.len}手詰めがありました。${refB(i)} からの手順です。本譜は ${ref(i)} でした。`, ENG)));
  const open = () => out.push(say(`あなたは${stNames(g.tags[GM.self]).join('・') || '未分類'}、相手は${stNames(g.tags[flip(GM.self)]).join('・') || '未分類'}。${calm ? '序盤は、ほぼ互角でした。' : '序盤から形勢が動いています。'}`, ENG));
  if (focus === '序盤の駒組み') { open(); if (detail !== 'かんたん') out.push(say(`囲いは、あなたが${g.tags[GM.self].cs.join(' → ') || 'なし'}、相手が${g.tags[flip(GM.self)].cs.join(' → ') || 'なし'}です。`, ENG)); } else if (focus === '悪手・改善点') fix(k * 2);
  else if (focus === '終盤') { mate(); fix(k); } else {
    if (focus === '総合') { const t = [...f.my.slice(0, 1), ...f.th.slice(0, 1)].sort((a, b) => a - b); out.push(say(`${GM.N}手で${won ? 'あなたの勝ち' : '相手の勝ち'}でした。${calm ? '序盤はほぼ互角。' : ''}${t.length ? `大きく動いたのは ${t.map(ref).join(' と ')} です。` : ''}`, ENG)); }
    if (f.good.length) out.push(say(`${f.good.map(ref).join(' ')} は好手。解析のおすすめと同じ手を指せています。`, ENG));
    fix(k); if (focus === '総合' && detail !== 'かんたん') mate();
  }
  if (!out.length) out.push(say('この重点では、挙げるほどの場面がありませんでした。', ENG));
  const pr = DB.profile, hit = pr.practice.filter((s) => g.tags[GM.self].st.includes(s));
  if (GM.own && (pr.goal || hit.length)) out.push(say(`${hit.length ? `練習中の「${hit.join('・')}」を指した一局です。` : ''}${pr.goal ? `目標は「${esc(pr.goal)}」でしたね。` : ''}${f.miss.length ? 'この対局では詰みを逃しています。短い詰将棋を続けると、終盤で勝ち切りやすくなります。' : f.my.length ? `まずは ${ref(f.my[0])} のような手を、1局に1つ減らしましょう。` : ''}`, ADV));
  return out;
}
function asks() {
  const f = facts(), a = [];
  if (f.my[0]) { const i = f.my[0]; a.push([`${i}手目はどう指せばよかった？`, () => say(`${refB(i)} がおすすめです。${bestBefore(i).pv.slice(1, 5).map(mv).join(' ')} と進むと、勝率は${pct(wAt(i - 1))}%を保てます。`, ENG)]); }
  a.push(['いまの局面を教えて', () => { const c = here(); if (c.br) return say('分岐の局面は、リアルタイム解析の結果をもとに答えます。このモックでは、本譜の局面にだけ答えます。', ENG); const i = GM.ply, n = i < GM.N ? (GM.P[i].tsume ? GM.P[i].tsume.line[0] : GM.P[i].cands[0]) : null; return say(`${i ? ref(i) + ' の局面は' : '開始局面は'}${lead(wAt(i))}、勝率${pct(wAt(i))}%です。${n ? `ここでの最善は ${mv(n.ja)} です。` : ''}`, ENG); }]);
  a.push(['次に何を練習するといい？', () => say(f.miss.length ? 'この対局では詰みを逃したので、1手詰めと3手詰めを続けるのが近道です。「次の一手」にも、逃した詰みを入れておきました。' : 'まちがえた手を「次の一手」で指し直すのがおすすめです。', ADV)]);
  return a;
}
const stageOf = (g) => (CO.gen ? 'gen' : g.ai ? 'ready' : !paid() ? 'lock' : g.an === 'none' || isRun(g) ? 'need' : g.an !== 'pre' ? 'redo' : 'setup');
const FC = { gen: 'chat-thinking', ready: 'chat-explaining', lock: 'chat-default', need: 'chat-default', redo: 'chat-default', setup: 'chat-listening' };
function tabCoach() {
  const g = GM.g, st = stageOf(g), box = (t, p, b) => `<div class="cbox">${pic(FC[st], 'cav')}<h3>${t}</h3><p>${p}</p>${b}</div>`;
  if (st === 'lock') return box('AIコーチ', '解析の結果をもとに、流れと改善点をことばで説明します。質問もできます。有料プランの機能です。', '<button type="button" class="bt ink" data-a="push" data-v="plan">有料プランを見る</button>');
  if (st === 'need') return box('先に精密解析が必要です', 'コーチは、精密解析の勝率・候補手・詰みをもとに話します。', isRun(g) ? '' : '<button type="button" class="bt ink" data-a="analyze" data-v="pre">精密解析する</button>');
  if (st === 'redo') return box('精密解析でやり直しましょう', 'この対局は、ふつうの解析です。精密解析にすると、候補が3手まで出て、コーチも話せます。', '<button type="button" class="bt ink" data-a="analyze" data-v="pre">精密解析でやり直す</button>');
  if (st === 'gen') return `<div class="cbox">${pic(FC.gen, 'cav')}<h3>盤を見ています</h3><p class="dotsw"><i></i><i></i><i></i></p></div>`;
  if (st === 'setup') return `<div class="cbox set">${pic(FC.setup, 'cav')}<h3>どこを中心に話しましょう</h3><div class="chips">${FOCUS.map((x) => `<button type="button" data-a="cofocus" data-v="${x}" aria-pressed="${CO.focus === x}">${x}</button>`).join('')}</div>${seg('codetail', DETAIL.map((x) => [x, x]), CO.detail)}<button type="button" class="bt ink wide" data-a="cogo">解説をつくる</button></div>`;
  const chat = g.ai.chat, left = paid() ? asks().filter(([q]) => !chat.some((m) => m.who === 'u' && m.t === q)) : [];
  return `<div class="chat" id="chat">${chat.map((m, i) => (m.who === 'u' ? `<p class="me">${esc(m.t)}</p>` : `<div class="cm${m.anim ? ' new' : ''}" style="--i:${m.n || 0}">${!i || chat[i - 1].who === 'u' ? pic(FC.ready, 'cav') : '<span></span>'}<p>${m.t}<small>${m.src}</small></p></div>`)).join('')}${CO.busy ? `<div class="cm">${pic(FC.gen, 'cav')}<p class="dotsw"><i></i><i></i><i></i></p></div>` : ''}
    ${left.length && !CO.busy ? `<div class="asks">${left.map(([q]) => `<button type="button" data-a="coask" data-v="${esc(q)}">${esc(q)}</button>`).join('')}</div>` : ''}<p class="nt">文章は、解析データから組み立てた見本です。${paid() ? '<button type="button" class="tx" data-a="coredo">重点を変えて作り直す</button>' : ''}</p></div>
    ${paid() ? '<form class="cof" id="cof"><input id="coq" type="text" autocomplete="off" placeholder="この対局について質問する" aria-label="質問"><button type="submit" class="rb ink" aria-label="送る">' + ic('send') + '</button></form>' : ''}`;
}
function coachAfter(top) {
  const c = $('#chat');
  if (!c) return;
  const ls = $$('.me', c), last = ls[ls.length - 1];
  c.scrollTop = last ? last.offsetTop - 8 : top ? 0 : c._y || 0;
  const g = GM.g; if (g.ai) g.ai.chat.forEach((m) => { m.anim = false; });
  $('#cof') && ($('#cof').onsubmit = (e) => { e.preventDefault(); const q = $('#coq').value.trim(); if (q && !CO.busy) coAsk(q); });
}
A.cofocus = (v) => { CO.focus = v; drawTab(); };
A.codetail = (v) => { CO.detail = v; drawTab(); };
A.coredo = () => { GM.g.ai = null; drawTab(true); };
A.cogo = async () => {
  const g = GM.g;
  if (!DB.online) { ask('通信できません', 'コーチと話すには通信が必要です。', 'もう一度試す', () => A.cogo()); return; }
  CO.gen = true; drawTab(true);
  await wait(1500);
  CO.gen = false;
  if (GM.g !== g) return;
  g.ai = { chat: review(CO.focus, CO.detail).map((m, i) => ({ ...m, anim: true, n: i })) };
  if (GM.open && GM.tab === 'coach') drawTab(true);
};
async function coAsk(q) {
  const g = GM.g, hit = asks().find((x) => x[0] === q);
  g.ai.chat.push({ who: 'u', t: q }); CO.busy = true; drawTab();
  await wait(1000);
  CO.busy = false;
  g.ai.chat.push({ ...(hit ? hit[1]() : say('このモックでは、上に出ている質問にだけ答えます。実際のアプリでは、この対局の解析結果をもとに答えます。', ENG)), anim: true });
  if (GM.g === g && GM.open && GM.tab === 'coach') drawTab();
}
A.coask = (q) => coAsk(q);
