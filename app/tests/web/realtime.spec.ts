import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import {
  analysisInput,
  graphScale,
  readingText,
} from "../../src/analysis/display";
import { readKif } from "../../src/core/kif";
import { fakeAnalysis, makeResults } from "../helpers/fake-analysis";
import { seedSavedAnalysis } from "../helpers/seed-saved-analysis";
const kif = readFileSync("tests/fixtures/standard.kif", "utf8");
const rtResult = (
  ply: number,
  depth: number,
  candidates: { move: string; score: number; pv: string[] }[],
) => ({
  ply,
  depth,
  score: { kind: "cp" as const, value: candidates[0]?.score ?? 0 },
  candidates: candidates.map((c, i) => ({
    rank: i + 1,
    depth,
    move: c.move,
    score: { kind: "cp" as const, value: c.score },
    pv: c.pv,
  })),
  mate: null,
});
const realtimeTabs = (page: Page) => (name: string) =>
  page.getByRole("tab", { name: `リアルタイム ${name}`, exact: true });
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const move = async (p: Page, f: number, from: number, to: number) => {
  await p.getByTestId(`square-${f}-${from}`).click();
  await p.getByTestId(`square-${f}-${to}`).click();
};
const graphOf = (p: Page) => p.getByRole("slider", { name: /形勢グラフ/ });
/** グラフに描かれたもの。属性の並び順は、結果より先にグラフが出たかどうかで変わるので、そろえて比べる */
const drawing = (p: Page) =>
  graphOf(p).evaluate((el) =>
    [...el.querySelectorAll("*")]
      .map((e) =>
        [
          e.tagName,
          ...[...e.attributes].map((a) => `${a.name}=${a.value}`).sort(),
          e.children.length ? "" : e.textContent,
        ].join(" "),
      )
      .join("\n"),
  );
/** グラフの線が通る点の数。値のある局面の数と同じになる */
const linePoints = async (p: Page) =>
  (
    (await graphOf(p)
      .locator('path[fill="none"][stroke-linecap="round"]')
      .first()
      .getAttribute("d")) ?? ""
  ).split(/[ML]/).length - 1;
/** グラフの中での手数の位置。余白は graph.tsx の padL・padR と同じ */
async function plyOnGraph(
  p: Page,
  total: number,
  branch?: { base: number; count: number },
) {
  const box = (await graphOf(p).boundingBox())!;
  const scale = graphScale(total, 35, box.width - 10, branch);
  return (ply: number) => ({
    x: box.x + scale.x(ply),
    y: box.y + box.height / 2,
  });
}
async function open(p: Page) {
  await p.goto("/");
  await button(p, "棋譜を取り込む").click();
  await p.getByRole("textbox", { name: "KIF形式の棋譜" }).fill(kif);
  await p.getByRole("radio", { name: "自分ではない" }).click();
  await button(p, "保存だけする").click();
  await expect(p.getByText("開始局面", { exact: true })).toBeVisible();
}
test("分岐の準備・連続局面・休止再開・オフ・本譜復帰・画面離脱・背景で停止", async ({
  page,
}) => {
  const fake = await fakeAnalysis(page);
  fake.rt.status = "preparing";
  fake.rt.idleMs = 10;
  await open(page);
  await move(page, 2, 7, 6);
  await expect(page.getByText("準備中", { exact: true })).toBeVisible();
  fake.rt.status = "analyzing";
  await expect(
    page.getByText("この局面の評価値と最善手を調べています"),
  ).toBeVisible();
  fake.rt.status = "ready";
  await expect(button(page, "この手を盤で試す")).toBeVisible();
  await move(page, 3, 3, 4);
  await move(page, 2, 6, 5);
  await expect.poll(() => fake.rt.requests.at(-1)?.input.moves.length).toBe(3);
  expect(fake.rt.requests.at(-1)?.sequence).toBe(2);
  expect(Object.keys(fake.rt.requests[0]!.input).sort()).toEqual([
    "initial",
    "moves",
  ]);
  fake.rt.status = "paused";
  await expect(button(page, "リアルタイム解析 オン、休止中")).toBeVisible();
  fake.rt.status = "preparing";
  await move(page, 8, 3, 4);
  await expect(page.getByText("準備中", { exact: true })).toBeVisible();
  fake.rt.status = "ready";
  await expect(button(page, "この手を盤で試す")).toBeVisible();
  await button(page, "リアルタイム解析 オン").click();
  await expect.poll(() => fake.rt.stops).toBe(1);
  await expect(
    page.getByText("リアルタイム解析はオフ", { exact: true }).first(),
  ).toBeVisible();
  await button(page, "オンにする").click();
  expect(fake.rt.requests).toHaveLength(4); // オンだけでは課金を開始しない。
  await move(page, 2, 5, 4);
  await expect.poll(() => fake.rt.requests.length).toBe(5);
  await button(page, "本譜に戻る").first().click();
  await expect.poll(() => fake.rt.stops).toBe(2);
  await move(page, 2, 7, 6);
  await expect.poll(() => fake.rt.requests.length).toBe(6);
  await button(page, "この対局のメニュー").click();
  await button(page, "対局情報").click();
  await expect.poll(() => fake.rt.stops).toBe(3);
  await button(page, "戻る").click();
  await expect.poll(() => fake.rt.requests.length).toBe(7);
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "hidden",
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect.poll(() => fake.rt.stops).toBe(4);
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "visible",
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect.poll(() => fake.rt.requests.length).toBe(8);
  expect(fake.errors).toEqual([]);
});
test("無料の鍵案内・通信なし再試行・残りわずか・月上限と更新日時", async ({
  page,
}) => {
  const fake = await fakeAnalysis(page);
  fake.paid = false;
  await open(page);
  await move(page, 2, 7, 6);
  await button(page, "リアルタイム解析 有料プラン").click();
  await expect(
    page.getByText("リアルタイム解析は、有料プランで使えます"),
  ).toBeVisible();
  expect(fake.rt.requests).toHaveLength(0);
  await button(page, "閉じる").click();
  await button(page, "本譜に戻る").first().click();
  fake.paid = true;
  await page.reload();
  await expect(button(page, "解析する")).toBeVisible();
  fake.online = false;
  await move(page, 2, 7, 6);
  await expect(button(page, "リアルタイム解析 通信なし")).toBeVisible();
  fake.online = true;
  fake.rt.low = true;
  fake.rt.remainingMs = 12 * 60000;
  await button(page, "もう一度試す").click();
  await expect(button(page, "リアルタイム解析 オン・残り12分")).toBeVisible();
  fake.rt.status = "limit";
  fake.rt.remainingMs = 0;
  await move(page, 3, 3, 4);
  await expect(button(page, "リアルタイム解析 残り0分")).toBeVisible();
  await button(page, "更新日").click();
  await expect(page.getByText(/次の更新：2026/)).toBeVisible();
  expect(fake.errors).toEqual([]);
});

test("結果を保持したまま月上限になっても、再開時期と更新日を別に案内する", async ({
  page,
}) => {
  const fake = await fakeAnalysis(page);
  fake.rt.idleMs = 10;
  await open(page);
  await move(page, 2, 7, 6);
  const candidate = button(page, "この手を盤で試す");
  await expect(candidate).toBeVisible();
  const requests = fake.rt.requests.length;
  fake.rt.status = "limit";
  fake.rt.remainingMs = 0;
  fake.rt.low = true;
  await expect(button(page, "リアルタイム解析 残り0分")).toBeVisible();
  await expect(candidate).toBeVisible();
  await expect(
    page.getByText("今月のリアルタイム解析は残り0分", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("月が変わると、また300分使えます", { exact: true }),
  ).toBeVisible();
  await button(page, "更新日").click();
  await expect(page.getByText(/次の更新：2026\/12\/1 0:00:00/)).toBeVisible();
  expect(fake.rt.requests.length).toBe(requests);
  expect(fake.errors).toEqual([]);
});

test("グラフで本譜へ飛ぶと解析を停止し、2手の分岐を一度だけ復元できる", async ({
  page,
}) => {
  const fake = await fakeAnalysis(page);
  await open(page);
  await move(page, 2, 7, 6);
  await move(page, 3, 3, 4);
  await expect.poll(() => fake.rt.requests.at(-1)?.input.moves.length).toBe(2);
  await expect.poll(() => linePoints(page)).toBe(2);
  // 分岐の線の先には、本譜の続きだけがある
  const mainEnd = (await plyOnGraph(page, 5, { base: 0, count: 2 }))(5);
  await page.mouse.click(mainEnd.x, mainEnd.y);
  await expect.poll(() => fake.rt.stops).toBe(1);
  await expect(
    page.getByRole("img", { name: "5手目の盤面", exact: true }),
  ).toBeVisible();
  const undo = button(page, "分岐に戻る");
  await button(page, "深く読む").click();
  await expect.poll(() => fake.rt.requests.at(-1)?.input.hold).toBe(true);
  await undo.click();
  await expect.poll(() => fake.rt.stops).toBe(2);
  await expect(
    page.getByRole("img", { name: "分岐2手目の盤面" }),
  ).toBeVisible();
  await expect(undo).toHaveCount(0);
  await expect
    .poll(() => fake.rt.requests.at(-1))
    .toMatchObject({
      method: "POST",
      input: { moves: ["2g2f", "3c3d"] },
    });
  expect(fake.rt.requests.at(-1)?.input.hold).toBeUndefined();
  await button(page, "1手戻る").click();
  await expect(
    page.getByRole("img", { name: "分岐1手目の盤面" }),
  ).toBeVisible();
  await page.mouse.click(mainEnd.x, mainEnd.y);
  await expect(undo).toBeVisible();
  await button(page, "戻る").click();
  await expect(page.getByRole("tab", { name: "棋譜" })).toBeVisible();
  await expect(undo).toHaveCount(0);
  await expect(page.getByText("本譜に戻りました", { exact: true })).toHaveCount(
    0,
  );
});

test("本譜では深く読むまで送信せず、結果・矢印・グラフを更新し、保存済みの候補は保つ。終えるとグラフも戻る", async ({
  page,
}) => {
  const fake = await fakeAnalysis(page);
  await open(page);
  fake.complete = true;
  await button(page, "解析する").click();
  await expect(button(page, "最善")).toBeVisible();
  await button(page, "1手進む").click();
  await button(page, "1手戻る").click();
  expect(fake.rt.requests).toHaveLength(0);
  const savedGraph = await drawing(page);
  const arrow = page
    .getByRole("img", { name: "開始局面の盤面", exact: true })
    .locator('line[stroke="#19C6A5"][stroke-width="15"]');
  const savedArrow = await arrow.getAttribute("x2");
  const result = {
    ply: 0,
    depth: 8,
    score: { kind: "cp", value: 50 } as const,
    candidates: [
      {
        rank: 1,
        depth: 8,
        move: "2g2f",
        score: { kind: "cp", value: 50 } as const,
        pv: ["2g2f", "8c8d"],
      },
    ],
    mate: null,
  };
  fake.rt.result = result;
  fake.rt.searching = true;
  await button(page, "深く読む").click();
  await expect(button(page, "終了")).toBeVisible();
  await expect(page.getByText("深く読んだ結果（深さ8）")).toBeVisible();
  await expect(page.getByText(/読み進めています/)).toBeVisible();
  // 初動の手が本譜と違っていても、リアルタイムの候補は1手だけ。
  await expect(page.getByRole("tab", { name: /^リアルタイム / })).toHaveCount(
    1,
  );
  await expect(arrow).not.toHaveAttribute("x2", savedArrow!);
  expect(fake.rt.requests[0]).toMatchObject({
    method: "POST",
    input: { moves: [], hold: true },
  });
  const deepGraph = await drawing(page);
  expect(deepGraph).not.toBe(savedGraph);
  fake.rt.result = {
    ...result,
    depth: 14,
    score: { kind: "cp", value: 77 },
    candidates: result.candidates.map((c) => ({
      ...c,
      score: { kind: "cp" as const, value: 77 },
    })),
  };
  await expect(page.getByText("深く読んだ結果（深さ14）")).toBeVisible();
  await expect(page.getByText(/2六歩.+77/)).toBeVisible();
  // 読み進むと、グラフもその値に変わる
  await expect.poll(() => drawing(page)).not.toBe(deepGraph);
  await expect(button(page, "最善")).toBeVisible();
  expect(fake.requests).toHaveLength(1);
  expect(fake.rt.requests).toHaveLength(1);

  fake.rt.status = "paused";
  await expect(page.getByText("休止中", { exact: true })).toBeVisible();
  await expect(page.getByText("深く読んだ結果（深さ14）")).toBeVisible();
  fake.rt.status = "ready";
  await button(page, "再開").click();
  await expect
    .poll(() => fake.rt.requests.at(-1))
    .toMatchObject({ method: "PUT", input: { moves: [], hold: true } });
  fake.rt.result = undefined;
  await button(page, "1手進む").click();
  await expect
    .poll(() => fake.rt.requests.at(-1))
    .toMatchObject({ method: "PUT", input: { moves: ["7g7f"], hold: true } });
  await button(page, "1手戻る").click();
  await expect
    .poll(() => fake.rt.requests.at(-1))
    .toMatchObject({ method: "PUT", input: { moves: [], hold: true } });
  await button(page, "終了").click();
  await expect.poll(() => fake.rt.stops).toBe(1);
  await expect(button(page, "深く読む")).toBeVisible();
  await expect(page.getByText(/深く読んだ結果/)).toHaveCount(0);
  await expect(arrow).toHaveAttribute("x2", savedArrow!);
  await expect.poll(() => drawing(page)).toBe(savedGraph);
  await page.reload();
  await expect(button(page, "最善")).toBeVisible();
  expect(await drawing(page)).toBe(savedGraph);
  expect(fake.rt.requests).toHaveLength(4);
  expect(fake.errors).toEqual([]);
});

/** 開始局面から5手の、保存済みの解析がある対局を開く */
async function openAnalyzed(page: Page, mode: "std" | "precise" = "std") {
  await open(page);
  const input = { ...analysisInput(readKif(kif)), mode };
  await seedSavedAnalysis(page, {
    ...input,
    results: makeResults(input),
    jobId: "saved",
  });
  await page.reload();
  await expect(button(page, "最善")).toBeVisible();
}
const board = (page: Page, name: string) =>
  page.getByRole("img", { name: `${name}の盤面`, exact: true });

test("深く読むあいだに進めた局面は、読んだ値のままグラフに残り、終えると消える", async ({
  page,
}) => {
  const fake = await fakeAnalysis(page);
  await openAnalyzed(page);
  await button(page, "1手進む").click();
  await expect(board(page, "1手目")).toBeVisible();
  const saved = await drawing(page);
  await button(page, "1手戻る").click();
  fake.rt.result = rtResult(0, 12, [
    { move: "2g2f", score: 900, pv: ["2g2f"] },
  ]);
  await button(page, "深く読む").click();
  await expect(page.getByText("深く読んだ結果（深さ12）")).toBeVisible();
  fake.rt.result = rtResult(1, 13, [{ move: "3c3d", score: 25, pv: ["3c3d"] }]);
  await button(page, "1手進む").click();
  await expect(page.getByText("深く読んだ結果（深さ13）")).toBeVisible();
  // 1手目の値は保存した解析と同じ。それでも0手目の描き変えが残っている
  await expect.poll(() => drawing(page)).not.toBe(saved);
  expect(await linePoints(page)).toBe(6);
  await button(page, "終了").click();
  await expect.poll(() => drawing(page)).toBe(saved);
  // もう一度始めても、前に読んだ値は出てこない
  await button(page, "深く読む").click();
  await expect(page.getByText("深く読んだ結果（深さ13）")).toBeVisible();
  const again = await drawing(page);
  await button(page, "終了").click();
  await expect.poll(() => fake.rt.stops).toBe(2);
  fake.rt.result = undefined;
  await page.reload();
  await expect(button(page, "最善")).toBeVisible();
  await button(page, "1手進む").click();
  fake.rt.result = rtResult(1, 13, [{ move: "3c3d", score: 25, pv: ["3c3d"] }]);
  await button(page, "深く読む").click();
  await expect(page.getByText("深く読んだ結果（深さ13）")).toBeVisible();
  await expect.poll(() => drawing(page)).toBe(again);
  expect(fake.errors).toEqual([]);
});

test("分岐のあいだは形勢グラフを分岐の値に描き変え、触って分岐の中も本譜も動ける。本譜に戻ると元のグラフに戻る", async ({
  page,
}) => {
  const fake = await fakeAnalysis(page);
  await openAnalyzed(page);
  const graph = graphOf(page);
  const label = (text: string) => graph.getByText(text, { exact: true });
  await button(page, "1手進む").click();
  await button(page, "1手進む").click();
  const saved = await drawing(page);
  expect(await linePoints(page)).toBe(6);

  // 2手目から3手。本譜の2手目までと、分岐の3手をひとつの線でつなぐ
  await move(page, 2, 7, 6);
  await expect.poll(() => linePoints(page)).toBe(4);
  await move(page, 8, 3, 4);
  await expect.poll(() => linePoints(page)).toBe(5);
  await move(page, 2, 6, 5);
  await expect.poll(() => linePoints(page)).toBe(6);
  await expect(label("分岐")).toBeVisible();
  await expect(label("終盤")).toHaveCount(0);
  // 点線で足すのではなく、線そのものを描き変える
  await expect(graph.locator("[stroke-dasharray]")).toHaveCount(0);
  const tried = await drawing(page);

  // 分岐の線に触れると、分岐の中を動く。端を越えてなぞっても分岐から出ない
  const at = await plyOnGraph(page, 5, { base: 2, count: 3 });
  await page.mouse.click(at(3).x, at(3).y);
  await expect(board(page, "分岐1手目")).toBeVisible();
  await page.mouse.move(at(3).x, at(3).y);
  await page.mouse.down();
  await page.mouse.move(at(4).x, at(4).y, { steps: 3 });
  await expect(board(page, "分岐2手目")).toBeVisible();
  await page.mouse.move(at(5).x + 9, at(5).y, { steps: 3 });
  await expect(board(page, "分岐3手目")).toBeVisible();
  await page.mouse.move(at(0).x, at(0).y, { steps: 3 });
  await expect(board(page, "分岐1手目")).toBeVisible();
  await page.mouse.up();
  // 戻っても、先の手の値は残っている
  await expect.poll(() => linePoints(page)).toBe(6);
  await button(page, "最後へ").click();
  await expect.poll(() => drawing(page)).toBe(tried);

  // 分かれた手より左に触れると本譜へ戻る。目盛りが変わっても、指の下の手が飛ばない
  await page.mouse.move(at(1).x, at(1).y);
  await page.mouse.down();
  await expect(board(page, "1手目")).toBeVisible();
  await page.mouse.move(at(1).x + 2, at(1).y);
  await expect(board(page, "1手目")).toBeVisible();
  await page.mouse.up();
  await expect(label("分岐")).toHaveCount(0);
  await button(page, "1手進む").click();
  await expect(board(page, "2手目")).toBeVisible();
  await expect.poll(() => drawing(page)).toBe(saved);
  expect(fake.errors).toEqual([]);
});

test("未解析の対局の分岐でも、読んだ値でグラフを描く", async ({ page }) => {
  const fake = await fakeAnalysis(page);
  await open(page);
  const graph = graphOf(page);
  const hint = graph.getByText("解析すると、ここに形勢グラフが出ます");
  await expect(hint).toHaveCount(2); // 白いふちどりと文字
  await move(page, 2, 7, 6);
  await expect(graph.getByText("分岐", { exact: true })).toBeVisible();
  await expect(hint).toHaveCount(0);
  await button(page, "本譜に戻る").first().click();
  await expect(hint).toHaveCount(2);
  expect(fake.errors).toEqual([]);
});

test("無料の分岐：値が出ないあいだは保存したグラフのままにし、保存した読み筋に沿えばその値で描く", async ({
  page,
}) => {
  const fake = await fakeAnalysis(page);
  fake.paid = false;
  await openAnalyzed(page, "precise");
  const saved = await drawing(page);
  await move(page, 1, 7, 6);
  await expect(board(page, "分岐1手目")).toBeVisible();
  await expect(page.getByText("評価値は出ません")).toBeVisible();
  expect(await drawing(page)).toBe(saved);
  await button(page, "本譜に戻る").first().click();

  await button(page, "2位").click();
  await button(page, "この手を盤で試す").click();
  await expect(board(page, "分岐1手目")).toBeVisible();
  await expect(graphOf(page).getByText("分岐", { exact: true })).toBeVisible();
  expect(await linePoints(page)).toBe(2);
  await button(page, "本譜に戻る").first().click();
  await expect.poll(() => drawing(page)).toBe(saved);
  expect(fake.rt.requests).toEqual([]);
  expect(fake.errors).toEqual([]);
});

test("権利確認を待たずに深く読むを押しても、無料と分かれば案内が開く", async ({
  page,
}) => {
  const fake = await fakeAnalysis(page);
  fake.paid = false;
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/v1/entitlements", async (route) => {
    if (route.request().method() === "GET") await pending;
    await route.fallback();
  });
  await open(page);
  await button(page, "深く読む").click();
  await expect(button(page, "終了")).toBeVisible();
  release();
  await expect(
    page.getByText("リアルタイム解析は、有料プランで使えます"),
  ).toBeVisible();
  expect(fake.rt.requests).toHaveLength(0);
});

test("前面復帰の権利再確認中に深く読むを押し、失効が分かると有料プランを案内する", async ({
  page,
}) => {
  const fake = await fakeAnalysis(page);
  await open(page);
  await button(page, "深く読む").click();
  await expect(page.getByText(/深く読んだ結果/)).toBeVisible();
  await button(page, "終了").click();
  await expect.poll(() => fake.rt.stops).toBe(1);
  const visibility = (value: "hidden" | "visible") =>
    page.evaluate((value) => {
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        value,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    }, value);
  await visibility("hidden");
  fake.paid = false;
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/v1/entitlements", async (route) => {
    if (route.request().method() === "GET") await pending;
    await route.fallback();
  });
  const checking = page.waitForRequest(
    (req) => req.url().endsWith("/v1/entitlements") && req.method() === "GET",
  );
  await visibility("visible");
  await checking;
  try {
    await button(page, "深く読む").click();
    await expect(button(page, "終了")).toBeVisible();
  } finally {
    release();
  }
  await expect(
    page.getByText("リアルタイム解析は、有料プランで使えます"),
  ).toBeVisible();
  expect(fake.rt.requests).toHaveLength(1);
});

test("未解析の本譜で月上限に達しても更新日ボタンはリアルタイム解析だけ", async ({
  page,
}) => {
  const fake = await fakeAnalysis(page);
  fake.rt.status = "limit";
  fake.rt.remainingMs = 0;
  fake.rt.result = null;
  await open(page);
  await button(page, "深く読む").click();
  await expect(page.getByText("今月のリアルタイム解析は残り0分")).toBeVisible();
  await expect(button(page, "解析する")).toBeVisible();
  const reset = button(page, "更新日");
  await expect(reset).toHaveCount(1);
  await reset.click();
  await expect(page.getByText(/次の更新：2026\/12\/1 0:00:00/)).toBeVisible();
});

test("深く読むは無料では案内し、背景・画面離脱で終了して復帰時に再開しない", async ({
  page,
}) => {
  const fake = await fakeAnalysis(page);
  fake.paid = false;
  await open(page);
  const gameUrl = page.url();
  await button(page, "深く読む").click();
  await expect(
    page.getByText("リアルタイム解析は、有料プランで使えます"),
  ).toBeVisible();
  await button(page, "有料プランを見る").click();
  await expect(
    page.getByText("リアルタイム解析", { exact: true }),
  ).toBeVisible();
  expect(fake.rt.requests).toHaveLength(0);
  fake.paid = true;
  await page.goto(gameUrl);
  await expect(button(page, "解析する")).toBeVisible();
  await button(page, "深く読む").click();
  await expect(page.getByText(/深く読んだ結果/)).toBeVisible();
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "hidden",
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect.poll(() => fake.rt.stops).toBe(1);
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "visible",
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(button(page, "深く読む")).toBeVisible();
  expect(fake.rt.requests).toHaveLength(1);
  await button(page, "深く読む").click();
  await expect(page.getByText(/深く読んだ結果/)).toBeVisible();
  await button(page, "この対局のメニュー").click();
  await button(page, "対局情報").click();
  await expect.poll(() => fake.rt.stops).toBe(2);
  await button(page, "戻る").click();
  await expect(button(page, "深く読む")).toBeVisible();
  expect(fake.rt.requests).toHaveLength(2);
  expect(fake.errors).toEqual([]);
});

test("本譜の深く読む：PV1をすぐ表示しPV3へ広げ、順位が入れかわっても選択・読み筋・矢印を保つ", async ({
  page,
}) => {
  const fake = await fakeAnalysis(page);
  await open(page);
  const board = page.getByRole("img", {
    name: "開始局面の盤面",
    exact: true,
  });
  const arrow = board.locator('line[stroke="#19C6A5"][stroke-width="15"]');
  const tab = realtimeTabs(page);
  fake.rt.result = rtResult(0, 8, [
    { move: "7g7f", score: 50, pv: ["7g7f", "8c8d"] },
  ]);
  fake.rt.searching = true;
  await button(page, "深く読む").click();
  await expect(page.getByText("深く読んだ結果（深さ8）")).toBeVisible();
  await expect(tab("最善")).toHaveAttribute("aria-selected", "true");
  await expect(tab("2位")).toHaveCount(0);
  await expect(page.getByText(/7六歩.+50/)).toBeVisible();
  await expect(page.getByText(/8四歩/)).toBeVisible();
  await expect(button(page, "リアルタイムの本譜を1手進める")).toBeVisible();
  await expect(button(page, "リアルタイムのこの手を盤で試す")).toHaveCount(0);
  const titleY = (await page
    .getByText("深く読んだ結果（深さ8）")
    .boundingBox())!.y;
  const arrowPv1 = await arrow.getAttribute("x2");

  // PV3で1位と2位が入れかわっても、PV1で選ばれていた7g7fを選び続ける。
  fake.rt.result = rtResult(0, 14, [
    { move: "2g2f", score: 70, pv: ["2g2f", "3c3d"] },
    { move: "7g7f", score: 50, pv: ["7g7f", "8c8d"] },
    { move: "5g5f", score: 20, pv: ["5g5f", "4c4d"] },
  ]);
  await expect(page.getByText("深く読んだ結果（深さ14）")).toBeVisible();
  await expect(tab("最善")).toHaveCount(1);
  await expect(tab("2位")).toHaveAttribute("aria-selected", "true");
  await expect(tab("3位")).toHaveCount(1);
  await expect(page.getByText(/7六歩.+50/)).toBeVisible();
  await expect(page.getByText(/8四歩/)).toBeVisible();
  expect(await arrow.getAttribute("x2")).toBe(arrowPv1);
  const titleAfter = (await page
    .getByText("深く読んだ結果（深さ14）")
    .boundingBox())!;
  expect(Math.abs(titleAfter.y - titleY)).toBeLessThan(2);

  // 明示的に1位を選ぶと、その候補が2位へ下がっても選択を追う。
  await tab("最善").click();
  await expect(tab("最善")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText(/2六歩.+70/)).toBeVisible();
  await expect(page.getByText(/3四歩/)).toBeVisible();
  await expect(button(page, "リアルタイムのこの手を盤で試す")).toBeVisible();
  await expect(button(page, "リアルタイムの本譜を1手進める")).toHaveCount(0);
  const arrow2g2f = await arrow.getAttribute("x2");
  expect(arrow2g2f).not.toBe(arrowPv1);
  fake.rt.result = rtResult(0, 20, [
    { move: "7g7f", score: 60, pv: ["7g7f", "8c8d"] },
    { move: "2g2f", score: 75, pv: ["2g2f", "3c3d"] },
    { move: "5g5f", score: 20, pv: ["5g5f", "4c4d"] },
  ]);
  await expect(page.getByText("深く読んだ結果（深さ20）")).toBeVisible();
  await expect(tab("2位")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText(/2六歩.+75/)).toBeVisible();
  expect(await arrow.getAttribute("x2")).toBe(arrow2g2f);

  // 選択中の候補が消えたら先頭へ戻し、あとで戻ってきても復活させない。
  fake.rt.result = rtResult(0, 22, [
    { move: "7g7f", score: 60, pv: ["7g7f", "8c8d"] },
    { move: "5g5f", score: 20, pv: ["5g5f", "4c4d"] },
  ]);
  await expect(page.getByText("深く読んだ結果（深さ22）")).toBeVisible();
  await expect(tab("最善")).toHaveAttribute("aria-selected", "true");
  await expect(tab("2位")).toHaveAttribute("aria-selected", "false");
  await expect(page.getByText(/7六歩.+60/)).toBeVisible();
  fake.rt.result = rtResult(0, 24, [
    { move: "7g7f", score: 60, pv: ["7g7f", "8c8d"] },
    { move: "5g5f", score: 20, pv: ["5g5f", "4c4d"] },
    { move: "2g2f", score: 75, pv: ["2g2f", "3c3d"] },
  ]);
  await expect(page.getByText("深く読んだ結果（深さ24）")).toBeVisible();
  await expect(tab("最善")).toHaveAttribute("aria-selected", "true");
  await expect(tab("3位")).toHaveAttribute("aria-selected", "false");
  await expect(page.getByText(/7六歩.+60/)).toBeVisible();

  // 終了して同じ局面で開始し直すと、前のセッションの選択は引き継がない。
  await tab("3位").click();
  await expect(tab("3位")).toHaveAttribute("aria-selected", "true");
  await button(page, "終了").click();
  await expect.poll(() => fake.rt.stops).toBe(1);
  await button(page, "深く読む").click();
  await expect(page.getByText("深く読んだ結果（深さ24）")).toBeVisible();
  await expect(tab("最善")).toHaveAttribute("aria-selected", "true");
  await expect(tab("3位")).toHaveAttribute("aria-selected", "false");

  // 本譜と同じ手は「次の手」で本譜を進める（分岐にしない）。
  fake.rt.searching = false;
  fake.rt.result = undefined;
  await button(page, "リアルタイムの本譜を1手進める").click();
  await expect(
    page.getByRole("img", { name: "1手目の盤面", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("分岐中", { exact: true })).toHaveCount(0);
  expect(fake.errors).toEqual([]);
});

test("分岐のリアルタイム解析：PV1→PV3の候補タブ・順位入れかえ・読み筋・試す", async ({
  page,
}) => {
  const fake = await fakeAnalysis(page);
  await open(page);
  const tab = realtimeTabs(page);
  fake.rt.searching = true;
  fake.rt.result = rtResult(1, 8, [
    { move: "3c3d", score: 40, pv: ["3c3d", "7g7f"] },
  ]);
  await move(page, 2, 7, 6);
  await expect(page.getByText("リアルタイム解析（深さ8）")).toBeVisible();
  await expect(tab("最善")).toHaveAttribute("aria-selected", "true");
  await expect(tab("2位")).toHaveCount(0);
  await expect(page.getByText("△3四歩", { exact: true })).toBeVisible();
  await expect(page.getByText(/▲7六歩/)).toBeVisible();
  await expect(page.getByText("+40", { exact: true })).toBeVisible();
  const arrow = page
    .getByRole("img", { name: "分岐1手目の盤面", exact: true })
    .locator('line[stroke="#19C6A5"][stroke-width="15"]');
  const arrowBefore = await arrow.getAttribute("x2");

  fake.rt.result = rtResult(1, 14, [
    { move: "8c8d", score: 55, pv: ["8c8d", "2f2e"] },
    { move: "3c3d", score: 40, pv: ["3c3d", "7g7f"] },
    { move: "4c4d", score: 20, pv: ["4c4d", "7g7f"] },
  ]);
  await expect(page.getByText("リアルタイム解析（深さ14）")).toBeVisible();
  await expect(tab("最善")).toHaveCount(1);
  await expect(tab("2位")).toHaveAttribute("aria-selected", "true");
  await expect(tab("3位")).toHaveCount(1);
  await expect(page.getByText("△3四歩", { exact: true })).toBeVisible();
  await expect(page.getByText(/▲7六歩/)).toBeVisible();
  expect(await arrow.getAttribute("x2")).toBe(arrowBefore);

  await tab("最善").click();
  await expect(tab("最善")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("△8四歩", { exact: true })).toBeVisible();
  await expect(page.getByText(/▲2五歩/)).toBeVisible();
  await expect(page.getByText("+55", { exact: true })).toBeVisible();
  expect(await arrow.getAttribute("x2")).not.toBe(arrowBefore);

  fake.rt.searching = false;
  fake.rt.result = undefined;
  await button(page, "この手を盤で試す").click();
  await expect(
    page.getByRole("img", { name: "分岐2手目の盤面", exact: true }),
  ).toBeVisible();
  await expect
    .poll(() => fake.rt.requests.at(-1)?.input.moves)
    .toEqual(["2g2f", "8c8d"]);
  expect(fake.errors).toEqual([]);
});

test("リアルタイム候補の選択は保存済みの候補選択と混ざらない", async ({
  page,
}) => {
  const fake = await fakeAnalysis(page);
  await open(page);
  const record = readKif(kif);
  const savedInput = { ...analysisInput(record), mode: "precise" as const };
  const results = makeResults(savedInput);
  const savedMove = (rank: number) =>
    page.getByText(
      readingText(
        record.initialPosition,
        results[0]!.candidates[rank - 1]!.pv,
      )[0]!,
      { exact: true },
    );
  await seedSavedAnalysis(page, {
    ...savedInput,
    results,
    jobId: "old-precise",
  });
  await page.reload();
  await expect(
    page.getByRole("img", { name: "開始局面の盤面", exact: true }),
  ).toBeVisible();
  await expect(savedMove(3)).toHaveCount(0);
  await button(page, "3位").click();
  await expect(savedMove(3)).toBeVisible();
  const tab = realtimeTabs(page);
  fake.rt.result = rtResult(0, 14, [
    { move: "2g2f", score: 70, pv: ["2g2f", "3c3d"] },
    { move: "7g7f", score: 50, pv: ["7g7f", "8c8d"] },
    { move: "5g5f", score: 20, pv: ["5g5f", "4c4d"] },
  ]);
  await button(page, "深く読む").click();
  await expect(tab("最善")).toHaveAttribute("aria-selected", "true");
  await tab("2位").click();
  await expect(tab("2位")).toHaveAttribute("aria-selected", "true");
  await expect(savedMove(3)).toBeVisible();
  await expect(savedMove(2)).toHaveCount(0);
  await button(page, "2位").click();
  await expect(savedMove(2)).toBeVisible();
  await expect(tab("2位")).toHaveAttribute("aria-selected", "true");
  await tab("3位").click();
  fake.rt.result = undefined;
  await button(page, "リアルタイムのこの手を盤で試す").click();
  await expect(
    page.getByRole("img", { name: "分岐1手目の盤面" }),
  ).toBeVisible();
  await expect
    .poll(() => fake.rt.requests.at(-1)?.input.moves)
    .toEqual(["5g5f"]);
  expect(fake.rt.requests.at(-1)?.input.hold).toBeUndefined();
  expect(fake.errors).toEqual([]);
});
