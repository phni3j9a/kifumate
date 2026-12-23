/* ---------- the first launch: six short scenes; three of them are touched, not read ---------- */
const OB = { n: 0, w: 50, g: null, q: null, ok: false, first: true };
const OBN = 6;
A.onb = () => { OB.n = 0; OB.ok = false; OB.first = !DB.games.length; push('onb'); };
/* a real game stands in for the user's own until there is one */
function obGame() {
  if (OB.g) return;
  OB.g = gameOf(rawOf('kawasemi-1115'), { an: 'pre', self: 's' }); OB.g.id = 'ob';
  OB.q = questionsOf(OB.g).filter((q) => !q.mate && positions(OB.g)[q.i - 1].cands[0].usi[1] !== '*').sort((a, b) => b.loss - a.loss)[0];
}
PAGES.onb = () => {
  obGame();
  const n = OB.n, dots = `<div class="obd" role="img" aria-label="${OBN}枚中の${n + 1}枚目">${Array.from({ length: OBN }, (_, i) => `<i class="${i === n ? 'on' : ''}"></i>`).join('')}</div>`;
  const foot = (t, extra = '', dis = '') => `<footer>${dots}<button type="button" class="bt ink wide" data-a="obnext" ${dis}>${t}</button>${extra}</footer>`;
  const skip = `<button type="button" class="obs" data-a="obskip">${n < 5 ? 'とばす' : ''}</button>`, back = n ? `<button type="button" class="rb obk" data-a="obback" aria-label="前にもどる">${ic('back')}</button>` : '';
  const bar = `<div class="obh">${back}<span></span>${n < 4 ? skip : ''}</div>`;
  if (n === 0) return `<div class="ob a">${bar}${sea('M-3 64C14 64 22 40 36 42S58 72 74 58 92 36 103 38', 'M-3 80C18 80 26 62 44 66S70 84 84 72 96 58 103 58', raft('onb-1', 'body obp'))}<div class="obt"><h1>どこで勝って、<br>どこで負けた？</h1><p>kifumateは、将棋の棋譜を解析して、形勢が動いたところを見せるアプリです。</p></div>${foot('はじめる', '<button type="button" class="tx" data-a="obrest">バックアップから復元する</button>')}</div>`;
  if (n === 1) return `<div class="ob b" id="obs">${bar}<div class="sf o"><b class="obn"></b></div><div class="sf m"></div><div class="sf y"><b class="obn"></b></div>${raft(['face-float', 'face-good', 'face-oops', 'face-hmm'], 'obr')}<div class="obt"><h1>黄色の高さが、勝率</h1><p>黄色があなた、青が相手。指で上下に動かしてみてください。</p></div>${foot('わかった')}</div>`;
  if (n === 2) return `<div class="ob g">${bar}<div class="obg"><p class="obv" id="obv"></p><div class="obw" id="obw" role="slider" tabindex="0" aria-label="手数" aria-valuemin="0" aria-valuemax="${OB.g.plies}">${art(OB.g)}${pins(OB.g, 'strip', 17, PH.clientWidth)}<div class="head line"></div>${raft(FACES, 'rider')}</div><ul class="obm2"><li>${stamp('悪手')}悪手</li><li>${stamp('疑問手')}疑問手</li><li>${stamp('詰み逃し')}詰み逃し</li></ul></div><div class="obt"><h1>グラフをなぞると、<br>その場面へ</h1><p>あなたの悪手や疑問手には、印が付きます。</p></div>${foot('いいね')}</div>`;
  if (n === 3) return `<div class="ob c">${bar}<div class="obm" id="obm"></div><div class="obt"><h1>${OB.ok ? 'その手なら、よかった！' : '駒をさわると、<br>別の手を試せる'}</h1><p id="obp">${obText()}</p></div>${foot(OB.ok ? 'つぎへ' : 'あとで試す')}</div>`;
  if (n === 4) return `<div class="ob d">${bar}<div class="obt"><h1>棋譜に出てくる、<br>あなたの名前</h1><p>先手か後手か、勝ったか負けたかを、この名前で見分けます。あとから足したり外したりできます。</p><input id="obname" class="in" type="text" placeholder="例：tsubame" autocomplete="off" autocapitalize="off" aria-label="対局者名">${pic('onb-6', 'obq')}</div>${foot('決定', '<button type="button" class="tx" data-a="obnext">あとで登録する</button>')}</div>`;
  return `<div class="ob e">${bar}${sea('M-3 58C18 58 30 42 48 46S80 66 103 48', 'M-3 74C24 74 34 60 52 64S82 82 103 70', raft('onb-7', 'body obp'))}<div class="obt"><h1>準備ができました！</h1><p>${OB.first ? 'まずは1局、取り込んでみましょう。棋譜がなければ、見本の対局で試せます。' : 'いつでも、設定からもう一度見られます。'}</p></div><footer>${dots}${OB.first ? '<button type="button" class="bt ink wide" data-a="obgo" data-v="import">棋譜を取り込む</button><button type="button" class="bt wide" data-a="obgo" data-v="sample">見本の対局を見る</button><button type="button" class="tx" data-a="obgo" data-v="">あとで</button>' : '<button type="button" class="bt ink wide" data-a="obgo" data-v="">とじる</button>'}</footer></div>`;
};
const obW = (i) => pct(series(OB.g)[i]);
const obText = () => { const q = OB.q, P = positions(OB.g); return OB.ok ? `${mv(P[q.i - 1].cands[0].ja)} なら、勝率は${pct(wrOf(P[q.i - 1].cands[0].cp))}%。本譜の ${mv(P[q.i].move.ja)} では、${obW(q.i)}%まで下がりました。` : `これは${q.i}手目、あなたの番。光っている駒を押して、光っているマスへ動かしてみてください。`; };
PAGES.onb.after = (p) => {
  if (OB.n === 1) obTide($('#obs', p));
  if (OB.n === 2) obGraph($('#obw', p), $('#obv', p));
  if (OB.n === 3) obBoard($('#obm', p));
};
function obTide(s) {
  const H = $('.obt', s).offsetTop + 20, W = s.clientWidth, boat = $('.obr', s), y = $('.y', s), m = $('.m', s);
  const t = new Tide((l, a, k) => { float(boat, W, l, a, k, W * .76); y.style.clipPath = `path('${wavePath(W, H + 40, l, a, k)}')`; m.style.clipPath = `path('${wavePath(W, H + 40, l - 3, a, k)}')`; });
  const own = GM.own; GM.own = true;
  const set = (w, still) => { OB.w = w; setFace(boat, w > 62 ? 'face-good' : w < 22 ? 'face-oops' : w < 40 ? 'face-hmm' : 'face-float'); $$('.obn', s).forEach((n) => { n.innerHTML = `${Math.round(w)}<i>%</i><small>${lead(w)}</small>`; }); t.set(H - H * w / 100, still); };
  set(50, true); GM.own = own;
  if (!RM.matches) setTimeout(() => { if (s.isConnected && OB.w === 50) set(66); }, 500);
  let on = false;
  const mv1 = (e) => { GM.own = true; set(clamp(100 - (e.clientY - s.getBoundingClientRect().top) / H * 100, 3, 97)); GM.own = own; };
  s.onpointerdown = (e) => { if (e.target.closest('button')) return; on = true; mv1(e); };
  s.onpointermove = (e) => { if (on) mv1(e); };
  s.onpointerup = s.onpointercancel = s.onpointerleave = () => { on = false; };
}
/* the real strip, at a larger size, with its own small rider */
function obGraph(box, say) {
  const g = OB.g, N = g.plies, P = positions(g), ws = series(g), rd = $('.rider', box), hd = $('.head', box);
  let cur = -1, played = false;
  const set = (i) => {
    i = clamp(i, 0, N); if (i === cur) return; cur = i;
    const W = box.clientWidth, H = box.clientHeight, w = ws[i], m = i ? P[i].mark : null, mine = moverSide(i) === 's', x = clamp(i / N * W, 26, W - 26);
    const s = (ws[Math.max(0, i - 2)] - ws[Math.min(N, i + 2)]) * .92 / 100 * H / (4 / N * W);
    rd.style.transform = `translate(${x}px,${gy(w) / 100 * H}px) rotate(${clamp(Math.atan(s) * 40, -13, 13).toFixed(1)}deg)`;
    hd.style.left = x + 'px'; hd.style.top = gy(w) + '%'; hd.style.bottom = '0';
    setFace(rd, m && mine ? { '悪手': 'face-oops', '疑問手': 'face-hmm', '詰み逃し': 'face-miss', '好手': 'face-good' }[m] : w > 80 ? 'face-good' : 'face-float');
    say.innerHTML = `<small>${i ? `${i}手目・${mine ? 'あなた' : '相手'}` : '開始局面'}${mine ? tag(m) : ''}</small><b>${i ? mv(P[i].move.ja) : '初手から'}</b><em>${pct(w)}<i>%</i></em>`;
    $$('.mk', box).forEach((k) => k.classList.toggle('under', Math.abs(k.dataset.i / N * W - x) < 26));
    box.setAttribute('aria-valuenow', i);
  };
  const at = (e) => { const r = box.getBoundingClientRect(); return Math.round((e.clientX - r.left) / r.width * N); };
  set(0);
  const q = OB.q.i;
  if (RM.matches) set(q); else { let t0 = 0; const f = (n) => { t0 = t0 || n; if (!box.isConnected || played) return; const t = Math.min(1, (n - t0 - 500) / 1700); if (t > 0) set(Math.round(q * (1 - (1 - t) ** 2))); if (t < 1) requestAnimationFrame(f); }; requestAnimationFrame(f); }
  let on = false;
  box.onpointerdown = (e) => { on = played = true; try { box.setPointerCapture(e.pointerId); } catch (x) { /* synthetic pointer */ } set(at(e)); tick(); };
  box.onpointermove = (e) => { if (on) { const i = at(e); if (i !== cur) tick(); set(i); } };
  box.onpointerup = box.onpointercancel = () => { on = false; };
  box.onkeydown = (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); played = true; set(cur + d); } };
}
/* one move to make: the piece glows, then its best square */
function obBoard(box) {
  const g = OB.g, q = OB.q, b = positions(g)[q.i - 1].cands[0].usi, st = stAt(g, q.i - 1), [ff, fr] = sq(b), [tf, tr] = sq(b.slice(2, 4)), last = usisOf(g)[q.i - 2];
  const to = legalFrom(gridOf(posOf(st)), ff, fr);
  let pick = false;
  const spot = (f, r, c, a) => `<button type="button" class="ot ${c}" style="left:${(9 - f) / 9 * 100}%;top:${(r - 1) / 9 * 100}%" aria-label="${a}" data-o="${f}${r}"></button>`;
  const draw = (note) => {
    const now = OB.ok ? play(st, b, 's') : st;
    box.innerHTML = `<div class="obx" style="--sea:${OB.ok ? pct(wrOf(positions(g)[q.i - 1].cands[0].cp)) : obW(q.i)}%"><i class="obl"></i><div class="obb">${miniBoard(now, 's', OB.ok ? [tf, tr] : sq(last.slice(2, 4)))}<div class="obz">${OB.ok ? '' : pick ? to.map(([f, r]) => spot(f, r, f === tf && r === tr ? 'dt best' : 'dt', `${ZEN[f]}${KAN[r]}へ`)).join('') + spot(ff, fr, 'on', '選んだ駒') : spot(ff, fr, 'gl', '光っている駒')}</div></div></div>`;
    if (note) $('#obp').textContent = note;
  };
  box.onclick = (e) => {
    const o = e.target.closest('[data-o]');
    if (!o || OB.ok) { if (!OB.ok && !pick) draw('光っている駒を押すと、動けるマスが出ます。'); return; }
    const [f, r] = [+o.dataset.o[0], +o.dataset.o[1]];
    if (!pick) { pick = true; koma(.3); draw('動けるマスが出ました。光っているマスを押してみてください。'); return; }
    if (f === ff && r === fr) { pick = false; draw(obText()); return; }
    if (f !== tf || r !== tr) { koma(.2); draw('そこにも動けます。いまは、光っているマスを押してみてください。'); return; }
    OB.ok = true; koma(1); redraw(); confetti(pageTop(), 24); chime();
  };
  draw();
}
A.obnext = () => {
  if (OB.n === 4) { const i = $('#obname'), n = i && i.value.trim(); if (n && !hitName(n)) { DB.names.push(n); toast(`「${n}」を登録しました`); } }
  if (OB.n < OBN - 1) { OB.n++; koma(.8); redraw(); }
};
A.obback = () => { OB.n--; koma(.3); redraw(); };
A.obskip = () => { OB.n = OB.first ? 4 : 5; koma(.3); redraw(); };
A.obrest = () => { A.pop(); push('backup'); };
A.obgo = (v) => { OB.n = 0; A.pop(); koma(1); if (v === 'import') push('import'); else if (v === 'sample') A.sample(); };
