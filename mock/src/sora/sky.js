/* ---------- 空模様: 形勢を空の色にする ----------
   勝率 w（0〜1、自分から見た値）を、空・海・山の色に変える。
   0 = 夜（相手が勝勢）、0.5 = 夜明け（互角）、1 = 日の高い金色の空（自分が勝勢）。
   間の色は OKLab で補間する。0.38 と 0.40 の間は、文字の色（白／墨）が切り替わる境目なので急に変え、
   どちら側でも文字が読める明るさにしてある。局面を止めて見せるときは restW でこの間を避ける（check-sora.js で確かめる）。 */
const RM = matchMedia('(prefers-reduced-motion:reduce)').matches;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const SKY_KEYS = [
  /*  w     空の上     中        水平線    海        山        稜線      */
  [0.00, '#0B1036', '#1C2463', '#46509F', '#141B52', '#0C1140', '#AEBBFF'],
  [0.20, '#141C52', '#343F92', '#6A64B8', '#28327F', '#171E5C', '#C6CDFF'],
  [0.38, '#333E8C', '#625FAE', '#8E68A8', '#46509F', '#2A3174', '#F2E4FA'],
  [0.40, '#98A5DE', '#C9BEE0', '#F8CDBB', '#8793D6', '#8A7DB6', '#FFFFFF'],
  [0.50, '#B4C6F0', '#DDD8EE', '#FCE2CC', '#9DB1EA', '#B49AC0', '#FFFFFF'],
  [0.60, '#E3D9DF', '#F8E2C4', '#FFF0D2', '#A4BAF0', '#DDA25E', '#FFFFFF'],
  [0.76, '#FFD25C', '#FFE08C', '#FFF2C8', '#9BB6F4', '#EDA024', '#FFFFFF'],
  [1.00, '#FFBC22', '#FFD049', '#FFEDA6', '#86A7F2', '#E2860F', '#FFFFFF'],
];
const s2l = (c) => { c /= 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; };
const l2s = (c) => { c = clamp(c, 0, 1); return Math.round(255 * (c <= .0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - .055)); };
function toLab(hex) {
  const n = parseInt(hex.slice(1), 16), r = s2l(n >> 16), g = s2l((n >> 8) & 255), b = s2l(n & 255);
  const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
  return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s];
}
function toHex([L, a, b]) {
  const l = (L + .3963377774 * a + .2158037573 * b) ** 3, m = (L - .1055613458 * a - .0638541728 * b) ** 3, s = (L - .0894841775 * a - 1.291485548 * b) ** 3;
  const v = [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s];
  return '#' + v.map((c) => l2s(c).toString(16).padStart(2, '0')).join('');
}
const SKY_LAB = SKY_KEYS.map(([w, ...c]) => [w, c.map(toLab)]);
const SKY_MEMO = new Map();
/* [空の上, 中, 水平線, 海, 山, 稜線] */
function skyAt(w) {
  const key = Math.round(clamp(w, 0, 1) * 200), hit = SKY_MEMO.get(key);
  if (hit) return hit;
  const x = key / 200;
  let i = 0;
  while (i < SKY_LAB.length - 2 && x > SKY_LAB[i + 1][0]) i++;
  const [w0, a] = SKY_LAB[i], [w1, b] = SKY_LAB[i + 1], t = clamp((x - w0) / (w1 - w0), 0, 1);
  const out = a.map((c, k) => toHex(c.map((v, j) => lerp(v, b[k][j], t))));
  SKY_MEMO.set(key, out);
  return out;
}
const isNight = (w) => w < .39;
/* 止まって見せる局面では、文字の読みにくい境目（0.38〜0.40）を避けて、近いほうへ寄せる */
const restW = (w) => (w > .38 && w < .40 ? (w < .39 ? .38 : .40) : w);

/* 評価値（自分から見た値）→ 勝率 0〜1 */
const wOf = (v) => 1 / (1 + Math.exp(-v / 600));
const CAP = 3000;

/* すやり霞: 端の丸い帯を重ねた、日本の絵の霞。空の飾りと、まだ解析していないところの覆いに使う */
function kasumi(rows, w, h, cls) {
  const bh = h / rows.length;
  return `<svg class="ks ${cls || ''}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">${rows.map(([a, b], i) => `<rect x="${a * w}" y="${(i * bh - .5).toFixed(1)}" width="${(b - a) * w}" height="${(bh + 1).toFixed(1)}" rx="${(bh / 2).toFixed(1)}"/>`).join('')}</svg>`;
}
const MIST_A = [[.16, .62], [.04, .86], [.3, 1], [.42, .78]];
const MIST_B = [[.3, .7], [.08, .94], [0, .56]];
/* 右へ行くほど濃い、解析前の覆い */
const MIST_COVER = [[.1, 1.1], [.02, 1.1], [.14, 1.1], [0, 1.1], [.09, 1.1], [.03, 1.1], [.16, 1.1], [.05, 1.1]];

/* 一局の形勢を、横に長い一枚の景色にする。vals: 自分から見た評価値の列。null は未解析 */
function panorama(vals, o) {
  o = o || {};
  const hz = o.hz || 62;
  if (!vals) {
    const s = skyAt(.5);
    return `<div class="pano fog" style="background:linear-gradient(${s[0]},${s[1]} 40%,${s[2]} ${hz}%,${s[3]} ${hz}%)">${kasumi(MIST_COVER, 400, 100, 'cover')}</div>`;
  }
  const n = vals.length - 1, K = 18, pre = o.pre || 0, amp = o.amp || .62;
  /* 空の色は隣と少しなじませる。稜線は元の値のまま */
  const raw = Array.from({ length: K + 1 }, (_, k) => wOf(vals[Math.round((k / K) * n)]));
  const at = raw.map((w, k) => (k && k < K ? w * .7 + (raw[k - 1] + raw[k + 1]) * .15 : w)), px = (k) => pre + (k / K) * (1 - pre);
  const grad = (ix) => `linear-gradient(90deg,${at.map((w, k) => `${skyAt(w)[ix]} ${(px(k) * 100).toFixed(1)}%`).join(',')})`;
  const X = (i) => (pre + (i / n) * (1 - pre)) * 1000, Y = (v) => hz - (clamp(v, -CAP, CAP) / CAP) * (v > 0 ? hz * amp : 90 - hz);
  const pts = vals.map((v, i) => `${X(i).toFixed(1)} ${Y(v).toFixed(1)}`);
  const id = 'p' + (++PANO_SEQ);
  const stops = (ix) => at.map((w, k) => `<stop offset="${px(k).toFixed(3)}" stop-color="${skyAt(w)[ix]}"/>`).join('');
  const last = vals[n], wl = wOf(last);
  return `<div class="pano">
    <i style="background:${grad(0)}"></i><i class="lo" style="background:${grad(2)};--hz:${hz}%"></i><i class="se" style="background:${grad(3)};top:${hz}%"></i>
    <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
      <defs><linearGradient id="${id}">${stops(4)}</linearGradient><linearGradient id="${id}e">${stops(5)}</linearGradient>
      <clipPath id="${id}u"><rect width="1000" height="${hz}"/></clipPath><clipPath id="${id}d"><rect y="${hz}" width="1000" height="${100 - hz}"/></clipPath></defs>
      <path d="M0 ${hz}L${pts.join('L')}L1000 ${hz}Z" fill="url(#${id})" clip-path="url(#${id}u)"/>
      <path d="M0 ${hz}L${pts.join('L')}L1000 ${hz}Z" fill="#0B1036" opacity=".34" clip-path="url(#${id}d)"/>
      <path d="M0 ${hz}L${pts.join('L')}" fill="none" stroke="url(#${id}e)" stroke-width="${o.sw || 2}" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
    </svg>
    ${o.orb === false ? '' : `<b class="orb ${wl >= .5 ? 'sun' : 'moon'}" style="top:${Y(last).toFixed(1)}%"></b>`}</div>`;
}
let PANO_SEQ = 0;

/* 中身のない見本の対局に、結果と矛盾しない形勢の流れを作る（架空） */
function fakeVals(gm) {
  let s = 7;
  for (const ch of gm.date + gm.sente + gm.gote) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const n = gm.plies, win = gm.self ? gm.win === gm.self : gm.win === 's', e = win ? 1 : -1;
  const open = Math.round(26 + rnd() * 12), mid = Math.round(lerp(open, n, .45 + rnd() * .2)), late = Math.round(n - 5 - rnd() * 9);
  const swing = (rnd() < .5 ? -1 : 1) * (250 + rnd() * 1100), out = [];
  let cur = 40, goal = 40;
  for (let i = 0; i <= n; i++) {
    if (i === open) goal = swing * .55;
    if (i === Math.round((open + mid) / 2)) goal = swing;
    if (i === mid) goal = e * (200 + rnd() * 900);
    if (i === Math.round((mid + late) / 2)) goal = e * (900 + rnd() * 900);
    if (i >= late) goal = e * 3000;
    const step = rnd() < .16 ? .72 : .1;
    cur += (goal - cur) * (i < open ? 1 : i >= late ? .7 : step) + (i < open ? (rnd() - .5) * 26 : (rnd() - .5) * 70);
    out.push(clamp(cur, -3000, 3000));
  }
  return out;
}
const cpVal = (o) => (o.mate != null ? (o.mate > 0 ? 3000 : -3000) : o.cp);
function valsOf(gm) {
  if (gm.an === 'none') return null;
  if (gm._vals) return gm._vals;
  const sg = gm.self === 'g' ? -1 : 1;
  return (gm._vals = gm.data ? gm.data.positions.map((p) => sg * cpVal(p)) : fakeVals(gm));
}

/* ---------- いまの空。目標の勝率へ、途中の色を通って移る ---------- */
const HOST = document.documentElement;
const AIR = { w: .5, to: .5, raf: 0, night: null };
function paintAir() {
  /* 変数を :root に置くと、毎コマ全要素（駒だけで数百）のスタイルを計算し直すことになる。
     使う要素（空・山と海・紹介の景色）だけに置き、枠の外の背景は直接塗る */
  const c = skyAt(AIR.w), star = clamp((.38 - AIR.w) / .26, 0, 1).toFixed(2);
  for (const el of AIR.els || (AIR.els = [...document.querySelectorAll('[data-air-vars]')])) {
    if (el.offsetParent === null) continue;
    ['--s0', '--s1', '--s2', '--sea', '--land', '--edge'].forEach((k, i) => el.style.setProperty(k, c[i]));
    el.style.setProperty('--w', AIR.w.toFixed(3)); el.style.setProperty('--star', star);
  }
  if (innerWidth > 520) document.body.style.background = `linear-gradient(${c[0]},${c[1]} 55%,${c[2]} 94%,${c[3]} 94%) fixed`;
  const nt = isNight(AIR.w);
  if (nt !== AIR.night) { AIR.night = nt; HOST.dataset.air = nt ? 'night' : 'day'; }
}
const repaintAir = () => { if (!AIR.raf) paintAir(); };
let AIR_T = 0;
function airTick(t) {
  const dt = Math.min(48, t - AIR_T || 16), d = AIR.to - AIR.w;
  AIR_T = t;
  if (Math.abs(d) < .003) { AIR.w = AIR.to; AIR.raf = 0; paintAir(); return; }
  AIR.w += d * (1 - Math.exp(-dt / AIR.tau));
  paintAir();
  AIR.raf = requestAnimationFrame(airTick);
}
/* tau: 追いつく速さ（ミリ秒）。悪手で日が沈むところは、少しゆっくり見せる */
function setAir(w, tau) {
  AIR.to = clamp(w, 0, 1); AIR.tau = tau || 170;
  if (RM) { AIR.w = AIR.to; paintAir(); return; }
  if (!AIR.raf) { paintAir(); AIR_T = performance.now(); AIR.raf = requestAnimationFrame(airTick); }
}
paintAir();
