// Webの開発バンドルだけで使う検証データ。製品コードにテスト用の入口は追加しない。
import type { Page } from "@playwright/test";

/** 解析文書（保存済み結果・応答不明の依頼など）を、Webの検証用DBへ直接入れる。 */
export async function seedAnalysisDocument(
  page: Page,
  saved: unknown,
  attempt: unknown,
) {
  await page.evaluate(
    async ({ saved, attempt }) => {
      const require = (globalThis as any).__r;
      const entry = [...require.getModules().entries()].find(
        ([, m]: any) =>
          m.verboseName === "node_modules/expo-sqlite/build/index.js",
      ) as any;
      if (!entry) throw new Error("検証にはMetroの開発バンドルが必要です");
      const db = await require(entry[0]).openDatabaseAsync("kifumate.db");
      const existing = await db.getFirstAsync(
        "SELECT game_id FROM analyses LIMIT 1",
      );
      const gameId =
        existing?.game_id ??
        (
          await db.getFirstAsync(
            "SELECT id FROM games ORDER BY created_at DESC LIMIT 1",
          )
        )?.id;
      const document = JSON.stringify({
        gameId,
        saved,
        attempt,
        error: null,
      });
      await db.runAsync(
        "INSERT INTO analyses(game_id,document) VALUES (?,?) ON CONFLICT(game_id) DO UPDATE SET document=excluded.document",
        gameId,
        document,
      );
    },
    { saved, attempt },
  );
}
/** 旧版の保存済み解析結果を、Webの検証用DBへ直接入れる。 */
export const seedSavedAnalysis = (page: Page, saved: unknown) =>
  seedAnalysisDocument(page, saved, null);
