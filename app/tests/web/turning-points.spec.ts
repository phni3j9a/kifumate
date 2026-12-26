import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { Color, Record as ShogiRecord } from "tsshogi";
import { analysisInput, pointsFor, startPly } from "../../src/analysis/display";
import { writeKif } from "../../src/core/kif";
import { fakeAnalysis, sampleResults } from "../helpers/fake-analysis";
import { seedSavedAnalysis } from "../helpers/seed-saved-analysis";

const sample = JSON.parse(
  readFileSync("../mock/data/sample-game-2.json", "utf8"),
);
const record = new ShogiRecord();
for (const { move } of sample.positions.slice(1))
  record.append(record.position.createMoveByUSI(move.usi)!);
const kif = writeKif(record);
const button = (p: Page, name: string | RegExp) =>
  p.getByRole("button", { name, exact: typeof name === "string" });
const entry = (p: Page) => p.getByRole("button", { name: /^勝負所の一覧/ });
const rows = (p: Page) => p.getByRole("button", { name: /^\d+手目 / });
async function importOne(p: Page, side: string | RegExp) {
  await p.goto("/");
  await button(p, "棋譜を取り込む").click();
  await p.getByRole("textbox", { name: "KIF形式の棋譜" }).fill(kif);
  await p.getByRole("radio", { name: side }).click();
  await button(p, "保存だけする").click();
  await expect(p.getByText("開始局面", { exact: true })).toBeVisible();
}

test("勝負所の一覧：未解析・解析中の案内、解析後は印の付いた手だけを出し、好手や旧案内を出さない", async ({
  page,
}) => {
  const fake = await fakeAnalysis(page);
  fake.paid = false;
  fake.results = sampleResults(sample);
  await importOne(page, /☖/);

  await expect(entry(page)).toHaveAccessibleName("勝負所の一覧");
  await entry(page).click();
  await expect(
    page.getByText(
      /解析すると、悪手・疑問手・詰み逃しなど\s*印の付いた手がここに並びます。/,
    ),
  ).toBeVisible();
  await expect(page.getByText(/有料プランでは、勝負所を/)).toHaveCount(0);
  await expect(page.getByText(/精密解析では、勝負所を/)).toHaveCount(0);
  await button(page, "閉じる").click();

  await button(page, "解析する").click();
  await expect(button(page, "中止")).toBeVisible();
  await expect.poll(() => fake.requests[0]?.mode).toBe("std");
  await entry(page).click();
  await expect(
    page.getByText("解析が終わると、印の付いた手がここに並びます。"),
  ).toBeVisible();
  await button(page, "閉じる").click();
  fake.complete = true;
  await expect(entry(page)).toHaveAccessibleName("勝負所の一覧、13手");
  await entry(page).click();
  await expect(
    page.getByRole("heading", { name: "勝負所（13手）" }),
  ).toBeVisible();
  await expect(rows(page)).toHaveCount(13);
  expect(
    await rows(page).evaluateAll((els) =>
      els.map((e) => parseInt(e.getAttribute("aria-label")!)),
    ),
  ).toEqual([40, 44, 45, 46, 47, 48, 54, 57, 59, 60, 84, 86, 88]);
  await expect(page.getByText("あなたの勝率", { exact: true })).toBeVisible();
  await expect(rows(page).nth(6)).toHaveAccessibleName(
    "54手目 △1五角、あなたの手、悪手、あなたの勝率 50%から21%、おすすめは △2七歩",
  );
  await expect(rows(page).nth(4)).toHaveAccessibleName(
    "47手目 ▲2二歩、相手の手、疑問手、あなたの勝率 36%から50%、最善は ▲2二成銀",
  );
  await expect(page.getByText("好手", { exact: true })).toHaveCount(0);
  await expect(page.getByText("深読み", { exact: true })).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: /5秒ずつ深く読みます/ }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: /深読みは、有料プラン/ }),
  ).toHaveCount(0);

  // 行を押すと、その手を指した局面へ移る（最初の悪手から開くときと同じ）
  await rows(page).nth(6).click();
  await expect(page.getByRole("heading", { name: /^勝負所/ })).toHaveCount(0);
  await expect(
    page.getByRole("img", { name: "54手目の盤面", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("好手！", { exact: true })).toHaveCount(0);
  await entry(page).click();
  await expect(rows(page).nth(6)).toHaveAttribute("aria-selected", "true");
  await expect(rows(page).nth(6)).toBeInViewport();
  await button(page, "閉じる").click();

  // 分岐中は「本譜に戻る」に入れかわる
  await button(page, "この手を盤で試す").click();
  await expect(entry(page)).toHaveCount(0);
  await button(page, "本譜に戻る").first().click();
  await expect(entry(page)).toBeVisible();
  expect(fake.errors).toEqual([]);
});

test("勝負所の一覧：保存済みの深読みがある手には結果を添え、無料・通信なしでも読める", async ({
  page,
}) => {
  const fake = await fakeAnalysis(page);
  await importOne(page, "自分ではない");
  const deepPlies = [30, 31, 53, 54, 59, 60];
  const results = sampleResults(sample).map((r) =>
    deepPlies.includes(r.ply)
      ? {
          ...r,
          deep: {
            ...r,
            score: r.ply === 54 ? { kind: "cp" as const, value: 900 } : r.score,
          },
        }
      : r,
  );
  await seedSavedAnalysis(page, {
    ...analysisInput(record),
    mode: "precise",
    results,
    jobId: "old-precise",
  });
  await page.reload();
  await expect(entry(page)).toHaveAccessibleName("勝負所の一覧、14手");
  await entry(page).click();
  await expect(page.getByText("先手の勝率", { exact: true })).toBeVisible();
  await expect(page.getByText("深読み", { exact: true })).toHaveCount(3);
  await expect(
    page.getByRole("button", { name: /5秒ずつ深く読みます/ }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: /精密解析でやり直しますか/ }),
  ).toHaveCount(0);
  // 印がなくても、前後とも深く読んだ手は一覧に入る
  await expect(rows(page).first()).toHaveAccessibleName(
    /^31手目 ▲3三角成、.*深読み 最善の手、評価値/,
  );
  // 深読みのある手は、おすすめ・評価値・読み筋を添える
  await expect(button(page, /^54手目 /)).toHaveAccessibleName(
    /^54手目 △1五角、.*悪手、.*深読み 最善は △2七歩、評価値.*読み筋/,
  );

  // 保存した深読みは、無料に戻っても通信がなくても読める
  fake.paid = false;
  fake.online = false;
  await page.reload();
  await entry(page).click();
  await expect(page.getByText("深読み", { exact: true })).toHaveCount(3);
  await button(page, /^54手目 /).click();
  await expect(page.getByText("深く読んだ局面", { exact: true })).toBeVisible();
  expect(fake.errors).toEqual([]);
});

test("勝負所の一覧：印の付いた手がない対局は、その旨を出す", async ({
  page,
}) => {
  const fake = await fakeAnalysis(page);
  fake.complete = true;
  await page.goto("/");
  await button(page, "棋譜を取り込む").click();
  await page
    .getByRole("textbox", { name: "KIF形式の棋譜" })
    .fill(readFileSync("tests/fixtures/standard.kif", "utf8"));
  await page.getByRole("radio", { name: "自分ではない" }).click();
  await button(page, "保存だけする").click();
  await button(page, "解析する").click();
  await expect(entry(page)).toHaveAccessibleName("勝負所の一覧、0手");
  await entry(page).click();
  await expect(
    page.getByRole("heading", { name: "勝負所（0手）" }),
  ).toBeVisible();
  // 印は31手目にも付く（pointsFor の i > 30）
  await expect(
    page.getByText(
      /印の付いた手はありませんでした。\s*印は、31手目以降で形勢が大きく動いた手に付きます。/,
    ),
  ).toBeVisible();
  await expect(rows(page)).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: /5秒ずつ深く読みます/ }),
  ).toHaveCount(0);
});

test("勝負所の一覧：開いたまま初回の解析が終わったら、案内の前に一覧を閉じ、「見てみる」で最初の悪手の盤が見える", async ({
  page,
}) => {
  const fake = await fakeAnalysis(page, { firstReview: true });
  fake.results = sampleResults(sample);
  await importOne(page, /☖/);
  await button(page, "解析する").click();
  await expect(button(page, "中止")).toBeVisible();
  await entry(page).click();
  await expect(
    page.getByText("解析が終わると、印の付いた手がここに並びます。"),
  ).toBeVisible();
  fake.complete = true;
  await expect(
    page.getByRole("heading", { name: "はじめての解析ができました" }),
  ).toBeVisible();
  // 案内は別ウィンドウ。一覧が残ると重なる（Web では「見てみる」を押せない）ので、先に閉じる
  await expect(page.getByRole("heading", { name: /^勝負所/ })).toHaveCount(0);
  await button(page, "見てみる").click();
  const first = startPly(pointsFor(record, sampleResults(sample), Color.WHITE));
  expect(first).toBeGreaterThan(30);
  await expect(
    page.getByRole("img", { name: `${first}手目の盤面`, exact: true }),
  ).toBeVisible();
  expect(fake.errors).toEqual([]);
});

test("勝負所の一覧：バックアップから復元した途中までの結果を、解析済みとして数えない", async ({
  page,
}) => {
  const fake = await fakeAnalysis(page);
  await page.goto("/");
  await button(page, "見本の対局で試してみる").click();
  await expect(entry(page)).toHaveAccessibleName(/^勝負所の一覧、[1-9]\d*手$/);
  await button(page, "戻る").click();
  // 復元した途中結果と同じ形にする：85手の対局の20手目までと partial
  await page.evaluate(async () => {
    const require = (globalThis as any).__r;
    const entry = [...require.getModules().entries()].find(
      ([, m]: any) =>
        m.verboseName === "node_modules/expo-sqlite/build/index.js",
    ) as any;
    const db = await require(entry[0]).openDatabaseAsync("kifumate.db");
    const row = await db.getFirstAsync("SELECT * FROM analyses");
    const a = JSON.parse(row.document);
    a.saved.results = a.saved.results.slice(0, 21);
    a.saved.partial = true;
    await db.runAsync(
      "UPDATE analyses SET document=? WHERE game_id=?",
      JSON.stringify(a),
      row.game_id,
    );
  });
  await page.reload();
  await page.getByText("サンプル", { exact: true }).click();
  await expect(page.getByRole("img", { name: /の盤面$/ })).toBeVisible();
  await expect(entry(page)).toHaveAccessibleName("勝負所の一覧");
  await entry(page).click();
  await expect(
    page.getByRole("heading", { name: "勝負所", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText(
      /途中までの結果だけを復元しています。\s*解析し直すと、印の付いた手がここに並びます。/,
    ),
  ).toBeVisible();
  await expect(page.getByText(/印の付いた手はありませんでした/)).toHaveCount(0);
  expect(fake.errors).toEqual([]);
});

async function openSavedGame(page: Page) {
  await importOne(page, /☖/);
  await seedSavedAnalysis(page, {
    ...analysisInput(record),
    mode: "precise",
    results: sampleResults(sample),
    jobId: "old-precise",
  });
  await page.reload();
  await expect(entry(page)).toHaveAccessibleName(/^勝負所の一覧、\d+手$/);
}

test("勝負所の各手から深く読む：有料はその手を指す前の局面へ移り、保持中・休止中の解析をその場で開始・再開する", async ({
  page,
}) => {
  const fake = await fakeAnalysis(page);
  await openSavedGame(page);
  const deep = (ply: number) =>
    page.getByRole("button", {
      name: `${ply}手目を指す前の局面を深く読む`,
      exact: true,
    });
  const board = (ply: number) =>
    page.getByRole("img", { name: `${ply}手目の盤面`, exact: true });

  await entry(page).click();
  await deep(54).click();
  await expect(page.getByRole("heading", { name: /^勝負所/ })).toHaveCount(0);
  // 代わりの手を比べられるように、悪手を指す前の局面を読む
  await expect(board(53)).toBeVisible();
  await expect(page.getByText("54手目 △1五角 を指す前の局面")).toBeVisible();
  await expect.poll(() => fake.rt.requests.length).toBe(1);
  expect(fake.rt.requests[0]).toMatchObject({
    method: "POST",
    input: { hold: true },
  });
  expect(fake.rt.requests[0]!.input.moves).toHaveLength(53);
  expect(fake.rt.requests[0]!.input.moves.at(-1)).toBe(
    sample.positions[53].move.usi,
  );
  await expect(page.getByText("深く読んだ結果（深さ10）")).toBeVisible();

  // 保持中に別の行を押すと、新しいPOSTではなくその局面へのPUTになる。
  fake.rt.status = "paused";
  await entry(page).click();
  // いま読んでいる手の行を強調する
  await expect(
    page.getByRole("button", { name: /^54手目 △1五角/ }),
  ).toHaveAttribute("aria-selected", "true");
  await deep(44).click();
  await expect(board(43)).toBeVisible();
  await expect.poll(() => fake.rt.requests.length).toBe(2);
  expect(fake.rt.requests[1]).toMatchObject({
    method: "PUT",
    input: { hold: true },
  });
  expect(fake.rt.requests[1]!.input.moves).toHaveLength(43);
  expect(fake.rt.requests[1]!.input.moves.at(-1)).toBe(
    sample.positions[43].move.usi,
  );
  await expect(page.getByText("休止中", { exact: true })).toBeVisible();

  // 同じ局面で休止中なら、その行の深く読むから再開できる。
  fake.rt.status = "ready";
  await entry(page).click();
  await deep(44).click();
  await expect.poll(() => fake.rt.requests.length).toBe(3);
  expect(fake.rt.requests[2]).toMatchObject({
    method: "PUT",
    input: { hold: true },
  });
  expect(fake.rt.requests[2]!.input.moves).toHaveLength(43);
  await expect(page.getByText("休止中", { exact: true })).toHaveCount(0);

  // 通信失敗で局面を保持したままでも、同じ行から再試行できる。
  fake.online = false;
  await entry(page).click();
  await deep(54).click();
  await expect(button(page, "もう一度試す")).toBeVisible();
  fake.online = true;
  await entry(page).click();
  await deep(54).click();
  await expect(page.getByText("深く読んだ結果（深さ10）")).toBeVisible();
  expect(fake.rt.requests.at(-1)?.input.moves).toHaveLength(53);
  expect(fake.rt.requests.at(-1)?.input.hold).toBe(true);
  // 1手進めると、その手を指した局面を読み、説明は消える
  await button(page, "1手進む").click();
  await expect(board(54)).toBeVisible();
  await expect.poll(() => fake.rt.requests.at(-1)?.input.moves.length).toBe(54);
  await expect(page.getByText(/を指す前の局面$/)).toHaveCount(0);
  expect(fake.errors).toEqual([]);
});

test("勝負所の各手から深く読む：無料はシートを閉じて有料案内を開き、局面を動かさず解析しない", async ({
  page,
}) => {
  const fake = await fakeAnalysis(page);
  fake.paid = false;
  await openSavedGame(page);
  const before = await page
    .getByRole("img", { name: /の盤面$/ })
    .getAttribute("aria-label");
  await entry(page).click();
  await page
    .getByRole("button", {
      name: "54手目を指す前の局面を深く読む",
      exact: true,
    })
    .click();
  await expect(page.getByRole("heading", { name: /^勝負所/ })).toHaveCount(0);
  await expect(
    page.getByText("リアルタイム解析は、有料プランで使えます"),
  ).toBeVisible();
  await expect(page.getByRole("img", { name: /の盤面$/ })).toHaveAttribute(
    "aria-label",
    before!,
  );
  expect(fake.rt.requests).toHaveLength(0);
  await button(page, "閉じる").click();
  expect(fake.errors).toEqual([]);
});

test("勝負所の各手から深く読む：権利確認中に押して無料と分かったら案内を開き、POSTしない", async ({
  page,
}) => {
  const fake = await fakeAnalysis(page);
  fake.paid = false;
  let releaseEntitlement!: () => void;
  let releaseRealtime!: () => void;
  const entitlementGate = new Promise<void>((resolve) => {
    releaseEntitlement = resolve;
  });
  const realtimeGate = new Promise<void>((resolve) => {
    releaseRealtime = resolve;
  });
  await page.route("**/v1/entitlements", async (route) => {
    if (route.request().method() === "GET") await entitlementGate;
    await route.fallback();
  });
  await page.route("**/v1/realtime", async (route) => {
    if (route.request().method() === "GET") await realtimeGate;
    await route.fallback();
  });
  await openSavedGame(page);
  await entry(page).click();
  await page
    .getByRole("button", {
      name: "54手目を指す前の局面を深く読む",
      exact: true,
    })
    .click();
  await expect(button(page, "終了")).toBeVisible();
  await expect(
    page.getByRole("img", { name: "53手目の盤面", exact: true }),
  ).toBeVisible();
  releaseEntitlement();
  releaseRealtime();
  await expect(
    page.getByText("リアルタイム解析は、有料プランで使えます"),
  ).toBeVisible();
  expect(fake.rt.requests).toHaveLength(0);
  expect(fake.errors).toEqual([]);
});
