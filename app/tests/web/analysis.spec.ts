import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { analysisInput, readingText } from "../../src/analysis/display";
import { Record as ShogiRecord } from "tsshogi";
import { readKif, writeKif } from "../../src/core/kif";
import { fakeAnalysis, makeResults } from "../helpers/fake-analysis";
import {
  seedAnalysisDocument,
  seedSavedAnalysis,
} from "../helpers/seed-saved-analysis";
const kif = readFileSync("tests/fixtures/standard.kif", "utf8");
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
async function storedQuotaPaid(p: Page) {
  return p.evaluate(async () => {
    const require = (globalThis as any).__r;
    const entry = [...require.getModules().entries()].find(
      ([, m]: any) =>
        m.verboseName === "node_modules/expo-sqlite/build/index.js",
    ) as any;
    if (!entry) throw new Error("検証にはMetroの開発バンドルが必要です");
    const db = await require(entry[0]).openDatabaseAsync("kifumate.db");
    const row = await db.getFirstAsync(
      "SELECT value FROM analysis_meta WHERE key='quota'",
    );
    return row ? JSON.parse(row.value).paid : null;
  });
}
async function importOne(p: Page, source = kif) {
  await p.goto("/");
  await button(p, "棋譜を取り込む").click();
  await p.getByRole("textbox", { name: "KIF形式の棋譜" }).fill(source);
  await p.getByRole("radio", { name: "自分ではない" }).click();
  await button(p, "保存だけする").click();
  await expect(p.getByText("開始局面", { exact: true })).toBeVisible();
}
test("解析依頼・進行・通信断・再起動・別画面の完了通知・オフライン保存済みstd結果", async ({
  page,
}) => {
  const fake = await fakeAnalysis(page);
  await importOne(page);
  await expect(page.getByText(/今日の残り 10\/10局/)).toBeVisible();
  await button(page, "解析する").click();
  await expect(button(page, "中止")).toBeVisible();
  await expect.poll(() => fake.requests[0]?.mode).toBe("std");
  expect(Object.keys(fake.requests[0]!).sort()).toEqual([
    "initial",
    "mode",
    "moves",
  ]);
  fake.next = 3;
  await expect(page.getByText("2 / 5手", { exact: true })).toBeVisible();
  fake.online = false;
  await expect(page.getByText("中断中", { exact: true }).first()).toBeVisible();
  await button(page, "1手進む").click();
  await expect(page.getByText("+25").first()).toBeVisible();
  fake.online = true;
  await page.reload();
  await expect(button(page, "中止")).toBeVisible();
  await expect(page.getByText("中断中", { exact: true })).toHaveCount(0);
  await button(page, "戻る").click();
  fake.complete = true;
  await expect(
    page.getByText("対局の解析が終わりました", { exact: true }),
  ).toBeVisible();
  await button(page, "開く").click();
  await expect(button(page, "最善")).toBeVisible();
  await expect(button(page, "2位")).toHaveCount(0);
  await expect(button(page, "3位")).toHaveCount(0);
  await expect(button(page, "2位・3位")).toHaveCount(0);
  await expect(page.getByText(/今日の残り/)).toHaveCount(0);
  fake.online = false;
  await page.reload();
  await expect(button(page, "最善")).toBeVisible();
  await button(page, "本譜を1手進める").click();
  await expect(page.getByText("1手目", { exact: true })).toBeVisible();
  expect(fake.errors).toEqual([]);
});
test("旧保存の精密・深読み結果は複数候補とグラフを保ち、オフライン再起動後も閲覧できる", async ({
  page,
}) => {
  const sample = JSON.parse(
    readFileSync("../mock/data/sample-game-2.json", "utf8"),
  );
  const record = new ShogiRecord();
  for (const { move } of sample.positions.slice(1, 34))
    record.append(record.position.createMoveByUSI(move.usi)!);
  const fake = await fakeAnalysis(page, { firstReview: true });
  await importOne(page, writeKif(record));
  const input = analysisInput(record);
  const shallow = makeResults({ ...input, mode: "precise" });
  await seedSavedAnalysis(page, {
    ...input,
    mode: "precise",
    results: shallow,
    jobId: "old-precise",
  });
  await page.reload();
  // 保存済みの旧精密結果は3候補をそのまま切り替えられる
  await expect(button(page, "2位")).toBeVisible();
  await expect(button(page, "3位")).toBeVisible();
  await button(page, "3位").click();
  await expect(page.getByLabel(/勝率/).first()).toBeVisible();
  await button(page, "棋譜を開く").click();
  await page.getByRole("button", { name: /^30 / }).click();
  await button(page, "閉じる").click();
  const graph = page.getByRole("slider", { name: /形勢グラフ/ });
  const path = graph.locator(
    'path[stroke-width="2"][fill="none"][stroke-linejoin="round"]',
  );
  const shallowPath = await path.getAttribute("d");
  await expect(page.getByText("深く読んだ局面", { exact: true })).toHaveCount(0);
  const deep = shallow.map((r) =>
    r.ply === 30 || r.ply === 31
      ? {
          ...r,
          deep: {
            ...r,
            score: { kind: "cp" as const, value: 1650 },
            candidates: r.candidates.slice(0, 1),
          },
        }
      : r,
  );
  await seedSavedAnalysis(page, {
    ...input,
    mode: "precise",
    results: deep,
    jobId: "old-precise",
  });
  await page.reload();
  await button(page, "棋譜を開く").click();
  await page.getByRole("button", { name: /^30 / }).click();
  await button(page, "閉じる").click();
  await expect(page.getByText("深く読んだ局面", { exact: true })).toBeVisible();
  await expect(page.getByText("+1650", { exact: true })).toBeVisible();
  await expect(path).not.toHaveAttribute("d", shallowPath!);
  await button(page, "1手戻る").click();
  await expect(
    page.getByText("深く読んだ局面", { exact: true }),
  ).not.toBeVisible();
  fake.online = false;
  await page.reload();
  await button(page, "棋譜を開く").click();
  await page.getByRole("button", { name: /^30 / }).click();
  await button(page, "閉じる").click();
  await expect(page.getByText("深く読んだ局面", { exact: true })).toBeVisible();
  await expect(page.getByText("+1650", { exact: true })).toBeVisible();
  expect(fake.errors).toEqual([]);
});
test("悪手の推奨手リンクは、片側に深読みがあっても判定に使った候補・読み筋・矢印を示す", async ({
  page,
}) => {
  const sample = JSON.parse(
    readFileSync("../mock/data/sample-game-2.json", "utf8"),
  );
  const record = new ShogiRecord();
  for (const { move } of sample.positions.slice(1, 34))
    record.append(record.position.createMoveByUSI(move.usi)!);
  const fake = await fakeAnalysis(page);
  const results = makeResults({
    ...analysisInput(record),
    mode: "precise",
  });
  const before = results[30]!;
  const shallow = before.candidates[1]!;
  const deep = { ...before.candidates[2]!, rank: 1 };
  record.goto(30);
  const [shallowText] = readingText(record.position, [shallow.move!]);
  const [deepText] = readingText(record.position, [deep.move!]);
  const next = record.position.clone();
  next.doMove(next.createMoveByUSI(shallow.move!)!);
  const reply = makeResults({ initial: next.sfen, moves: [], mode: "std" })[0]!
    .candidates[0]!.move!;
  const [replyText] = readingText(next, [reply]);
  results[30] = {
    ...before,
    score: { kind: "cp", value: 1200 },
    candidates: [{ ...shallow, rank: 1, pv: [shallow.move!, reply] }],
    deep: { ...before, candidates: [deep] },
  };
  results[31]!.score = { kind: "cp", value: -1200 };
  fake.results = results;
  fake.complete = true;
  await importOne(page, writeKif(record));
  await button(page, "解析する").click();
  const link = page.getByRole("button", {
    name: `最善は ${shallowText} ›`,
    exact: true,
  });
  const arrow = page
    .getByRole("img", { name: "30手目の盤面", exact: true })
    .locator('line[stroke="#19C6A5"][stroke-width="15"]');
  await expect(link).toBeVisible();
  await button(page, "1手戻る").click();
  await expect(page.getByText(deepText!, { exact: true })).toBeVisible();
  const deepArrow = await arrow.evaluate((node) => node.outerHTML);
  await button(page, "1手進む").click();
  await link.click();
  await expect(page.getByText(shallowText!, { exact: true })).toBeVisible();
  await expect(page.getByText(replyText!, { exact: true })).toBeVisible();
  expect(await arrow.evaluate((node) => node.outerHTML)).not.toBe(deepArrow);
  await button(page, "この手を盤で試す").click();
  await button(page, "リアルタイム解析 オン").click();
  await expect(page.getByText(replyText!, { exact: true })).toBeVisible();
});
test("中止の確認・解析待ちの取り消し・上限と設定・失敗後の再依頼", async ({
  page,
}) => {
  const fake = await fakeAnalysis(page);
  await importOne(page);
  await button(page, "解析する").click();
  await button(page, "中止").click();
  await expect(page.getByText("解析を中止しますか")).toBeVisible();
  await button(page, "続ける").click();
  expect(fake.cancel).toBe(0);
  await button(page, "中止").click();
  await button(page, "中止する").click();
  await expect(button(page, "解析する")).toBeVisible();
  expect(fake.cancel).toBe(1);
  fake.status = "queued";
  await button(page, "解析する").click();
  await expect(
    page.getByText("解析待ち", { exact: true }).first(),
  ).toBeVisible();
  await button(page, "やめる").click();
  await expect(button(page, "解析する")).toBeVisible();
  expect(fake.cancel).toBe(2);
  fake.status = "failed";
  await button(page, "解析する").click();
  await expect(
    page.getByText("解析を終えられませんでした", { exact: true }).first(),
  ).toBeVisible();
  fake.status = "running";
  await button(page, "もう一度").click();
  await expect(button(page, "中止")).toBeVisible();
  await button(page, "中止").click();
  await button(page, "中止する").click();
  fake.paid = false;
  fake.dailyRemaining = 0;
  fake.ticketRemaining = 0;
  await button(page, "戻る").click();
  await page.reload();
  await page.getByRole("tab", { name: /設定/ }).click();
  await expect(page.getByLabel("今日の残り 0/1局", { exact: true })).toBeVisible();
  await expect(
    page.getByLabel("解析チケット 残り0/5枚", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/毎月1日0時（日本時間）/)).toBeVisible();
  await expect(
    page.getByText(/今日の解析枠と解析チケットを使い切りました/),
  ).toBeVisible();
  await expect(page.getByText(/次のリセット/)).toBeVisible();
  await expect(button(page, "有料プランを見る")).toBeVisible();
  expect(fake.errors).toEqual([]);
});
test("無料の上限は解析パネルと対局画面でも次回リセットと有料プラン案内を出し、日次枠0でもチケットがあれば解析できる", async ({
  page,
}) => {
  const fake = await fakeAnalysis(page);
  fake.paid = false;
  fake.dailyRemaining = 0;
  fake.ticketRemaining = 2;
  await importOne(page);
  await expect(
    page.getByText(/今日の残り 0\/1局\s+解析チケット 残り2\/5枚/),
  ).toBeVisible();
  await expect(page.getByText(/解析チケットを1枚使います/)).toBeVisible();
  await button(page, "解析する").click();
  await expect(button(page, "中止")).toBeVisible();
  await button(page, "中止").click();
  await button(page, "中止する").click();
  fake.ticketRemaining = 0;
  await page.reload();
  await expect(
    page.getByText("今日の残り 0/1局", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/次のリセット：日次/)).toBeVisible();
  await button(page, "有料プランを見る").click();
  await expect(page).toHaveURL(/\/plan$/);
  // 上限中の再読込後は新しい解析POSTを送らない。
  expect(fake.requests).toHaveLength(1);
  expect(fake.errors).toEqual([]);
});
test("通信復帰後のダイアログから再試行すると古いoffline状態に戻らず依頼できる", async ({
  page,
}) => {
  const fake = await fakeAnalysis(page);
  await importOne(page);
  fake.online = false;
  await page.reload();
  await expect(
    page.getByText("通信できません。つながると解析できます", { exact: true }),
  ).toBeVisible();
  await button(page, "解析する").click();
  await expect(
    page.getByRole("heading", { name: "通信できません" }),
  ).toBeVisible();
  fake.online = true;
  await button(page, "もう一度試す").click();
  await expect.poll(() => fake.requests.length).toBe(1);
  await expect(button(page, "中止")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "通信できません" }),
  ).toHaveCount(0);
});
test("通信復帰後のオフライン再試行は同期後の残数と最新の権利で上限を判定し、POSTしない", async ({
  page,
}) => {
  const fake = await fakeAnalysis(page);
  await importOne(page);
  await expect(page.getByText(/今日の残り 10\/10局/)).toBeVisible();
  // 通信断の間に招待が取り消され、無料の日次枠もチケットも尽きた。
  fake.paid = false;
  fake.dailyRemaining = 0;
  fake.ticketRemaining = 0;
  fake.online = false;
  await page.reload();
  await expect(
    page.getByText("通信できません。つながると解析できます", { exact: true }),
  ).toBeVisible();
  await button(page, "解析する").click();
  await expect(
    page.getByRole("heading", { name: "通信できません" }),
  ).toBeVisible();
  fake.online = true;
  await button(page, "もう一度試す").click();
  const dialog = page.getByRole("alert");
  await expect(
    dialog.getByRole("heading", {
      name: "今日の解析枠と解析チケットを使い切りました",
    }),
  ).toBeVisible();
  await expect(dialog.getByText(/次のリセット：日次/)).toBeVisible();
  await expect(dialog.getByText(/有料プランなら1日10局使えます/)).toBeVisible();
  expect(fake.requests).toHaveLength(0);
  await dialog.getByRole("button", { name: "有料プランを見る" }).click();
  await expect(page).toHaveURL(/\/plan$/);
});

test("確認ダイアログ中の更新後は古い回数クロージャでPOSTせず、最新の上限案内を出す", async ({
  page,
}) => {
  const fake = await fakeAnalysis(page);
  await importOne(page);
  await expect(page.getByText(/今日の残り 10\/10局/)).toBeVisible();
  await seedAnalysisDocument(page, null, {
    ...analysisInput(readKif(kif)),
    firstSentAt: Date.now() - 8 * 86400000,
    job: null,
    results: [],
    cancel: false,
  });
  await page.reload();
  await expect(button(page, "依頼を確認")).toBeVisible();
  await button(page, "依頼を確認").click();
  const confirm = page.getByRole("heading", {
    name: "前回の依頼の結果が分かりません",
  });
  await expect(confirm).toBeVisible();
  // ダイアログを開いたまま、招待取消と上限到達を前面復帰の同期で反映する。
  fake.paid = false;
  fake.dailyRemaining = 0;
  fake.ticketRemaining = 0;
  const quota = page.waitForResponse(
    (response) =>
      response.url().endsWith("/v1/quota") &&
      response.request().method() === "GET" &&
      response.ok(),
  );
  const checked = page.waitForResponse(
    (response) =>
      response.url().endsWith("/v1/entitlements") &&
      response.request().method() === "GET" &&
      response.ok(),
  );
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "hidden",
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "visible",
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await Promise.all([quota, checked]);
  await expect.poll(() => storedQuotaPaid(page)).toBe(false);
  await expect(confirm).toBeVisible();
  await button(page, "もう一度解析する").click();
  const dialog = page.getByRole("alert");
  await expect(
    dialog.getByRole("heading", {
      name: "今日の解析枠と解析チケットを使い切りました",
    }),
  ).toBeVisible();
  await expect(dialog.getByText(/次のリセット：日次/)).toBeVisible();
  await expect(dialog.getByText(/有料プランなら1日10局使えます/)).toBeVisible();
  expect(fake.requests).toHaveLength(0);
  await dialog.getByRole("button", { name: "有料プランを見る" }).click();
  await expect(page).toHaveURL(/\/plan$/);
});

test("観戦棋譜の反転でも先後と勝率・グラフ・候補の基準は変わらず矢印だけ盤に追従する", async ({
  page,
}) => {
  const fake = await fakeAnalysis(page);
  await importOne(page);
  fake.complete = true;
  // 最初のPOST本文から合法な候補を作り、開始局面の評価だけをはっきりした先手有利にする。
  fake.results = makeResults(analysisInput(readKif(kif)));
  fake.results[0]!.score = { kind: "cp", value: 1200 };
  await button(page, "解析する").click();
  await expect(button(page, "最善")).toBeVisible();
  await expect(page.getByText("先手 88%", { exact: true })).toBeVisible();
  const graph = page.getByRole("slider", { name: /形勢グラフ/ });
  const graphBefore = await graph.innerHTML();
  const arrow = page
    .getByRole("img", { name: "開始局面の盤面", exact: true })
    .locator('line[stroke="#19C6A5"][stroke-width="15"]');
  expect(Number(await arrow.getAttribute("y2"))).toBeLessThan(
    Number(await arrow.getAttribute("y1")),
  );
  await button(page, "この対局のメニュー").click();
  await button(page, "盤の向きを変える").click();
  await expect(page.getByText("先手 88%", { exact: true })).toBeVisible();
  await expect(page.getByText("12% 後手", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("img", { name: "先手の勝率 88%", exact: true }),
  ).toBeVisible();
  expect(await graph.innerHTML()).toBe(graphBefore);
  await expect(page.getByText("▲7六歩", { exact: true })).toBeVisible();
  expect(Number(await arrow.getAttribute("y2"))).toBeGreaterThan(
    Number(await arrow.getAttribute("y1")),
  );
  await button(page, "この対局のメニュー").click();
  await button(page, "対局情報").click();
  await page.getByRole("radio", { name: "☗ つばめ" }).click();
  await expect(page.getByRole("radio", { name: "☗ つばめ" })).toBeChecked();
  await button(page, "戻る").click();
  await expect(page.getByText("あなた 88%", { exact: true })).toBeVisible();
  expect(Number(await arrow.getAttribute("y2"))).toBeLessThan(
    Number(await arrow.getAttribute("y1")),
  );
  await button(page, "この対局のメニュー").click();
  await expect(button(page, "盤の向きを変える")).toHaveCount(0);
});
test("応答不明から7日経った依頼は自動再送せず、確認してからだけ新しく依頼する", async ({
  page,
}) => {
  const fake = await fakeAnalysis(page);
  await importOne(page);
  await page.clock.pauseAt(new Date());
  fake.loseCreateResponse = true;
  await button(page, "解析する").click();
  await expect(page.getByText("中断中", { exact: true }).first()).toBeVisible();
  const sent = fake.requests.length;
  await page.clock.setSystemTime(new Date(Date.now() + 7 * 86400000));
  await page.reload();
  await page.clock.resume();
  await expect(button(page, "依頼を確認")).toBeVisible();
  expect(fake.requests.length).toBe(sent);
  await button(page, "依頼を確認").click();
  await expect(
    page.getByRole("heading", { name: "前回の依頼の結果が分かりません" }),
  ).toBeVisible();
  await button(page, "やめる").click();
  expect(fake.requests.length).toBe(sent);
  await button(page, "依頼を確認").click();
  fake.loseCreateResponse = false;
  await button(page, "もう一度解析する").click();
  await expect.poll(() => fake.requests.length).toBe(sent + 1);
  await expect(button(page, "中止")).toBeVisible();
});
test("std依頼の応答喪失後に失効しても、再起動で結果を回収して無料で読める", async ({
  page,
}) => {
  const fake = await fakeAnalysis(page);
  fake.loseCreateResponse = true;
  await page.clock.install();
  await importOne(page);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1500));
  await button(page, "解析する").click();
  await expect.poll(() => fake.requests.length).toBe(1);
  await expect(page.getByText("中断中", { exact: true }).first()).toBeVisible();
  fake.paid = false;
  fake.loseCreateResponse = false;
  fake.complete = true;
  await page.reload();
  await page.clock.resume();
  await expect(button(page, "最善")).toBeVisible();
  expect(fake.requests).toHaveLength(2);
  expect(fake.requests[1]).toEqual(fake.requests[0]);
  await button(page, "戻る").click();
  await page.getByRole("tab", { name: /設定/ }).click();
  await expect(page.getByText("無料プラン", { exact: true })).toBeVisible();
  await expect(page.getByLabel("今日の残り 1/1局", { exact: true })).toBeVisible();
  expect(fake.errors).toEqual([]);
});
test("初回の誘導・途中から向き直るゲージと視差軽減", async ({ page }) => {
  const fake = await fakeAnalysis(page, { firstReview: true });
  await importOne(page);
  fake.results = makeResults(analysisInput(readKif(kif)));
  fake.results[0]!.score = { kind: "cp", value: 1200 };
  fake.results[1]!.score = { kind: "cp", value: -1200 };
  await button(page, "解析する").click();
  await button(page, "1手進む").click();
  await button(page, "この対局のメニュー").click();
  await button(page, "この棋譜を削除").click();
  const removeDialog = page.getByRole("heading", {
    name: "この棋譜を削除しますか",
  });
  await expect(removeDialog).toBeVisible();
  fake.complete = true;
  // 候補が出た後も、先に開いた確認は利用者が閉じるまで維持する。
  await expect(page.getByText("最善", { exact: true })).toBeAttached();
  await expect(removeDialog).toBeVisible();
  await expect(button(page, "見てみる")).toHaveCount(0);
  await button(page, "やめる").click();
  await expect(
    page.getByRole("heading", { name: "はじめての解析ができました" }),
  ).toBeVisible();
  await button(page, "見てみる").click();
  await expect(page.getByRole("img", { name: "開始局面の盤面" })).toBeVisible();
  const track = page.getByRole("img", { name: /先手の勝率/ });
  await expect(track).toHaveAccessibleName("先手の勝率 88%");
  await page.waitForFunction(
    () =>
      document.querySelector<HTMLElement>('[aria-label="先手の勝率 88%"] > div')
        ?.style.width === "88%",
  );
  const samples = await page.evaluate(async () => {
    const find = (name: string) =>
      document.querySelector<HTMLElement>(`[aria-label="${name}"]`)!;
    const width = () =>
      parseFloat(
        document.querySelector<HTMLElement>('[aria-label^="先手の勝率"] > div')!
          .style.width,
      );
    const frames = (test: () => boolean) =>
      new Promise<void>((resolve, reject) => {
        const end = performance.now() + 1000;
        const tick = () =>
          test()
            ? resolve()
            : performance.now() > end
              ? reject(Error("幅が更新されません"))
              : requestAnimationFrame(tick);
        tick();
      });
    find("1手進む").click();
    await frames(
      () => !!find("先手の勝率 12%") && width() < 80 && width() > 25,
    );
    const before = width();
    find("1手戻る").click();
    await frames(() => !!find("先手の勝率 88%"));
    const reversed = width();
    await frames(() => width() === 88);
    return { before, reversed };
  });
  expect(samples.reversed).toBeGreaterThan(12);
  expect(samples.reversed).toBeLessThan(88);
  expect(Math.abs(samples.reversed - samples.before)).toBeLessThan(25);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await button(page, "1手進む").click();
  await expect(track).toHaveAccessibleName("先手の勝率 12%");
  expect(
    await track
      .locator(":scope > div")
      .first()
      .evaluate((node: HTMLElement) => node.style.width),
  ).toBe("12%");
  await button(page, "最後へ").click();
  const end = page.getByRole("img", { name: "先手の勝ち", exact: true });
  await expect(end.locator(":scope > div").first()).toHaveAttribute(
    "style",
    /width: 100%/,
  );
  await page.reload();
  await expect(button(page, "最善")).toBeVisible();
  await expect(button(page, "見てみる")).toHaveCount(0);
});
