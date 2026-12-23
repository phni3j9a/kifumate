/* ---------- narrowing the records down: the same conditions for the list and for 戦績 ---------- */
const PERS = [['all', 'すべて'], ['30', '30日'], ['90', '90日'], ['year', '今年']];
const PNAME = { 30: 'この30日', 90: 'この90日', year: '今年' };
const newF = () => ({ who: 'all', side: 'b', per: 'all', my: [], cs: [], op: [] });
const inPer = (g, per) => per === 'all' || (per === 'year' ? g.date.slice(0, 4) === TODAY.slice(0, 4) : dObj(g.date) >= new Date(dObj(TODAY).getTime() - per * 864e5));
const hasTag = (t, l, k) => (t ? t[k] : []).some((x) => l.includes(x));
/* one of the choices inside a group is enough; every group that is used has to fit */
const hitF = (g, f) => (f.who === 'all' || (f.who === 'me') === !!g.self) && (f.side === 'b' || g.self === f.side) && inPer(g, f.per)
  && (!f.my.length || hasTag(myTags(g), f.my, 'st')) && (!f.cs.length || hasTag(myTags(g), f.cs, 'cs')) && (!f.op.length || hasTag(opTags(g), f.op, 'st'));
const fList = (f) => [f.who !== 'all' && ['who', '', f.who === 'me' ? '自分の対局' : '自分以外'], f.side !== 'b' && ['side', '', f.side === 's' ? '☗先手' : '☖後手'], f.per !== 'all' && ['per', '', PNAME[f.per]], ...f.my.map((x) => ['my', x, x]), ...f.cs.map((x) => ['cs', x, x]), ...f.op.map((x) => ['op', x, `相手：${x}`])].filter(Boolean);
/* the conditions in use, each with its own way out */
const fChips = (f, ctx) => { const l = fList(f); return l.length ? `<div class="fchips">${l.map(([k, v, t]) => `<button type="button" data-a="fdrop" data-v="${ctx}:${k}:${v}" aria-label="${t}をはずす">${t}${ic('close')}</button>`).join('')}</div>` : ''; };
const FCTX = {};   // ctx → { f: () => conditions, set: (f) => …, base: () => games before the conditions, own }
A.fdrop = (v) => {
  const [ctx, k, x] = v.split(':'), c = FCTX[ctx], f = { ...c.f() };
  if (k === 'who' || k === 'per') f[k] = 'all'; else if (k === 'side') f.side = 'b'; else f[k] = f[k].filter((y) => y !== x);
  koma(.12); c.set(f);
};
A.fclear = (ctx) => { FCTX[ctx].set(newF()); if (sheetOn()) drawFilter(ctx); };
A.filter = (ctx) => drawFilter(ctx);
function drawFilter(ctx) {
  const c = FCTX[ctx], f = c.f(), base = c.base(), n = base.filter((g) => hitF(g, f)).length, y = sheetOn() && $('.shc') ? $('.shc').scrollTop : 0;
  const count = (get, k) => { const m = {}; base.forEach((g) => new Set((get(g) || { st: [], cs: [] })[k]).forEach((x) => { m[x] = (m[x] || 0) + 1; })); return m; };
  const st = (key, get) => { const m = count(get, 'st'); return [I, F].filter((x) => m[x]).map((fam) => `<div class="fg"><button type="button" class="fam" data-a="ftag" data-v="${ctx}:${key}:${fam}" aria-pressed="${f[key].includes(fam)}">${fam}<small>${m[fam]}</small></button>${chipset('ftag', ST_MASTER[fam].filter((x) => m[x]).map((x) => [`${ctx}:${key}:${x}`, x, m[x]]), (v) => f[key].includes(v.split(':')[2]))}</div>`).join(''); };
  const cm = count(myTags, 'cs'), cs = CS_MASTER.filter((x) => cm[x]), other = f.who === 'other';
  sheet('絞り込み', `${c.own ? '' : `<h3>対象</h3>${seg('fwho', [[`${ctx}:all`, 'すべて'], [`${ctx}:me`, '自分の対局'], [`${ctx}:other`, '自分以外']], `${ctx}:${f.who}`, '対象')}`}
    <h3>期間</h3>${seg('fper', PERS.map(([k, t]) => [`${ctx}:${k}`, t]), `${ctx}:${f.per}`, '期間')}
    ${other ? '' : `<h3>自分の先後</h3>${seg('fside', [[`${ctx}:b`, '両方'], [`${ctx}:s`, '☗先手'], [`${ctx}:g`, '☖後手']], `${ctx}:${f.side}`, '先後')}<h3>自分の戦法</h3>${st('my', myTags)}<h3>自分の囲い</h3>${chipset('ftag', cs.map((x) => [`${ctx}:cs:${x}`, x, cm[x]]), (v) => f.cs.includes(v.split(':')[2]))}<h3>相手の戦法</h3>${st('op', opTags)}`}`,
  'fl', `<div class="two"><button type="button" class="bt" data-a="fclear" data-v="${ctx}" ${fList(f).length ? '' : 'disabled'}>すべてはずす</button><button type="button" class="bt ink" data-a="closesheet">${n}局を表示</button></div>`);
  $('.shc').scrollTop = y;
}
const fset = (ctx, o) => { koma(.12); FCTX[ctx].set({ ...FCTX[ctx].f(), ...o }); drawFilter(ctx); };
A.fwho = (v) => { const [ctx, x] = v.split(':'); fset(ctx, x === 'other' ? { ...newF(), per: FCTX[ctx].f().per, who: x } : { who: x }); };
A.fper = (v) => { const [ctx, x] = v.split(':'); fset(ctx, { per: x }); };
A.fside = (v) => { const [ctx, x] = v.split(':'); fset(ctx, { side: x }); };
A.ftag = (v) => { const [ctx, k, x] = v.split(':'), l = FCTX[ctx].f()[k]; fset(ctx, { [k]: l.includes(x) ? l.filter((y) => y !== x) : [...l, x] }); };
