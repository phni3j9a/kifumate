import { randomUUID } from "expo-crypto";
import { addSampleGame } from "../../storage/sample";
import {
  TagFilterGroups,
  dimensionLabels,
} from "../../components/classification-tags";
import { useClassifications } from "../../components/classifications-provider";
import {
  matchesGame,
  matchesStatRow,
  strategyNames,
  tagsOf,
  tagName,
  winLoss,
  tally as tallyStats,
  type Dimension,
  type GameFilter,
  type PlayerSide,
  type Tags,
} from "../../core/stats";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  router,
  useFocusEffect,
  useLocalSearchParams,
  useScrollToTop,
} from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { GameCard } from "../../components/game-card";
import { Icon } from "../../components/icons";
import { KifHelpLink } from "../../components/kif-help";
import { Sheet, toast } from "../../components/overlay";
import { Body, EmptyStage } from "../../components/stage";
import { TAB_SPACE } from "../../components/tab-bar";
import { Territory } from "../../components/territory";
import { colors, font, line, radius, shadow } from "../../components/theme";
import {
  AppBar,
  Button,
  Chip,
  EmptyState,
  MascotImage,
  Problem,
  PageHeader,
  RoundButton,
  Screen,
  TextButton,
  Underlined,
} from "../../components/ui";
import { dateParts } from "../../core/format";
import { useAnalysis } from "../../analysis/provider";
import { partialSaved } from "../../analysis/types";
import {
  listGameSummaries,
  toggleFavorite,
  type Game,
} from "../../storage/repository";

const quicks = [
  ["all", "すべて"],
  ["favorite", "お気に入り"],
  ["win", "勝ち"],
  ["loss", "負け"],
  ["none", "未解析"],
] as const;
type Quick = (typeof quicks)[number][0];
const noFilter: GameFilter = { scope: "", side: "", period: "" };
const groups = [
  [
    "scope",
    "対象",
    [
      ["", "すべて"],
      ["self", "自分の対局"],
      ["other", "自分以外"],
    ],
  ],
  [
    "side",
    "先手・後手",
    [
      ["", "すべて"],
      ["black", "☗先手"],
      ["white", "☖後手"],
    ],
  ],
  [
    "period",
    "期間",
    [
      ["", "すべて"],
      ["90", "90日"],
      ["30", "30日"],
    ],
  ],
] as const;
const emptyQuick: Record<Quick, string> = {
  all: "条件に合う棋譜がありません",
  favorite: "お気に入りの棋譜はまだありません",
  win: "勝った対局はまだありません",
  loss: "負けた対局はありません",
  none: "未解析の棋譜はありません",
};
const monthOf = (g: Game) => {
  const p = dateParts(g.played_at);
  return p ? `${p.y}年${p.m}月` : "日付なし";
};

export default function Games({ drilldown = false }: { drilldown?: boolean }) {
  const params = useLocalSearchParams<{
    dim?: Dimension;
    value?: string;
    family?: Tags["family"];
    period?: string;
    side?: string;
    result?: string;
    myst?: string;
    mycs?: string;
    opst?: string;
    title?: string;
  }>();
  const { revision } = useClassifications();
  const db = useSQLiteContext();
  const { records, offline, quota, controller } = useAnalysis();
  const insets = useSafeAreaInsets();
  const list = useRef<FlatList<Game>>(null);
  useScrollToTop(list);
  const [games, setGames] = useState<Game[] | null>(null),
    [error, setError] = useState("");
  const [query, setQuery] = useState(""),
    [searching, setSearching] = useState(false),
    [quick, setQuick] = useState<Quick>("all"),
    [filter, setFilter] = useState<GameFilter>(
      drilldown
        ? {
            scope: "self",
            period: params.period,
            side: params.side,
            result: params.result,
            myst: params.myst,
            mycs: params.mycs,
            opst: params.opst,
          }
        : noFilter,
    ),
    [sheet, setSheet] = useState(false),
    [today, setToday] = useState(0); // 期間の絞り込みの基準（読み込んだ時点）
  const load = useCallback(async () => {
    try {
      setGames(await listGameSummaries(db));
      setToday(Date.now());
      setError("");
    } catch {
      setError("一覧を読めませんでした。もう一度お試しください。");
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
  async function favorite(g: Game) {
    try {
      await toggleFavorite(db, g);
      await load();
    } catch {
      toast("お気に入りを保存できませんでした");
    }
  }
  function listTop() {
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }
  function changeFilter(next: GameFilter) {
    listTop();
    setFilter(next);
  }
  function clear() {
    changeFilter(noFilter);
    setQuery("");
    setSearching(false);
    setQuick("all");
  }
  if (error)
    return (
      <Screen>
        <AppBar title="棋譜" />
        <Problem text={error}>
          <Button onPress={() => void load()}>もう一度</Button>
        </Problem>
      </Screen>
    );
  if (!games)
    return (
      <Screen>
        <AppBar title="棋譜" />
        <Body />
      </Screen>
    );
  if (!games.length)
    return (
      <EmptyStage
        bar="棋譜"
        image="sys-empty"
        title="まだ棋譜がありません"
        detail="指した将棋のKIFを取り込むと、ここに並びます。解析して、振り返りを始めましょう。"
      >
        <Button
          kind="pri"
          icon="plus"
          style={{ marginTop: 10 }}
          onPress={() => router.push("/import")}
        >
          棋譜を取り込む
        </Button>
        <TextButton
          onPress={() => {
            void addSampleGame(db, randomUUID)
              .then(async (id) => {
                await controller.init();
                router.push(`/game/${id}`);
              })
              .catch(() => toast("見本の対局を開けませんでした"));
          }}
        >
          見本の対局で試してみる
        </TextButton>
        <KifHelpLink />
      </EmptyStage>
    );
  const q = query.normalize("NFKC").trim().toLowerCase();
  const visible = games.filter((g) => {
    if (
      q &&
      !`${g.black} ${g.white} ${g.played_at} ${["black", "white"]
        .flatMap((side) => {
          const t = tagsOf(g, side as PlayerSide);
          return [
            ...strategyNames(t),
            ...t.castles.map((id) => tagName("castles", id)),
          ];
        })
        .join(" ")}`
        .normalize("NFKC")
        .toLowerCase()
        .includes(q)
    )
      return false;
    if (
      quick === "none" &&
      records[g.id]?.saved &&
      !partialSaved(records[g.id]?.saved)
    )
      return false;
    if (quick === "favorite" && !g.favorite) return false;
    if (
      (quick === "win" || quick === "loss") &&
      !(g.self_side && !g.is_sample && g.result === quick)
    )
      return false;
    if (!matchesGame(g, filter, today)) return false;
    if (
      drilldown &&
      params.dim &&
      !matchesStatRow(g, params.dim, params.value ?? "", params.family)
    )
      return false;
    return true;
  });
  const active = Object.values(filter).filter(Boolean).length;
  const parts = [
    filter.scope && (filter.scope === "self" ? "自分の対局" : "自分以外"),
    filter.side && (filter.side === "black" ? "先手" : "後手"),
    filter.period && `直近${filter.period}日`,
    ...(["myst", "mycs", "opst"] as const).map(
      (dim) =>
        filter[dim] &&
        `${dim === "myst" ? "自分" : dim === "mycs" ? "囲い" : "相手"}：${tagName(dim === "mycs" ? "castles" : "strategies", filter[dim]!)}`,
    ),
    query.trim() && `「${query.trim()}」`,
  ].filter(Boolean);
  const total = tallyStats(visible);
  const tally = total.n ? `（${winLoss(total)}）` : "";
  // 見出しの面も陣地にする。自分の対局の、勝ちと負けの割合で左右を分ける
  const all = tallyStats(games);
  const share = all.w + all.l ? (100 * all.w) / (all.w + all.l) : 100;
  // 絞り込みも検索もしていないときだけ、いちばん新しい対局を大きく見せる
  const featured =
    !drilldown && quick === "all" && !parts.length && visible.length > 0;
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Territory
        share={drilldown ? 100 : share}
        from={drilldown ? 100 : 50}
        slant={64}
        style={[s.stage, { paddingTop: insets.top }]}
      >
        {drilldown ? (
          <PageHeader
            title={params.title || "対局の一覧"}
            subtitle={`${params.dim ? dimensionLabels[params.dim] : "自分の対局"}・${visible.length}局 ${winLoss(tallyStats(visible))}`}
          />
        ) : (
          <AppBar title="棋譜" note={`${games.length}局`}>
            {quota && !quota.paid && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`今週の解析 あと${quota.totalRemaining}局`}
                onPress={() => router.push("/plan")}
                style={({ pressed }) => [s.upl, pressed && s.down]}
              >
                <Text style={font(700, 12, 1.2)}>今週の解析</Text>
                <Text style={font(900, 13, 1.2)}>
                  あと{quota.totalRemaining}局
                </Text>
              </Pressable>
            )}
            {!searching && (
              <RoundButton
                icon="search"
                label="検索"
                onPress={() => setSearching(true)}
              />
            )}
          </AppBar>
        )}
        {offline && (
          <Text
            style={[
              font(700, 12, 1.5),
              { paddingHorizontal: 18, paddingBottom: 8 },
            ]}
          >
            オフラインです。保存済みの棋譜と解析結果は見られます。
          </Text>
        )}
        {searching && (
          <View style={s.sf}>
            <Icon name="search" size={18} strokeWidth={2.4} />
            <TextInput
              autoFocus
              accessibilityLabel="棋譜を検索"
              placeholder="対局者名・戦法・囲い・日付"
              placeholderTextColor={colors.ink2}
              value={query}
              onChangeText={setQuery}
              inputMode="search"
              returnKeyType="search"
              autoCapitalize="none"
              autoCorrect={false}
              style={s.sfInput}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="検索を閉じる"
              onPress={() => {
                setSearching(false);
                setQuery("");
              }}
              style={s.sfClose}
            >
              <Icon name="x" size={17} strokeWidth={2.4} />
            </Pressable>
          </View>
        )}
        {!drilldown && (
          <View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              accessibilityLabel="絞り込み"
              contentContainerStyle={s.chs}
            >
              <Chip
                raised
                icon="filter"
                label="絞り込み"
                count={active}
                onPress={() => setSheet(true)}
              />
              {quicks.map(([value, label]) => (
                <Chip
                  key={value}
                  onColor
                  label={label}
                  selected={quick === value}
                  onPress={() => {
                    listTop();
                    setQuick(value);
                  }}
                />
              ))}
            </ScrollView>
          </View>
        )}
        {!drilldown && parts.length > 0 && (
          <View style={s.fsum}>
            <Text style={[font(700, 12.5, 1.4), { flex: 1 }]}>
              {parts.join("・")}　{visible.length}局{tally}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={clear}
              hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
              style={{ paddingVertical: 7, paddingHorizontal: 8 }}
            >
              <Underlined>解除</Underlined>
            </Pressable>
          </View>
        )}
      </Territory>
      <Body style={s.sheet}>
        <FlatList
          ref={list}
          data={visible}
          keyExtractor={(g) => g.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            s.gl,
            { paddingBottom: insets.bottom + (drilldown ? 24 : TAB_SPACE) },
          ]}
          ListEmptyComponent={
            <EmptyState
              small
              image="sys-noresults"
              title={
                query.trim()
                  ? `「${query.trim()}」に合う棋譜がありません`
                  : active
                    ? "条件に合う棋譜がありません"
                    : emptyQuick[quick]
              }
            >
              {!drilldown && (
                <Button size="sm" style={{ marginTop: 10 }} onPress={clear}>
                  すべての棋譜を表示
                </Button>
              )}
            </EmptyState>
          }
          renderItem={({ item: g, index }) => {
            const month = monthOf(g);
            const hero = featured && index === 0;
            return (
              <>
                {(index === 0 || monthOf(visible[index - 1]!) !== month) && (
                  <Text
                    accessibilityRole="header"
                    style={[s.mh, index === 0 && { marginTop: hero ? 14 : 4 }]}
                  >
                    {month}
                  </Text>
                )}
                <View style={{ marginBottom: hero ? 12 : 8 }}>
                  <GameCard
                    game={g}
                    hero={hero}
                    analysis={records[g.id]}
                    offline={offline}
                    onOpen={() => router.push(`/game/${g.id}`)}
                    onFavorite={() => void favorite(g)}
                  />
                  {hero && (
                    <View pointerEvents="none" style={s.peek}>
                      <MascotImage name="peek" height={64} />
                    </View>
                  )}
                </View>
              </>
            );
          }}
        />
      </Body>
      <Sheet
        height="70%"
        visible={sheet}
        title="絞り込み"
        onClose={() => setSheet(false)}
        footer={
          <>
            <Button kind="pri" wide onPress={() => setSheet(false)}>
              {`${visible.length}局を表示`}
            </Button>
            {active > 0 && (
              <TextButton onPress={() => changeFilter(noFilter)}>
                条件をすべて外す
              </TextButton>
            )}
          </>
        }
      >
        {groups.map(([key, label, options], i) => (
          <View key={key}>
            <Text
              accessibilityRole="header"
              style={[s.fgrp, i === 0 && { marginTop: 4 }]}
            >
              {label}
            </Text>
            <View style={s.opt}>
              {options.map(([value, text]) => (
                <Chip
                  key={value}
                  label={text}
                  selected={filter[key] === value}
                  onPress={() => changeFilter({ ...filter, [key]: value })}
                />
              ))}
            </View>
          </View>
        ))}
        <TagFilterGroups
          games={games}
          filter={filter}
          onChange={changeFilter}
        />
      </Sheet>
    </View>
  );
}
const s = StyleSheet.create({
  stage: { paddingBottom: radius.sheet },
  sheet: { marginTop: -radius.sheet },
  down: { transform: [{ translateY: 2 }], boxShadow: "none" },
  upl: {
    height: 38,
    flexDirection: "row",
    alignItems: "center",
    columnGap: 5,
    paddingHorizontal: 13,
    borderWidth: line.ol,
    borderColor: colors.ink,
    borderRadius: radius.pill,
    backgroundColor: colors.white,
    boxShadow: shadow.small,
  },
  sf: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    height: 48,
    marginHorizontal: 14,
    marginBottom: 10,
    paddingLeft: 16,
    paddingRight: 8,
    borderWidth: line.ol,
    borderColor: colors.ink,
    borderRadius: radius.pill,
    backgroundColor: colors.white,
  },
  sfInput: {
    flex: 1,
    minWidth: 0,
    height: "100%",
    paddingVertical: 0,
    fontFamily: font(500, 16).fontFamily,
    fontSize: 16,
    color: colors.ink,
    outlineWidth: 0,
    outlineStyle: "solid", // Web: auto のままだと幅0でも既定のフォーカス枠が出る
  },
  sfClose: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
  },
  chs: { gap: 7, paddingTop: 2, paddingHorizontal: 14, paddingBottom: 14 },
  fsum: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 14,
    marginBottom: 12,
    paddingVertical: 4,
    paddingLeft: 16,
    paddingRight: 8,
    borderRadius: radius.field,
    backgroundColor: colors.veil,
  },
  gl: { paddingTop: 12, paddingHorizontal: 12 },
  mh: {
    ...font("display", 16, 1.3),
    marginTop: 18,
    marginHorizontal: 8,
    marginBottom: 9,
  },
  // いちばん新しい対局のふちに手をかけて、のぞいている
  peek: { position: "absolute", top: -53, right: 58 },
  fgrp: {
    ...font(900, 14, 1.3),
    marginTop: 20,
    marginHorizontal: 4,
    marginBottom: 9,
  },
  opt: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
});
