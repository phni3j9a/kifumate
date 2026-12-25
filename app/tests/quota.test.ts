import assert from "node:assert/strict";
import { test } from "node:test";
import { ApiError, errorText } from "../src/analysis/client";
import {
  dailyQuotaText,
  formatJst,
  parseQuota,
  quotaCompactNote,
  quotaExhausted,
  quotaFresh,
  quotaLimitText,
  quotaSummary,
  ticketQuotaText,
  usableQuota,
} from "../src/analysis/quota";
import { analysisStorage } from "../src/analysis/storage";
import type { Quota } from "../src/analysis/types";
import { database } from "./helpers/database";

const quota: Quota = {
  paid: false,
  dayStart: 1794754800000,
  monthStart: 1793458800000,
  dailyResetsAt: 1794841200000,
  ticketResetsAt: 1796050800000,
  dailyLimit: 1,
  dailyRemaining: 1,
  ticketLimit: 5,
  ticketRemaining: 5,
  completed: { daily: 0, ticket: 0 },
  reserved: { daily: 0, ticket: 0 },
};
const paidQuota: Quota = {
  ...quota,
  paid: true,
  dailyLimit: 10,
  dailyRemaining: 10,
  ticketRemaining: 4,
};

test("新APIのクォータだけを読み、旧週次・欠損・不正値を無効化する", () => {
  assert.deepEqual(parseQuota(quota), quota);
  assert.deepEqual(parseQuota(paidQuota), paidQuota);
  for (const bad of [
    null,
    {},
    { paid: true },
    {
      paid: true,
      weekStart: 0,
      resetsAt: 604800000,
      totalRemaining: 99,
      preciseRemaining: 19,
      completed: { total: 0, precise: 0 },
      reserved: { total: 1, precise: 1 },
    },
    { ...quota, dailyResetsAt: undefined },
    { ...quota, dailyRemaining: -1 },
    { ...quota, dailyRemaining: 2 },
    { ...quota, ticketRemaining: 6 },
    { ...quota, dailyLimit: 0 },
    { ...quota, dayStart: quota.dailyResetsAt },
    { ...quota, completed: { daily: 0 } },
    { ...quota, paid: "false" },
  ])
    assert.equal(parseQuota(bad), null);
});

test("期限切れ・プラン不一致のクォータを表示や上限判断に使わない", () => {
  assert.equal(quotaFresh(quota, quota.dailyResetsAt - 1), true);
  assert.equal(quotaFresh(quota, quota.dailyResetsAt), false);
  assert.equal(quotaFresh(quota, quota.ticketResetsAt), false);
  assert.equal(usableQuota(quota, false, quota.dayStart), quota);
  assert.equal(usableQuota(quota, true, quota.dayStart), null);
  assert.equal(usableQuota(quota, false, quota.dailyResetsAt), null);
  // 有料の残数は返るが、有料中はチケットを消費しない
  const paidAtLimit = { ...paidQuota, dailyRemaining: 0 };
  assert.equal(quotaExhausted(paidAtLimit), true);
  assert.equal(
    quotaExhausted({ ...quota, dailyRemaining: 0, ticketRemaining: 5 }),
    false,
  );
  assert.equal(
    quotaExhausted({ ...quota, dailyRemaining: 0, ticketRemaining: 0 }),
    true,
  );
  assert.equal(
    quotaExhausted({ ...quota, dailyRemaining: 1, ticketRemaining: 0 }),
    false,
  );
});

test("残数・チケット・リセット日時を日本語で読みやすく示す", () => {
  assert.equal(dailyQuotaText(quota), "今日の残り 1/1局");
  assert.equal(ticketQuotaText(quota), "解析チケット 残り5/5枚");
  assert.equal(quotaSummary(quota), "今日の残り 1/1局\n解析チケット 残り5/5枚");
  assert.equal(quotaSummary(paidQuota), "今日の残り 10/10局");
  assert.match(quotaCompactNote(quota), /毎月1日0時（日本時間）/);
  assert.match(quotaLimitText(quota), /次のリセット/);
  assert.match(quotaLimitText(paidQuota), /次のリセット/);
  assert.equal(formatJst(quota.ticketResetsAt), "2026/12/1 0:00");
  assert.match(
    errorText(new ApiError(429, "daily_limit", quota)),
    /今日の解析の上限/,
  );
  assert.match(
    errorText(new ApiError(400, "invalid_mode")),
    /受け付けられません/,
  );
});

test("旧保存クォータは読み込みで無効化して削除し、新形式だけ保存する", async () => {
  const { db, sql } = await database();
  try {
    const storage = analysisStorage(db);
    await db.runAsync(
      "INSERT INTO analysis_meta VALUES ('quota',?)",
      JSON.stringify({ paid: true, weekStart: 0, totalRemaining: 5 }),
    );
    assert.equal(await storage.quota(), null);
    assert.equal(
      sql
        .prepare("SELECT count(*) AS n FROM analysis_meta WHERE key='quota'")
        .get()?.n,
      0,
    );
    await storage.saveQuota({ ...quota, dailyRemaining: 0 });
    assert.deepEqual((await storage.quota())?.dailyRemaining, 0);
    // 旧形式を渡しても保存しない
    await storage.saveQuota({ paid: true } as unknown as Quota);
    assert.deepEqual(await storage.quota(), { ...quota, dailyRemaining: 0 });
  } finally {
    sql.close();
  }
});

test("旧DB文書の未送信preciseも読み込みでは保存結果と深読みを消さない", async () => {
  const { db, sql } = await database();
  try {
    sql
      .prepare(
        "INSERT INTO games(id,identity,kif,black,white,played_at,plies,result,created_at,updated_at) VALUES ('a','a','','','','',1,'unknown','','')",
      )
      .run();
    const saved = {
      initial: "startpos",
      moves: ["7g7f"],
      mode: "precise",
      results: [
        {
          ply: 0,
          score: { kind: "cp", value: 25 },
          candidates: [],
          mate: null,
          deep: {
            ply: 0,
            score: { kind: "cp", value: 50 },
            candidates: [],
            mate: null,
          },
        },
      ],
      jobId: "old-precise",
    };
    await db.runAsync(
      "INSERT INTO analyses(game_id,document) VALUES ('a',?)",
      JSON.stringify({
        gameId: "a",
        saved,
        error: null,
        attempt: {
          initial: "startpos",
          moves: ["7g7f"],
          mode: "precise",
          firstSentAt: null,
          job: null,
          results: [],
          cancel: false,
        },
      }),
    );
    const loaded = (await analysisStorage(db).load())[0]!;
    assert.deepEqual(loaded.saved, saved);
    assert.equal(loaded.attempt?.mode, "precise");
  } finally {
    sql.close();
  }
});
