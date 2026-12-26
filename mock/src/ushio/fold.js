/* ---------- where Japanese text may break ----------
   Chrome breaks lines between phrases by itself (word-break: auto-phrase). Safari and Firefox do not, and leave lines with a
   single last letter. There the same model is run here: a zero-width space marks each place where a phrase begins, and the
   style sheet forbids every other break. */
const FOLD = ':is(h1,h2,p,dd,.im-n,.opt,.nt,.dotl li,.hp-m li,.cmp th,.dk li,#toast span)';
if (!CSS.supports('word-break', 'auto-phrase')) {
  document.documentElement.classList.add('fold');
  const M = BUDOUX_JA, Z = '\u200b', half = Object.values(M).reduce((s, g) => s + Object.values(g).reduce((a, b) => a + b, 0), 0) / 2, memo = new Map();
  const starts = (s) => {
    if (memo.has(s)) return memo.get(s);
    const out = new Set(), v = (g, k) => M[g][k] || 0;
    for (let i = 1; i < s.length; i++) {
      const [a, b, c, d, e, f] = [s[i - 3], s[i - 2], s[i - 1], s[i], s[i + 1], s[i + 2]];
      if (v('UW1', a) + v('UW2', b) + v('UW3', c) + v('UW4', d) + v('UW5', e) + v('UW6', f) + v('BW1', b + c) + v('BW2', c + d) + v('BW3', d + e) + v('TW1', a + b + c) + v('TW2', b + c + d) + v('TW3', c + d + e) + v('TW4', d + e + f) > half) out.add(i);
    }
    memo.set(s, out);
    return out;
  };
  /* a block is read as a whole, so that a phrase may run on into bold text or a link */
  const fold = (el) => {
    const l = [], w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n; (n = w.nextNode());) if (n.parentElement.closest(FOLD) === el) l.push(n);
    const plain = l.map((n) => n.data.replaceAll(Z, '')), all = plain.join(''); if (!/[ぁ-ん]/.test(all)) return;
    const at = starts(all); let k = 0;
    l.forEach((n, i) => { let t = ''; for (const c of plain[i]) { if (at.has(k)) t += Z; t += c; k += c.length; } if (t !== n.data) n.data = t; });
  };
  const watch = new MutationObserver((rec) => {
    const todo = new Set(), near = (n) => { const e = (n.nodeType === 1 ? n : n.parentElement); const b = e && e.closest(FOLD); if (b) todo.add(b); };
    for (const r of rec) { near(r.target); for (const n of r.addedNodes) { near(n); if (n.nodeType === 1) for (const b of n.querySelectorAll(FOLD)) todo.add(b); } }
    for (const b of todo) if (b.isConnected) fold(b);
    watch.takeRecords();
  });
  document.querySelectorAll('#desk ' + FOLD).forEach(fold);
  watch.observe($('#desk'), { childList: true, subtree: true, characterData: true });
}
