import { expect, it, vi } from 'vitest';
vi.mock("cloudflare:workers", () => ({DurableObject: class { constructor(protected ctx: unknown, protected env: unknown) {} }}));
import { StandardJob, PreciseJob, RealtimeEngine } from '../src/analysis-container';

it('準備完了後だけ探索を1回転送し、次の局面では同じエンジンを使う。旧PreciseJobも1 vCPUで残す', async () => {
  const calls: string[] = [];
  const container = {
    running: false, images: {base: 'image'},
    start: vi.fn(() => { container.running = true; }),
    setInactivityTimeout: vi.fn(),
    getTcpPort: () => ({fetch: async (request: string | Request) => {
      calls.push(typeof request === 'string' ? request : request.url);
      return new Response(null, {status: calls.length === 1 ? 503 : 200});
    }}),
  };
  const worker = new StandardJob({container} as unknown as DurableObjectState, {});
  for (let i = 0; i < 2; i++) expect((await worker.fetch(new Request('http://container/analyze'))).ok).toBe(true);
  expect(calls).toEqual(['http://container/health', 'http://container/health', 'http://container/analyze', 'http://container/analyze']);
  expect(container.start).toHaveBeenCalledExactlyOnceWith({image: 'image', enableInternet: false, instance: {vcpu: 1, memoryMib: 1536, diskMb: 2000}});
  expect(container.setInactivityTimeout).toHaveBeenCalledWith(10_000);
});

it('旧PreciseJobは既存bindingのため残しつつ全局と同じ1 vCPUで起動する', async () => {
  const container = {
    running: false, images: {base: 'image'}, start: vi.fn(() => { container.running = true; }),
    setInactivityTimeout: vi.fn(), getTcpPort: () => ({fetch: async () => new Response(null, {status: 200})}),
  };
  const worker = new PreciseJob({container} as unknown as DurableObjectState, {});
  expect((await worker.fetch(new Request('http://container/analyze'))).ok).toBe(true);
  expect(container.start).toHaveBeenCalledExactlyOnceWith({image: 'image', enableInternet: false, instance: {vcpu: 1, memoryMib: 1536, diskMb: 2000}});
});

it('停止RPCが先着しても遅着した探索は再生成後も起動しない。再開世代の終了だけを台帳へ通知する', async () => {
  const data = new Map(), kv = {get: (k: string) => data.get(k), put: (k: string, v: unknown) => data.set(k, v)};
  let exit!: () => void;
  const tasks: Promise<unknown>[] = [], setAlarm = vi.fn(), engineExited = vi.fn();
  const container = {running: false, images: {base: 'image'}, monitor: () => new Promise<void>(r => { exit = r; }),
    destroy: vi.fn(), setInactivityTimeout: vi.fn(), start: vi.fn(() => {container.running = true;}),
    getTcpPort: () => ({fetch: () => Response.json({})})};
  const ctx = {storage: {kv, setAlarm}, container, waitUntil: (work: Promise<unknown>) => tasks.push(work)} as unknown as DurableObjectState;
  const env = {RT_ACCOUNTS: {idFromString: (s: string) => s, get: () => ({engineExited})}} as any;
  await new RealtimeEngine(ctx, env).stop(0);
  const engine = new RealtimeEngine(ctx, env);
  const fetch = (generation: number) => engine.fetch(new Request('http://container/realtime', {headers: {'X-Session': 'session', 'X-Account': 'account', 'X-Generation': String(generation)}}));
  expect((await fetch(0)).status).toBe(410); expect(container.start).not.toHaveBeenCalled();
  expect((await fetch(1)).ok).toBe(true);
  container.running = false; exit(); await Promise.all(tasks);
  expect(setAlarm).toHaveBeenCalledOnce(); await engine.alarm();
  expect(engineExited).toHaveBeenCalledWith('session', 1, expect.any(Number));
  expect((await fetch(1)).status).toBe(410);
  await engine.stop(1); await engine.alarm(); expect(engineExited).toHaveBeenCalledOnce();
});

it('長い探索の応答後、再生成中に終了した場合は最後の応答時刻で精算する', async () => {
  const now = vi.spyOn(Date, 'now').mockReturnValue(1000);
  const data = new Map(), engineExited = vi.fn();
  const container = {running: false, images: {base: 'image'}, start() { this.running = true; },
    setInactivityTimeout: vi.fn(), monitor: () => new Promise(() => {}),
    getTcpPort: () => ({fetch: (req: string | Request) => { if (typeof req !== 'string') now.mockReturnValue(8000); return Response.json({}); }})};
  const ctx = {storage: {kv: {get: (k: string) => data.get(k), put: (k: string,v: unknown) => data.set(k,v)}, setAlarm: vi.fn()}, container, waitUntil: vi.fn()} as unknown as DurableObjectState;
  const env = {RT_ACCOUNTS: {idFromString: (s: string) => s, get: () => ({engineExited})}} as any;
  try {
    await new RealtimeEngine(ctx, env).fetch(new Request('http://container/realtime', {headers: {'X-Session':'s', 'X-Account':'a', 'X-Generation':'1'}}));
    container.running = false; now.mockReturnValue(12000);
    await new RealtimeEngine(ctx, env).alarm();
    expect(engineExited).toHaveBeenCalledWith('s', 1, 8000);
  } finally { now.mockRestore(); }
});

it('診断は固定フィールドのみ。例外名や本文・ヘッダーを含めず、失敗した呼び出しも繰り返さない', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const request = new Request('http://container/private-path', {headers: {Authorization: 'private-token'}});
  const bad = new TypeError('private-message'); bad.name = 'private-name';
  const send = vi.fn().mockResolvedValueOnce(new Response('private-health', {status: 503})).mockResolvedValueOnce(new Response())
    .mockResolvedValueOnce(new Response('private-body', {status: 502})).mockRejectedValueOnce(bad);
  const container = {running: false, images: {base: ''}, start: vi.fn(() => {container.running = true;}), setInactivityTimeout: vi.fn(), getTcpPort: () => ({fetch: send})};
  const job = new StandardJob({container} as unknown as DurableObjectState, {});
  try {
    expect((await job.fetch(request)).status).toBe(502); await expect(job.fetch(request)).rejects.toBe(bad);
    container.running = false; container.start.mockImplementationOnce(() => { throw bad; });
    await expect(job.fetch(request)).rejects.toBe(bad);
    expect(warn.mock.calls.map(([line]) => JSON.parse(line))).toEqual([
      ['forward',502,null], ['forward',null,'TypeError'], ['start',null,'TypeError'],
    ].map(([phase,status,kind]) => ({event:'container_failure', phase,status,kind,elapsedMs:expect.any(Number)})));
    expect(send).toHaveBeenCalledTimes(4);
  } finally { warn.mockRestore(); }
});

it('準備期限切れは一度だけ記録する', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const limit = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(AbortSignal.abort(new DOMException('', 'TimeoutError')));
  try {
    const container = {running: true, getTcpPort: vi.fn(), setInactivityTimeout: vi.fn()};
    const job = new StandardJob({container, waitUntil: vi.fn()} as unknown as DurableObjectState, {});
    expect((await job.fetch(new Request('http://container/analyze'))).status).toBe(503);
    expect(warn).toHaveBeenCalledOnce();
    expect(JSON.parse(warn.mock.calls[0][0])).toMatchObject({phase:'readiness_end', status:503, kind:'TimeoutError'});
  } finally { warn.mockRestore(); limit.mockRestore(); }
});

it('realtimeの局面差し替え・明示停止による転送中断と遅着は障害にしない', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const data = new Map();
  let interrupt!: (reason: Error) => void;
  const send = vi.fn().mockResolvedValueOnce(new Response()).mockResolvedValueOnce(new Response(null, {status:409}))
    .mockImplementationOnce(() => new Promise((_resolve,reject) => { interrupt = reject; }));
  const container = {running:true, monitor: () => new Promise(() => {}), setInactivityTimeout: vi.fn(),
    destroy: () => interrupt(new Error('stopped')), getTcpPort: () => ({fetch:send})};
  const ctx = {storage:{kv:{get:(k:string) => data.get(k), put:(k:string,v:unknown) => data.set(k,v)}}, container, waitUntil:vi.fn()};
  const engine = new RealtimeEngine(ctx as unknown as DurableObjectState, {} as any);
  const request = new Request('http://container/realtime', {headers:{'X-Generation':'1','X-Session':'s','X-Account':'a'}});
  try {
    expect((await engine.fetch(request)).status).toBe(409);
    const stopped = expect(engine.fetch(request)).rejects.toThrow('stopped');
    await engine.stop(1); await stopped;
    expect((await engine.fetch(request)).status).toBe(410);
    expect(warn).not.toHaveBeenCalled();
  } finally { warn.mockRestore(); }
});
