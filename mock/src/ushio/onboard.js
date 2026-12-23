/* ---------- the first launch: four short scenes, the second one is touched, not read ---------- */
const OB = { n: 0, w: 50 };
A.onb = () => { OB.n = 0; push('onb'); };
PAGES.onb = () => {
  const dots = `<div class="obd">${[0, 1, 2, 3].map((i) => `<i class="${i === OB.n ? 'on' : ''}"></i>`).join('')}</div>`;
  const foot = (t, extra = '') => `<footer>${dots}<button type="button" class="bt ink wide" data-a="obnext">${t}</button>${extra}</footer>`;
  if (OB.n === 0) return `<div class="ob a"><div class="em-art"><i class="sun"></i><svg viewBox="0 0 100 100" preserveAspectRatio="none"><path class="far" d="M0 66C14 66 22 40 36 42S58 74 74 60 92 34 100 36V101H0Z"/><path class="near" d="M0 80C18 80 26 62 44 66S70 84 84 72 96 58 100 58V101H0Z"/></svg>${raft('onb-1', 'body obp')}</div><div class="obt"><h1>指した一局が、<br>一枚の景色になる</h1><p>kifumateは、将棋の棋譜を解析して、形勢がどこで動いたかを見せるアプリです。</p></div>${foot('はじめる', '<button type="button" class="tx" data-a="obskip">バックアップから復元する</button>')}</div>`;
  if (OB.n === 1) return `<div class="ob b" id="obs"><div class="sf o"><b class="obn"></b></div><div class="sf m"></div><div class="sf y"><b class="obn"></b></div>${raft(['face-float', 'face-good', 'face-oops', 'face-hmm'], 'obr')}<div class="obt"><h1>水面の高さが、勝率</h1><p>下があなた、上が相手。指で上下に動かしてみてください。</p></div>${foot('わかった')}</div>`;
  if (OB.n === 2) { const P = window.KIFU.positions; let s = startState(P[0].sfen); for (let i = 1; i < 49; i++) s = play(s, P[i].move.usi, moverSide(i)); return `<div class="ob c"><div class="obm">${miniBoard(s, 's', sq(P[48].move.to))}</div><div class="obt"><h1>悪手は、<br>もう一度指せる</h1><p>勝率が下がった場面にもどって、自分で指し直します。</p></div>${foot('いいね')}</div>`; }
  return `<div class="ob d"><div class="obt"><h1>棋譜に出てくる、<br>あなたの名前</h1><p>先手か後手か、勝ったか負けたかを、この名前で見分けます。あとから変えられます。</p><input id="obname" class="in" type="text" placeholder="例：tsubame" autocomplete="off" aria-label="対局者名">${UI.coach ? '<label for="obgoal">目標（書かなくても大丈夫です）</label><input id="obgoal" class="in" type="text" placeholder="例：アマ初段になりたい" autocomplete="off">' : ''}${pic('onb-6', 'obq')}</div>${foot('使いはじめる')}</div>`;
};
PAGES.onb.after = (p) => {
  const s = $('#obs', p);
  if (!s) return;
  const H = $('.obt', s).offsetTop + 20, W = s.clientWidth, boat = $('.obr', s), y = $('.y', s), m = $('.m', s);
  const t = new Tide((l, a, k) => { float(boat, W, l, a, k, W * .76); y.style.clipPath = `path('${wavePath(W, H + 40, l, a, k)}')`; m.style.clipPath = `path('${wavePath(W, H + 40, l - a * .7, a * 1.25, k * .8, 1.9)}')`; });
  const set = (w, still) => { OB.w = w; setFace(boat, w > 62 ? 'face-good' : w < 22 ? 'face-oops' : w < 40 ? 'face-hmm' : 'face-float'); $$('.obn', s).forEach((n) => { n.innerHTML = `${Math.round(w)}<i>%</i><small>${Math.abs(w - 50) < 6 ? 'ほぼ互角' : (w > 50 ? 'あなた' : '相手') + (Math.abs(w - 50) < 18 ? 'が有利' : Math.abs(w - 50) < 34 ? 'が優勢' : 'が勝勢')}</small>`; }); t.set(H - H * w / 100, still); };
  set(50, true);
  if (!RM.matches) setTimeout(() => { if (s.isConnected && OB.w === 50) set(66); }, 500);
  let on = false;
  s.onpointerdown = (e) => { if (e.target.closest('button')) return; on = true; mv1(e); };
  const mv1 = (e) => set(clamp(100 - (e.clientY - s.getBoundingClientRect().top) / H * 100, 3, 97));
  s.onpointermove = (e) => { if (on) mv1(e); };
  s.onpointerup = s.onpointercancel = s.onpointerleave = () => { on = false; };
};
A.obnext = () => {
  if (OB.n < 3) { OB.n++; koma(.8); redraw(); return; }
  const n = $('#obname').value.trim(), g = $('#obgoal') ? $('#obgoal').value.trim() : '';
  if (n && !DB.names.includes(n)) DB.names.push(n);
  if (g) DB.profile.goal = g;
  A.pop(); OB.n = 0; koma(1);
};
A.obskip = () => { A.pop(); push('backup'); };
