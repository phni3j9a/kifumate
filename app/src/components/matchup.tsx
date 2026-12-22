import { StyleSheet, Text, View } from "react-native";
import type { Side } from "../core/kif";
import { Koma } from "./koma";
import { SeamFill } from "./territory";
import { colors, font, radius } from "./theme";

/** 先手と後手を向かい合わせた対戦カード。あなたの側が黄、相手の側が青に染まる（どちらでもなければ中立の色） */
export function Matchup({
  black,
  white,
  self,
  detail,
  note,
}: {
  black: string;
  white: string;
  self: Side;
  /** 日付や手数・結果。1行ずつ置く */
  detail: string[];
  /** カードの上のふちに置く、読み取れたことなどの知らせ */
  note?: React.ReactNode;
}) {
  const color = (side: "black" | "white") =>
    !self ? colors.neutral : self === side ? colors.you : colors.opp;
  return (
    <View style={[s.card, { backgroundColor: color("white") }]}>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <SeamFill
          target={50}
          slant={64}
          animate={false}
          color={self ? color("black") : colors.neutralStripe}
        />
      </View>
      {note}
      <View style={s.players}>
        {(["black", "white"] as const).map((side) => {
          const right = side === "white";
          return (
            <View
              key={side}
              style={[s.player, right && { alignItems: "flex-end" }]}
            >
              <View style={s.role}>
                <Koma
                  size={17}
                  fill={right ? colors.white : colors.ink}
                  outline={1.8}
                />
                <Text style={font(900, 12.5, 1.3)}>
                  {right ? "後手" : "先手"}
                  {self === side ? "・あなた" : ""}
                </Text>
              </View>
              <Text
                numberOfLines={2}
                style={[
                  font("display", 20, 1.3),
                  { textAlign: right ? "right" : "left" },
                ]}
              >
                {right ? white : black}
              </Text>
            </View>
          );
        })}
      </View>
      <View style={s.detail}>
        {detail.map((text) => (
          <Text
            key={text}
            style={[font(700, 13, 1.5), { textAlign: "center" }]}
          >
            {text}
          </Text>
        ))}
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  card: { padding: 14, borderRadius: 26, overflow: "hidden" },
  players: { flexDirection: "row", gap: 26 },
  player: { flex: 1, gap: 5 },
  role: { flexDirection: "row", alignItems: "center", gap: 5 },
  detail: {
    marginTop: 12,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: radius.field,
    backgroundColor: colors.veil,
  },
});
