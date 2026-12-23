/* ---------- shared helpers: DOM, sound, sheets, dialogs, page stack ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const ic = (n, c = '') => `<svg class="ic ${c}" aria-hidden="true"><use href="#u-${n}"/></svg>`;
const PH = $('#ph');
const RM = matchMedia('(prefers-reduced-motion: reduce)');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/* the app's action table: data-a="name" data-v="value" on any button */
const A = {};
const paid = () => DB.plan === 'paid';
const preLeft = () => DB.usage.preciseMax - DB.usage.precise;
const totLeft = () => (paid() ? DB.usage.totalMax - DB.usage.total : DB.usage.freeMax - DB.usage.free);
const UI = { sound: true, tab: 'home', shelf: 'art', coach: true, crew: true };   // coach: the invitation edition has it, the store edition does not

/* ---------- sound: a wooden piece on a wooden board, made on the spot ---------- */
let AC = null, tickAt = 0;
function koma(vol = 1) {
  if (!UI.sound) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    if (AC.state === 'suspended') AC.resume();
    const t = AC.currentTime, out = AC.createGain();
    out.gain.value = 0.5 * vol; out.connect(AC.destination);
    for (const [f, g, d] of [[1180, .5, .05], [1960, .32, .03], [420, .4, .07]]) {
      const o = AC.createOscillator(), a = AC.createGain();
      o.frequency.setValueAtTime(f * (0.98 + Math.random() * .04), t); o.frequency.exponentialRampToValueAtTime(f * .82, t + d);
      a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(.001, t + d);
      o.connect(a).connect(out); o.start(t); o.stop(t + d + .01);
    }
    const n = AC.createBufferSource(), b = AC.createBuffer(1, AC.sampleRate * .012, AC.sampleRate), c = b.getChannelData(0);
    for (let i = 0; i < c.length; i++) c[i] = (Math.random() * 2 - 1) * (1 - i / c.length);
    n.buffer = b; n.connect(out); n.start(t);
  } catch (e) { /* no audio here: the app works the same without it */ }
}
/* a small splash: filtered noise that drops in pitch */
function chap(vol = 1) {
  if (!UI.sound || !AC || AC.state !== 'running') return;
  const t = AC.currentTime, n = AC.createBufferSource(), b = AC.createBuffer(1, AC.sampleRate * .32, AC.sampleRate), c = b.getChannelData(0), f = AC.createBiquadFilter(), g = AC.createGain();
  for (let i = 0; i < c.length; i++) c[i] = (Math.random() * 2 - 1) * (1 - i / c.length) ** 2;
  f.type = 'bandpass'; f.Q.value = 1.4; f.frequency.setValueAtTime(1500, t); f.frequency.exponentialRampToValueAtTime(420, t + .3);
  g.gain.value = .22 * vol; n.buffer = b; n.connect(f).connect(g).connect(AC.destination); n.start(t);
}
/* a light tick while the wave is being dragged; at most one every 45 ms */
function tick() {
  const n = performance.now();
  if (n - tickAt < 45) return;
  tickAt = n; koma(.16);
  if (navigator.vibrate) navigator.vibrate(4);
}

/* ---------- toast ---------- */
let toastT = 0;
function toast(text, act, face) {
  const t = $('#toast');
  t.innerHTML = `<div>${face ? pic(face, 'tf') : ''}<span>${esc(text)}</span>${act ? `<button type="button" data-a="${act[1]}" data-v="${act[2] || ''}">${act[0]}</button>` : ''}</div>`;
  t.classList.add('on');
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove('on'), act ? 6000 : 2600);
}

/* ---------- bottom sheet, dialog ---------- */
let lastFocus = null;
function sheet(title, html, cls = '') {
  const w = $('#shw');
  if (w.hidden) lastFocus = document.activeElement;
  w.innerHTML = `<div class="shb" data-a="closesheet"></div><div class="sh ${cls}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><header><h2>${title}</h2><button type="button" class="rb" data-a="closesheet" aria-label="閉じる">${ic('close')}</button></header><div class="shc">${html}</div></div>`;
  w.hidden = false;
  w.querySelector('.rb').focus({ preventScroll: true });
}
A.closesheet = () => { $('#shw').hidden = true; $('#shw').innerHTML = ''; if (lastFocus && lastFocus.isConnected) lastFocus.focus({ preventScroll: true }); };
let dlgOk = null;
function ask(title, text, ok, fn, opt = {}) {
  dlgOk = fn;
  const w = $('#dlg');
  w.innerHTML = `<div class="dg" role="alertdialog" aria-modal="true" aria-label="${esc(title)}">${opt.pic ? pic(opt.pic, 'dgp') : ''}<h2>${title}</h2><p>${text}</p><div><button type="button" class="bt" data-a="dlgno">${opt.no || 'やめる'}</button><button type="button" class="bt ink${opt.bad ? ' bad' : ''}" data-a="dlgok">${ok}</button></div></div>`;
  w.hidden = false;
  w.querySelector('.ink').focus({ preventScroll: true });
}
A.dlgno = () => { $('#dlg').hidden = true; dlgOk = null; };
A.dlgok = () => { const f = dlgOk; $('#dlg').hidden = true; dlgOk = null; if (f) f(); };

/* ---------- page stack (settings, plan, import …) ---------- */
const PAGES = {}, STACK = [];
function push(name, arg) {
  const p = document.createElement('section');
  p.className = 'sp sp-' + name; p.dataset.pg = name; p.arg = arg;
  $('#stack').append(p);
  STACK.push(p);
  drawPage(p);
  p.classList.add('slide');
}
function drawPage(p) {
  const y = $('.spc', p) ? $('.spc', p).scrollTop : 0;
  p.innerHTML = PAGES[p.dataset.pg](p.arg, p);
  if ($('.spc', p)) $('.spc', p).scrollTop = y;
  if (PAGES[p.dataset.pg].after) PAGES[p.dataset.pg].after(p);
}
const redraw = () => { const p = STACK[STACK.length - 1]; if (p) drawPage(p); };
A.pop = () => { const p = STACK.pop(); if (!p) return; p.remove(); redraw(); drawTabs(); };
function popAll() { while (STACK.length) STACK.pop().remove(); }
A.push = (v) => push(v);
const pageHead = (title, extra = '') => `<header class="sph"><button type="button" class="rb" data-a="pop" aria-label="戻る">${ic('back')}</button><h1>${title}</h1>${extra}</header>`;

/* ---------- tabs ---------- */
const TABS = [['home', '棋譜'], ['next', '次の一手'], ['stats', '戦績']];
function drawTabs() {
  for (const [k] of TABS) $('#pg-' + k).hidden = UI.tab !== k;
  $('#nav').innerHTML = `<div>${TABS.map(([k, t]) => `<button type="button" data-a="tab" data-v="${k}" ${UI.tab === k ? 'aria-current="page"' : ''}>${t}</button>`).join('')}</div><button type="button" class="add" data-a="push" data-v="import" aria-label="棋譜を取り込む">${ic('plus')}</button>`;
  ({ home: drawHome, next: drawNext, stats: drawStats })[UI.tab]();
}
A.tab = (v) => { UI.tab = v; drawTabs(); };

/* ---------- small pieces used everywhere ---------- */
const WD = '日月火水木金土';
const dObj = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const dShort = (s) => { const d = dObj(s); return `${d.getMonth() + 1}/${d.getDate()}`; };
const dLong = (s) => { const d = dObj(s); return `${d.getMonth() + 1}月${d.getDate()}日（${WD[d.getDay()]}）`; };
const seg = (act, list, cur) => `<div class="seg" role="group">${list.map(([v, t]) => `<button type="button" data-a="${act}" data-v="${v}" aria-pressed="${v === cur}">${t}</button>`).join('')}</div>`;
/* one kanji per kind of mark: no legend needed */
const MK = { '悪手': ['悪', 'bad'], '疑問手': ['疑', 'dub'], '好手': ['好', 'good'], '詰み逃し': ['詰', 'mate'] };
const stamp = (m, c = '') => (m ? `<i class="stp ${MK[m][1]} ${c}" title="${m}">${MK[m][0]}</i>` : '');

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-a]');
  if (!b || !$('#desk').contains(b)) return;
  const f = A[b.dataset.a];
  if (f) f(b.dataset.v, b, e);
});
