import { useMemo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  deepProgress,
  needsRetryConfirmation,
  partialSaved,
  type Analysis,
} from "../analysis/types";
import { dateShort } from "../core/format";
import type { Game } from "../storage/repository";
import { GameTags } from "./classification-tags";
import { Icon } from "./icons";
import { Koma } from "./koma";
import { Ridge, sharesOf } from "./ridge";
import { colors, font, radius } from "./theme";

const stamps = {
  win: { label: "勝", name: "勝ち", fill: colors.you, down: false },
  loss: { label: "負", name: "負け", fill: colors.opp, down: true },
  draw: { label: "分", name: "引き分け", fill: colors.white, down: false },
  unknown: { label: "？", name: "結果は不明", fill: colors.white, down: false },
} as const;
/** 勝敗の駒。勝ちは上向きの黄、負けは下向きの青 */
function ResultKoma({ game, size }: { game: Game; size: number }) {
  const stamp = game.self_side ? stamps[game.result] : null;
  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={stamp ? stamp.name : "自分以外の対局"}
    >
      <Koma
        size={size}
        fill={stamp?.fill ?? colors.white}
        label={stamp?.label ?? "他"}
        down={stamp?.down}
        dashed={!stamp || game.result === "unknown"}
        textColor={
          !stamp || game.result === "unknown" ? colors.ink2 : colors.ink
        }
      />
    </View>
  );
}
const titleOf = (g: Game) =>
  g.self_side === "black"
    ? g.white
    : g.self_side === "white"
      ? g.black
      : `${g.black} 対 ${g.white}`;
const sideOf = (g: Game) =>
  g.is_sample
    ? "サンプル"
    : g.self_side
      ? `あなたは${g.self_side === "black" ? "☗先手" : "☖後手"}`
      : "自分以外の対局";
/** 一覧の1局。背景は、その対局の形勢の移り変わり（下の黄が自分、上の青が相手） */
export function GameCard({
  game: g,
  analysis,
  offline,
  hero = false,
  onOpen,
  onFavorite,
}: {
  game: Game;
  analysis?: Analysis;
  offline: boolean;
  /** 先頭の1局だけ、風景を大きく見せる */
  hero?: boolean;
  onOpen: () => void;
  onFavorite: () => void;
}) {
  const attempt = analysis?.attempt,
    saved = analysis?.saved;
  const shares = useMemo(
    () => (saved ? sharesOf(saved.results, g.plies, g.self_side) : null),
    [saved, g.plies, g.self_side],
  );
  const deep = deepProgress(attempt?.job);
  const deepLabel =
    deep && !offline ? `深読み中 ${deep.done}/${deep.total}` : "";
  const partial = partialSaved(saved);
  const progress = attempt
    ? needsRetryConfirmation(attempt)
      ? "要確認"
      : offline
        ? "中断中"
        : attempt.job?.status === "queued"
          ? "解析待ち"
          : deepLabel ||
            `解析中 ${Math.max(0, (attempt.job?.next || 0) - 1)}/${g.plies}`
    : saved
      ? ""
      : "未解析";
  const detail = `${dateShort(g.played_at)}・${g.plies}手${
    partial ? "　途中まで解析" : saved?.mode === "precise" ? "　精密解析" : ""
  }`;
  const status = !!progress && (
    <View
      style={[
        s.status,
        { backgroundColor: attempt ? colors.mint : colors.white },
      ]}
    >
      <Text style={font(attempt ? 900 : 700, 11.5, 1.3)}>{progress}</Text>
    </View>
  );
  const landscape = shares && (
    <View
      accessibilityLabel={
        partial
          ? "途中まで解析"
          : saved!.mode === "precise"
            ? "精密解析済み"
            : "解析済み"
      }
      pointerEvents="none"
      style={hero ? s.heroRidge : StyleSheet.absoluteFill}
    >
      <Ridge shares={shares} soft={!hero} />
    </View>
  );
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${g.black} 対 ${g.white}、${g.plies}手を開く${deepLabel ? `、${deepLabel}` : ""}`}
        onPress={onOpen}
        style={({ pressed }) => [
          hero ? s.hero : s.card,
          hero && !!shares && { backgroundColor: colors.opp },
          pressed && { transform: [{ scale: 0.98 }] },
        ]}
      >
        {landscape}
        {hero ? (
          <>
            <View style={s.heroTop}>
              <ResultKoma game={g} size={64} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={font(700, 12.5, 1.4)}>{sideOf(g)}</Text>
                <Text
                  numberOfLines={1}
                  style={[font("display", 25, 1.25), { paddingRight: 34 }]}
                >
                  {titleOf(g)}
                </Text>
                <Text style={[font(700, 12.5, 1.4), { marginTop: 2 }]}>
                  {detail}
                </Text>
              </View>
            </View>
            <View style={s.heroTags}>
              <GameTags game={g} />
              {status}
            </View>
          </>
        ) : (
          <>
            <ResultKoma game={g} size={48} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={s.title}>
                <Text
                  numberOfLines={1}
                  style={[font(900, 17, 1.3), { flexShrink: 1 }]}
                >
                  {titleOf(g)}
                </Text>
                <Text style={font(700, 11.5, 1.3)}>{sideOf(g)}</Text>
              </View>
              <Text style={[font(500, 12, 1.4), { marginTop: 1 }]}>
                {detail}
              </Text>
              <View style={s.tags}>
                <GameTags game={g} />
                {status}
              </View>
            </View>
            <View style={{ width: 26 }} />
          </>
        )}
      </Pressable>
      {/* 星はカードの上に重ねる（ボタンの中にボタンを入れない） */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          g.favorite ? "お気に入りから外す" : "お気に入りに入れる"
        }
        aria-selected={!!g.favorite}
        onPress={onFavorite}
        style={({ pressed }) => [
          s.star,
          hero && { top: 10, right: 10 },
          pressed && { transform: [{ scale: 0.85 }] },
        ]}
      >
        <Icon
          name="star"
          size={hero ? 24 : 21}
          strokeWidth={2.1}
          color={g.favorite ? colors.ink : colors.dash}
          fill={g.favorite ? colors.you : "none"}
        />
      </Pressable>
    </View>
  );
}
const s = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 88,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: radius.card,
    backgroundColor: colors.well,
    overflow: "hidden",
  },
  title: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 7,
    paddingRight: 10,
  },
  tags: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: 5,
    rowGap: 4,
    marginTop: 6,
  },
  status: {
    height: 22,
    justifyContent: "center",
    paddingHorizontal: 9,
    borderRadius: radius.pill,
  },
  star: {
    position: "absolute",
    top: 0,
    right: 0,
    width: 46,
    height: 46,
    alignItems: "center",
    justifyContent: "center",
  },
  hero: {
    minHeight: 224,
    padding: 18,
    borderRadius: 26,
    backgroundColor: colors.well,
    overflow: "hidden",
  },
  heroTop: { flexDirection: "row", alignItems: "center", gap: 14 },
  heroTags: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: 5,
    rowGap: 5,
    marginTop: 12,
  },
  // 文字は空（相手の色）の上に置き、稜線は下に広げる
  heroRidge: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 112,
  },
});
