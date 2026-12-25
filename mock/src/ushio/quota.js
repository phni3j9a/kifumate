/* ---------- 今日の1局 and 解析チケット: what an analysis costs, and what is left ----------
   Two things that can be told apart without reading: today's share is a shogi piece, a ticket is a ticket.
   Whatever is used up stays in its place as an empty outline, so nobody has to remember how many there were. */
const KMT = 'M20 2.500 L32.500 8 L37 41.500 L3 41.500 L7.500 8Z';
/* on: still there. busy: put aside for an analysis that is running */
const komaT = (on, cls = '') => `<svg class="kmt ${on ? 'on' : ''} ${cls}" viewBox="0 0 40 44" aria-hidden="true"><path d="${KMT}"/><text x="20" y="22.500">今</text><text x="20" y="36">日</text></svg>`;
const TKP = 'M6 1.500H28.500a3.500 3.500 0 0 0 7 0H40A4.500 4.500 0 0 1 44.500 6V22A4.500 4.500 0 0 1 40 26.500H35.500a3.500 3.500 0 0 0 -7 0H6A4.500 4.500 0 0 1 1.500 22V6A4.500 4.500 0 0 1 6 1.500Z';
const ticketT = (on, cls = '') => `<svg class="tkt ${on ? 'on' : ''} ${cls}" viewBox="0 0 46 28" aria-hidden="true"><path d="${TKP}"/>${on ? '<path class="w" d="M7.500 16.500c2.800-7.500 5.200-7.500 7.800 0s5 7 7.700-1.500"/>' : ''}<path class="c" d="M32 8.500v11"/></svg>`;
const tixRow = (cls = '') => { const l = tixLeft(); return `<span class="tix ${cls}" role="img" aria-label="解析チケット ${TIX}枚のうち、のこり${l}枚">${Array.from({ length: TIX }, (_, i) => ticketT(i < l)).join('')}</span>`; };
/* the ten games of the paid plan as ten small pieces */
const dayRow = (cls = '') => { const l = dayLeft(), m = dayMax(); return `<span class="kms ${cls}" role="img" aria-label="${m}局のうち、のこり${l}局">${Array.from({ length: m }, (_, i) => `<svg class="kmt s ${i < l ? 'on' : ''}" viewBox="0 0 40 44" aria-hidden="true"><path d="${KMT}"/></svg>`).join('')}</span>`; };

const payName = (p) => (p === 'tix' ? 'チケット1枚' : paid() ? '今日の1局分' : '今日の1局');
const paidBack = (j) => (j.pay === 'tix' ? 'チケットが1枚もどりました' : paid() ? '今日の1局分がもどりました' : '今日の1局がもどりました');
/* games whose share has just come back: the next button drawn for them shows it dropping into place */
const GAVE = new Set();
const dayWord = () => (dayLeft() ? '使えます' : booked('day') ? '解析中' : `${BACK.day}に復活`);

/* 解析する is a ticket itself: the part to the right of the perforation says what it takes, and is torn off when pressed */
function runBtn(act, g, t = '解析する', s = '最善手・読み筋・悪手の印', dis = false) {
  const p = nextPay(), back = GAVE.delete(g.id) ? ' back' : '';
  if (!p) return card('limit', '', 'q lim', 'clock', `次の解析は、${BACK.day}から`, paid() ? '今日の10局を使い切りました' : '今日の1局とチケットを使い切りました').replace('</button>', ic('next') + '</button>');
  const [a, b, c] = p === 'tix' ? [ticketT(true), 'チケット1枚', `のこり${tixLeft()}枚`] : paid() ? ['', '今日の分', `あと${dayLeft()}局`] : [komaT(true), '今日の1局', 'を使います'];
  return `<button type="button" class="tkb" data-a="${act}" data-v="${g.id}" ${dis ? 'disabled' : ''} aria-label="${t}。${b}を使います${p === 'tix' || paid() ? `。${c}` : ''}"><span class="tkf"><span class="tkm"><b>${t}</b><small>${s}</small></span><span class="tks ${p}${paid() ? ' p' : ''}${back}">${a}<span>${paid() ? `<small>${b}</small><b>${c}</b>` : `<b>${b}</b><small>${c}</small>`}</span></span></span></button>`;
}
/* the stub comes off, turns once and drops out of sight */
function tear(b) {
  const s = b && b.querySelector && b.querySelector('.tks');
  if (!s || RM.matches) return;
  const p = PH.getBoundingClientRect(), r = s.getBoundingClientRect(), c = document.createElement('span');
  c.className = 'torn ' + s.className; c.innerHTML = s.innerHTML; c.setAttribute('aria-hidden', 'true');
  c.style.cssText = `left:${r.left - p.left}px;top:${r.top - p.top}px;width:${r.width}px;height:${r.height}px`;
  PH.append(c); koma(.7); buzz([10, 40, 14]);
  c.animate([{ transform: 'none' }, { transform: 'translate(12px,-26px) rotate(9deg)', offset: .26, easing: 'cubic-bezier(.5,0,.9,.6)' }, { transform: 'translate(46px,230px) rotate(74deg)' }], { duration: 820, easing: 'cubic-bezier(.2,.8,.4,1)', fill: 'forwards' }).onfinish = () => c.remove();
}

/* on the shelf: what is left, always there on the free plan, only when it runs low on the paid one */
function quotaBar() {
  if (paid()) return dayLeft() > 2 ? '' : `<button type="button" class="qbar p" data-a="quota"><span class="qk"><span><b>今日の解析</b><small>${dayLeft() ? `あと${dayLeft()}局` : `${BACK.day}に復活`}</small></span></span>${dayRow()}${ic('next')}</button>`;
  return `<button type="button" class="qbar" data-a="quota"><span class="qk">${komaT(dayLeft(), booked('day') ? 'busy' : '')}<span><b>今日の1局</b><small>${dayWord()}</small></span></span><span class="qt">${tixRow()}<small>チケット <b>${tixLeft()}</b>枚</small></span>${ic('next')}</button>`;
}
/* the same in full: settings, the plan page and the sheet behind the bar */
function quotaCard() {
  const row = (pic1, b, s, e, cls = '') => `<li class="${cls}">${pic1}<span><b>${b}</b><small>${s}</small></span><em>${e}</em></li>`;
  if (paid()) return `<ul class="qcard p">${row('', '今日の解析', `毎日0:00に、${dayMax()}局へもどります`, `あと${dayLeft()}局`)}<li class="ks">${dayRow('l')}</li></ul>`;
  return `<ul class="qcard">${row(komaT(dayLeft(), booked('day') ? 'busy' : ''), '今日の1局', '毎日0:00にもどります', dayLeft() ? '使えます' : booked('day') ? '解析中' : '使いました')}${row('', '解析チケット', `今日の1局のあとに使います<br>${nb(BACK.month)}に${TIX}枚へもどります`, `のこり${tixLeft()}枚`, 't')}<li class="ks">${tixRow('l')}</li></ul>`;
}
A.quota = () => sheet('解析できる回数', `${quotaCard()}<ul class="dotl"><li>${paid() ? '1局の解析で、1局分を使います。' : '先に「今日の1局」を使い、2局目からチケットを1枚ずつ使います。'}</li><li>中止した解析と、終えられなかった解析は、数えません。</li>${paid() ? '' : '<li>チケットは、翌月に持ち越せません。</li>'}<li>保存・再生・分岐・次の一手は、何度でも使えます。</li></ul>${paid() ? '' : mrow('push', 'star', '有料プラン', '1日10局の解析と、リアルタイム解析', 'plan', go2)}`);
/* nothing left: first when it comes back, then what can be done now, and only then the plan */
A.limit = () => sheet(paid() ? '今日の10局を使い切りました' : '今日の1局とチケットを使い切りました', `<div class="lim-h">${pic('sys-limit', 'bp')}<p>つぎに解析できるのは<b>${BACK.day}</b><small>あと${BACK.left}</small></p></div>
  <ul class="when"><li>${paid() ? `${dayRow('l')}<span>日付が変わると、また${dayMax()}局使えます</span>` : `${komaT(true)}<span><b>${BACK.day}</b>今日の1局がもどります</span>`}</li>${paid() ? '' : `<li>${ticketT(true)}<span><b>${BACK.month}</b>解析チケットが${TIX}枚にもどります</span></li>`}</ul>
  <p class="nt">時刻は日本時間です。保存・再生・分岐・次の一手は、いまも使えます。</p>${paid() ? '' : mrow('push', 'star', '有料プランなら、1日10局', `${PRICE}（仮の価格）`, 'plan', go2)}`, '', '<button type="button" class="bt ink wide" data-a="closesheet">わかった</button>');
