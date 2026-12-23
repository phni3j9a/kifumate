/* The engine as a small async wrapper: engine(options) → { set(name, value), go(position, limit) → the lines it printed, quit() } */
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const Y = require('@mizarjp/yaneuraou.k-p');
export async function engine(opt = {}) {
  const e = await Y(); let on = null;
  e.addMessageListener((l) => on && on(l));
  const send = (c, end) => new Promise((r) => { const out = []; on = (l) => { out.push(l); if (end(l)) { on = null; r(out); } }; e.postMessage(c); });
  await send('usi', (l) => l === 'usiok');
  for (const [k, v] of Object.entries({ Threads: 1, USI_Hash: 64, MultiPV: 1, NetworkDelay: 0, NetworkDelay2: 0, ...opt })) e.postMessage(`setoption name ${k} value ${v}`);
  await send('isready', (l) => l === 'readyok');
  return { set: (k, v) => e.postMessage(`setoption name ${k} value ${v}`),
    async go(pos, lim) { e.postMessage(`position ${pos}`); const o = await send(`go ${lim}`, (l) => l.startsWith('bestmove')); return o; }, quit: () => { try { e.terminate(); } catch {} } };
}
