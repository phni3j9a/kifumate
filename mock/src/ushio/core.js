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
/* put new HTML into an element by changing only what differs: a button that is just being pressed stays the same
   button while a running analysis redraws the words around it, and focus and scrolling stay where they are */
function patch(el, html) {
  const t = document.createElement('template'); t.innerHTML = html;
  (function walk(a, b) {
    const x = [...a.childNodes], y = [...b.childNodes];
    y.forEach((q, i) => {
      const p = x[i];
      if (!p) a.append(q);
      else if (p.nodeName !== q.nodeName) p.replaceWith(q);
      else if (p.nodeType === 3) { if (p.data !== q.data) p.data = q.data; }
      else if (p.nodeType === 1) {
        for (const k of [...p.attributes]) if (!q.hasAttribute(k.name)) p.removeAttribute(k.name);
        for (const k of q.attributes) if (p.getAttribute(k.name) !== k.value) p.setAttribute(k.name, k.value);
        walk(p, q);
      }
    });
    x.slice(y.length).forEach((p) => p.remove());
  })(el, t.content);
}
/* rings around the focused control are for the keyboard only */
let kbd = false;
const keyed = (on) => { kbd = on; document.documentElement.classList.toggle('byk', on); };
addEventListener('keydown', () => keyed(true), true);
addEventListener('pointerdown', () => keyed(false), true);
/* what lies under another screen is out of reach for the keyboard and for screen readers */
function layers() {
  const g = !$('#game').hidden, s = STACK.length;
  $('#tabs').inert = $('#nav').inert = g || s > 0; $('#game').inert = s > 0;
  STACK.forEach((p, i) => { p.inert = i < s - 1; });
}
const UI = { sound: true, tab: 'home', shelf: 'art', crew: true, store: 'found' };   // store: what 購入を復元 comes back with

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
/* two or three soft notes: a right answer, a finished analysis */
function chime(notes = [784, 1047, 1319]) {
  if (!UI.sound || !AC || AC.state !== 'running') return;
  notes.forEach((f, i) => { const t = AC.currentTime + i * .09, o = AC.createOscillator(), g = AC.createGain(); o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.16, t + .012); g.gain.exponentialRampToValueAtTime(.001, t + .42); o.connect(g).connect(AC.destination); o.start(t); o.stop(t + .45); });
}
const buzz = (p) => { if (navigator.vibrate) navigator.vibrate(p); };
/* a light tick while the wave is being dragged; at most one every 45 ms */
function tick() {
  const n = performance.now();
  if (n - tickAt < 45) return;
  tickAt = n; koma(.16); buzz(4);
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
const untoast = () => $('#toast').classList.remove('on');

/* ---------- bottom sheet, dialog ---------- */
let lastFocus = null, shOut = 0;
function sheet(title, html, cls = '', foot = '') {
  const w = $('#shw'), same = !w.hidden && !w.classList.contains('bye'), again = same && w._t === title;
  clearTimeout(shOut); w.classList.remove('bye');
  if (!same) lastFocus = document.activeElement;
  const h = `<div class="shb" data-a="closesheet"></div><div class="sh ${cls}${same ? ' same' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><header><h2>${title}</h2><button type="button" class="rb" data-a="closesheet" aria-label="閉じる">${ic('close')}</button></header><div class="shc">${html}</div>${foot ? `<footer>${foot}</footer>` : ''}</div>`;
  if (again) { patch(w, h); return; }
  w._t = title; w.innerHTML = h;
  w.hidden = false;
  w.querySelector('.rb').focus({ preventScroll: true });
  /* pull the sheet down by its heading to put it away */
  const sh = $('.sh', w), hd = $('header', sh); let y0 = 0, on = false, dy = 0;
  hd.onpointerdown = (e) => { if (e.target.closest('button')) return; on = true; y0 = e.clientY; dy = 0; try { hd.setPointerCapture(e.pointerId); } catch (x) { /* synthetic pointer */ } };
  hd.onpointermove = (e) => { if (!on) return; dy = Math.max(0, e.clientY - y0); sh.style.animation = 'none'; sh.style.transform = `translateY(${dy}px)`; };
  hd.onpointerup = hd.onpointercancel = () => { if (!on) return; on = false; if (dy > 90) A.closesheet(); else { sh.style.transition = 'transform .2s'; sh.style.transform = ''; setTimeout(() => { sh.style.transition = ''; }, 220); } };
}
A.closesheet = () => {
  const w = $('#shw');
  if (w.hidden || w.classList.contains('bye')) return;
  const end = () => { w.classList.remove('bye'); w.hidden = true; w.innerHTML = ''; };
  if (RM.matches) end(); else { w.classList.add('bye'); shOut = setTimeout(end, 200); }
  if (lastFocus && lastFocus.isConnected) lastFocus.focus({ preventScroll: true });
};
const sheetOn = () => !$('#shw').hidden && !$('#shw').classList.contains('bye');
let dlgOk = null, dlgNo = null, dlgFocus = null;
/* o: pic, no (text of the other button; '' leaves it out), bad (a deletion), cls, onNo */
function ask(title, text, ok, fn, o = {}) {
  if (sheetOn()) A.closesheet();
  dlgOk = fn; dlgNo = o.onNo || null; dlgFocus = document.activeElement;
  const w = $('#dlg');
  w.innerHTML = `<div class="dg ${o.cls || ''}" role="alertdialog" aria-modal="true" aria-label="${esc(title)}">${o.pic ? pic(o.pic, 'dgp') : ''}<h2>${title}</h2><p>${text}</p><div>${o.no === '' ? '' : `<button type="button" class="bt" data-a="dlgno">${o.no || 'やめる'}</button>`}<button type="button" class="bt ink${o.bad ? ' bad' : ''}" data-a="dlgok">${ok}</button></div></div>`;
  w.hidden = false;
  w.querySelector('.ink').focus({ preventScroll: true });
}
const dlgEnd = () => { $('#dlg').hidden = true; dlgOk = dlgNo = null; if (dlgFocus && dlgFocus.isConnected) dlgFocus.focus({ preventScroll: true }); };
A.dlgno = () => { const f = dlgNo; dlgEnd(); if (f) f(); };
A.dlgok = () => { const f = dlgOk; dlgEnd(); if (f) f(); };
/* the keyboard stays inside whatever is open on top */
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Tab') return;
  const box = !$('#dlg').hidden ? $('#dlg .dg') : sheetOn() ? $('#shw .sh') : null;
  if (!box) return;
  const l = $$('button:not(:disabled),input,textarea,[tabindex="0"]', box).filter((x) => x.offsetParent), i = l.indexOf(document.activeElement);
  if (!l.length) return;
  if (i < 0 || (e.shiftKey ? i === 0 : i === l.length - 1)) { e.preventDefault(); l[e.shiftKey ? l.length - 1 : 0].focus(); }
});

/* ---------- page stack (settings, plan, import …) ---------- */
const PAGES = {}, STACK = [];
function push(name, arg, y) {
  if (sheetOn()) A.closesheet();
  const p = document.createElement('section');
  p.className = 'sp sp-' + name; p.dataset.pg = name; p.arg = arg;
  $('#stack').append(p);
  p.from = document.activeElement;
  STACK.push(p); layers();
  drawPage(p);
  const bk = $('.rb', p); if (kbd && bk) bk.focus({ preventScroll: true });
  if (y == null) p.classList.add('slide'); else if ($('.spc', p)) $('.spc', p).scrollTop = y;   // y: coming back to a page that was left
}
function drawPage(p) {
  const y = $('.spc', p) ? $('.spc', p).scrollTop : 0;
  p.innerHTML = PAGES[p.dataset.pg](p.arg, p);
  if ($('.spc', p)) $('.spc', p).scrollTop = y;
  if (PAGES[p.dataset.pg].after) PAGES[p.dataset.pg].after(p);
}
const pageTop = () => STACK[STACK.length - 1] || null;
const redraw = () => { const p = pageTop(); if (p) drawPage(p); };
const onPage = (n) => !!pageTop() && pageTop().dataset.pg === n;
/* a page leaves the way it came in */
function leavePage(p) { if (RM.matches) { p.remove(); return; } p.classList.remove('slide'); p.classList.add('gone'); p.inert = true; setTimeout(() => p.remove(), 240); }
A.pop = () => { const p = STACK.pop(); if (!p) return; const f = PAGES[p.dataset.pg].leave; if (f) f(p); leavePage(p); layers(); redraw(); if (!STACK.length && $('#game').hidden) drawTabs(); refocus(p.from); };
function popAll() { while (STACK.length) { const p = STACK.pop(), f = PAGES[p.dataset.pg].leave; if (f) f(p); p.remove(); } layers(); }
A.push = (v) => push(v);
const pageHead = (title, extra = '') => `<header class="sph"><button type="button" class="rb" data-a="pop" aria-label="戻る">${ic('back')}</button><h1>${title}</h1>${extra}</header>`;

/* ---------- tabs ---------- */
const TABS = [['home', '棋譜', 'list'], ['next', '次の一手', 'bulb'], ['stats', '戦績', 'bars']];
function drawTabs(anim) {
  for (const [k] of TABS) { const p = $('#pg-' + k), was = p.hidden; p.hidden = UI.tab !== k; p.classList.toggle('in', !!anim && was && !p.hidden); }
  $('#nav').innerHTML = `<div>${TABS.map(([k, t, i]) => `<button type="button" data-a="tab" data-v="${k}" ${UI.tab === k ? 'aria-current="page"' : ''}>${ic(i)}<span>${t}</span></button>`).join('')}</div><button type="button" class="add" data-a="push" data-v="import" aria-label="棋譜を取り込む">${ic('plus')}</button>`;
  ({ home: drawHome, next: drawNext, stats: drawStats })[UI.tab]();
}
A.tab = (v) => { if (UI.tab === v) { $('#pg-' + v).scrollTo({ top: 0, behavior: RM.matches ? 'auto' : 'smooth' }); return; } UI.tab = v; koma(.12); drawTabs(true); };

/* ---------- small pieces used everywhere ---------- */
const WD = '日月火水木金土';
const dObj = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const dShort = (s) => { const d = dObj(s); return `${d.getMonth() + 1}/${d.getDate()}`; };
const dLong = (s) => { const d = dObj(s); return `${d.getMonth() + 1}月${d.getDate()}日（${WD[d.getDay()]}）`; };
const seg = (act, list, cur, label = '') => `<div class="seg" role="group"${label ? ` aria-label="${label}"` : ''}>${list.map(([v, t]) => `<button type="button" data-a="${act}" data-v="${v}" aria-pressed="${v === cur}">${t}</button>`).join('')}</div>`;
const chipset = (act, list, on, cls = '') => `<div class="chips ${cls}">${list.map((x) => { const [v, t, n] = Array.isArray(x) ? x : [x, x]; return `<button type="button" data-a="${act}" data-v="${esc(v)}" aria-pressed="${on(v)}">${t}${n != null ? `<small>${n}</small>` : ''}</button>`; }).join('')}</div>`;
const swit = (on) => `<i class="sw${on ? ' on' : ''}" aria-hidden="true"></i>`;
/* × bad, △ dubious, ◎ good, ! a missed mate: told apart by shape as well as by colour */
const MK = { '悪手': ['bad', '<path d="M8 8l8 8M16 8l-8 8"/>'], '疑問手': ['dub', '<path d="M12 7.500l5 8.800H7z"/>'], '好手': ['good', '<circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.100"/>'], '詰み逃し': ['mate', '<path d="M12 6.500v6.800M12 17.200v.1"/>'] };
const stamp = (m, c = '') => (m ? `<i class="stp ${MK[m][0]} ${c}" role="img" aria-label="${m}"><svg viewBox="0 0 24 24">${MK[m][1]}</svg></i>` : '');
const tag = (m) => (m ? `<em class="tg ${MK[m][0]}">${stamp(m)}${m}</em>` : '');
/* paper bits for a right answer */
function confetti(el, n = 26) {
  if (RM.matches || !el) return;
  const s = document.createElement('div'), r = (k) => (Math.random() - .5) * k;
  s.className = 'cft';
  s.innerHTML = Array.from({ length: n }, () => `<i style="left:${(50 + r(30)).toFixed(0)}%;--x:${r(420).toFixed(0)}px;--y:${(-225 + r(210)).toFixed(0)}px;--r:${r(900).toFixed(0)}deg;--w8:${(Math.random() * .12).toFixed(2)}s"></i>`).join('');
  el.append(s); setTimeout(() => s.remove(), 1700);
}
/* one line of a menu or a settings page */
const mrow = (act, icon, t, sub = '', v = '', end = '') => `<button type="button" class="mr" data-a="${act}" data-v="${v}">${ic(icon)}<span><b>${t}</b>${sub ? `<small>${sub}</small>` : ''}</span>${end}</button>`;
const go2 = ic('next', 'mre');
const blank = (t, extra = '', p = '') => `<div class="blank">${p ? pic(p, 'bp') : ''}<p>${t}</p>${extra}</div>`;
const dots3 = '<span class="dotsw" aria-hidden="true"><i></i><i></i><i></i></span>';

/* a control that was drawn anew keeps the keyboard's focus */
function refocus(b) {
  if (!kbd || !b || !b.dataset || !b.dataset.a || (document.activeElement && document.activeElement !== document.body)) return;
  const n = b.isConnected ? b : $$(`#ph [data-a="${b.dataset.a}"]`).find((x) => x.dataset.v === b.dataset.v && x.offsetParent && !x.closest('[inert]'));
  if (n) n.focus({ preventScroll: true });
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-a]');
  if (!b || !$('#desk').contains(b)) return;
  const f = A[b.dataset.a];
  if (f) { f(b.dataset.v, b, e); if (!b.isConnected) refocus(b); }
});
