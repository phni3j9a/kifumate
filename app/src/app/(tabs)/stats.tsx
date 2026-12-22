import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentRef,
} from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { router, useFocusEffect, useScrollToTop } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import Svg, {
  Circle,
  ClipPath,
  Defs,
  G,
  Line,
  Path,
  Rect,
  Text as SvgText,
} from "react-native-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Koma } from "../../components/koma";
import { Body, EmptyStage } from "../../components/stage";
import { TAB_SPACE } from "../../components/tab-bar";
import { ShareBar, Territory } from "../../components/territory";
import {
  AppBar,
  Button,
  EmptyNote,
  Hint,
  Problem,
  RoundButton,
  Screen,
  SectionTitle,
  Segmented,
  TextButton,
} from "../../components/ui";
import { Sheet } from "../../components/overlay";
import { Icon } from "../../components/icons";
import { colors, font, fonts, radius } from "../../components/theme";
import {
  TagFilterGroups,
  dimensionLabels,
} from "../../components/classification-tags";
import { useClassifications } from "../../components/classifications-provider";
import {
  matchesGame,
  statRows,
  tally,
  winLoss,
  type Dimension,
  type GameFilter,
} from "../../core/stats";
import { dateParts, dateShort } from "../../core/format";
import { listGameSummaries, type Game } from "../../storage/repository";

function Trend({ games }: { games: Game[] }) {
  const [point, setPoint] = useState<number | null>(null);
  const [width, setWidth] = useState(320);
  const points = games.slice(4).map((g, i) => ({
    game: g,
    games: games.slice(Math.max(0, i - 5), i + 5),
    rate: tally(games.slice(Math.max(0, i - 5), i + 5)).r,
  }));
  if (points.length < 2)
    return <EmptyNote>5局以上になると表示されます。</EmptyNote>;
  // 右端の数字の幅を空ける。グラフは形勢グラフと同じで、下の黄が勝ち、上の青が負けの割合
  const left = 34,
    right = width - 50,
    top = 6,
    bottom = 118;
  const X = (i: number) => left + ((right - left) * i) / (points.length - 1),
    Y = (r: number) => top + ((bottom - top) * (100 - r)) / 100;
  const d = points
    .map((p, i) => `${i ? "L" : "M"}${X(i)} ${Y(p.rate)}`)
    .join("");
  const last = points.at(-1)!;
  const label = (g: Game) => {
    const p = dateParts(g.played_at);
    return p ? `${p.m}/${p.d}` : "日付なし";
  };
  const selected = point === null ? null : points[point];
  const select = (x: number) =>
    setPoint(
      Math.max(
        0,
        Math.min(
          points.length - 1,
          Math.round(((x - left) / (right - left)) * (points.length - 1)),
        ),
      ),
    );
  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => true}
      onResponderGrant={(e) => select(e.nativeEvent.locationX)}
      onResponderMove={(e) => select(e.nativeEvent.locationX)}
      onResponderRelease={() => setPoint(null)}
    >
      <Svg
        width={width}
        height={142}
        accessibilityLabel={`直近10局の勝率の推移。最新は${last.rate}%`}
      >
        <Defs>
          <ClipPath id="trend">
            <Rect
              x={left}
              y={top}
              width={right - left}
              height={bottom - top}
              rx={12}
            />
          </ClipPath>
        </Defs>
        <G clipPath="url(#trend)">
          <Rect
            x={left}
            y={top}
            width={right - left}
            height={bottom - top}
            fill={colors.opp}
          />
          <Path
            d={`${d}L${right} ${bottom}L${left} ${bottom}Z`}
            fill={colors.you}
          />
          <Line
            x1={left}
            x2={right}
            y1={Y(50)}
            y2={Y(50)}
            stroke={colors.ink}
            opacity={0.34}
            strokeDasharray="3 3"
          />
          <Path
            d={d}
            fill="none"
            stroke={colors.ink}
            strokeWidth={2.5}
            strokeLinejoin="round"
          />
        </G>
        {[0, 50, 100].map((r) => (
          <SvgText
            key={r}
            x={left - 6}
            y={r === 100 ? top + 8 : r === 0 ? bottom : Y(r) + 3.5}
            textAnchor="end"
            fill={colors.ink2}
            fontFamily={fonts[700]}
            fontSize={10.5}
          >
            {r}%
          </SvgText>
        ))}
        {point !== null && (
          <Line
            x1={X(point)}
            x2={X(point)}
            y1={top}
            y2={bottom}
            stroke={colors.ink}
            strokeWidth={2}
          />
        )}
        <Circle
          cx={X(point ?? points.length - 1)}
          cy={Y((selected ?? last).rate)}
          r={6}
          fill={colors.white}
          stroke={colors.ink}
          strokeWidth={2.5}
        />
        <SvgText
          x={right + 10}
          y={Math.max(16, Math.min(bottom, Y(last.rate) + 5.5))}
          fontFamily={fonts.display}
          fontSize={15}
          fill={colors.ink}
        >
          {last.rate}%
        </SvgText>
        <SvgText
          x={left}
          y={136}
          fontFamily={fonts[700]}
          fontSize={11}
          fill={colors.ink2}
        >
          {label(points[0]!.game)}
        </SvgText>
        <SvgText
          x={right}
          y={136}
          textAnchor="end"
          fontFamily={fonts[700]}
          fontSize={11}
          fill={colors.ink2}
        >
          {label(last.game)}
        </SvgText>
      </Svg>
      {selected && (
        <View pointerEvents="none" style={s.tooltip}>
          <Text style={font(900, 13, 1.4, colors.white)}>
            {selected.rate}%　{label(selected.game)} までの
            {selected.games.length}局
          </Text>
        </View>
      )}
    </View>
  );
}
const marks = {
  win: { fill: colors.you, down: false },
  loss: { fill: colors.opp, down: true },
  draw: { fill: colors.white, down: false },
  unknown: { fill: colors.white, down: false },
} as const;
/** 1局の勝敗。盤の駒と同じ形で、負けは逆さまにする */
function ResultMark({
  result,
  size,
}: {
  result: keyof typeof marks;
  size: number;
}) {
  const { fill, down } = marks[result];
  return (
    <Koma
      size={size}
      fill={fill}
      down={down}
      outline={size > 20 ? 2 : 1.5}
      dashed={result === "unknown"}
    />
  );
}
export default function Stats() {
  const db = useSQLiteContext();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [stage, setStage] = useState(0);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  useScrollToTop(scroll);
  const { revision, pending } = useClassifications();
  const [games, setGames] = useState<Game[] | null>(null),
    [error, setError] = useState("");
  const [filter, setFilter] = useState<GameFilter>({}),
    [dimension, setDimension] = useState<Dimension>("myst"),
    [sheet, setSheet] = useState(false);
  const [now, setNow] = useState(0);
  const load = useCallback(async () => {
    try {
      setGames(await listGameSummaries(db));
      setNow(Date.now());
      setError("");
    } catch {
      setError("戦績を読めませんでした。もう一度お試しください。");
    }
  }, [db]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  useEffect(() => {
    if (!revision) return;
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [load, revision]);
  if (error)
    return (
      <Screen>
        <AppBar title="戦績" />
        <Problem text={error}>
          <Button onPress={() => void load()}>もう一度</Button>
        </Problem>
      </Screen>
    );
  if (!games)
    return (
      <Screen>
        <AppBar title="戦績" />
        <Body />
      </Screen>
    );
  if (!games.some((g) => g.self_side && !g.is_sample))
    return (
      <EmptyStage
        bar="戦績"
        image="sys-empty"
        title="まだ集計できる対局がありません"
        detail="自分の対局を取り込むと、勝率や、戦法・囲いごとの成績がここに出ます。"
      >
        <Button
          kind="pri"
          icon="plus"
          style={{ marginTop: 10 }}
          onPress={() => router.push("/import")}
        >
          棋譜を取り込む
        </Button>
      </EmptyStage>
    );
  const visible = games.filter(
      (g) => g.self_side && !g.is_sample && matchesGame(g, filter, now),
    ),
    t = tally(visible);
  const chron = [...visible].sort(
    (a, b) =>
      (dateParts(a.played_at)?.time ?? 0) - (dateParts(b.played_at)?.time ?? 0),
  );
  const open = (extra: Record<string, string> = {}) =>
    router.push({
      pathname: "/records",
      params: { ...filter, title: "対局の一覧", ...extra },
    });
  const rows = statRows(visible, dimension);
  // 桁が増えても幅が狭くても、「勝」「敗」と1行に収める
  const digits = Math.max(String(t.w).length, String(t.l).length);
  const scoreSize = Math.min(
    58,
    Math.floor(((width - 36 - 115) / 2 - 26) / (digits * 0.74)),
  );
  // 勝敗が決まった対局がなければ、どちらの陣地でもない色にする
  const decided = t.w + t.l > 0;
  const field = decided ? (
    <Territory
      share={t.r}
      slant={132}
      style={[StyleSheet.absoluteFill, { bottom: undefined, height: stage }]}
    />
  ) : (
    <View
      style={[
        StyleSheet.absoluteFill,
        { bottom: undefined, height: stage, backgroundColor: colors.neutral },
      ]}
    />
  );
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        ref={scroll}
        bounces={false}
        contentContainerStyle={{
          paddingBottom: insets.bottom + TAB_SPACE + 8,
        }}
      >
        <View
          onLayout={(e) => setStage(e.nativeEvent.layout.height)}
          style={{ paddingTop: insets.top, paddingBottom: radius.sheet }}
        >
          {field}
          <AppBar title="戦績" note={t.n ? `自分の対局 ${t.n}局` : undefined}>
            <RoundButton
              icon="filter"
              label="戦績の絞り込み"
              onPress={() => setSheet(true)}
            />
          </AppBar>
          <View style={s.filters}>
            <View style={{ flex: 1 }}>
              <Segmented
                small
                onColor
                label="戦績の期間"
                options={[
                  ["", "全期間"],
                  ["90", "90日"],
                  ["30", "30日"],
                ]}
                value={filter.period ?? ""}
                onChange={(period) => setFilter({ ...filter, period })}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Segmented
                small
                onColor
                label="戦績の先後"
                options={[
                  ["", "両方"],
                  ["black", "先手"],
                  ["white", "後手"],
                ]}
                value={filter.side ?? ""}
                onChange={(side) => setFilter({ ...filter, side })}
              />
            </View>
          </View>
          {t.n > 0 && (
            <>
              <View style={s.score}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${t.w}勝の対局を表示`}
                  onPress={() => open({ result: "win", title: "勝った対局" })}
                  style={({ pressed }) => [s.side, pressed && { opacity: 0.6 }]}
                >
                  <Text
                    numberOfLines={1}
                    style={font("display", scoreSize, 1.1)}
                  >
                    {t.w}
                    <Text style={font("display", 22, 1.1)}>勝</Text>
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`勝率${t.r}%の対局を表示`}
                  onPress={() =>
                    open({ result: "decided", title: "勝敗が決まった対局" })
                  }
                  style={({ pressed }) => [
                    s.rate,
                    pressed && { transform: [{ scale: 0.95 }] },
                  ]}
                >
                  <View style={StyleSheet.absoluteFill}>
                    <Koma size={124} fill={colors.white} outline={2.5} />
                  </View>
                  <Text style={font(900, 12, 1.3)}>勝率</Text>
                  <Text style={font("display", 27, 1.15)}>
                    {decided ? `${t.r}%` : "—"}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${t.l}敗の対局を表示`}
                  onPress={() => open({ result: "loss", title: "負けた対局" })}
                  style={({ pressed }) => [
                    s.side,
                    { alignItems: "flex-end" },
                    pressed && { opacity: 0.6 },
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    style={font("display", scoreSize, 1.1)}
                  >
                    {t.l}
                    <Text style={font("display", 22, 1.1)}>敗</Text>
                  </Text>
                </Pressable>
              </View>
              <View style={s.more}>
                {t.d > 0 && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="引き分けの対局を表示"
                    onPress={() =>
                      open({ result: "draw", title: "引き分けの対局" })
                    }
                    style={({ pressed }) => [
                      s.pill,
                      pressed && { opacity: 0.6 },
                    ]}
                  >
                    <Text style={font(900, 13, 1.3)}>引き分け {t.d}</Text>
                    <Icon name="next" size={12} strokeWidth={3} />
                  </Pressable>
                )}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${t.n}局を表示`}
                  onPress={() => open()}
                  style={({ pressed }) => [s.pill, pressed && { opacity: 0.6 }]}
                >
                  <Text style={font(900, 13, 1.3)}>{t.n}局の一覧</Text>
                  <Icon name="next" size={12} strokeWidth={3} />
                </Pressable>
              </View>
            </>
          )}
        </View>
        <View style={s.sheet}>
          {pending && (
            <Hint>
              戦法と囲いを判定しています。終わった対局から反映します。
            </Hint>
          )}
          {!t.n ? (
            <>
              <EmptyNote>この条件の対局はありません。</EmptyNote>
              {(filter.myst || filter.mycs || filter.opst) && (
                <TextButton onPress={() => setFilter({})}>
                  条件をすべて外す
                </TextButton>
              )}
            </>
          ) : (
            <>
              <SectionTitle first>先手・後手</SectionTitle>
              <View style={{ flexDirection: "row", gap: 10 }}>
                {(["black", "white"] as const).map((side) => {
                  const half = tally(
                    visible.filter((g) => g.self_side === side),
                  );
                  return (
                    <Pressable
                      key={side}
                      accessibilityRole="button"
                      accessibilityLabel={`${side === "black" ? "先手" : "後手"}の対局を表示`}
                      onPress={() =>
                        open({
                          side,
                          title: side === "black" ? "先手の対局" : "後手の対局",
                        })
                      }
                      style={({ pressed }) => [
                        { flex: 1 },
                        pressed && { transform: [{ scale: 0.98 }] },
                      ]}
                    >
                      <Territory
                        share={half.w + half.l ? half.r : 0}
                        slant={34}
                        style={[
                          s.half,
                          !(half.w + half.l) && {
                            backgroundColor: colors.neutral,
                          },
                        ]}
                      >
                        <Text style={font(900, 13, 1.3)}>
                          {side === "black" ? "☗先手" : "☖後手"}
                        </Text>
                        <Text
                          style={[font("display", 26, 1.2), { marginTop: 6 }]}
                        >
                          {half.w + half.l ? `${half.r}%` : "—"}
                        </Text>
                        <Text style={font(700, 12.5, 1.3)}>
                          {winLoss(half)}
                        </Text>
                      </Territory>
                    </Pressable>
                  );
                })}
              </View>
              <SectionTitle>最近の勝敗（左が古い対局）</SectionTitle>
              <View style={s.history}>
                {chron.slice(-20).map((g) => (
                  <Pressable
                    key={g.id}
                    accessibilityRole="button"
                    accessibilityLabel={`${dateShort(g.played_at)} ${g.black} 対 ${g.white}を開く`}
                    onPress={() => router.push(`/game/${g.id}`)}
                    style={({ pressed }) => [
                      s.mark,
                      pressed && { transform: [{ scale: 0.88 }] },
                    ]}
                  >
                    <ResultMark result={g.result} size={31} />
                  </Pressable>
                ))}
              </View>
              <View style={s.legend}>
                {(
                  [
                    ["win", "勝ち"],
                    ["loss", "負け"],
                    ...(t.d ? [["draw", "引き分け"] as const] : []),
                    ...(t.u ? [["unknown", "結果不明"] as const] : []),
                  ] as const
                ).map(([r, l]) => (
                  <Pressable
                    key={r}
                    accessibilityRole="button"
                    onPress={() => open({ result: r, title: l })}
                    hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 5,
                    }}
                  >
                    <ResultMark result={r} size={14} />
                    <Text style={font(700, 12.5, 1.3)}>{l}</Text>
                  </Pressable>
                ))}
              </View>
              {(t.d > 0 || t.u > 0) && (
                <Hint>
                  引き分けと、結果がわからない対局は、勝率に数えていません。
                </Hint>
              )}
              <SectionTitle>勝率の移り変わり（直近10局ごと）</SectionTitle>
              <Trend games={chron} />
              <SectionTitle>戦法・囲いごとの成績</SectionTitle>
              <Segmented
                label="戦績の内訳"
                options={
                  Object.entries(dimensionLabels) as [Dimension, string][]
                }
                value={dimension}
                onChange={setDimension}
              />
              <View style={{ marginTop: 6 }}>
                {rows.map((row, i) => (
                  <Pressable
                    key={`${row.id}-${i}`}
                    accessibilityRole="button"
                    accessibilityLabel={`${row.name} ${row.total.n}局 ${winLoss(row.total)} ${row.total.r}%の対局を表示`}
                    onPress={() =>
                      open({
                        dim: dimension,
                        value: row.id,
                        family: row.family ?? "",
                        title: row.name,
                      })
                    }
                    style={({ pressed }) => [
                      s.row,
                      i > 0 &&
                        !row.depth && {
                          borderTopWidth: 1.5,
                          borderColor: colors.hair,
                        },
                      { paddingLeft: row.depth * 18 },
                      pressed && { opacity: 0.55 },
                    ]}
                  >
                    <View style={s.rowTop}>
                      <Text
                        numberOfLines={1}
                        style={[
                          font(
                            row.depth ? 700 : 900,
                            row.depth ? 14 : 16,
                            1.3,
                            row.id === "未分類" ? colors.ink2 : colors.ink,
                          ),
                          { flex: 1 },
                        ]}
                      >
                        {row.name}
                      </Text>
                      <Text style={font(700, 12.5, 1.2, colors.ink2)}>
                        {row.total.n}局 {winLoss(row.total)}
                      </Text>
                      <Text
                        style={[
                          font("display", row.depth ? 14 : 17, 1.2),
                          { minWidth: 50, textAlign: "right" },
                        ]}
                      >
                        {row.total.r}%
                      </Text>
                      <Icon
                        name="next"
                        size={13}
                        color={colors.ink2}
                        strokeWidth={2.4}
                      />
                    </View>
                    <ShareBar
                      height={row.depth ? 8 : 12}
                      share={row.total.w + row.total.l ? row.total.r : null}
                    />
                  </Pressable>
                ))}
              </View>
              <Hint>
                行をタップすると、その対局の一覧が開きます。複数の戦法や囲いに当てはまる対局は、それぞれの行に数えます（合計の対局数は重複しません）。
              </Hint>
              <Hint>
                戦法や囲いの判定がちがうときは、対局を開いて「…」→「対局情報」から直せます。
              </Hint>
            </>
          )}
        </View>
      </ScrollView>
      {/* 送った中身がステータスバーと重ならないように、舞台の上のはしだけを残す */}
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          { bottom: undefined, height: insets.top, overflow: "hidden" },
        ]}
      >
        {field}
      </View>
      <Sheet
        auto
        visible={sheet}
        title="戦績の絞り込み"
        onClose={() => setSheet(false)}
        footer={
          <>
            <Button
              kind="pri"
              wide
              onPress={() => setSheet(false)}
            >{`${visible.length}局を表示`}</Button>
            <TextButton onPress={() => setFilter({})}>
              条件をすべて外す
            </TextButton>
          </>
        }
      >
        <TagFilterGroups games={games} filter={filter} onChange={setFilter} />
      </Sheet>
    </View>
  );
}
const s = StyleSheet.create({
  filters: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 14,
    paddingTop: 2,
  },
  score: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 16,
    paddingHorizontal: 18,
  },
  side: { flex: 1, minHeight: 64, justifyContent: "center" },
  rate: {
    width: 115,
    height: 124,
    alignItems: "center",
    justifyContent: "center",
    paddingTop: 22,
  },
  more: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 8,
    paddingTop: 10,
    paddingBottom: 14,
  },
  pill: {
    height: 32,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingLeft: 14,
    paddingRight: 11,
    borderRadius: radius.pill,
    backgroundColor: colors.veil,
  },
  sheet: {
    marginTop: -radius.sheet,
    paddingTop: 20,
    paddingHorizontal: 16,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    backgroundColor: colors.bg,
  },
  half: { padding: 14, borderRadius: radius.card },
  history: { flexDirection: "row", flexWrap: "wrap" },
  mark: {
    width: "10%",
    height: 42,
    alignItems: "center",
    justifyContent: "center",
  },
  legend: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: 16,
    rowGap: 8,
    marginTop: 8,
    marginHorizontal: 4,
  },
  row: { gap: 8, paddingVertical: 13 },
  rowTop: { flexDirection: "row", alignItems: "center", gap: 8 },
  tooltip: {
    position: "absolute",
    top: -26,
    alignSelf: "center",
    paddingVertical: 5,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.ink,
  },
});
