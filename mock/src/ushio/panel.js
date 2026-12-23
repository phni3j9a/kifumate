/* ---------- the four views inside the panel ---------- */
function drawTab(top) {
  const cb = $('#cb');
  if (!cb) return;
  const y = cb.scrollTop, h = { read: tabRead, key: tabKey, kifu: tabKifu, info: tabInfo }[GM.tab](), c = 'cb t-' + GM.tab;
  if (cb.className === c) patch(cb, h); else { cb.className = c; cb.innerHTML = h; }
  const on = (GM.tab === 'kifu' && $('.kbr', cb)) || $('[aria-current=true]', cb);
  if ((GM.tab === 'kifu' || GM.tab === 'key') && on) { const a = on.getBoundingClientRect(), b = cb.getBoundingClientRect(), h = Math.min(a.height, 60); cb.scrollTop += a.top - b.top - (GM.tab === 'key' ? $('.kft', cb).offsetHeight - 2 : cb.clientHeight / 2 - h / 2); } else cb.scrollTop = top ? 0 : y;
}
const deepText = '精密解析では、勝負所を5秒ずつ深く読みます';
/* the one invitation to look deeper; what it leads to depends on the plan */
const upsell = (b, s) => `<button type="button" class="ups" data-a="${paid() ? 'redo' : 'push'}" data-v="${paid() ? '' : 'plan'}">${ic(paid() ? 'bulb' : 'lock')}<span><b>${b}</b>${s || (paid() ? '精密解析でやり直す' : '有料プランを見る')}</span>${ic('next')}</button>`;
/* what to show where there is no result yet */
function noResult(what) {
  const g = GM.g, j = jobOf(g), btn = `<button type="button" class="bt ink" data-a="analyze" data-v="${paid() ? 'pre' : 'std'}">${g.an === 'part' ? '解析し直す' : paid() ? '精密解析する' : '解析する'}</button>`;
  if (j) return blank(`解析が終わると、${what}`, '', j.st === 'pause' ? 'sys-offline' : 'face-work');
  if (g.note === 'lost') return blank('前回の依頼の結果が分かりません。', `<button type="button" class="bt ink" data-a="relost" data-v="${g.id}">もう一度解析する</button>`, 'face-hmm');
  if (g.note === 'fail') return blank('解析を終えられませんでした。回数は減っていません。', `<button type="button" class="bt ink" data-a="refail" data-v="${g.id}">もう一度試す</button>`, 'face-oops');
  if (g.an === 'part') return blank(`途中までの結果だけを復元しています。解析し直すと、${what}`, btn, 'face-hmm');
  return blank(`解析すると、${what}`, btn, 'face-float');
}

/* ---------- 読み ---------- */
const candRow = (r, x, act, tagged = '', cls = '') => { const w = pct(wSelf(x.cp)); return `<button type="button" class="cd ${cls}" data-a="${act[0]}" data-v="${act[1]}"><span class="rk">${r}</span><span class="cm"><b>${mv(x.ja)}${tagged}</b><small>${x.pv.slice(1, 7).map(mv).join(' ') || '&nbsp;'}</small></span><span class="cw"><b>${w}%</b><small>${cpText(x.cp)}</small></span><span class="lv" style="--b:${w}%"><i></i></span></button>`; };
const main = '<em class="mn">本譜</em>';
function tabRead() {
  const g = GM.g, c = here();
  if (c.br) return readBranch(c);
  const i = GM.ply, p = GM.P[i], side = turnSide(i), nx = i < GM.N ? GM.P[i + 1] : null;
  let h = '';
  if (i === GM.N) h += `<h3>終局</h3><p class="nt">${GM.N}手で${g.win === 's' || g.win === 'g' ? `${nameOf(g.win)}の勝ち（${esc(g.end)}）` : esc(g.end)}。グラフをなぞると、途中の局面にもどれます。</p>`;
  else if (known(g)) {
    h += `<h3>${nameOf(side)}の候補${p.deep ? `<small class="dpl">深く読んだ局面・深さ${p.deep}</small>` : ''}</h3>`;
    const cs = p.cands.slice(0, g.an === 'pre' ? 3 : 1);
    h += cs.map((x, k) => candRow(p.tsume && !k ? '!' : k + 1, x, ['line', `${i}:${k}`], (nx.move.usi === x.usi ? main : '') + (p.tsume && !k ? `<em class="mt">${p.tsume}手詰め</em>` : ''), p.tsume && !k ? 'mate' : '')).join('');
    if (!cs.some((x) => x.usi === nx.move.usi)) h += candRow('本', { ja: nx.move.ja, cp: nx.cp == null ? p.cp : nx.cp, pv: [''].concat(nx.cands[0] ? nx.cands[0].pv : []) }, ['jump', i + 1], main, 'own');
    if (g.an === 'std') h += upsell('2位・3位の手は、精密解析で出ます');
    h += `<p class="nt">数字は${youN()}から見た勝率と評価値です。<button type="button" class="tx" data-a="help">見かた</button></p>`;
  } else if (i <= evTo(g) && !jobOf(g)) h += `<h3>${nameOf(side)}の候補</h3>${candRow(1, p.cands[0], ['line', `${i}:0`])}<p class="nt">途中までの結果です。${g.upto}手目より先は、まだ解析していません。</p><button type="button" class="bt ink" data-a="analyze" data-v="${paid() ? 'pre' : 'std'}">解析し直す</button>`;
  else h += noResult('候補の手がここに並びます。');
  return h + readDeep(i);
}
/* 深く読む: starts with the button, keeps on until it is stopped, and leaves the saved result alone */
function readDeep(i) {
  if (i >= GM.N) return '';
  if (!RT.hold) return `<button type="button" class="deep" data-a="deep">${ic(paid() ? 'bolt' : 'lock')}<span><b>深く読む</b>${paid() ? 'この局面を、止めるまで読みつづけます' : 'リアルタイム解析。有料プランで使えます'}</span></button>`;
  const r = rtResult(), end = '<button type="button" class="bt sm" data-a="deep">終了</button>';
  return `<section class="rtc"><header><h3>${r ? `深く読んだ結果<small>深さ${RT.d}</small>` : '深く読む'}</h3>${end}</header>${r ? candRow(ic('bolt'), r, ['rtline', ''], GM.P[i + 1].move.usi === r.usi ? main : '') : ''}<p class="nt rts">${rtLine()}</p></section>`;
}
function readBranch() {
  const b = GM.br, q = b.moves[b.at - 1], g = GM.g;
  let h = `<h3>分岐の手順</h3><p class="seq">${b.moves.map((x, k) => `<button type="button" data-a="brgo" data-v="${k + 1}" class="${x.side === GM.self ? 'y' : 'o'}" aria-current="${k + 1 === b.at}">${mv(x.ja)}</button>`).join('')}</p>`;
  if (!paid()) return h + (q.line ? `<p class="nt">保存した解析の読み筋のとおりに進んでいます。分岐は保存されません。</p>` : '') + `<button type="button" class="deep" data-a="rtinfo">${ic('lock')}<span><b>リアルタイム解析</b>分岐の評価値・最善手・読み筋は、有料プランで見られます</span></button>`;
  const r = rtResult(), n = r || q.next;
  h += `<section class="rtc${RT.on ? '' : ' off'}"><header><h3>リアルタイム解析${RT.on && r ? `<small>深さ${RT.d}</small>` : ''}</h3><button type="button" class="swb" data-a="rton" role="switch" aria-checked="${RT.on}" aria-label="リアルタイム解析">${swit(RT.on)}</button></header>${n && n.ja ? candRow(r ? ic('bolt') : 1, n, ['rtline', '']) : ''}<p class="nt rts">${RT.on ? rtLine() : q.line ? '保存した解析の読み筋のとおりに進んでいます。' : 'オンにすると、駒を動かすたびに自動で読みます。オフのままでも、駒は自由に動かせます。時間は使いません。'}</p></section><p class="nt">分岐は保存されません。</p>`;
  return h;
}

/* ---------- 勝負所: the moves that carry a mark, and the ones that got the longer look ---------- */
function keyList(g) {
  const out = [], P = GM.P;
  for (let i = 1; i <= GM.N; i++) if (P[i].mark || (P[i].deep && P[i - 1].deep)) out.push(i);
  return out;
}
function tabKey() {
  const g = GM.g;
  if (!known(g)) return noResult('印の付いた手がここに並びます。');
  const all = keyList(g), mine = (i) => moverSide(i) === GM.self, qs = questionsOf(g), kf = GM.kf;
  if (!all.length) return blank('印の付いた手はありませんでした。印は、31手目以降で形勢が大きく動いた手に付きます。', '', 'face-good');
  const l = all.filter((i) => kf === 'all' || mine(i) === (kf === 'me')), hasDeep = all.some((i) => GM.P[i].deep);
  const cnt = (f) => all.filter(f).length;
  return `<div class="kft">${seg('kfil', [['all', `すべて ${all.length}`], ['me', `${youN()} ${cnt(mine)}`], ['op', `${oppN()} ${cnt((i) => !mine(i))}`]], kf, '並べる手')}</div>${hasDeep ? '' : upsell(paid() ? deepText : '有料プランでは、勝負所を5秒ずつ深く読みます')}
    <ul class="keys">${l.map((i) => keyRow(i, mine(i))).join('')}</ul>${qs.length && kf !== 'op' ? `<button type="button" class="bt ink wide" data-a="quiz" data-v="${g.id}">自分の${qs.length}手を解き直す</button>` : ''}`;
}
function keyRow(i, mine) {
  const P = GM.P, m = P[i].mark, a = pct(wAt(i - 1)), b = pct(wAt(i)), x = bestBefore(i), t = P[i - 1].tsume, on = i === GM.ply && !GM.br, dp = P[i - 1].deep && P[i].deep, open = on && GM.kx;
  const sub = m === '好手' ? (mine ? 'おすすめと同じ手' : '最善の手') : m === '詰み逃し' ? `${t}手詰めあり` : !x ? '' : x.usi === P[i].move.usi ? 'おすすめと同じ手' : `${mine ? 'おすすめ' : '最善'}は ${mv(x.ja)}`;
  let more = '';
  if (open && x) {
    const q = questionsOf(GM.g).some((y) => y.i === i);
    more = `<div class="kx">${dp ? `<p class="kd"><em>深読み</em>深さ${P[i - 1].deep}まで読みました</p>` : ''}<dl><dt>${mine ? 'おすすめの手' : '最善の手'}</dt><dd><b>${mv(x.ja)}</b> ${t ? `${t}手詰め` : `${pct(wSelf(x.cp))}%・評価値 ${cpText(x.cp)}`}</dd><dt>読み筋</dt><dd>${x.pv.slice(0, t || 6).map(mv).join(' ')}</dd></dl><div class="kb"><button type="button" class="bt sm" data-a="alt" data-v="${i}">${ic('play')}盤で見る</button>${q ? `<button type="button" class="bt sm ink" data-a="quizone" data-v="${GM.g.id}:${i}">この手を解き直す</button>` : ''}</div></div>`;
  }
  return `<li class="${open ? 'op' : ''}" aria-current="${on}"><button type="button" data-a="key" data-v="${i}" aria-expanded="${open}"><span class="lv" style="--a:${a}%;--b:${b}%"><i></i></span><span class="kn">${i}</span><span class="km"><b>${mv(P[i].move.ja)}${stamp(m)}</b><small>${dp && !open ? '<em>深読み</em>' : ''}<i>${sub}</i></small></span><span class="kw">${a === b ? `${b}%` : `${a}<u>→</u>${b}%`}</span></button>${more}</li>`;
}
A.kfil = (v) => { GM.kf = v; drawTab(true); };
A.key = (v) => { const i = +v; if (i === GM.ply && !GM.br) { GM.kx = !GM.kx; drawTab(); return; } A.jump(v); };
A.jump = (v) => { const i = +v; if (GM.br) { GM.br = null; show(); } if (Math.abs(i - GM.ply) > 1) sweep(i); else { go(i); if (GM.open) drawTab(); } };

/* ---------- 棋譜: every move, with how far ahead the user was after it ---------- */
function tabKifu() {
  const to = evTo(GM.g), b = GM.br, cur = GM.ply;
  /* a branch hangs under the move it starts from */
  const br = b ? `<div class="kbr"><small>分岐</small><p class="seq">${b.moves.map((x, k) => `<button type="button" data-a="brgo" data-v="${k + 1}" class="${x.side === GM.self ? 'y' : 'o'}" aria-current="${k + 1 === b.at}">${mv(x.ja)}</button>`).join('')}</p></div>` : '';
  let h = `<button type="button" data-a="jump" data-v="0" aria-current="${!cur && !b}" class="st"><small>0</small><b>開始局面</b></button>${b && !b.base ? br : ''}`;
  for (let i = 1; i <= GM.N; i++) {
    const w = i <= to ? wAt(i) : null, m = markOf(i);
    h += `<button type="button" data-a="jump" data-v="${i}" aria-current="${i === cur && !b}"><small>${i}</small><b>${mv(GM.P[i].move.ja)}</b>${stamp(m)}${w == null ? '' : `<span class="db" aria-hidden="true"><i class="${w >= 50 ? 'y' : 'o'}" style="width:${(Math.abs(w - 50)).toFixed(0)}%"></i></span><em>${pct(w)}%</em>`}</button>${b && b.base === i ? br : ''}`;
  }
  return `<div class="kfh"><button type="button" class="bt sm" data-a="jump" data-v="0">${ic('first')}最初へ</button><button type="button" class="bt sm ink" data-a="play">${ic(playing ? 'pause' : 'play')}${playing ? '止める' : '再生'}</button><button type="button" class="bt sm" data-a="jump" data-v="${GM.N}">最後へ${ic('last')}</button></div><div class="mvs">${h}<p class="end">${GM.N}手 ${esc(GM.g.end)}・${resText(GM.g)}</p></div>`;
}

/* ---------- 情報: whose game it is, how it was played, how it ended; all of it can be corrected ---------- */
const chain = (l) => l.join(' → ');
const anText = (g) => { const j = jobOf(g); return j ? stateOf(g)[1] : g.an === 'pre' ? '精密解析ずみ' : g.an === 'std' ? '解析ずみ' : g.an === 'part' ? '途中まで解析' : 'まだ解析していません'; };
function tabInfo() {
  const g = GM.g, j = jobOf(g), card2 = (s) => {
    const t = g.tags[s], me = g.self === s;
    return `<div class="gi ${g.self ? (me ? 'y' : 'o') : ''}"><small>${s === 's' ? '☗先手' : '☖後手'}${g.self ? (me ? '・あなた' : '・相手') : ''}</small><b>${esc(s === 's' ? g.sente : g.gote)}</b><dl><dt>戦法</dt><dd>${stNames(t).join('・') || '未分類'}</dd><dt>囲い</dt><dd>${chain(t.cs) || 'なし'}</dd></dl><button type="button" class="bt sm" data-a="tagedit" data-v="${s}">${ic('edit')}直す</button>${g.by[s] ? '<em class="hand">手で修正</em>' : ''}</div>`;
  };
  const ra = g.self || 's', line = (t, v, act, val, b, hand) => `<div class="il"><small>${t}</small><b>${v}${hand ? '<em class="hand">手で修正</em>' : ''}</b>${act ? `<button type="button" class="bt sm" data-a="${act}" data-v="${val}">${b}</button>` : ''}</div>`;
  const can = !j && (g.an !== 'pre');
  return `<h3>あなたはどちらですか</h3>${seg('gside', [['s', '☗先手'], ['g', '☖後手'], ['x', '自分以外']], g.self || 'x', 'あなたはどちら')}${g.self ? '' : '<p class="nt">自分以外の対局は、保存・再生・解析ができます。戦績には数えません。</p>'}
    <div class="gis">${card2(ra)}${card2(flip(ra))}</div>
    ${line('日付', dLong(g.date))}${line('結果', `${GM.N}手 ${esc(g.end)}<br>${g.self ? `あなたの${resW[resOf(g)]}`.replace('あなたの引き分け', '引き分け').replace('あなたの結果不明', '結果は不明') : resText(g)}`, 'resedit', '', `${ic('edit')}直す`, g.by.res)}${line('解析', anText(g), can ? (g.an === 'std' ? (paid() ? 'redo' : '') : 'analyze') : '', g.an === 'std' ? '' : paid() ? 'pre' : 'std', g.an === 'std' ? '精密にする' : '解析する')}
    <p class="nt">戦法と囲いは、指し手から自動で見分けています。</p>`;
}
A.gside = (v) => {
  const g = GM.g, s = v === 'x' ? null : v;
  if (g.self === s) return;
  g.self = s; g.by.side = true; renew(g); g._q = null;
  const tab = GM.tab, open = GM.open, ply = GM.ply;
  Object.assign(GM, { P: positions(g), self: s || 's', own: !!s, br: null });
  Stage.flip(GM.self); names(); drawCon(); GM.ply = ply; GM.tab = tab; setOpen(open, tab); show(); koma(.6);
  toast(s ? `あなたは${s === 's' ? '先手' : '後手'}です。戦績も計算し直しました` : '自分以外の対局にしました。戦績には数えません');
};
A.resedit = () => {
  const g = GM.g, own = !!g.self, cur = own ? resOf(g) : g.win;
  sheet('結果を直す', `${seg('gres', own ? [['w', '勝ち'], ['l', '負け'], ['d', '引き分け'], ['u', '不明']] : [['s', '先手勝ち'], ['g', '後手勝ち'], ['d', '引き分け'], ['u', '不明']], cur, '結果')}<p class="nt">引き分けと不明は、勝率に数えません。</p>${g.by.res ? '<button type="button" class="tx" data-a="gresauto">棋譜の結果に戻す</button>' : ''}`);
};
const resSet = (v, hand) => { const g = GM.g; g.win = v; g.by.res = hand; renew(g); g._q = null; GM.P = positions(g); drawCon(); setOpen(GM.open); show(); };
A.gres = (v) => { resSet(v === 'w' ? GM.self : v === 'l' ? flip(GM.self) : v, true); A.resedit(); toast('結果を直しました'); };
A.gresauto = () => { resSet(GM.g.raw.w, false); A.closesheet(); toast('棋譜の結果に戻しました'); };

/* ---------- correcting a side's strategy and castle ---------- */
let TE = null;
A.tagedit = (s) => { const t = GM.g.tags[s]; TE = { s, fam: t.st[0] || '', st: t.st.slice(1), cs: t.cs.slice() }; drawTE(); };
function drawTE() {
  const g = GM.g, who = `${TE.s === 's' ? '☗' : '☖'}${esc(TE.s === 's' ? g.sente : g.gote)}`;
  const y = $('.shc') ? $('.shc').scrollTop : 0;
  sheet('戦法と囲いを直す', `<p class="nt">${who}</p>${seg('tefam', [[I, I], [F, F], ['', '未分類']], TE.fam, '大きな分類')}
    ${TE.fam ? `<h3>戦法<small>いくつでも選べます</small></h3>${chipset('test', ST_MASTER[TE.fam], (v) => TE.st.includes(v))}` : ''}
    <h3>囲い<small>組んだ順に押します</small></h3>${chipset('tecs', CS_MASTER.map((x) => [x, TE.cs.includes(x) ? `<i class="no2">${TE.cs.indexOf(x) + 1}</i>${x}` : x]), (v) => TE.cs.includes(v))}
    ${g.by[TE.s] ? '<button type="button" class="tx" data-a="teauto">自動判定に戻す</button>' : ''}`, 'te', '<button type="button" class="bt ink wide" data-a="tesave">決定</button>');
  $('.shc').scrollTop = y;
}
A.tefam = (v) => { if (TE.fam !== v) { TE.fam = v; TE.st = []; } drawTE(); };
A.test = (v) => { TE.st = TE.st.includes(v) ? TE.st.filter((x) => x !== v) : [...TE.st, v]; drawTE(); };
A.tecs = (v) => { TE.cs = TE.cs.includes(v) ? TE.cs.filter((x) => x !== v) : [...TE.cs, v]; drawTE(); };
A.tesave = () => { const g = GM.g; g.tags[TE.s] = { st: TE.fam ? [TE.fam, ...TE.st] : [], cs: TE.cs }; g.by[TE.s] = true; A.closesheet(); if (GM.open) drawTab(); toast('直しました。戦績にも反映します'); };
A.teauto = () => { const g = GM.g; g.tags[TE.s] = copyTags(g.auto)[TE.s]; g.by[TE.s] = false; A.closesheet(); if (GM.open) drawTab(); toast('自動判定に戻しました'); };
