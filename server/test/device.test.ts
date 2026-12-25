import { env } from 'cloudflare:workers';
import { SELF, runInDurableObject } from 'cloudflare:test';
import { describe, it, expect, vi } from 'vitest';
import { parseInput, readJson, sha256, dayStart, monthStart, nextMonth, RETENTION_MS, DAY_MS } from '../src/model';
import { Device } from '../src/index';

const devices = (env as unknown as {DEVICES: DurableObjectNamespace<Device>}).DEVICES;
const base = {initial: 'startpos', moves: ['7g7f'], mode: 'std'};
const paidStubs = new Set<unknown>();
async function setup(paid = false) {
  const name = await sha256(crypto.randomUUID());
  const stub = devices.getByName(name);
  await stub.fetch('https://device/register?hash=' + name, {method: 'POST'});
  if (paid) paidStubs.add(stub);
  await runInDurableObject(stub, (instance: any) => {
    instance.env.ENVIRONMENT = 'staging';
    instance.env.PAUSE_FREE_ANALYSIS = 'false';
    const mock = {getByName: () => ({fetch: async (_url: string, init: RequestInit) => {
      const data = JSON.parse(init.body as string);
      return Response.json({ply: data.ply, score: {kind: 'cp', value: 10}, candidates: [], mate: null});
    }})};
    instance.env.STD_JOB = mock; instance.env.PRECISE_JOB = mock;
  });
  return stub;
}
async function request(stub: any, path: string, method = 'GET', data?: unknown) {
  const response = await stub.fetch('https://device' + path, {method,
    headers: {'X-Dev-Paid': paidStubs.has(stub) ? '1' : '0', 'content-type': 'application/json'},
    ...(data === undefined ? {} : {body: JSON.stringify(data)})});
  return {status: response.status, data: await response.json() as any};
}
async function tick(stub: any) { await runInDurableObject(stub, (instance: any) => instance.alarm()); }
async function cancelAtWatchdog(stub: any, id: string) {
  await runInDurableObject(stub, async (instance: any, state) => {
    const analyze = vi.spyOn(instance, 'analyze');
    const alarm = vi.spyOn(state.storage, 'setAlarm').mockImplementationOnce(async () => {
      state.storage.sql.exec("UPDATE jobs SET status='cancelled',terminal=? WHERE id=?", Date.now(), id);
    });
    try {
      await instance.alarm();
      expect(analyze).not.toHaveBeenCalled();
    } finally { alarm.mockRestore(); analyze.mockRestore(); }
  });
}
async function sql(stub: any, query: string, ...params: any[]) {
  return runInDurableObject(stub, (_instance, state) => state.storage.sql.exec(query, ...params).toArray());
}

it('全局の新bindingは端末IDでなく受理したジョブIDを選ぶ', async () => {
  const stub = await setup();
  const {data: job} = await request(stub, '/v1/jobs', 'POST', base);
  await runInDurableObject(stub, async (instance: any) => {
    const mock = vi.spyOn(instance.env.STD_JOB, 'getByName');
    try {
      await instance.alarm();
      expect(mock.mock.calls).toEqual([[job.id], [job.id]]);
    } finally { mock.mockRestore(); }
  });
});

it('停止中は無料の新規局だけを拒み、重複・有料は維持する', async () => {
  for (const paid of [false, true]) {
    const stub = await setup(paid);
    expect((await request(stub, '/v1/jobs', 'POST', base)).status).toBe(202);
    await runInDurableObject(stub, (instance: any) => { instance.env.PAUSE_FREE_ANALYSIS = 'true'; });
    expect((await request(stub, '/v1/jobs', 'POST', base)).status).toBe(200);
    expect((await request(stub, '/v1/jobs', 'POST', {...base, moves: []})).status).toBe(paid ? 202 : 503);
  }
});

it('本文が分割されても受信開始から30秒で中止し、キャンセル完了を待たず408にする', async () => {
  vi.useFakeTimers();
  const cancel = vi.fn(() => new Promise<void>(() => {}));
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  try {
    const body = new ReadableStream<Uint8Array>({start(c) { controller = c; }, cancel});
    const request = new Request('https://device/v1/jobs', {method: 'POST', body, headers: {'content-type':'application/json'}});
    const result = expect(readJson(request)).rejects.toMatchObject({status: 408, code: 'request_timeout'});
    await vi.advanceTimersByTimeAsync(29_000); controller.enqueue(new TextEncoder().encode('{}'));
    await vi.advanceTimersByTimeAsync(1000); await result; expect(cancel).toHaveBeenCalledOnce();
  } finally { vi.useRealTimers(); }
});

describe('JST と入力境界', () => {
  it('JST 0:00 と月境界を日次・チケットの区切りにする', () => {
    const midnight = Date.parse('2026-11-15T15:00:00Z'); // JST 11/16 00:00
    expect(dayStart(midnight - 1)).toBe(midnight - DAY_MS);
    expect(dayStart(midnight)).toBe(midnight);
    expect(dayStart(midnight + DAY_MS)).toBe(midnight + DAY_MS);
    const monthBoundary = Date.parse('2026-11-30T15:00:00Z'); // JST 12/1 00:00
    expect(monthStart(monthBoundary - 1)).toBe(Date.parse('2026-10-31T15:00:00Z'));
    expect(monthStart(monthBoundary)).toBe(monthBoundary);
    expect(nextMonth(monthBoundary - 1)).toBe(monthBoundary);
  });
  it('対局者名・不正形式・過長棋譜・preciseを拒否し、mode省略はstdにする', () => {
    expect(() => parseInput({...base, sente: 'name'})).toThrow();
    expect(() => parseInput({...base, moves: Array(513).fill('7g7f')})).toThrow();
    expect(() => parseInput({...base, initial: 'startpos\nquit'})).toThrow();
    expect(() => parseInput({...base, moves: ['resign']})).toThrow();
    expect(() => parseInput({...base, mode: 'precise'})).toThrow();
    expect(() => parseInput({...base, mode: 'deep'})).toThrow();
    expect(parseInput({initial: '  startpos  ', moves: ['7g7f']})).toEqual(base);
    const omitted = parseInput({initial: 'startpos', moves: ['7g7f']});
    expect(omitted).toEqual(base);
    expect(() => parseInput({...base, mode: 'precise'})).toThrow(expect.objectContaining({status: 400, code: 'invalid_mode'}));
  });
});

describe('匿名認証', () => {
  it('乱数トークンを発行しハッシュのDOだけを認証する', async () => {
    const reg = await SELF.fetch('https://api/v1/devices', {method: 'POST'});
    const {token} = await reg.json() as any;
    expect(reg.status).toBe(201); expect(token).toMatch(/^[a-f0-9]{64}$/);
    const hash = await sha256(token);
    expect(await sql(devices.getByName(hash), 'SELECT * FROM meta ORDER BY key')).toEqual([{key: 'hash', value: hash}, {key: 'registered', value: '1'}]);
    const quota = await SELF.fetch('https://api/v1/quota', {headers: {Authorization: `Bearer ${token}`, 'X-Dev-Paid': '1'}});
    expect(quota.status).toBe(200); expect((await quota.json() as any).paid).toBe(false);
    expect((await SELF.fetch('https://api/v1/quota', {headers: {Authorization: `Bearer ${'a'.repeat(64)}`}})).status).toBe(401);
    expect((await SELF.fetch('https://api/v1/quota')).status).toBe(401);
    expect((await SELF.fetch('https://api/register', {method: 'POST'})).status).toBe(404);
  });
});

it('初期化時に旧AIコーチの永続テーブルを削除する', async () => {
  const stub = await setup();
  await runInDurableObject(stub, (instance: any, state) => {
    state.storage.sql.exec(`CREATE TABLE IF NOT EXISTS coach_requests (id TEXT PRIMARY KEY, week INTEGER, status TEXT, deadline INTEGER);
      CREATE TABLE IF NOT EXISTS coach_tasks (id TEXT PRIMARY KEY, payload TEXT, started INTEGER);
      CREATE TABLE IF NOT EXISTS coach_usage (month INTEGER PRIMARY KEY, total INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS coach_weekly_usage (week INTEGER PRIMARY KEY, used_nano_usd INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS coach_proofs (job TEXT PRIMARY KEY, data TEXT NOT NULL);`);
    new Device(state, instance.env);
  });
  const names = (await sql(stub, "SELECT name FROM sqlite_master WHERE type='table'")).map((row: any) => row.name);
  for (const name of ['coach_requests', 'coach_tasks', 'coach_usage', 'coach_weekly_usage', 'coach_proofs']) expect(names).not.toContain(name);
});

describe('日次枠と月5枚チケット', () => {
  it('無料は日次を優先し、残りはチケットで、完了時だけ元の期間へ確定する', async () => {
    const now = Date.parse('2026-11-16T03:00:00Z'); // JST 11/16 12:00
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
    try {
      const stub = await setup();
      expect((await request(stub, '/v1/quota')).data).toEqual({
        paid: false, dayStart: dayStart(now), monthStart: monthStart(now),
        dailyResetsAt: dayStart(now) + DAY_MS, ticketResetsAt: nextMonth(now),
        dailyLimit: 1, dailyRemaining: 1, ticketLimit: 5, ticketRemaining: 5,
        completed: {daily: 0, ticket: 0}, reserved: {daily: 0, ticket: 0},
      });
      const a = await request(stub, '/v1/jobs', 'POST', {initial: 'startpos', moves: ['7g7f']});
      expect(a.status).toBe(202);
      expect(a.data.quota).toMatchObject({dailyRemaining: 0, ticketRemaining: 5,
        completed: {daily: 0, ticket: 0}, reserved: {daily: 1, ticket: 0}});
      const b = await request(stub, '/v1/jobs', 'POST', {...base, moves: []});
      expect(b.status).toBe(202);
      expect(b.data.quota).toMatchObject({dailyRemaining: 0, ticketRemaining: 4,
        reserved: {daily: 1, ticket: 1}});
      await tick(stub);
      expect((await request(stub, '/v1/quota')).data).toMatchObject({dailyRemaining: 0, ticketRemaining: 4,
        completed: {daily: 1, ticket: 0}, reserved: {daily: 0, ticket: 1}});
      await tick(stub);
      const done = (await request(stub, `/v1/jobs/${b.data.id}`)).data;
      expect(done).toMatchObject({status: 'completed', quota: {dailyRemaining: 0, ticketRemaining: 4,
        completed: {daily: 1, ticket: 1}, reserved: {daily: 0, ticket: 0}}});
      expect(await sql(stub, 'SELECT kind,period,used FROM quota_usage ORDER BY kind')).toEqual([
        {kind: 'daily', period: dayStart(now), used: 1},
        {kind: 'ticket', period: monthStart(now), used: 1},
      ]);
    } finally { clock.mockRestore(); }
  });

  it('無料の上限到達は429 daily_limitとquotaを返し、完了済み重複は消費しない', async () => {
    const now = Date.parse('2026-11-16T03:00:00Z');
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
    try {
      const stub = await setup();
      const first = await request(stub, '/v1/jobs', 'POST', base);
      await tick(stub);
      await sql(stub, "INSERT INTO quota_usage VALUES ('ticket',?,5) ON CONFLICT(kind,period) DO UPDATE SET used=5", monthStart(now));
      expect((await request(stub, '/v1/quota')).data).toMatchObject({dailyRemaining: 0, ticketRemaining: 0,
        completed: {daily: 1, ticket: 5}});
      const duplicate = await request(stub, '/v1/jobs', 'POST', base);
      expect(duplicate.status).toBe(200); expect(duplicate.data.id).toBe(first.data.id);
      expect(duplicate.data.duplicate).toBe(true);
      expect(duplicate.data.quota).toMatchObject({dailyRemaining: 0, ticketRemaining: 0});
      const limited = await request(stub, '/v1/jobs', 'POST', {...base, moves: []});
      expect(limited.status).toBe(429); expect(limited.data.error).toBe('daily_limit');
      expect(limited.data.quota).toMatchObject({paid: false, dailyLimit: 1, dailyRemaining: 0,
        ticketLimit: 5, ticketRemaining: 0, completed: {daily: 1, ticket: 5}, reserved: {daily: 0, ticket: 0}});
      expect(await sql(stub, 'SELECT COUNT(*) AS n FROM jobs')).toEqual([{n: 1}]);
    } finally { clock.mockRestore(); }
  });

  it('チケットで予約したジョブの失敗・中止はチケットを返す', async () => {
    const now = Date.parse('2026-11-16T03:00:00Z');
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
    try {
      const stub = await setup();
      const a = await request(stub, '/v1/jobs', 'POST', base);
      await tick(stub);
      expect(a.status).toBe(202);
      const b = await request(stub, '/v1/jobs', 'POST', {...base, moves: []});
      expect(b.data.quota).toMatchObject({ticketRemaining: 4, reserved: {daily: 0, ticket: 1}});
      await runInDurableObject(stub, (instance: any) => {
        instance.env.STD_JOB = {getByName: () => ({fetch: async () => new Response('', {status: 503})})};
      });
      for (let i = 0; i < 5; i++) await tick(stub);
      const failed = (await request(stub, `/v1/jobs/${b.data.id}`)).data;
      expect(failed).toMatchObject({status: 'failed', quota: {ticketRemaining: 5,
        completed: {daily: 1, ticket: 0}, reserved: {daily: 0, ticket: 0}}});
      const c = await request(stub, '/v1/jobs', 'POST', {...base, moves: []});
      expect(c.data.quota).toMatchObject({ticketRemaining: 4, reserved: {daily: 0, ticket: 1}});
      const cancelled = await request(stub, `/v1/jobs/${c.data.id}`, 'DELETE');
      expect(cancelled.data.quota).toMatchObject({ticketRemaining: 5, reserved: {daily: 0, ticket: 0},
        completed: {daily: 1, ticket: 0}});
    } finally { clock.mockRestore(); }
  });

  it('有料は1日10局でチケットを消費せず、未使用チケット残を返す', async () => {
    const now = Date.parse('2026-11-16T03:00:00Z');
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
    try {
      const stub = await setup(true);
      expect((await request(stub, '/v1/quota')).data).toEqual({
        paid: true, dayStart: dayStart(now), monthStart: monthStart(now),
        dailyResetsAt: dayStart(now) + DAY_MS, ticketResetsAt: nextMonth(now),
        dailyLimit: 10, dailyRemaining: 10, ticketLimit: 5, ticketRemaining: 5,
        completed: {daily: 0, ticket: 0}, reserved: {daily: 0, ticket: 0},
      });
      await sql(stub, "INSERT INTO quota_usage VALUES ('ticket',?,2)", monthStart(now));
      expect((await request(stub, '/v1/quota')).data).toMatchObject({ticketRemaining: 3, completed: {daily: 0, ticket: 2}});
      const a = await request(stub, '/v1/jobs', 'POST', base);
      expect(a.data.quota).toMatchObject({dailyRemaining: 9, ticketRemaining: 3, reserved: {daily: 1, ticket: 0}});
      await tick(stub);
      expect((await request(stub, '/v1/quota')).data).toMatchObject({dailyRemaining: 9, ticketRemaining: 3,
        completed: {daily: 1, ticket: 2}, reserved: {daily: 0, ticket: 0}});
      await sql(stub, "UPDATE quota_usage SET used=10 WHERE kind='daily' AND period=?", dayStart(now));
      const limited = await request(stub, '/v1/jobs', 'POST', {...base, moves: []});
      expect(limited.status).toBe(429); expect(limited.data.error).toBe('daily_limit');
      expect(limited.data.quota).toMatchObject({paid: true, dailyLimit: 10, dailyRemaining: 0,
        ticketLimit: 5, ticketRemaining: 3, completed: {daily: 10, ticket: 2}, reserved: {daily: 0, ticket: 0}});
    } finally { clock.mockRestore(); }
  });

  it('プラン切替時は当日の日次実績と当月チケット未使用分を引き継ぐ', async () => {
    const now = Date.parse('2026-11-16T03:00:00Z');
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
    try {
      const stub = await setup();
      const a = await request(stub, '/v1/jobs', 'POST', base);
      expect(a.status).toBe(202); await tick(stub);
      const b = await request(stub, '/v1/jobs', 'POST', {...base, moves: []});
      expect(b.status).toBe(202); await tick(stub);
      expect((await request(stub, '/v1/quota')).data).toMatchObject({paid: false, dailyRemaining: 0,
        ticketRemaining: 4, completed: {daily: 1, ticket: 1}});

      paidStubs.add(stub);
      expect((await request(stub, '/v1/quota')).data).toMatchObject({paid: true, dailyLimit: 10,
        dailyRemaining: 9, ticketRemaining: 4, completed: {daily: 1, ticket: 1}});
      const c = await request(stub, '/v1/jobs', 'POST', {...base, moves: ['7g7f', '3c3d']});
      expect(c.status).toBe(202);
      expect(c.data.quota).toMatchObject({dailyRemaining: 8, ticketRemaining: 4, reserved: {daily: 1, ticket: 0}});
      await tick(stub);
      expect((await request(stub, '/v1/quota')).data).toMatchObject({paid: true, dailyRemaining: 8,
        ticketRemaining: 4, completed: {daily: 2, ticket: 1}});

      paidStubs.delete(stub);
      expect((await request(stub, '/v1/quota')).data).toMatchObject({paid: false, dailyLimit: 1,
        dailyRemaining: 0, ticketRemaining: 4, completed: {daily: 2, ticket: 1}});
      const d = await request(stub, '/v1/jobs', 'POST', {...base, moves: ['7g7f', '3c3d', '2g2f']});
      expect(d.status).toBe(202);
      expect(d.data.quota).toMatchObject({dailyRemaining: 0, ticketRemaining: 3, reserved: {daily: 0, ticket: 1}});
      await tick(stub);
      expect((await request(stub, '/v1/quota')).data).toMatchObject({paid: false, dailyRemaining: 0,
        ticketRemaining: 3, completed: {daily: 2, ticket: 2}});
    } finally { clock.mockRestore(); }
  });

  it('日をまたいで完了しても受理日の日次枠へ確定し、翌日は新しい日次枠になる', async () => {
    let now = Date.parse('2026-11-15T14:59:00Z'); // JST 11/15 23:59
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => now);
    try {
      const stub = await setup();
      const acceptedDay = dayStart(now);
      const a = await request(stub, '/v1/jobs', 'POST', base);
      expect(a.status).toBe(202);
      expect(a.data.quota).toMatchObject({dayStart: acceptedDay, dailyResetsAt: acceptedDay + DAY_MS,
        dailyRemaining: 0, reserved: {daily: 1, ticket: 0}});
      now = Date.parse('2026-11-15T15:00:01Z'); // JST 11/16 00:00:01
      await tick(stub);
      expect((await request(stub, '/v1/quota')).data).toMatchObject({dayStart: dayStart(now),
        dailyRemaining: 1, ticketRemaining: 5, completed: {daily: 0, ticket: 0}, reserved: {daily: 0, ticket: 0}});
      expect(await sql(stub, "SELECT period,used FROM quota_usage WHERE kind='daily'")).toEqual([{period: acceptedDay, used: 1}]);
    } finally { clock.mockRestore(); }
  });

  it('月をまたいで完了しても受理月のチケットへ確定し、翌月は5枚に戻る', async () => {
    let now = Date.parse('2026-11-30T14:59:00Z'); // JST 11/30 23:59
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => now);
    try {
      const stub = await setup();
      const acceptedMonth = monthStart(now);
      const a = await request(stub, '/v1/jobs', 'POST', base);
      expect(a.status).toBe(202); await tick(stub);
      const b = await request(stub, '/v1/jobs', 'POST', {...base, moves: []});
      expect(b.status).toBe(202);
      expect(b.data.quota).toMatchObject({monthStart: acceptedMonth, ticketRemaining: 4, reserved: {ticket: 1}});
      now = Date.parse('2026-11-30T15:00:01Z'); // JST 12/1 00:00:01
      await tick(stub);
      expect((await request(stub, '/v1/quota')).data).toMatchObject({monthStart: monthStart(now),
        ticketRemaining: 5, dailyRemaining: 1, completed: {daily: 0, ticket: 0}, reserved: {daily: 0, ticket: 0}});
      expect(await sql(stub, "SELECT period,used FROM quota_usage WHERE kind='ticket'")).toEqual([{period: acceptedMonth, used: 1}]);
    } finally { clock.mockRestore(); }
  });

  it('完了7日後に結果とジョブを消しても当月チケットの使用数は残す', async () => {
    const now = Date.parse('2026-11-20T03:00:00Z'); // 月初から19日経過
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
    try {
      const stub = await setup();
      const a = await request(stub, '/v1/jobs', 'POST', base);
      await tick(stub);
      const b = await request(stub, '/v1/jobs', 'POST', {...base, moves: []});
      await tick(stub);
      expect((await request(stub, '/v1/quota')).data).toMatchObject({ticketRemaining: 4,
        completed: {daily: 1, ticket: 1}});
      await sql(stub, 'UPDATE jobs SET terminal=?', now - RETENTION_MS);
      await tick(stub);
      expect((await request(stub, `/v1/jobs/${a.data.id}`)).status).toBe(404);
      expect((await request(stub, `/v1/jobs/${b.data.id}`)).status).toBe(404);
      expect(await sql(stub, 'SELECT * FROM results')).toEqual([]);
      expect((await request(stub, '/v1/quota')).data).toMatchObject({dailyRemaining: 0, ticketRemaining: 4,
        completed: {daily: 1, ticket: 1}, reserved: {daily: 0, ticket: 0}});
    } finally { clock.mockRestore(); }
  });
});

describe('永続ジョブと移行', () => {
  it('同一棋譜は重複せず、順番待ちし、取り消すと枠を返す', async () => {
    const stub = await setup();
    const a = await request(stub, '/v1/jobs', 'POST', base);
    const dup = await request(stub, '/v1/jobs', 'POST', base);
    expect(a.status).toBe(202); expect(dup.data.id).toBe(a.data.id); expect(dup.data.duplicate).toBe(true);
    expect(dup.data.quota).toMatchObject({dailyRemaining: 0, ticketRemaining: 5, reserved: {daily: 1, ticket: 0}});
    const b = await request(stub, '/v1/jobs', 'POST', {...base, moves: []});
    expect(b.status).toBe(202);
    expect(b.data.quota).toMatchObject({dailyRemaining: 0, ticketRemaining: 4, reserved: {daily: 1, ticket: 1}});
    await tick(stub);
    expect((await request(stub, `/v1/jobs/${a.data.id}`)).data.status).toBe('completed');
    expect((await request(stub, `/v1/jobs/${b.data.id}`)).data.status).toBe('queued');
    const cancelled = await request(stub, `/v1/jobs/${b.data.id}`, 'DELETE');
    expect(cancelled.data.status).toBe('cancelled');
    expect(cancelled.data.quota).toMatchObject({dailyRemaining: 0, ticketRemaining: 5,
      completed: {daily: 1, ticket: 0}, reserved: {daily: 0, ticket: 0}});
    await tick(stub);
    const done = await request(stub, `/v1/jobs/${a.data.id}?from=1`);
    expect(done.data.status).toBe('completed'); expect(done.data.results.map((x: any) => x.ply)).toEqual([1]);
    expect(done.data.quota.completed).toEqual({daily: 1, ticket: 0}); expect(done.data.quota.reserved).toEqual({daily: 0, ticket: 0});
    expect((await request(stub, '/v1/jobs', 'POST', base)).data.id).toBe(a.data.id);
    expect((await request(stub, '/v1/jobs', 'POST', {...base, moves: []})).status).toBe(202);
  });
  it('実行中の中止後に届いた結果を捨てて、次の待ちを処理する', async () => {
    const stub = await setup();
    const a = await request(stub, '/v1/jobs', 'POST', base);
    const b = await request(stub, '/v1/jobs', 'POST', {...base, moves: []});
    await runInDurableObject(stub, async (instance: any) => {
      let started!: () => void; let release!: () => void;
      const called = new Promise<void>(resolve => {started = resolve;});
      const gate = new Promise<void>(resolve => {release = resolve;});
      instance.env.STD_JOB = {getByName: () => ({fetch: async (_url: string, init: RequestInit) => {
        started(); await gate;
        return Response.json({ply: JSON.parse(init.body as string).ply, score: {kind: 'cp', value: 0}, candidates: [], mate: null});
      }})};
      const running = instance.alarm();
      await called;
      const cancelled = await instance.fetch(new Request(`https://device/v1/jobs/${a.data.id}`, {method: 'DELETE'}));
      expect((await cancelled.json()).status).toBe('cancelled');
      release(); await running;
    });
    const cancelled = await request(stub, `/v1/jobs/${a.data.id}`);
    expect(cancelled.data.next).toBe(0); expect(cancelled.data.results).toEqual([]);
    expect(cancelled.data.quota).toMatchObject({dailyRemaining: 1, ticketRemaining: 4, reserved: {daily: 0, ticket: 1}});
    await tick(stub);
    expect((await request(stub, `/v1/jobs/${b.data.id}`)).data.status).toBe('completed');
  });
  it('1回のalarmで最大16局面進め、新しいDOも永続cursorから再開して完了時だけ集計する', async () => {
    const stub = await setup();
    const a = await request(stub, '/v1/jobs', 'POST', {...base, moves: Array(16).fill('7g7f')});
    const b = await request(stub, '/v1/jobs', 'POST', {...base, moves: []});
    await tick(stub);
    const progress = await request(stub, `/v1/jobs/${a.data.id}`);
    expect(progress.data).toMatchObject({status: 'running', next: 16,
      quota: {completed: {daily: 0, ticket: 0}, reserved: {daily: 1, ticket: 1}}});
    expect(progress.data.results.map((r: any) => r.ply)).toEqual(Array.from({length: 16}, (_, i) => i));
    await runInDurableObject(stub, (instance: any, state) => new Device(state, instance.env).alarm());
    const done = await request(stub, `/v1/jobs/${a.data.id}?from=16`);
    expect(done.data).toMatchObject({status: 'completed', next: 17, results: [{ply: 16}],
      quota: {completed: {daily: 1, ticket: 0}, reserved: {daily: 0, ticket: 1}}});
    expect((await request(stub, `/v1/jobs/${b.data.id}`)).data.status).toBe('queued');
  });
  it('約4秒を過ぎたら次の局面を始めず、開始済みの局面は保存する', async () => {
    const stub = await setup();
    const a = await request(stub, '/v1/jobs', 'POST', {...base, moves: Array(5).fill('7g7f')});
    let now = Date.now();
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => now);
    try {
      await runInDurableObject(stub, async (instance: any, state) => {
        const called: number[] = [];
        instance.env.STD_JOB = {getByName: () => ({fetch: async (_url: string, init: RequestInit) => {
          const {ply} = JSON.parse(init.body as string); called.push(ply);
          now += 1500;
          return Response.json({ply, score: {kind: 'cp', value: 0}, candidates: [], mate: null});
        }})};
        await instance.alarm();
        expect(called).toEqual([0, 1, 2]);
        expect(state.storage.sql.exec('SELECT status,cursor FROM jobs WHERE id=?', a.data.id).toArray()).toEqual([{status: 'running', cursor: 3}]);
      });
    } finally { clock.mockRestore(); }
  });
  it('途中で中止されたら保存済みまでで止め、次の局面や待ちジョブを始めない', async () => {
    const stub = await setup();
    const a = await request(stub, '/v1/jobs', 'POST', {...base, moves: Array(4).fill('7g7f')});
    const b = await request(stub, '/v1/jobs', 'POST', {...base, moves: []});
    await runInDurableObject(stub, async (instance: any, state) => {
      const called: number[] = [];
      instance.env.STD_JOB = {getByName: () => ({fetch: async (_url: string, init: RequestInit) => {
        const {ply} = JSON.parse(init.body as string); called.push(ply);
        if (ply === 2) {
          const cancelled = await instance.fetch(new Request(`https://device/v1/jobs/${a.data.id}`, {method: 'DELETE'}));
          expect((await cancelled.json()).status).toBe('cancelled');
        }
        return Response.json({ply, score: {kind: 'cp', value: 0}, candidates: [], mate: null});
      }})};
      await instance.alarm();
      expect(called).toEqual([0, 1, 2]);
      expect(state.storage.sql.exec('SELECT status,cursor FROM jobs WHERE id=?', a.data.id).toArray()).toEqual([{status: 'cancelled', cursor: 2}]);
      expect(state.storage.sql.exec('SELECT status FROM jobs WHERE id=?', b.data.id).toArray()).toEqual([{status: 'queued'}]);
    });
    const cancelled = await request(stub, `/v1/jobs/${a.data.id}`);
    expect(cancelled.data.next).toBe(2);
    expect(cancelled.data.results.map((r: any) => r.ply)).toEqual([0, 1]);
    expect(cancelled.data.quota).toMatchObject({dailyRemaining: 1, ticketRemaining: 4, reserved: {daily: 0, ticket: 1}});
  });
  it('失敗した局面だけを再試行し、成功したら次の局面の失敗回数をリセットする', async () => {
    const stub = await setup();
    const now = Date.parse('2026-11-16T03:00:00Z');
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
    try {
      const a = await request(stub, '/v1/jobs', 'POST', {...base, moves: ['7g7f', '3c3d', '2g2f']});
      const called: number[] = [];
      const failures = new Set([0, 1]);
      await runInDurableObject(stub, async (instance: any, state) => {
        instance.env.STD_JOB = {getByName: () => ({fetch: async (_url: string, init: RequestInit) => {
          const {ply} = JSON.parse(init.body as string); called.push(ply);
          if (failures.delete(ply)) throw new Error('stopped');
          return Response.json({ply, score: {kind: 'cp', value: 0}, candidates: [], mate: null});
        }})};
        await instance.alarm();
        expect(called).toEqual([0]);
        expect(state.storage.sql.exec('SELECT status,cursor,attempts FROM jobs WHERE id=?', a.data.id).toArray()).toEqual([{status: 'running', cursor: 0, attempts: 1}]);
        await instance.alarm();
        expect(called).toEqual([0, 0, 1]);
        expect(state.storage.sql.exec('SELECT status,cursor,attempts FROM jobs WHERE id=?', a.data.id).toArray()).toEqual([{status: 'running', cursor: 1, attempts: 1}]);
        await instance.alarm();
        expect(called).toEqual([0, 0, 1, 1, 2, 3]);
        expect(state.storage.sql.exec('SELECT status,cursor,attempts FROM jobs WHERE id=?', a.data.id).toArray()).toEqual([{status: 'completed', cursor: 4, attempts: 0}]);
        expect(state.storage.sql.exec("SELECT used FROM quota_usage WHERE kind='daily' AND period=?", dayStart(now)).toArray()).toEqual([{used: 1}]);
      });
      const done = await request(stub, `/v1/jobs/${a.data.id}`);
      expect(done.data.results.map((r: any) => r.ply)).toEqual([0, 1, 2, 3]);
      expect(done.data.quota.completed.daily).toBe(1);
    } finally { clock.mockRestore(); }
  });
  it('watchdog待ちの間に中止された局面はコンテナへ送らない', async () => {
    const stub = await setup();
    const a = await request(stub, '/v1/jobs', 'POST', base);
    await cancelAtWatchdog(stub, a.data.id);
    expect((await request(stub, `/v1/jobs/${a.data.id}`)).data).toMatchObject({
      status: 'cancelled', next: 0, quota: {dailyRemaining: 1, ticketRemaining: 5,
        completed: {daily: 0, ticket: 0}, reserved: {daily: 0, ticket: 0}},
    });
  });
  it('コールド起動と長いバッチでも60秒watchdogを張り直し、45秒のfetch制限を保つ', async () => {
    const stub = await setup();
    const a = await request(stub, '/v1/jobs', 'POST', base);
    let now = Date.now();
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => now);
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    try {
      await runInDurableObject(stub, async (instance: any) => {
        instance.env.INVITATIONS = {getByName: () => ({entitlement: async () => {
          now += 50_000;
          return {paid: false, source: null, expiresAt: null};
        }})};
        const remaining: number[] = [];
        instance.env.STD_JOB = {getByName: () => ({fetch: async (_url: string, init: RequestInit) => {
          remaining.push((await instance.ctx.storage.getAlarm())! - now);
          expect(init.signal).toBeInstanceOf(AbortSignal);
          now += 1000;
          const {ply} = JSON.parse(init.body as string);
          return Response.json({ply, score: {kind: 'cp', value: 0}, candidates: [], mate: null});
        }})};
        await instance.alarm();
        expect(remaining).toEqual([60_000, 60_000]);
        expect(timeout).toHaveBeenCalledWith(45_000);
      });
    } finally { timeout.mockRestore(); clock.mockRestore(); }
    expect((await request(stub, `/v1/jobs/${a.data.id}`)).data.status).toBe('completed');
  });
  it('同時重複要求を一つにし、モード省略はstdとして同じ重複判定にする', async () => {
    const stub = await setup();
    const [a, b] = await Promise.all([request(stub, '/v1/jobs', 'POST', base), request(stub, '/v1/jobs', 'POST', base)]);
    expect(a.data.id).toBe(b.data.id);
    expect(a.data.quota.reserved).toEqual({daily: 1, ticket: 0});
    expect((await request(stub, '/v1/jobs', 'POST', {initial: 'startpos', moves: ['7g7f']})).data)
      .toMatchObject({id: a.data.id, duplicate: true});
    const precise = await request(stub, '/v1/jobs', 'POST', {...base, mode: 'precise'});
    expect(precise.status).toBe(400); expect(precise.data.error).toBe('invalid_mode');
    expect(precise.data).not.toHaveProperty('quota');
  });
  it('stdの設定バージョン更新で旧250msジョブを再利用せず、preciseは受け付けない', async () => {
    const stub = await setup();
    const oldStd = crypto.randomUUID();
    const stdFingerprint = await sha256(JSON.stringify(base));
    await runInDurableObject(stub, (_instance: any, state) => {
      const now = Date.now();
      state.storage.sql.exec("INSERT INTO jobs (id,fingerprint,payload,mode,status,cursor,week,created,terminal) VALUES (?,?,?,?,'completed',2,0,?,?)",
        oldStd, stdFingerprint, JSON.stringify(base), 'std', now, now);
    });
    const fresh = await request(stub, '/v1/jobs', 'POST', base);
    expect(fresh.status).toBe(202); expect(fresh.data.id).not.toBe(oldStd); expect(fresh.data.duplicate).toBe(false);
    const duplicate = await request(stub, '/v1/jobs', 'POST', base);
    expect(duplicate.status).toBe(200); expect(duplicate.data.id).toBe(fresh.data.id); expect(duplicate.data.duplicate).toBe(true);
    const precise = await request(stub, '/v1/jobs', 'POST', {...base, mode: 'precise'});
    expect(precise.status).toBe(400); expect(precise.data.error).toBe('invalid_mode');
    expect((await request(stub, '/v1/quota')).data).toMatchObject({reserved: {daily: 1, ticket: 0}});
  });
  it('不正な合法手列の失敗で枠を返し、差分カーソルの不正値を拒否する', async () => {
    const stub = await setup();
    const a = await request(stub, '/v1/jobs', 'POST', {...base, moves: ['7g7e']});
    await runInDurableObject(stub, (instance: any) => {
      instance.env.STD_JOB = {getByName: () => ({fetch: async () => new Response('', {status: 422})})};
    });
    await tick(stub);
    const failed = await request(stub, `/v1/jobs/${a.data.id}`);
    expect(failed.data.error).toBe('invalid_position_or_move');
    expect(failed.data.quota).toMatchObject({dailyRemaining: 1, ticketRemaining: 5,
      completed: {daily: 0, ticket: 0}, reserved: {daily: 0, ticket: 0}});
    expect((await request(stub, `/v1/jobs/${a.data.id}?from=-1`)).status).toBe(400);
    expect((await request(stub, '/v1/jobs', 'POST', {...base, moves: [], sente: '名前'})).status).toBe(400);
  });
  it('本文サイズ・Content-Typeを入口で制限する', async () => {
    const stub = await setup();
    expect((await request(stub, '/v1/jobs', 'POST', {...base, extra: 'x'.repeat(17000)})).status).toBe(413);
    const response = await stub.fetch('https://device/v1/jobs', {method: 'POST', body: JSON.stringify(base)});
    expect(response.status).toBe(415);
    expect((await SELF.fetch('https://api/v1/devices', {method: 'POST', body: '名前'})).status).toBe(400);
  });
  it('旧スキーマのusage・完了preciseの深読み結果・進行中ジョブを安全に移行する', async () => {
    const stub = await setup();
    const legacyPrecise = crypto.randomUUID(), legacyStd = crypto.randomUUID(), legacyActive = crypto.randomUUID();
    const stdFingerprint = await sha256(JSON.stringify({...base, version: 2}));
    const precisePayload = {...base, moves: ['7g7f'], mode: 'precise'};
    const shallow = (ply: number) => ({ply, score: {kind: 'cp', value: 10}, candidates: [], mate: null});
    const deep = {ply: 1, score: {kind: 'cp', value: 20}, candidates: [], mate: null};
    await runInDurableObject(stub, (instance: any, state) => {
      state.storage.sql.exec('DROP TABLE quota_usage');
      for (const column of ['day', 'month', 'source']) state.storage.sql.exec(`ALTER TABLE jobs DROP COLUMN ${column}`);
      const now = Date.now(), later = now + 1000;
      state.storage.sql.exec("INSERT INTO jobs (id,fingerprint,payload,mode,status,cursor,week,created,terminal,attempts,error,deep_targets,deep_done) VALUES (?,?,?,?,'completed',2,1,?,?,0,NULL,?,1)",
        legacyPrecise, 'precision-fingerprint', JSON.stringify(precisePayload), 'precise', now, later, JSON.stringify([1]));
      state.storage.sql.exec('INSERT INTO results VALUES (?,?,?)', legacyPrecise, 0, JSON.stringify(shallow(0)));
      state.storage.sql.exec('INSERT INTO results VALUES (?,?,?)', legacyPrecise, 1, JSON.stringify({...shallow(1), deep}));
      state.storage.sql.exec("INSERT INTO jobs (id,fingerprint,payload,mode,status,cursor,week,created,terminal,attempts,error,deep_targets,deep_done) VALUES (?,?,?,?,'completed',2,1,?,?,0,NULL,NULL,0)",
        legacyStd, stdFingerprint, JSON.stringify(base), 'std', now, later);
      state.storage.sql.exec("INSERT INTO jobs (id,fingerprint,payload,mode,status,cursor,week,created,terminal,attempts,error,deep_targets,deep_done) VALUES (?,?,?,'std','running',1,1,?,NULL,0,NULL,NULL,0)",
        legacyActive, 'active-fingerprint', JSON.stringify({...base, moves: ['7g7f', '3c3d']}), now);
      state.storage.sql.exec('INSERT INTO usage VALUES (1,10,2)');
      new Device(state, instance.env);
    });
    expect((await request(stub, '/v1/quota')).data).toMatchObject({
      paid: false, dailyLimit: 1, dailyRemaining: 1, ticketLimit: 5, ticketRemaining: 5,
      completed: {daily: 0, ticket: 0}, reserved: {daily: 0, ticket: 0},
    });
    const view = await request(stub, `/v1/jobs/${legacyPrecise}?from=1`);
    expect(view.status).toBe(200);
    expect(view.data).toMatchObject({mode: 'precise', status: 'completed', deep: {total: 1, done: 1}});
    expect(view.data.results).toEqual([shallow(0), {...shallow(1), deep}]);
    const active = await request(stub, `/v1/jobs/${legacyActive}`);
    expect(active.data).toMatchObject({status: 'failed', error: 'plan_changed'});
    expect(typeof active.data.finishedAt).toBe('number');
    await tick(stub);
    expect((await request(stub, `/v1/jobs/${legacyPrecise}?from=1`)).data.results).toEqual([shallow(0), {...shallow(1), deep}]);
    expect((await request(stub, `/v1/jobs/${legacyActive}`)).data.status).toBe('failed');
    expect((await request(stub, '/v1/jobs', 'POST', {...base, mode: 'precise'})).status).toBe(400);
    const duplicate = await request(stub, '/v1/jobs', 'POST', base);
    expect(duplicate.status).toBe(200);
    expect(duplicate.data).toMatchObject({id: legacyStd, duplicate: true,
      quota: {dailyRemaining: 1, ticketRemaining: 5, reserved: {daily: 0, ticket: 0}}});
    const fresh = await request(stub, '/v1/jobs', 'POST', {...base, moves: []});
    expect(fresh.status).toBe(202);
    expect(fresh.data.quota).toMatchObject({dailyRemaining: 0, ticketRemaining: 5, reserved: {daily: 1, ticket: 0}});
    expect(await sql(stub, 'SELECT total,precise FROM usage')).toEqual([{total: 10, precise: 2}]);
  });
});

it('分岐APIでも認証を通し、所有者・権利の内部ヘッダーを必ず上書きする', async () => {
  expect((await SELF.fetch('https://api/v1/realtime')).status).toBe(401);
  const reg = await SELF.fetch('https://api/v1/devices', {method: 'POST'});
  const {token} = await reg.json() as any;
  const hash = await sha256(token), stub = devices.getByName(hash);
  const secrets = {INVITE_ADMIN_KEY: 'realtime-admin-secret', DEV_PAID_HASHES: 'realtime-development-secret', UNUSED_SECRET: 'realtime-unused-secret'};
  await runInDurableObject(stub, (instance: any) => {
    Object.assign(instance.env, secrets);
    instance.env.RT_ACCOUNTS = {getByName: (slot: string) => ({fetch: async (request: Request) => Response.json({
      slot, owner: request.headers.get('X-Realtime-Owner'), paid: request.headers.get('X-Dev-Paid'),
      auth: request.headers.get('Authorization'), path: new URL(request.url).pathname,
      hash: request.headers.get('X-Device-Hash'), devEntitlement: request.headers.get('X-Dev-Entitlement'),
      config: request.headers.get('X-Internal-Config'), headers: Object.fromEntries(request.headers), body: await request.text(),
    })})};
  });
  const body = JSON.stringify({initial: 'startpos', moves: []});
  const response = await SELF.fetch('https://api/v1/realtime', {method: 'POST', body, headers: {
    'Content-Type': 'application/json', Authorization: 'Bearer ' + token, 'X-Realtime-Owner': 'f'.repeat(64), 'X-Dev-Paid': '1',
    'X-Dev-Entitlement': '1', 'X-Device-Hash': 'forged', 'X-Internal-Config': 'forged',
  }});
  expect(response.status).toBe(200);
  const result = await response.json() as any;
  expect(result.owner).toBe(stub.id.toString()); expect(result.paid).toBe('0'); expect(result.auth).toBe(null);
  expect(result.path).toBe('/v1/realtime'); expect(result.slot).toBe(result.owner);
  expect(result.hash).toBe(hash); expect(result.devEntitlement).toBe('0'); expect(result.config).toBe(null);
  expect(result.body).toBe(body);
  for (const value of [...Object.values(secrets), token]) expect(JSON.stringify([result.headers, result.body])).not.toContain(value);
});
