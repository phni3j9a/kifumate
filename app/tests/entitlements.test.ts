import { test } from "node:test";
import assert from "node:assert/strict";
import {
  AnalysisClient,
  ApiError,
  retryAfterSeconds,
} from "../src/analysis/client";
import {
  analysisUrl,
  deviceStorageKey,
  PRODUCTION_URL,
  STAGING_URL,
} from "../src/analysis/config";
import {
  EntitlementController,
  type Entitlement,
} from "../src/entitlements/controller";
import {
  normalizeInvitation,
  formatInvitation,
  validInvitation,
  invitationError,
} from "../src/entitlements/invitation";
test("招待コードはサーバーと同じ正規化・入力中の4文字区切り・不正文字を黙って削除しない", () => {
  assert.equal(
    normalizeInvitation("ａｂｃｄ‐ｅｆｇｈ  ｊｋｍｎ—ｐｑｒｓ"),
    "ABCDEFGHJKMNPQRS",
  );
  assert.equal(formatInvitation("abcdEFghjkmnpqrs"), "ABCD-EFGH-JKMN-PQRS");
  assert.equal(formatInvitation("abcde"), "ABCD-E");
  assert.equal(formatInvitation(""), "");
  assert.equal(normalizeInvitation("ＯｉＬo"), "0110");
  for (const code of [
    "ABCD-EFGH-JKMN-PQRS",
    "0123—4567—89ab—cdef",
    "abcdefghjkmnpqrs",
  ])
    assert.ok(validInvitation(code));
  for (const code of [
    "abcd",
    "ABCD-EFGH-JKMN-PQRU",
    "ABCD-EFGH-JKMN-PQRS0",
    "ABCD−EFGH-JKMN-PQRS",
    "ABCD!EFGHJKMNPQRS",
  ])
    assert.equal(validInvitation(code), false);
});
test("開発はstaging・リリースは環境変数にかかわらず本番・トークンの保存先を分離", () => {
  assert.equal(analysisUrl(true), STAGING_URL);
  assert.equal(
    analysisUrl(true, "http://127.0.0.1:18090/"),
    "http://127.0.0.1:18090",
  );
  assert.equal(analysisUrl(false, STAGING_URL), PRODUCTION_URL);
  assert.equal(analysisUrl(false, "http://localhost:8081"), PRODUCTION_URL);
  assert.notEqual(
    deviceStorageKey(STAGING_URL),
    deviceStorageKey(PRODUCTION_URL),
  );
  assert.match(deviceStorageKey(PRODUCTION_URL), /^[\w.-]+$/);
});
test("権利の取得・取消・期限と通信断、developmentは明示許可時だけ", async () => {
  let now = 100;
  let value: Entitlement = { paid: true, source: "invite", expiresAt: 200 };
  let fail = false;
  const source = {
    entitlements: async () => {
      if (fail) throw Error();
      return value;
    },
    redeem: async () => value,
  };
  const access = new EntitlementController(source, false, () => now);
  await access.refresh();
  assert.ok(access.snapshot.entitlement.paid);
  now = 200;
  access.expire();
  assert.equal(access.snapshot.entitlement.paid, false);
  value = { paid: true, source: "invite", expiresAt: null };
  await access.refresh();
  assert.ok(access.snapshot.entitlement.paid);
  value = { paid: false, source: null, expiresAt: null };
  await access.refresh();
  assert.equal(access.snapshot.entitlement.paid, false);
  value = { paid: true, source: "development", expiresAt: null };
  await access.refresh();
  assert.equal(access.snapshot.entitlement.paid, false);
  const dev = new EntitlementController(source, true);
  await dev.refresh();
  assert.ok(dev.snapshot.entitlement.paid);
  fail = true;
  await assert.rejects(dev.refresh());
  assert.equal(dev.snapshot.entitlement.paid, true);
  assert.ok(dev.snapshot.offline);
  const cold = new EntitlementController(source);
  await assert.rejects(cold.refresh());
  assert.equal(cold.snapshot.entitlement.paid, false);
});
test("同時照会を集約し、招待登録のあとGETで権利を確認", async () => {
  const calls: string[] = [];
  const value: Entitlement = { paid: true, source: "invite", expiresAt: null };
  const access = new EntitlementController({
    entitlements: async () => {
      calls.push("get");
      return value;
    },
    redeem: async (code) => {
      calls.push(code);
      return value;
    },
  });
  await Promise.all([access.refresh(), access.refresh()]);
  assert.deepEqual(calls, ["get"]);
  await access.redeem("ABCDEFGHJKMNPQRS");
  assert.deepEqual(calls, ["get", "ABCDEFGHJKMNPQRS", "get"]);
});
test("新規解析はstdだけを送り、有料機能の実行前はGET権利を再確認する", async () => {
  const calls: string[] = [];
  let source = "development";
  const client = new AnalysisClient(
    PRODUCTION_URL,
    { get: async () => "a".repeat(64), set: async () => {} },
    async (url, init) => {
      calls.push(`${init?.method} ${new URL(String(url)).pathname}`);
      return Response.json(
        String(url).endsWith("/entitlements")
          ? { paid: true, source, expiresAt: null }
          : {},
      );
    },
  );
  const input = { initial: "startpos", moves: ["7g7f"] };
  await assert.rejects(
    client.create({ ...input, mode: "precise" }),
    (e: unknown) => e instanceof ApiError && e.status === 400,
  );
  await assert.rejects(client.startRealtime(input), ApiError);
  await assert.rejects(client.updateRealtime("id", input, 1), ApiError);
  assert.equal(
    calls.filter((c) => c.startsWith("POST") || c.startsWith("PUT")).length,
    0,
  );
  assert.equal(calls.includes("GET /v1/entitlements"), true);
  source = "invite";
  await client.create({ ...input, mode: "std" });
  assert.equal(calls.at(-1), "POST /v1/jobs");
  const createCalls = calls.filter((c) => c.endsWith("/v1/jobs")).length;
  assert.equal(createCalls, 1);
  // 新規 std は権利照会を待たずに依頼できる（回数はサーバーが判定する）。
  const before = calls.length;
  await client.create({ ...input, moves: ["2g2f"], mode: "std" });
  assert.deepEqual(calls.slice(before), ["POST /v1/jobs"]);
});
test("招待エラーとRetry-Afterの秒数・日時を案内しコード原文を含めない", () => {
  assert.match(invitationError(new ApiError(400, "invite_invalid")), /期限/);
  assert.match(invitationError(new ApiError(409, "invite_full")), /端末数/);
  assert.match(
    invitationError(
      new ApiError(429, "invite_rate_limited", undefined, 900),
      0,
    ),
    /以降/,
  );
  assert.match(invitationError(new TypeError()), /通信/);
  assert.equal(retryAfterSeconds("60"), 60);
  assert.equal(retryAfterSeconds("Thu, 01 Jan 1970 00:15:00 GMT", 0), 900);
  assert.equal(retryAfterSeconds("broken"), undefined);
});

test("招待配布はストアの文言を出さず、配布種別で切り替える", async () => {
  const { planCopy } = await import("../src/entitlements/distribution");
  assert.doesNotMatch(JSON.stringify(planCopy("invite")), /月額|購入|解約|480/);
  assert.equal(planCopy("invite").restore, null);
  assert.equal(planCopy("invite").price, null);
  assert.equal(planCopy("store").restore, "購入を復元");
  assert.match(planCopy("store").price ?? "", /月額480円/);
});

test("ネイティブの実ストアは接続先ごとのトークンとKeychain属性を保つ", async () => {
  const { loadWithMocks } = await import("./helpers/load-with-mocks");
  const values = new Map<string, string>();
  const options: unknown[] = [];
  const secure = {
    WHEN_UNLOCKED_THIS_DEVICE_ONLY: "端末限定",
    getItemAsync: async (key: string) => values.get(key) ?? null,
    setItemAsync: async (key: string, token: string, option: unknown) => {
      values.set(key, token);
      options.push(option);
    },
  };
  const store = (base: string) =>
    loadWithMocks<{
      tokenStore: {
        get(): Promise<string | null>;
        set(token: string): Promise<void>;
      };
    }>("src/analysis/token.ts", {
      "expo-secure-store": secure,
      "./environment": { API_URL: base },
      "./config": { deviceStorageKey },
    }).tokenStore;
  const staging = store(STAGING_URL),
    production = store(PRODUCTION_URL);
  await staging.set("a".repeat(64));
  assert.equal(await production.get(), null);
  await production.set("b".repeat(64));
  assert.equal(await staging.get(), "a".repeat(64));
  assert.equal(await store(PRODUCTION_URL).get(), "b".repeat(64));
  assert.equal(values.size, 2);
  assert.deepEqual(JSON.parse(JSON.stringify(options)), [
    { keychainAccessible: "端末限定" },
    { keychainAccessible: "端末限定" },
  ]);
});

test("分岐の進捗取得に権利GETを重ねず、変更の兆候は権利APIで確定する", async () => {
  let paid = true,
    gets = 0;
  const client = new AnalysisClient(
    PRODUCTION_URL,
    { get: async () => "a".repeat(64), set: async () => {} },
    async (url) => {
      if (String(url).endsWith("/entitlements")) {
        gets++;
        return Response.json({
          paid,
          source: paid ? "invite" : null,
          expiresAt: null,
        });
      }
      return Response.json({ paid });
    },
  );
  await client.access.refresh();
  await client.realtime();
  await client.realtime();
  assert.equal(gets, 1);
  paid = false;
  assert.equal((await client.realtime()).paid, false);
  assert.equal(gets, 2);
  assert.equal(client.access.snapshot.entitlement.paid, false);
});

test("招待登録中に始まった古いGETを待ち、登録後に新しいGETで有料化を確定する", async () => {
  for (const failOldGet of [false, true]) {
    const oldGet = Promise.withResolvers<Entitlement>();
    const post = Promise.withResolvers<Entitlement>();
    const postStarted = Promise.withResolvers<void>();
    let gets = 0;
    const paid: Entitlement = { paid: true, source: "invite", expiresAt: null };
    const access = new EntitlementController({
      entitlements: async () => (++gets === 1 ? oldGet.promise : paid),
      redeem: async () => {
        postStarted.resolve();
        return post.promise;
      },
    });
    const redeeming = access.redeem("ABCDEFGHJKMNPQRS");
    await postStarted.promise;
    const stale = access.refresh();
    const staleSettled = stale.catch(() => {});
    post.resolve(paid);
    if (failOldGet) oldGet.reject(new TypeError("登録中の通信失敗"));
    else oldGet.resolve({ paid: false, source: null, expiresAt: null });
    await staleSettled;
    assert.equal(
      (await redeeming).paid,
      true,
      "POST開始前の無料状態を登録結果にしない",
    );
    assert.equal(gets, 2, "POST後に必ず新しい権利GETを行う");
    assert.equal(access.snapshot.entitlement.paid, true);
  }
});

test("回数APIのpaidが確認済みの権利と違えば権利を再照会し、同時の照会を集約する", async () => {
  let value: Entitlement = { paid: true, source: "invite", expiresAt: null };
  let quotaPaid = true;
  let gets = 0;
  const client = new AnalysisClient(
    PRODUCTION_URL,
    { get: async () => "a".repeat(64), set: async () => {} },
    async (url) => {
      const path = new URL(String(url)).pathname;
      if (path === "/v1/entitlements") {
        gets++;
        return Response.json(value);
      }
      if (path === "/v1/quota") return Response.json({ paid: quotaPaid });
      if (path === "/v1/jobs/job")
        return Response.json({ quota: { paid: quotaPaid } });
      return Response.json({ error: "not_found" }, { status: 404 });
    },
  );
  await client.access.refresh();
  assert.equal(gets, 1);
  // 無期限招待の取消などで、回数APIだけが先に無料を返した。
  value = { paid: false, source: null, expiresAt: null };
  quotaPaid = false;
  await Promise.all([client.quota(), client.quota()]);
  assert.equal(gets, 2, "同時の回数取得でも権利GETは既存のpendingに集約する");
  assert.equal(client.access.snapshot.entitlement.paid, false);
  await client.get("job", 0);
  assert.equal(gets, 2, "プランが同じなら差分取得のたびに照会しない");
  value = { paid: true, source: "invite", expiresAt: null };
  quotaPaid = true;
  await client.get("job", 1);
  assert.equal(gets, 3, "ジョブ差分の回数でも権利の変更を検知する");
  assert.equal(client.access.snapshot.entitlement.paid, true);
});

test("権利と回数APIの不一致が続いても1応答1回だけ照会し、通信復帰で権利を復旧する", async () => {
  let value: Entitlement = { paid: true, source: "invite", expiresAt: null };
  let quotaPaid = false;
  let gets = 0;
  let fail = false;
  const client = new AnalysisClient(
    PRODUCTION_URL,
    { get: async () => "a".repeat(64), set: async () => {} },
    async (url) => {
      const path = new URL(String(url)).pathname;
      if (path === "/v1/entitlements") {
        gets++;
        if (fail) throw new TypeError("offline");
        return Response.json(value);
      }
      if (path === "/v1/quota") return Response.json({ paid: quotaPaid });
      return Response.json({ error: "not_found" }, { status: 404 });
    },
  );
  await client.access.refresh();
  assert.equal(gets, 1);
  // 権利APIは有料のまま、回数APIは無料を返し続ける永続不一致。
  await client.quota();
  assert.equal(gets, 2, "1回の回数応答で権利照会は1回だけ");
  assert.equal(client.access.snapshot.entitlement.paid, true);
  await client.quota();
  assert.equal(gets, 3, "再照会の失敗を無限に繰り返さない");
  assert.equal(client.access.snapshot.entitlement.paid, true);
  // 権利照会が通信失敗でオフラインになっても、回数APIが取れれば再照会して復旧する。
  fail = true;
  await assert.rejects(client.access.refresh());
  assert.equal(client.access.snapshot.offline, true);
  value = { paid: false, source: null, expiresAt: null };
  quotaPaid = false;
  fail = false;
  const before = gets;
  await client.quota();
  assert.equal(gets, before + 1);
  assert.equal(client.access.snapshot.offline, false);
  assert.equal(client.access.snapshot.entitlement.paid, false);
});
