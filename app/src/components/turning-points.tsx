import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { TurningPoint } from "../analysis/display";
import { GraphMarkIcon } from "./graph-mark";
import { Icon } from "./icons";
import { Sheet } from "./overlay";
import { colors, font, line, radius } from "./theme";
import { EmptyNote } from "./ui";

// モックの「勝負所」（game.js の turnsHTML、app.css の .tp*）と同じ形。

/** 盤の左下の入口（.brl）。解析済みのときだけ件数を出す */
export function TurningPointsButton({
  count,
  onPress,
}: {
  count: number | null;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`勝負所の一覧${count === null ? "" : `、${count}手`}`}
      hitSlop={{ top: 9, bottom: 9, left: 4, right: 4 }}
      onPress={onPress}
      style={s.pill}
    >
      <Icon name="flag" size={12} strokeWidth={2.2} />
      <Text style={font(700, 11, 1.2, colors.ink2)}>
        勝負所
        {count !== null && <Text style={font(900, 11, 1.2)}> {count}</Text>}
      </Text>
    </Pressable>
  );
}

export function TurningPointsSheet({
  onClose,
  state,
  list,
  ply,
  own,
  you,
  opponent,
  onJump,
  onDeepRead,
}: {
  onClose: () => void;
  /** none：未解析、running：解析中・解析待ち、partial：復元した途中結果、done：解析済み */
  state: "none" | "running" | "partial" | "done";
  list: TurningPoint[];
  /** 強調する行。盤に出ている手、または、その手前を深く読んでいる手 */
  ply: number;
  own: boolean;
  you: string;
  opponent: string;
  onJump: (ply: number) => void;
  /** その手を指す前の局面を、リアルタイム解析で読む */
  onDeepRead: (ply: number) => void;
}) {
  const [row, setRow] = useState<{ y: number; height: number } | null>(null);
  const done = state === "done";
  return (
    <Sheet
      visible
      title={done ? `勝負所（${list.length}手）` : "勝負所"}
      onClose={onClose}
      scrollRow={row}
    >
      {!done ? (
        <EmptyNote>
          {state === "running"
            ? "解析が終わると、印の付いた手がここに並びます。"
            : state === "partial"
              ? "途中までの結果だけを復元しています。\n解析し直すと、印の付いた手がここに並びます。"
              : "解析すると、悪手・疑問手・詰み逃しなど\n印の付いた手がここに並びます。"}
        </EmptyNote>
      ) : !list.length ? (
        <EmptyNote>
          {
            "印の付いた手はありませんでした。\n印は、31手目以降で形勢が大きく動いた手に付きます。"
          }
        </EmptyNote>
      ) : (
        <>
          <Text style={s.caption}>{you}の勝率</Text>
          {list.map((t) => {
            const best = t.best
              ? `${own && t.self ? "おすすめは" : "最善は"} ${t.best}`
              : "";
            const hint = t.deep
              ? best || "最善の手"
              : t.mate
                ? `${t.mate}手詰めあり`
                : best;
            const reading = t.deep?.reading.join(" ");
            return (
              <View
                key={t.ply}
                onLayout={
                  t.ply === ply
                    ? (e) => setRow(e.nativeEvent.layout)
                    : undefined
                }
                style={[
                  s.item,
                  t.ply === ply && { backgroundColor: colors.you },
                ]}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={[
                    `${t.ply}手目 ${t.text}`,
                    `${t.self ? you : opponent}の手`,
                    t.mark,
                    `${you}の勝率 ${t.before}%から${t.after}%`,
                    t.deep ? `深読み ${hint}` : hint,
                    t.deep && `評価値 ${t.deep.score}`,
                    reading && `読み筋 ${reading}`,
                  ]
                    .filter(Boolean)
                    .join("、")}
                  aria-selected={t.ply === ply}
                  onPress={() => onJump(t.ply)}
                  style={s.row}
                >
                  <View style={s.top}>
                    <View style={s.no}>
                      <View
                        style={[
                          s.dot,
                          { backgroundColor: t.self ? colors.you : colors.opp },
                        ]}
                      />
                      <Text
                        style={[
                          font(700, 11, 1.2, colors.ink2),
                          { fontVariant: ["tabular-nums"] },
                        ]}
                      >
                        {t.ply}
                      </Text>
                    </View>
                    <Text
                      numberOfLines={1}
                      style={[font(700, 13.5, 1.2), { flexShrink: 1 }]}
                    >
                      {t.text}
                    </Text>
                    {t.mark && (
                      <View style={s.mark}>
                        <GraphMarkIcon kind={t.mark} size={16} />
                        <Text style={font(900, 10.5, 1.2)}>{t.mark}</Text>
                      </View>
                    )}
                    <Text style={s.rate}>
                      {t.before}% → {t.after}%
                    </Text>
                  </View>
                  {t.deep ? (
                    <View style={s.deep}>
                      <View style={s.top}>
                        <Text style={s.chip}>深読み</Text>
                        <Text
                          numberOfLines={1}
                          style={[font(900, 12.5, 1.4), { flexShrink: 1 }]}
                        >
                          {hint}
                        </Text>
                        <Text style={s.rate}>{t.deep.score}</Text>
                      </View>
                      {!!reading && (
                        <Text
                          numberOfLines={1}
                          style={font(500, 11.5, 1.45, colors.ink2)}
                        >
                          {reading}
                        </Text>
                      )}
                    </View>
                  ) : hint ? (
                    <Text numberOfLines={1} style={s.hint}>
                      {hint}
                    </Text>
                  ) : null}
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${t.ply}手目を指す前の局面を深く読む`}
                  onPress={() => onDeepRead(t.ply)}
                  style={s.actionRow}
                >
                  <View style={s.deepRead}>
                    <Icon name="bolt" size={11} strokeWidth={2.2} />
                    <Text style={font(900, 11, 1.2)}>深く読む</Text>
                  </View>
                </Pressable>
              </View>
            );
          })}
        </>
      )}
    </Sheet>
  );
}

const s = StyleSheet.create({
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    height: 19,
    marginRight: "auto",
    paddingLeft: 5,
    paddingRight: 7,
    borderWidth: line.thin,
    borderColor: colors.dash,
    borderRadius: radius.pill,
  },
  caption: {
    ...font(700, 10.5, 1.3, colors.ink2),
    textAlign: "right",
    paddingHorizontal: 10,
    paddingBottom: 2,
  },
  item: {
    borderRadius: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hair,
  },
  row: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 10,
    paddingTop: 8,
  },
  actionRow: {
    alignSelf: "flex-end",
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 10,
  },
  deepRead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    minHeight: 30,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: line.thin,
    borderColor: colors.ink,
    borderRadius: radius.pill,
    backgroundColor: colors.mintSoft,
  },
  top: { flexDirection: "row", alignItems: "center", gap: 6 },
  no: { flexDirection: "row", alignItems: "center", gap: 4, width: 34 },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: line.thin,
    borderColor: colors.ink,
  },
  mark: { flexDirection: "row", alignItems: "center", gap: 3 },
  rate: {
    ...font(900, 12.5, 1.2),
    marginLeft: "auto",
    fontVariant: ["tabular-nums"],
  },
  hint: {
    ...font(500, 11.5, 1.45, colors.ink2),
    marginTop: 3,
    marginLeft: 40,
  },
  deep: {
    marginTop: 5,
    marginLeft: 40,
    paddingVertical: 5,
    paddingHorizontal: 8,
    borderWidth: line.thin,
    borderColor: colors.ink,
    borderRadius: 10,
    backgroundColor: colors.white,
  },
  chip: {
    ...font(900, 9.5, 1.4),
    paddingHorizontal: 6,
    borderWidth: line.thin,
    borderColor: colors.ink,
    borderRadius: radius.pill,
    backgroundColor: colors.mintSoft,
  },
});
