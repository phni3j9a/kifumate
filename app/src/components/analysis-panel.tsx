import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { Color } from "tsshogi";
import { useAnalysis } from "../analysis/provider";
import { cp, percent, scoreText, type CandidateRow } from "../analysis/display";
import {
  deepProgress,
  needsRetryConfirmation,
  partialSaved,
  type Analysis,
  type Mode,
  type Score,
} from "../analysis/types";
import { Icon } from "./icons";
import { WaitingDots } from "./waiting-dots";
import { BarStripes } from "./chance-bar";
import { ask, toast } from "./overlay";
import { colors, font, line, radius, shadow } from "./theme";
import { Button, MascotImage } from "./ui";
import type { RealtimeResult, RealtimeState } from "../analysis/realtime-types";
import { realtimeInfo } from "./realtime-controls";
export const redoPrecise = (start: (mode: Mode) => void) =>
  ask({
    title: "精密解析でやり直しますか",
    text: "精密解析を1局分使います。新しい解析に成功すると、いまの結果に置きかわります。",
    ok: "精密解析する",
    onOk: () => start("precise"),
  });
/** この手を指したときの勝率。舞台と同じ、斜めに分けた陣地の札 */
function ChanceTile({
  score,
  self,
  u = 0,
}: {
  score: Score | null;
  self: Color;
  u?: number;
}) {
  const value = cp(score);
  if (value === null) return null;
  const pct = percent((self === Color.BLACK ? 1 : -1) * value),
    height = 50 + u * 0.8,
    width = height + 16,
    slant = 20,
    bottom = (pct / 100) * (width + slant);
  return (
    <View
      accessibilityLabel={`勝率 ${pct}%`}
      style={[s.tile, { width, height }]}
    >
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <Path
          d={`M0 0H${Math.max(0, bottom - slant)}L${bottom} ${height}H0Z`}
          fill={colors.you}
        />
      </Svg>
      <Text style={font(700, 10.5, 1.2)}>勝率</Text>
      <Text style={font("display", 19, 1.15)}>{pct}%</Text>
    </View>
  );
}
export function AnalysisPanel({
  analysis,
  branch,
  branchRow,
  rows,
  selected,
  onSelect,
  onTry,
  self,
  u,
  start,
  ending,
  cheer = false,
  received = true,
  realtime,
  realtimeResult,
  realtimeRow,
  resumeRealtime,
  retryRealtime,
  toggleRealtime,
  onCoach,
}: {
  analysis?: Analysis;
  branch: boolean;
  branchRow?: CandidateRow;
  rows: CandidateRow[];
  selected: number;
  onSelect: (i: number) => void;
  onTry: (row: CandidateRow) => void;
  self: Color;
  u: number;
  start: (mode: Mode) => void;
  ending?: string;
  /** 勝った対局の終局。マスコットが喜ぶ */
  cheer?: boolean;
  received?: boolean;
  realtime?: RealtimeState;
  realtimeResult?: RealtimeResult | null;
  realtimeRow?: CandidateRow;
  resumeRealtime?: () => void;
  retryRealtime?: () => void;
  toggleRealtime?: () => void;
  onCoach?: () => void;
}) {
  const { quota, offline, controller } = useAnalysis();
  const [mode, setMode] = useState<Mode>("precise");
  const t = analysis?.attempt,
    job = t?.job,
    saved = analysis?.saved;
  const deep = deepProgress(job);
  const confirmation = needsRetryConfirmation(t);
  const waiting = !!t && job?.status === "queued";
  const running = !branch && !!t && !waiting && !confirmation;
  const realtimeBusy =
    realtime?.status === "preparing" || realtime?.status === "analyzing";
  const monthlyLimit =
    realtime?.paid !== false &&
    (realtime?.hold || realtime?.enabled) &&
    realtime.status === "limit";
  const depth = realtimeResult?.depth;
  const depthLabel = depth == null ? "" : `（深さ${depth}）`;
  const searchingLabel =
    realtimeResult && realtime?.searching ? "読み進めています" : "";
  const paused = realtime?.status === "paused";
  const limitTitle = "今月のリアルタイム解析は残り0分";
  const limitSub = "月が変わると、また300分使えます";
  const showReset = monthlyLimit
    ? () =>
        ask({
          title: limitTitle,
          text: `${limitSub}。次の更新：${realtime.quota ? new Date(realtime.quota.resetsAt).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" }) : "月初の午前0時（日本時間）"}`,
          ok: "閉じる",
          single: true,
        })
    : undefined;
  const kind = quota?.paid ? mode : "std";
  const row = branch ? branchRow : rows[selected] || rows[0];
  const tab = (
    label: string,
    onPress?: () => void,
    on = true,
    locked = false,
  ) => (
    <Pressable
      key={label}
      accessibilityRole={onPress ? "button" : undefined}
      onPress={onPress}
      hitSlop={{ top: 5, bottom: 5, left: 2, right: 2 }}
      style={({ pressed }) => [
        s.tab,
        { height: 28 + u * 0.4 },
        on && !locked && { backgroundColor: colors.ink },
        pressed && !!onPress && { opacity: 0.6 },
      ]}
    >
      {locked && (
        <Icon name="lock" size={12} strokeWidth={2.2} color={colors.ink2} />
      )}
      <Text
        style={font(
          locked ? 700 : 900,
          12.5,
          1.2,
          locked ? colors.ink2 : on ? colors.white : colors.ink,
        )}
      >
        {label}
      </Text>
    </Pressable>
  );
  const preciseInfo = () =>
    ask({
      title: "精密解析は、有料プランで使えます",
      text: "候補を3手まで出し、より深く読みます。週20局まで使えます。招待コードで使えるようになります。",
      ok: "有料プランを見る",
      no: "閉じる",
      onOk: () => router.push("/plan"),
    });
  async function cancel() {
    const previous = analysis?.saved?.jobId;
    try {
      await controller.cancel(analysis!.gameId);
      const latest = controller.snapshot.records[analysis!.gameId];
      toast(
        latest?.attempt
          ? "中止を依頼しました。通信が戻ると中止します"
          : latest?.saved?.jobId !== previous
            ? "解析はすでに終わっています"
            : waiting
              ? "解析待ちをやめました"
              : "解析を中止しました",
      );
    } catch {
      toast("中止を保存できませんでした。もう一度お試しください");
    }
  }
  const retry = () => (
    <Button size="sm" onPress={() => retryRealtime?.()}>
      もう一度試す
    </Button>
  );
  const failedTitle =
    realtime?.error === "realtime_busy"
      ? "いまは解析が混み合っています"
      : "解析できませんでした";
  let title = "",
    sub = "",
    action: React.ReactNode = null;
  if (branch) {
    title = row?.text || "自由に指して試せます";
    sub = row ? "保存した読み筋" : "この先の評価値は、リアルタイム解析で出ます";
    if (realtime?.status === "preparing" || realtime?.status === "analyzing") {
      title = realtime.status === "preparing" ? "準備中" : "解析中";
      sub =
        realtime.status === "preparing"
          ? "解析の準備をしています"
          : "この局面の評価値と最善手を調べています";
    } else if (row) {
      sub = row.move ? "" : "この先は、リアルタイム解析で調べられます";
    } else if (realtime?.paid !== false) {
      if (!realtime?.enabled) {
        title = "リアルタイム解析はオフ";
        sub = "駒は自由に動かせます。時間は使いません";
        action = (
          <Button size="sm" kind="pri" onPress={() => toggleRealtime?.()}>
            オンにする
          </Button>
        );
      } else if (realtime.status === "offline") {
        title = "通信できません";
        sub = "つながると、評価値と最善手が出ます";
        action = retry();
      } else if (realtime.status === "limit") {
        title = limitTitle;
        sub = limitSub;
      } else if (realtime.status === "failed") {
        title = failedTitle;
        sub = "時間をおいて、もう一度お試しください";
        action = retry();
      } else {
        title =
          realtime.status === "paused" ? "休止中" : "リアルタイム解析はオン";
        sub = "次に指すと、評価値と最善手が出ます";
      }
    }
  } else if (confirmation) {
    title = "前回の依頼の結果が分かりません";
    sub = "もう一度解析するには確認が必要です";
    action = (
      <Button size="sm" onPress={() => start(t!.mode)}>
        依頼を確認
      </Button>
    );
  } else if (waiting) {
    title = "解析待ち";
    sub = "いまの解析が終わると、続けて始まります";
    action = (
      <Button size="sm" onPress={() => void cancel()}>
        やめる
      </Button>
    );
  } else if (running) {
    title = offline ? "中断中" : "解析中";
    sub = offline
      ? "通信が戻ると、続きから再開します"
      : `${Math.max(0, (job?.next || 0) - 1)} / ${t.moves.length}手`;
    action = (
      <Button
        size="sm"
        onPress={() =>
          ask({
            title: "解析を中止しますか",
            text: "ここまでの結果は残りません。中止した解析は、回数に数えません。",
            ok: "中止する",
            no: "続ける",
            onOk: () => void cancel(),
          })
        }
      >
        中止
      </Button>
    );
  } else if (partialSaved(saved) && !received) {
    title = "この局面は未解析です";
    sub = "途中までの結果だけを復元しています";
    action = (
      <Button size="sm" onPress={() => start(saved!.mode)}>
        解析し直す
      </Button>
    );
  } else if (saved && row) {
    title = row.text;
    sub = "";
  } else if (saved) {
    title = ending || "読み筋はここまで";
    sub = ending ? "終局" : "この局面の候補手はありません";
    if (ending && cheer)
      action = <MascotImage name="chat-cheer" height={56 + u} />;
  } else if (
    analysis?.error &&
    !(
      quota &&
      (quota.totalRemaining === 0 ||
        (quota.paid && kind === "precise" && quota.preciseRemaining === 0))
    )
  ) {
    title = "解析を終えられませんでした";
    sub = analysis.error.replace(/^解析を終えられませんでした。?/, "");
    action = (
      <Button kind="pri" size="sm" onPress={() => start(kind)}>
        もう一度
      </Button>
    );
  } else if (quota && quota.totalRemaining === 0) {
    title = "今週の解析は残り0局";
    sub = `月曜の午前0時に、また${quota.paid ? 100 : 10}局使えます`;
    if (!quota.paid)
      action = (
        <Button size="sm" kind="pri" onPress={preciseInfo}>
          プランを見る
        </Button>
      );
  } else if (
    quota?.paid &&
    kind === "precise" &&
    quota.preciseRemaining === 0
  ) {
    title = "今週の精密解析は残り0局";
    sub = "ふつうの解析（候補1手）は使えます";
    action = (
      <Button kind="pri" size="sm" onPress={() => start("std")}>
        ふつうで解析
      </Button>
    );
  } else {
    title = "この対局を解析する";
    sub = offline
      ? "通信できません。つながると解析できます"
      : !quota
        ? "解析の残り回数を確認します"
        : !quota.paid
          ? `今週の解析　あと${quota.totalRemaining}局`
          : kind === "precise"
            ? `候補3手　今週あと${Math.min(quota.totalRemaining, quota.preciseRemaining)}局`
            : `候補1手　今週あと${quota.totalRemaining}局`;
    action = (
      <Button kind="pri" size="sm" onPress={() => start(kind)}>
        解析する
      </Button>
    );
  }
  return (
    <View style={{ marginHorizontal: 14 }}>
      <View style={s.tabs}>
        {branch ? (
          <>
            {tab(row?.move ? row.label : "分岐")}
            {realtime?.paid === false &&
              tab("リアルタイム解析", realtimeInfo, false, true)}
          </>
        ) : t ? (
          <>
            {tab(t.mode === "precise" ? "精密解析" : "解析")}
            {waiting && !quota?.paid && tab("精密", preciseInfo, false, true)}
          </>
        ) : saved ? (
          rows.map((r, i) => tab(r.label, () => onSelect(i), i === selected))
        ) : quota?.paid ? (
          <>
            {tab("精密解析", () => setMode("precise"), kind === "precise")}
            {tab("ふつう", () => setMode("std"), kind === "std")}
          </>
        ) : (
          <>
            {tab("解析")}
            {tab("精密", preciseInfo, false, true)}
          </>
        )}
        {!branch &&
          !t &&
          saved?.mode === "std" &&
          tab(
            "2位・3位",
            () => (quota?.paid ? redoPrecise(start) : preciseInfo()),
            false,
            true,
          )}
        {onCoach && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="AIに聞く"
            onPress={onCoach}
            hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
            style={({ pressed }) => [
              s.ai,
              { height: 28 + u * 0.4 },
              !!quota?.paid && { backgroundColor: colors.mint },
              pressed && { transform: [{ translateY: 2 }], boxShadow: "none" },
            ]}
          >
            <Icon name="spark" size={15} strokeWidth={2.2} />
            <Text style={font(900, 12.5, 1.2)}>AIに聞く</Text>
            {!quota?.paid && <Icon name="lock" size={12} />}
          </Pressable>
        )}
      </View>
      <View style={[s.card, { minHeight: 56 + u * 1.2 }]}>
        <View
          style={{
            flex: 1,
            alignSelf: "stretch",
            justifyContent: "space-around",
            minWidth: 0,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
            <Text
              numberOfLines={1}
              style={[
                row && (!t || branch) && row.move
                  ? font("display", 24 + u * 0.3, 1.25)
                  : ending && title === ending
                    ? font("display", 20 + u * 0.2, 1.3)
                    : font(900, 17 + u * 0.15, 1.3),
                { flexShrink: 1 },
              ]}
            >
              {title}
            </Text>
            {branch && realtimeBusy && <WaitingDots />}
            {running && (!deep || offline) && (
              <Text
                style={font(700, offline ? 11 : 12.5, 1.3, colors.ink2)}
                numberOfLines={1}
              >
                {sub}
              </Text>
            )}
            {(!t || branch) && row?.mate && (
              <Text style={s.mate}>{row.mate}手詰め</Text>
            )}
            {(!t || branch) && row?.game && row.label !== "本譜" && (
              <View style={s.mainBadge}>
                <Text style={font(900, 11, 1.2)}>本譜</Text>
              </View>
            )}
          </View>
          {row && (!t || branch) ? (
            <View
              style={{ flexDirection: "row", gap: 5, alignItems: "center" }}
            >
              <Text
                numberOfLines={1}
                style={[font(500, 12.5, 1.45, colors.ink2), { flex: 1 }]}
              >
                {(row.reading || row.pv).slice(1).join(" ") || "　"}
              </Text>
              {row.move && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    row.game ? "本譜を1手進める" : "この手を盤で試す"
                  }
                  onPress={() => onTry(row)}
                  hitSlop={{ top: 5, bottom: 5, left: 4, right: 4 }}
                  style={({ pressed }) => [
                    s.try,
                    pressed && {
                      transform: [{ translateY: 2 }],
                      boxShadow: "none",
                    },
                  ]}
                >
                  <Icon name="play" size={12} fill={colors.ink} />
                  <Text style={font(900, 12, 1.2)}>
                    {branch || row.game ? "次の手" : "試す"}
                  </Text>
                </Pressable>
              )}
            </View>
          ) : running ? null : (
            <Pressable
              disabled={!branch || !showReset}
              accessibilityRole={branch && showReset ? "button" : undefined}
              accessibilityLabel={branch && showReset ? "更新日" : undefined}
              onPress={branch ? showReset : undefined}
            >
              <Text
                numberOfLines={running && offline ? 2 : 1}
                style={font(500, 12.5, 1.45, colors.ink2)}
              >
                {sub}
              </Text>
            </Pressable>
          )}
          {branch && realtimeResult && (
            <Text style={font(700, 12, 1.3, colors.ink2)}>
              {`リアルタイム解析${depthLabel}${paused ? "・休止中" : searchingLabel ? `・${searchingLabel}` : ""}`}
            </Text>
          )}
          {running && deep && !offline && (
            <Text
              accessibilityLiveRegion="polite"
              style={font(700, 12, 1.3, colors.ink2)}
            >
              {`勝負所を深く読んでいます（${deep.done}/${deep.total}）`}
            </Text>
          )}
          {running && (
            <View style={s.progress}>
              <View
                style={{
                  width: `${deep ? (100 * deep.done) / deep.total : (100 * (job?.next || 0)) / Math.max(1, t.moves.length + 1)}%`,
                  height: "100%",
                  backgroundColor: offline ? colors.orange : colors.mint,
                  overflow: "hidden",
                }}
              >
                {offline && <BarStripes size={5} color={colors.pausedStripe} />}
              </View>
            </View>
          )}
        </View>
        {row && (!t || branch) ? (
          <ChanceTile score={row.score} self={self} u={u} />
        ) : (
          action
        )}
      </View>
      {!branch && realtime?.hold && (!monthlyLimit || realtimeResult) && (
        <View style={[s.card, s.live]}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={font(900, 13, 1.4)}>
              {realtimeResult
                ? `深く読んだ結果${depthLabel}`
                : "リアルタイム解析"}
            </Text>
            {realtimeResult && (
              <Text numberOfLines={1} style={font(900, 17, 1.4)}>
                {realtimeRow?.text || "読み筋はここまで"}　
                {scoreText(realtimeResult.score, self)}
              </Text>
            )}
            <Text numberOfLines={1} style={font(700, 12.5, 1.45, colors.ink2)}>
              {paused
                ? "休止中"
                : realtime.status === "offline"
                  ? "通信できません"
                  : realtime.status === "failed" || realtime.status === "off"
                    ? failedTitle
                    : realtimeBusy
                      ? realtime.status === "preparing"
                        ? "準備中"
                        : "解析中"
                      : [
                          searchingLabel,
                          realtimeRow?.reading?.slice(1).join(" "),
                        ]
                          .filter(Boolean)
                          .join("　")}
            </Text>
          </View>
          {paused ? (
            <Button size="sm" onPress={() => resumeRealtime?.()}>
              再開
            </Button>
          ) : realtimeBusy ? (
            <WaitingDots />
          ) : ["offline", "failed", "off"].includes(realtime.status) ? (
            retry()
          ) : null}
        </View>
      )}
      {monthlyLimit && (row || !branch) && (
        <View style={[s.card, s.live]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="更新日"
            accessibilityLiveRegion="polite"
            onPress={showReset}
            style={{ flex: 1 }}
          >
            <Text style={font(900, 16, 1.3)}>{limitTitle}</Text>
            <Text style={font(500, 12.5, 1.45, colors.ink2)}>{limitSub}</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  tabs: { flexDirection: "row", alignItems: "center", gap: 5 },
  tab: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    backgroundColor: colors.well,
  },
  ai: {
    marginLeft: "auto",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingLeft: 10,
    paddingRight: 13,
    borderWidth: line.ol,
    borderColor: colors.ink,
    borderRadius: radius.pill,
    backgroundColor: colors.white,
    boxShadow: shadow.small,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 6,
    paddingLeft: 4,
  },
  // リアルタイム解析の結果や上限。本譜の候補とは別の面に分ける
  live: {
    minHeight: 58,
    marginTop: 8,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: radius.field,
    backgroundColor: colors.mintSoft,
  },
  try: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    height: 26,
    marginBottom: 2,
    paddingLeft: 8,
    paddingRight: 11,
    borderWidth: line.ol,
    borderColor: colors.ink,
    borderRadius: radius.pill,
    backgroundColor: colors.white,
    boxShadow: shadow.small,
  },
  mainBadge: {
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.well,
  },
  tile: {
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.field,
    backgroundColor: colors.opp,
    overflow: "hidden",
  },
  progress: {
    height: 12,
    backgroundColor: colors.neutral,
    borderRadius: 99,
    overflow: "hidden",
    marginVertical: 3,
  },
  mate: {
    ...font(900, 11, 1.4),
    paddingHorizontal: 8,
    borderRadius: 99,
    backgroundColor: colors.mintSoft,
  },
});
