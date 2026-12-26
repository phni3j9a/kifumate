/* ---------- the four views inside the panel ---------- */
function drawTab(top) {
  const cb = $('#cb');
  if (!cb) return;
  const y = cb.scrollTop, h = { read: tabRead, key: tabKey, kifu: tabKifu, info: tabInfo }[GM.tab](), c = 'cb t-' + GM.tab;
  if (cb.className === c) patch(cb, h); else { cb.className = c; cb.innerHTML = h; }
  const on = (GM.tab === 'kifu' && $('.kbr', cb)) || $('[aria-current=true]', cb);
  if ((GM.tab === 'kifu' || GM.tab === 'key') && on) { const a = on.getBoundingClientRect(), b = cb.getBoundingClientRect(), h = Math.min(a.height, 60); cb.scrollTop += a.top - b.top - (GM.tab === 'key' ? $('.kft', cb).offsetHeight - 2 : cb.clientHeight / 2 - h / 2); } else cb.scrollTop = top ? 0 : y;
}
/* what to show where there is no result yet */
function noResult(what) {
  const g = GM.g, j = jobOf(g);
  if (j) return blank(`解析が終わると、${what}`, '', j.st === 'pause' ? 'sys-offline' : 'face-work');
  if (g.note === 'lost') return blank('前回の依頼の結果が分かりません。', `<button type="button" class="bt ink" data-a="relost" data-v="${g.id}">もう一度解析する</button>`, 'face-hmm');
  if (g.note === 'fail') return blank(`解析を終えられませんでした。${g.pay2 === 'tix' ? 'チケット' : '今日の1局'}は、もどっています。`, runBtn('analyze', g, 'もう一度解析する', 'はじめから解析します'), 'face-oops');
  if (g.an === 'part') return blank(`途中までの結果だけを復元しています。解析し直すと、${what}`, runBtn('analyze', g, '解析し直す', 'はじめから解析します'), 'face-hmm');
  return blank(`解析すると、${what}`, runBtn('analyze', g), 'face-float');
}

/* ---------- 読み ---------- */
const candRow = (r, x, act, tagged = '', cls = '', line = true) => { const w = pct(wSelf(x.cp)); return `<button type="button" class="cd ${cls}" data-a="${act[0]}" data-v="${act[1]}"><span class="rk">${r}</span><span class="cm"><b>${mv(x.ja)}${tagged}</b>${line ? `<small>${x.pv.slice(1, 7).map(mv).join(' ') || '&nbsp;'}</small>` : ''}</span><span class="cw"><b>${w}%</b><small>${cpText(x.cp)}</small></span><span class="lv" style="--b:${w}%"><i></i></span></button>`; };
const main = '<em class="mn">本譜</em>';
/* a line of moves, each one a step that can be pressed; the colour says whose move it is */
const steps = (pv, side, act, v, cls = '') => `<div class="seq ${cls}">${pv.map((ja, k) => `<button type="button" data-a="${act}" data-v="${v}:${k + 1}" class="${(k % 2 ? flip(side) : side) === GM.self ? 'y' : 'o'}">${mv(ja)}</button>`).join('')}</div>`;
/* the saved result of a position: the best move with its line, and the move that was played */
function savedRead(i) {
  const g = GM.g, p = GM.P[i], side = turnSide(i), nx = GM.P[i + 1];
  const cs = shown(g, i), old = cs.length > 1, x = cs[0], t = p.tsume, same = cs.some((y) => y.usi === nx.move.usi);
  const badge = (y, k) => (nx.move.usi === y.usi ? main : '') + (t && !k ? `<em class="mt">${t}手詰め</em>` : '');
  let h = `<h3>${GM.own ? (side === GM.self ? 'おすすめの手' : '相手の最善の手') : `${nameOf(side)}の最善の手`}${p.deep ? `<small class="dpl">深く読んだ局面・深さ${p.deep}</small>` : ''}</h3>`;
  h += cs.map((y, k) => candRow(t && !k ? '!' : old ? k + 1 : ic('starf'), y, ['line', `${i}:${k}`], badge(y, k), t && !k ? 'mate' : old ? '' : 'one', old)).join('');
  if (!old) h += steps(x.pv.slice(0, t || 7), side, 'line', `${i}:0`, 'sl');
  if (!same) h += candRow('本', { ja: nx.move.ja, cp: nx.cp == null ? p.cp : nx.cp, pv: [''].concat(nx.cands[0] ? nx.cands[0].pv : []) }, ['jump', i + 1], main, 'own');
  return h;
}
function tabRead() {
  const g = GM.g, c = here();
  if (c.br) return readBranch();
  const i = GM.ply, p = GM.P[i], side = turnSide(i);
  if (i === GM.N) return `<h3>終局</h3><p class="nt">${GM.N}手で${g.win === 's' || g.win === 'g' ? `${nameOf(g.win)}の勝ち（${esc(g.end)}）` : esc(g.end)}。グラフをなぞると、途中の局面にもどれます。</p>`;
  if (RT.hold) return liveCard() + (noLive() && known(g) ? savedRead(i) : savedLine1(i));
  let h = '';
  if (known(g)) h += savedRead(i);
  else if (i <= evTo(g) && !jobOf(g)) h += `<h3>${nameOf(side)}の最善の手</h3>${candRow(ic('starf'), p.cands[0], ['line', `${i}:0`], '', 'one')}<p class="nt">途中までの結果です。${g.upto}手目より先は、まだ解析していません。</p>`;
  else h += noResult('最善の手と読み筋がここに出ます。');
  return h + deepBtn() + (known(g) ? `<p class="nt">数字は${youN()}から見た勝率と評価値です。<button type="button" class="tx" data-a="help">見かた</button></p>` : '');
}
/* 深く読む starts with this button and with nothing else */
const deepBtn = () => `<button type="button" class="deep${paid() ? '' : ' no'}" data-a="deep">${ic(paid() ? 'bolt' : 'lock')}<span><b>深く読む</b>${paid() ? 'この局面を、その場でもっと読みます' : '有料プランで使えます'}</span>${ic('next')}</button>`;

/* the reading in progress: how deep it is, and up to three candidates to choose from */
const noLive = () => ['offline', 'limit', 'busy'].includes(RT.st);
function liveCard() {
  const st = RT.st, br = !!GM.br, l = RT.l, off = br && !RT.on, no = noLive(), nx = !br && GM.P[GM.ply + 1];
  const wake = `<button type="button" class="bt sm go" data-a="rtwake">${st === 'busy' ? 'もう一度試す' : '再開'}</button>`;
  const head = `<header><h3>${br ? 'リアルタイム解析' : l.length ? '深く読んだ結果' : '深く読む'}${rtLow() && !off ? `<small>${lowText()}</small>` : ''}${nx && nx.mark ? `<em class="lvw">${GM.ply + 1}手目 ${mv(nx.move.ja)} を指す前の局面</em>` : ''}</h3>${st === 'rest' && l.length ? wake : ''}${br ? `<button type="button" class="swb" data-a="rton" role="switch" aria-checked="${RT.on}" aria-label="リアルタイム解析">${swit(RT.on)}</button>` : '<button type="button" class="bt sm" data-a="deep">終了</button>'}</header>`;
  if (off) return `<section class="lvc off">${head}<p class="nt">オンにすると、駒を動かすたびに、最善手と候補をその場で読みます。</p></section>`;
  if (no) return `<section class="lvc">${head}<p class="lvs">${{ offline: '通信できません。つながると、また読みはじめます。', limit: `今月のリアルタイム解析は残り0分です。${nb(BACK.month)}から、また${DB.usage.rtMax}分使えます。`, busy: 'いまは解析が混み合っています。' }[st]}</p>${st === 'busy' ? wake : ''}</section>`;
  const rows = l.map((x, k) => liveRow(x, k)), ghost = Array.from({ length: Math.max(0, (l.length ? Math.min(3, RT.d < 13 ? 3 : l.length) : 3) - l.length) }, () => '<li class="gh" aria-hidden="true"><i></i><i></i></li>');
  return `<section class="lvc">${head}<div class="dpt ${st}" style="--d:${(RT.d / DEEP * 100).toFixed(0)}%"><i></i><b>${l.length ? `深さ${RT.d}${st === 'rest' ? '・休止中' : ''}` : '読みはじめています'}</b></div><ol class="lvl">${rows.join('')}${ghost.join('')}${ownRow(nx)}</ol><span class="vh" role="status">${sayBest()}</span></section>`;
}
/* spoken only when the best move has changed or the reading takes its break, not at every step deeper */
let saidBest = '';
function sayBest() {
  const x = RT.l[0];
  if (!x) return saidBest = '';
  if (RT.d === 8 || !(RT.d % 4) || RT.st === 'rest') saidBest = `いちばん良い手は${mv(x.ja)}${RT.st === 'rest' ? '。休止中です' : ''}`;
  return saidBest;
}
function liveRow(x, k) {
  const s = rtSel(), on = x === s, w = pct(wSelf(x.cp)), nx = !GM.br && GM.P[GM.ply + 1], own = nx && nx.move.usi === x.usi;
  return `<li class="${on ? 'on' : ''}" data-u="${x.usi}"><button type="button" class="lvr" data-a="lvpick" data-v="${x.usi}" aria-pressed="${on}" aria-label="${k + 1}位 ${mv(x.ja)} 勝率${w}%"><span class="lvn">${k + 1}</span><span class="lvm"><b>${mv(x.ja)}${own ? main : ''}</b><i class="lvb" style="--w:${w}%"></i></span><span class="lvp"><b>${w}%</b><small>${cpText(x.cp)}</small></span></button>${on ? `<div class="lvx"><p>${x.pv.slice(1, 7).map(mv).join(' ') || '読み筋はここまでです'}</p><button type="button" class="bt sm" data-a="rtline">${ic('play')}${GM.br ? 'この手を指す' : '盤で見る'}</button></div>` : ''}</li>`;
}
/* the move of the game, when it is not among the candidates: what it was worth, from the saved analysis */
const ownRow = (nx) => {
  const i = GM.ply + 1, w = nx && known(GM.g) ? wAt(i) : null;
  if (w == null || !RT.l.length || RT.l.some((x) => x.usi === nx.move.usi)) return '';
  return `<li class="lvo"><button type="button" class="lvr" data-a="jump" data-v="${i}" aria-label="本譜 ${mv(nx.move.ja)} 保存した解析では勝率${pct(w)}%"><span class="lvn">本</span><span class="lvm"><b>${mv(nx.move.ja)}${main}<small>保存した解析</small></b><i class="lvb" style="--w:${pct(w)}%"></i></span><span class="lvp"><b>${pct(w)}%</b><small>${nx.cp == null ? '' : cpText(nx.cp)}</small></span></button></li>`;
};
/* what is saved stays in sight in one line while the reading goes on */
function savedLine1(i) {
  const g = GM.g, x = known(g) && shown(g, i)[0], m = GM.P[i + 1].move;
  if (!x) return '';
  return `<p class="svd"><small>保存した解析</small><span><b>${mv(x.ja)}</b>${pct(wSelf(x.cp))}%</span>${x.usi === m.usi ? main : RT.l.length && !RT.l.some((y) => y.usi === m.usi) ? '' : `<span class="r">本譜 <b>${mv(m.ja)}</b>${pct(wAt(i + 1))}%</span>`}</p>`;
}
function readBranch() {
  const b = GM.br, q = b.moves[b.at - 1];
  if (q.mate) return `<p class="nt">詰みです。</p>`;
  if (!paid()) return `${q.line ? '<p class="nt">保存した解析の読み筋のとおりに進んでいます。</p>' : ''}<button type="button" class="deep no" data-a="rtinfo">${ic('lock')}<span><b>リアルタイム解析</b>分岐の評価値と最善手は、有料プランで見られます</span>${ic('next')}</button>`;
  return `${liveCard()}<p class="nt">${!RT.on && q.line ? 'いまは、保存した解析の読み筋のとおりに進んでいます。' : ''}分岐の手順と読みは、保存されません。</p>`;
}

/* ---------- 勝負所: the moves that carry a mark. Each one can be read deeper, from the position it was played in ---------- */
function keyList(g) {
  const out = [], P = GM.P;
  for (let i = 1; i <= GM.N; i++) if (P[i].mark || (P[i].deep && P[i - 1].deep)) out.push(i);   // older results also list what they had looked at longer
  return out;
}
function tabKey() {
  const g = GM.g;
  if (!known(g)) return noResult('印の付いた手がここに並びます。');
  const all = keyList(g), mine = (i) => moverSide(i) === GM.self, qs = questionsOf(g), kf = GM.kf;
  if (!all.length) return blank('印の付いた手はありませんでした。印は、31手目以降で形勢が大きく動いた手に付きます。', '', 'face-good');
  const l = all.filter((i) => kf === 'all' || mine(i) === (kf === 'me')), cnt = (f) => all.filter(f).length;
  return `<div class="kft">${seg('kfil', [['all', `すべて ${all.length}`], ['me', `${youN()} ${cnt(mine)}`], ['op', `${oppN()} ${cnt((i) => !mine(i))}`]], kf, '並べる手')}</div>
    <ul class="keys" aria-label="数字は${youN()}の勝率">${l.map((i) => keyRow(i, mine(i))).join('')}</ul>${qs.length && kf !== 'op' ? `<button type="button" class="bt ink wide" data-a="quiz" data-v="${g.id}">自分の${qs.length}手を解き直す</button>` : ''}`;
}
function keyRow(i, mine) {
  const P = GM.P, m = P[i].mark, a = pct(wAt(i - 1)), b = pct(wAt(i)), x = bestBefore(i), t = P[i - 1].tsume, hold = RT.hold && !GM.br, now = hold && i === GM.ply + 1, on = now || (i === GM.ply && !GM.br && !(hold && P[i + 1] && P[i + 1].mark)), dp = P[i - 1].deep && P[i].deep, open = on && GM.kx;
  const sub = m === '詰み逃し' ? `${t}手詰めあり` : !x ? '' : x.usi === P[i].move.usi ? 'おすすめと同じ手' : `${mine ? 'おすすめ' : '最善'} ${mv(x.ja)}`;
  let more = '';
  if (open && x) {
    const q = questionsOf(GM.g).some((y) => y.i === i);
    more = `<div class="kx">${dp ? `<p class="kd"><em>深読み</em>深さ${P[i - 1].deep}まで読んだ結果です</p>` : ''}<p class="kxl"><b>${mv(x.ja)}</b>${t ? `<span>${t}手詰め</span>` : `<span>${pct(wSelf(x.cp))}%・評価値 ${cpText(x.cp)}</span>`}<small>${x.pv.slice(1, t || 6).map(mv).join(' ')}</small></p><div class="kb"><button type="button" class="bt sm" data-a="alt" data-v="${i}">${ic('play')}盤で見る</button>${q ? `<button type="button" class="bt sm ink" data-a="quizone" data-v="${GM.g.id}:${i}">この手を解き直す</button>` : ''}</div></div>`;
  }
  return `<li class="${open ? 'op' : ''}" aria-current="${on}"><button type="button" class="kr" data-a="key" data-v="${i}" aria-expanded="${open}"><span class="lv" style="--a:${a}%;--b:${b}%"><i></i></span><span class="kn">${i}</span><span class="km"><b>${mv(P[i].move.ja)}${stamp(m)}</b><small><i class="kw">${a === b ? `${b}%` : `${a}<u>→</u>${b}%`}</i>${dp && !open ? '<em>深読み</em>' : ''}<i>${sub}</i></small></span></button><button type="button" class="bt sm kg${now ? ' now' : ''}" data-a="${now ? 'openread' : 'deepat'}" data-v="${i}" aria-label="${i}手目 ${mv(P[i].move.ja)} を指す前の局面を深く読む">${now ? '読み中' : `${ic(paid() ? 'bolt' : 'lock')}深く読む`}</button>${more}</li>`;
}
A.kfil = (v) => { GM.kf = v; drawTab(true); };
A.key = (v) => { const i = +v; if (i === GM.ply && !GM.br) { GM.kx = !GM.kx; drawTab(); return; } A.jump(v); };
A.jump = (v) => { const i = +v; if (GM.br) { GM.br = null; rtOff(); show(); } if (Math.abs(i - GM.ply) > 1) sweep(i); else { go(i); if (GM.open) drawTab(); } };

/* ---------- 棋譜: every move, with how far ahead the user was after it ---------- */
function tabKifu() {
  const to = evTo(GM.g), b = GM.br, cur = GM.ply;
  /* a branch hangs under the move it starts from */
  const br = b ? `<div class="kbr"><small>分岐</small>${brSteps('')}</div>` : '';
  let h = `<button type="button" data-a="jump" data-v="0" aria-current="${!cur && !b}" class="st"><small>0</small><b>開始局面</b></button>${b && !b.base ? br : ''}`;
  for (let i = 1; i <= GM.N; i++) {
    const w = i <= to ? (rereads().has(i) ? wSelf(rereads().get(i)) : wAt(i)) : null, m = markOf(i);
    h += `<button type="button" data-a="jump" data-v="${i}" aria-current="${i === cur && !b}"><small>${i}</small><b>${mv(GM.P[i].move.ja)}</b>${stamp(m)}${w == null ? '' : `<span class="db" aria-hidden="true"><i class="${w >= 50 ? 'y' : 'o'}" style="width:${(Math.abs(w - 50)).toFixed(0)}%"></i></span><em>${pct(w)}%</em>`}</button>${b && b.base === i ? br : ''}`;
  }
  return `<div class="kfh"><button type="button" class="bt sm" data-a="jump" data-v="0">${ic('first')}最初へ</button><button type="button" class="bt sm ink" data-a="play">${ic(playing ? 'pause' : 'play')}${playing ? '止める' : '再生'}</button><button type="button" class="bt sm" data-a="jump" data-v="${GM.N}">最後へ${ic('last')}</button></div><div class="mvs">${h}<p class="end">${GM.N}手 ${esc(GM.g.end)}・${resText(GM.g)}</p></div>`;
}

/* ---------- 情報: whose game it is, how it was played, how it ended; all of it can be corrected ---------- */
const chain = (l) => l.join(' → ');
const anText = (g) => { const j = jobOf(g); return j ? stateOf(g)[1] : g.an === 'pre' ? '解析ずみ<small>以前の精密解析の結果</small>' : g.an === 'std' ? '解析ずみ' : g.an === 'part' ? '途中まで解析' : 'まだ解析していません'; };
function tabInfo() {
  const g = GM.g, j = jobOf(g), card2 = (s) => {
    const t = g.tags[s], me = g.self === s;
    return `<div class="gi ${g.self ? (me ? 'y' : 'o') : ''}"><small>${s === 's' ? '☗先手' : '☖後手'}${g.self ? (me ? '・あなた' : '・相手') : ''}</small><b>${esc(s === 's' ? g.sente : g.gote)}</b><dl><dt>戦法</dt><dd>${stNames(t).join('・') || '未分類'}</dd><dt>囲い</dt><dd>${chain(t.cs) || 'なし'}</dd></dl><button type="button" class="bt sm" data-a="tagedit" data-v="${s}">${ic('edit')}直す</button>${g.by[s] ? '<em class="hand">手で修正</em>' : ''}</div>`;
  };
  const ra = g.self || 's', line = (t, v, act, val, b, hand) => `<div class="il"><small>${t}</small><b>${v}${hand ? '<em class="hand">手で修正</em>' : ''}</b>${act ? `<button type="button" class="bt sm" data-a="${act}" data-v="${val}">${b}</button>` : ''}</div>`;
  const can = !j && !known(g) && !g.note;
  return `<h3>あなたはどちらですか</h3>${seg('gside', [['s', '☗先手'], ['g', '☖後手'], ['x', '自分以外']], g.self || 'x', 'あなたはどちら')}${g.self ? '' : '<p class="nt">自分以外の対局は、保存・再生・解析ができます。戦績には数えません。</p>'}
    <div class="gis">${card2(ra)}${card2(flip(ra))}</div>
    ${line('日付', dLong(g.date))}${line('結果', `${GM.N}手 ${esc(g.end)}<br>${g.self ? `あなたの${resW[resOf(g)]}`.replace('あなたの引き分け', '引き分け').replace('あなたの結果不明', '結果は不明') : resText(g)}`, 'resedit', '', `${ic('edit')}直す`, g.by.res)}${line('解析', anText(g))}${can ? runBtn('analyze', g, g.an === 'part' ? '解析し直す' : '解析する') : ''}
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
