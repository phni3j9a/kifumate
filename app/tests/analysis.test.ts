import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { AnalysisClient, ApiError } from "../src/analysis/client";
import { AnalysisController } from "../src/analysis/controller";
import { pollDelay } from "../src/analysis/polling";
import { analysisStorage } from "../src/analysis/storage";
import { database } from "./helpers/database";
import { migrate, migrations } from "../src/storage/schema";
import {
  deepProgress,
  type Input,
  type Mode,
  type Reply,
  type Quota,
} from "../src/analysis/types";
const quota: Quota = {
  paid: true,
  dayStart: 1794754800000,
  monthStart: 1793458800000,
  dailyResetsAt: 1794841200000,
  ticketResetsAt: 1796050800000,
  dailyLimit: 10,
  dailyRemaining: 9,
  ticketLimit: 5,
  ticketRemaining: 5,
  completed: { daily: 1, ticket: 0 },
  reserved: { daily: 0, ticket: 0 },
};
const input: Input = { initial: "startpos", moves: ["7g7f"], mode: "std" };
const result = (ply: number) => ({
  ply,
  score: { kind: "cp" as const, value: 20 },
  candidates: [],
  mate: null,
});
const reply = (
  status: Reply["status"] = "running",
  next = 1,
  mode: Mode = "std",
): Reply => ({
  id: "job-1",
  mode,
  status,
  next,
  total: 2,
  createdAt: 0,
  finishedAt: null,
  expiresAt: null,
  error: null,
  results: [result(0)],
  quota,
});
const mockClient = (api: Partial<AnalysisClient>) =>
  ({
    quota: async () => quota,
    checkQuotaPlan: async () => {},
    ...api,
  }) as AnalysisClient;
async function setup(api: Partial<AnalysisClient>) {
  const { db, sql } = await database();
  sql
    .prepare(
      "INSERT INTO games(id,identity,kif,black,white,played_at,plies,result,created_at,updated_at) VALUES ('a','a','','','','',1,'unknown','','')",
    )
    .run();
  const notifications: [string, boolean][] = [];
  const storage = analysisStorage(db);
  const controller = new AnalysisController(mockClient(api), storage, (id, f) =>
    notifications.push([id, f]),
  );
  await controller.init();
  return { controller, storage, sql, notifications };
}
test("偽HTTPサーバー: 登録一度・安全な保存後に認証・本文は局面と指し手だけ・429/401を維持", async () => {
  let saved: string | null = null,
    registrations = 0;
  const token = "a".repeat(64),
    requests: { url: string; body: string }[] = [];
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    requests.push({ url: req.url!, body });
    res.setHeader("Content-Type", "application/json");
    if (req.url === "/v1/devices") {
      registrations++;
      assert.equal(body, "");
      res.statusCode = 201;
      res.end(JSON.stringify({ token }));
      return;
    }
    assert.equal(saved, token);
    assert.equal(req.headers.authorization, `Bearer ${token}`);
    if (req.url === "/v1/entitlements") {
      res.end(
        JSON.stringify({ paid: true, source: "invite", expiresAt: null }),
      );
      return;
    }
    if (req.url === "/v1/quota") {
      res.end(JSON.stringify(quota));
      return;
    }
    if (req.method === "POST") {
      assert.deepEqual(JSON.parse(body), input);
      res.end(JSON.stringify(reply()));
      return;
    }
    res.statusCode = req.method === "DELETE" ? 401 : 429;
    res.end(JSON.stringify({ error: "daily_limit", quota }));
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const address = server.address() as { port: number };
  try {
    const api = new AnalysisClient(`http://127.0.0.1:${address.port}`, {
      get: async () => saved,
      set: async (t) => {
        saved = t;
      },
    });
    await Promise.all([api.quota(), api.quota()]);
    await api.create({ ...input, black: "送らない名前" } as Input);
    await assert.rejects(
      api.get("a", 1),
      (e: unknown) =>
        e instanceof ApiError &&
        e.status === 429 &&
        !!e.quota &&
        "dailyResetsAt" in e.quota &&
        e.quota.dailyResetsAt === quota.dailyResetsAt,
    );
    await assert.rejects(
      api.cancel("a"),
      (e: unknown) => e instanceof ApiError && e.status === 401,
    );
    assert.equal(registrations, 1);
    assert(requests.some((r) => r.url === "/v1/jobs/a?from=1"));
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
  }
});
test("完了応答が止まれば中断し、転送が続けば15秒を超えても全件を保存する", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let body!: ReadableStreamDefaultController<Uint8Array>;
  let signal!: AbortSignal;
  const api = new AnalysisClient(
    "https://example.test",
    { get: async () => "a".repeat(64), set: async () => {} },
    async (url, init) => {
      const path = new URL(String(url));
      if (path.pathname === "/v1/quota") return Response.json(quota);
      if (path.pathname === "/v1/entitlements")
        return Response.json({ paid: true, source: "invite", expiresAt: null });
      if (init?.method === "POST") return Response.json(reply());
      assert.equal(path.search, "?from=1");
      signal = init!.signal!;
      return new Response(
        new ReadableStream({
          start(controller) {
            body = controller;
            signal.addEventListener("abort", () => body.error(signal.reason), {
              once: true,
            });
          },
        }),
      );
    },
  );
  const { controller, storage, sql } = await setup(api);
  const flush = () => new Promise<void>((resolve) => setImmediate(resolve));
  try {
    await controller.start("a", input);
    const deep = { ...result(0), score: { kind: "cp" as const, value: 500 } };
    const results = [{ ...result(0), deep }, result(1)];
    const bytes = new TextEncoder().encode(
      JSON.stringify({
        ...reply("completed", 2),
        results,
      }),
    );
    const stalled = controller.sync();
    await flush();
    body.enqueue(bytes.slice(0, 10));
    await flush();
    t.mock.timers.tick(15000);
    await stalled;
    assert.equal(controller.snapshot.offline, true);
    assert.equal((await storage.load())[0]?.saved, null);
    const resumed = controller.sync();
    await flush();
    t.mock.timers.tick(8000);
    body.enqueue(bytes.slice(0, 10));
    await flush();
    t.mock.timers.tick(8000);
    assert.equal(signal.aborted, false);
    body.enqueue(bytes.slice(10));
    body.close();
    await resumed;
    const saved = (await storage.load())[0];
    assert.equal(saved?.attempt, null);
    assert.deepEqual(saved?.saved?.results, results);
  } finally {
    sql.close();
  }
});
test("本文を逐次読めないfetchでも、完了応答は15秒を超えて受信できる", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const results = [{ ...result(0), deep: result(0) }, result(1)];
  let signal!: AbortSignal;
  const api = new AnalysisClient(
    "https://example.test",
    { get: async () => "a".repeat(64), set: async () => {} },
    async (url, init) => {
      const path = new URL(String(url));
      if (path.pathname === "/v1/quota") return Response.json(quota);
      if (path.pathname === "/v1/entitlements")
        return Response.json({ paid: true, source: "invite", expiresAt: null });
      if (init?.method === "POST") return Response.json(reply());
      signal = init!.signal!;
      const data = { ...reply("completed", 2), results };
      return {
        ok: true,
        status: 200,
        body: null,
        headers: new Headers(),
        json: () => new Promise((r) => setTimeout(() => r(data), 20000)),
      } as unknown as Response;
    },
  );
  const { controller, storage, sql } = await setup(api);
  try {
    await controller.start("a", input);
    const done = controller.sync();
    await new Promise<void>((r) => setImmediate(r));
    t.mock.timers.tick(20000);
    await done;
    assert.equal(signal.aborted, false);
    assert.deepEqual((await storage.load())[0]?.saved?.results, results);
  } finally {
    sql.close();
  }
});
test("送信応答喪失→再起動→重複再送→差分を重複排除して完成", async () => {
  let lost = true,
    from = -1;
  const api = {
    create: async () => {
      if (lost) throw new TypeError("offline");
      return reply();
    },
    get: async (_id: string, cursor: number) => {
      from = cursor;
      return {
        ...reply("completed", 2),
        results: [result(0), result(1)],
      };
    },
  };
  const { controller, storage, sql } = await setup(api);
  await controller.start("a", input);
  assert(controller.snapshot.offline);
  assert(controller.snapshot.records.a?.attempt);
  assert.equal((await storage.load())[0]?.attempt?.job, null);
  lost = false;
  const reopened = new AnalysisController(mockClient(api), storage);
  await reopened.init();
  await reopened.sync();
  await reopened.sync();
  assert.equal(from, 1);
  assert.deepEqual(
    reopened.snapshot.records.a?.saved?.results.map((r) => r.ply),
    [0, 1],
  );
  assert.deepEqual(reopened.snapshot.records.a?.saved?.moves, input.moves);
  assert.equal(reopened.snapshot.records.a?.attempt, null);
  sql.close();
});
test("旧精密ジョブの進捗と完了応答の全件・深読みを保持する", async () => {
  const total = 34;
  const legacy = {
    ...input,
    mode: "precise" as const,
    moves: Array(total - 1).fill("7g7f"),
  };
  const shallow = Array.from({ length: total }, (_, i) => result(i));
  const progress = { total: 2, done: 1 };
  const running = {
    ...reply("running", total, "precise"),
    total,
    deep: progress,
    results: shallow,
  };
  const results = shallow.map((r) =>
    r.ply === 30 || r.ply === 31
      ? { ...r, deep: { ...r, score: { kind: "cp" as const, value: 300 } } }
      : r,
  );
  let from = -1;
  const { controller, storage, sql } = await setup({
    get: async (_id, cursor) => {
      from = cursor;
      return {
        ...running,
        status: "completed",
        deep: { total: 2, done: 2 },
        results,
      };
    },
  });
  try {
    assert.equal(deepProgress(reply()), undefined);
    assert.equal(
      deepProgress({ ...running, deep: { total: 0, done: 0 } }),
      undefined,
    );
    assert.equal(deepProgress({ ...running, status: "completed" }), undefined);
    assert.deepEqual(deepProgress(running), progress);
    await storage.save({
      gameId: "a",
      saved: null,
      error: null,
      attempt: {
        ...legacy,
        firstSentAt: null,
        job: { ...running, results: [] },
        results: shallow,
        cancel: false,
      },
    });
    await controller.init();
    assert.deepEqual(
      deepProgress((await storage.load())[0]?.attempt?.job),
      progress,
    );
    assert.deepEqual((await storage.load())[0]?.attempt?.results, shallow);
    await controller.sync();
    assert.equal(from, total);
    const saved = (await storage.load())[0];
    assert.equal(saved?.attempt, null);
    assert.equal(saved?.saved?.mode, "precise");
    assert.deepEqual(saved?.saved?.results, results);
  } finally {
    sql.close();
  }
});
test("待ち・取り消し・通信断中の中止意思を永続化し再開・失敗は前回の結果を残す", async () => {
  let online = true,
    cancelled = 0;
  const api = {
    create: async () => reply("queued"),
    cancel: async () => {
      if (!online) throw new TypeError("offline");
      cancelled++;
      return reply("cancelled");
    },
    get: async () => ({ ...reply("failed"), error: "container_failed" }),
  };
  const { controller, storage, sql, notifications } = await setup(api);
  await controller.start("a", input);
  assert.equal(controller.snapshot.records.a?.attempt?.job?.status, "queued");
  online = false;
  await controller.cancel("a");
  assert.equal((await storage.load())[0]?.attempt?.cancel, true);
  online = true;
  await controller.sync();
  assert.equal(cancelled, 1);
  assert.equal(controller.snapshot.records.a?.attempt, null);
  await storage.save({
    gameId: "a",
    attempt: null,
    error: null,
    saved: {
      ...input,
      results: [result(0), result(1)],
      jobId: "old",
    },
  });
  await controller.init();
  await controller.start("a", input);
  await controller.sync();
  assert(controller.snapshot.records.a?.error);
  assert.deepEqual(controller.snapshot.records.a?.saved?.results, [
    result(0),
    result(1),
  ]);
  assert.deepEqual(notifications, [["a", true]]);
  sql.close();
});
test("完了応答に欠けた局面があれば0から取得し直す・上限では再送しない", async () => {
  let calls = 0;
  const { controller, sql } = await setup({
    create: async () => reply("completed", 2),
    get: async (_id, from) => {
      assert.equal(from, 0);
      return { ...reply("completed", 2), results: [result(0), result(1)] };
    },
  });
  await controller.start("a", input);
  assert.equal(controller.snapshot.records.a?.saved, null);
  await controller.sync();
  assert(controller.snapshot.records.a?.saved);
  const second = await setup({
    quota: async () => ({ ...quota, dailyRemaining: 0 }),
    create: async () => {
      calls++;
      throw new ApiError(429, "daily_limit", { ...quota, dailyRemaining: 0 });
    },
  });
  await second.controller.start("a", input);
  await second.controller.sync();
  assert.equal(calls, 1);
  assert.equal(second.controller.snapshot.quota?.dailyRemaining, 0);
  sql.close();
  second.sql.close();
});
test("3版目移行: 既存棋譜を維持、保存再読み込み・CASCADE・再実行", async () => {
  const { controller, storage, sql } = await setup({
    create: async () => ({
      ...reply("completed", 2),
      results: [result(0), result(1)],
    }),
  });
  await controller.start("a", input);
  assert.equal((await storage.load())[0]?.saved?.results.length, 2);
  sql.exec("DELETE FROM games WHERE id='a'");
  assert.deepEqual(await storage.load(), []);
  sql.close();
  const { sql: old, db } = await database();
  old.exec(
    "ALTER TABLE games DROP COLUMN is_sample; DROP TABLE settings; DROP TABLE classifications; DROP TABLE analyses; DROP TABLE analysis_meta; PRAGMA user_version=2",
  );
  old
    .prepare(
      "INSERT INTO games(id,identity,kif,black,white,played_at,plies,result,created_at,updated_at) VALUES ('old','old','大切な棋譜','','','',0,'unknown','','')",
    )
    .run();
  await migrate(db);
  await migrate(db);
  assert.equal(
    old.prepare("PRAGMA user_version").get()?.user_version,
    migrations.length,
  );
  assert.equal(old.prepare("SELECT kif FROM games").get()?.kif, "大切な棋譜");
  old.close();
});

test("7日を過ぎた応答不明POSTは再起動後も自動再送せず、送信時刻を保存する", async (t) => {
  const sentAt = 1794754800000;
  t.mock.timers.enable({ apis: ["Date"], now: sentAt });
  let calls = 0;
  const api = {
    create: async () => {
      calls++;
      throw new TypeError("応答を喪失");
    },
  };
  const { controller, storage, sql } = await setup(api);
  try {
    await controller.start("a", input);
    t.mock.timers.tick(7 * 86400000);
    const reopened = new AnalysisController(mockClient(api), storage);
    await reopened.init();
    await reopened.sync();
    await reopened.sync();
    assert.equal(calls, 1, "期限を過ぎた不明POSTを自動再送してはいけない");
    assert.equal((await storage.load())[0]?.attempt?.firstSentAt, sentAt);
    await assert.rejects(reopened.start("a", input), /確認/);
    assert.equal(calls, 1);
    await reopened.start("a", input, true);
    assert.equal(calls, 2);
    assert.equal(
      (await storage.load())[0]?.attempt?.firstSentAt,
      sentAt + 7 * 86400000,
    );
  } finally {
    sql.close();
  }
});

test("不正な解析接続先でもクライアント生成は失敗せず、依頼だけをHTTPS検証で拒否する", async () => {
  let calls = 0;
  let api: AnalysisClient | undefined;
  assert.doesNotThrow(() => {
    api = new AnalysisClient(
      "http://untrusted.example",
      { get: async () => null, set: async () => {} },
      async () => {
        calls++;
        throw new Error("呼び出さない");
      },
    );
  });
  await assert.rejects(api!.create(input), /HTTPS/);
  assert.equal(calls, 0);
});

test("旧版の送信時刻不明の依頼も自動再送せず、中止でも新しいPOSTを送らない", async () => {
  let calls = 0;
  const { controller, storage, sql } = await setup({
    create: async () => {
      calls++;
      return reply();
    },
  });
  try {
    await storage.save({
      gameId: "a",
      saved: {
        ...input,
        jobId: "saved",
        results: [result(0), result(1)],
      },
      error: null,
      attempt: { ...input, job: null, results: [], cancel: false },
    });
    await controller.init();
    await controller.sync();
    assert.equal(calls, 0);
    await controller.cancel("a");
    assert.equal(calls, 0);
    assert.equal(controller.snapshot.records.a?.attempt, null);
    assert.deepEqual(controller.snapshot.records.a?.saved?.results, [
      result(0),
      result(1),
    ]);
  } finally {
    sql.close();
  }
});

test("std POSTの応答喪失後も、再起動で受理済みジョブを回収・中止できる", async (t) => {
  for (const cancel of [false, true]) {
    await t.test(
      cancel ? "回収したジョブを中止" : "回収したジョブを完了まで保存",
      async () => {
        let posts = 0,
          cancels = 0;
        const api = new AnalysisClient(
          "https://example.test",
          {
            get: async () => "a".repeat(64),
            set: async () => {},
          },
          async (url, init) => {
            const path = new URL(String(url)).pathname;
            if (path === "/v1/quota") return Response.json(quota);
            if (init?.method === "POST") {
              assert.deepEqual(JSON.parse(String(init.body)), input);
              posts++;
              if (posts === 1) throw new TypeError("受理後に応答だけを喪失");
              return Response.json({ ...reply(), quota });
            }
            if (init?.method === "DELETE") {
              cancels++;
              return Response.json({ ...reply("cancelled"), quota });
            }
            return Response.json({
              ...reply("completed", 2),
              results: [result(0), result(1)],
              quota,
            });
          },
        );
        const { controller, storage, sql } = await setup(api);
        try {
          await controller.start("a", input);
          assert.equal(posts, 1);
          assert.equal(controller.snapshot.records.a?.attempt?.job, null);
          assert.ok(controller.snapshot.records.a?.attempt?.firstSentAt);
          const reopened = new AnalysisController(api, storage);
          await reopened.init();
          if (cancel) await reopened.cancel("a");
          else await reopened.sync();
          assert.equal(posts, 2, "応答喪失後も重複POSTで受理済みジョブを回収する");
          if (!cancel) {
            assert.equal(
              reopened.snapshot.records.a?.attempt?.job?.id,
              "job-1",
            );
            await reopened.sync();
            assert.equal(reopened.snapshot.records.a?.saved?.results.length, 2);
          }
          assert.equal(reopened.snapshot.records.a?.attempt, null);
          assert.equal(reopened.snapshot.records.a?.error, null);
          assert.equal(cancels, cancel ? 1 : 0);
        } finally {
          sql.close();
        }
      },
    );
  }
});

test("未送信の旧preciseは再送せず、保存済みの旧結果を残す", async () => {
  let creates = 0;
  const { controller, storage, sql } = await setup({
    create: async () => {
      creates++;
      return reply();
    },
  });
  try {
    const saved = {
      initial: input.initial,
      moves: input.moves,
      mode: "precise" as const,
      results: [result(0)],
      jobId: "old",
    };
    for (const firstSentAt of [null, undefined, 1]) {
      await storage.save({
        gameId: "a",
        saved,
        error: null,
        attempt: {
          ...input,
          mode: "precise",
          firstSentAt,
          job: null,
          results: [],
          cancel: false,
        },
      });
      await controller.init();
      await controller.sync();
      assert.equal(creates, 0);
      const a = controller.snapshot.records.a;
      assert.equal(a?.attempt, null);
      assert.deepEqual(a?.saved, saved);
      assert.match(a?.error ?? "", /旧精密解析/);
    }
  } finally {
    sql.close();
  }
});

test("旧版の解析文書に残る署名は読み込みで除外し、書き出しにも残さない", async () => {
  const { db, sql } = await database();
  try {
    sql
      .prepare(
        "INSERT INTO games(id,identity,kif,black,white,played_at,plies,result,created_at,updated_at) VALUES ('a','a','','','','',1,'unknown','','')",
      )
      .run();
    const legacy = {
      gameId: "a",
      saved: {
        initial: input.initial,
        moves: input.moves,
        mode: input.mode,
        results: [result(0), result(1)],
        jobId: "old",
        coachProof: { signature: "old-proof" },
      },
      attempt: {
        ...input,
        firstSentAt: null,
        job: { ...reply(), coachProof: { signature: "old-job-proof" } },
        results: [],
        cancel: false,
      },
      error: null,
    };
    await db.runAsync(
      "INSERT INTO analyses VALUES ('a',?)",
      JSON.stringify(legacy),
    );
    const storage = analysisStorage(db);
    const [loaded] = await storage.load();
    assert.equal("coachProof" in loaded!.saved!, false);
    assert.equal("coachProof" in loaded!.attempt!.job!, false);
    await storage.save(legacy);
    const raw = (await db.getFirstAsync<{ document: string }>(
      "SELECT document FROM analyses WHERE game_id='a'",
    ))!.document;
    assert(!raw.includes("coachProof"));
  } finally {
    sql.close();
  }
});

test("残り10局面から500ms間隔にし、複数ジョブと回数取得の分は余裕を残す", () => {
  const record = (job: Reply | null) => ({
    gameId: "a",
    attempt: { ...input, job, cancel: false, results: [], firstSentAt: 0 },
    saved: null,
    error: null,
  });
  const near = record({ ...reply(), total: 11 });
  assert.equal(pollDelay({}), 2000);
  assert.equal(pollDelay({ a: record(null) }), 2000);
  assert.equal(pollDelay({ a: record({ ...reply(), total: 12 }) }), 2000);
  assert.equal(pollDelay({ a: near }), 500);
  assert.equal(pollDelay({ a: near }, true), 2000);
  assert.equal(pollDelay({ a: record(reply("completed")) }), 2000);
  assert.equal(pollDelay({ a: near, b: near }), 2000);
  const many = Object.fromEntries(
    Array.from({ length: 10 }, (_, i) => [i, near]),
  );
  assert.ok((12 * 60_000) / pollDelay(many) <= 120);
});

test("ジョブ差分のquotaを反映し、有効なquotaがない同期だけ回数を別途取得する", async () => {
  let quotaGets = 0;
  let jobQuota: Quota | undefined = { ...quota, dailyRemaining: 6 };
  const { controller, sql } = await setup({
    quota: async () => {
      quotaGets++;
      return { ...quota, dailyRemaining: 4 };
    },
    create: async () => reply(),
    get: async () => ({ ...reply(), quota: jobQuota! }),
  });
  try {
    await controller.sync();
    assert.equal(quotaGets, 1, "進行中のジョブなし");
    await controller.start("a", input);
    await controller.sync();
    assert.equal(quotaGets, 1, "作成・差分ともquotaあり");
    assert.equal(controller.snapshot.quota?.dailyRemaining, 6);
    jobQuota = undefined;
    await controller.sync();
    assert.equal(quotaGets, 2, "quotaなし");
    assert.equal(controller.snapshot.quota?.dailyRemaining, 4);
    jobQuota = { ...quota, dailyLimit: 0 };
    await controller.sync();
    assert.equal(quotaGets, 3, "不正なquota");
  } finally {
    sql.close();
  }
});

test("権利APIの障害中も、複数ジョブの差分に対する権利再照会は同期ごとに最大1回", async () => {
  let checks = 0,
    gets = 0;
  const api = new AnalysisClient(
    "https://example.test",
    { get: async () => "a".repeat(64), set: async () => {} },
    async (url) => {
      const path = new URL(String(url)).pathname;
      if (path === "/v1/entitlements") {
        checks++;
        throw new TypeError("offline");
      }
      assert.ok(path.startsWith("/v1/jobs/"));
      gets++;
      return Response.json(reply());
    },
  );
  const { controller, sql, storage } = await setup(api);
  try {
    await assert.rejects(api.access.refresh());
    sql.exec(
      "INSERT INTO games(id,identity,kif,black,white,played_at,plies,result,created_at,updated_at) VALUES ('b','b','','','','',1,'unknown','','')",
    );
    for (const id of ["a", "b"]) {
      await storage.save({
        gameId: id,
        saved: null,
        error: null,
        attempt: {
          ...input,
          job: { ...reply(), id },
          results: [],
          cancel: false,
        },
      });
    }
    await controller.init();
    await controller.sync();
    assert.equal(gets, 2);
    assert.equal(checks, 2, "初回の権利確認と同期中の1回だけ");
    assert.equal(controller.snapshot.problem, "");
    assert.deepEqual(controller.snapshot.quota, quota);
  } finally {
    sql.close();
  }
});
