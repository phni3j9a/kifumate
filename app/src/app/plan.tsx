import { StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { COACH_ENABLED, DISTRIBUTION } from "../analysis/environment";
import { MascotHero, StageScroll } from "../components/stage";
import { colors, font, radius } from "../components/theme";
import { Button, Hint, TextButton } from "../components/ui";
import { Icon } from "../components/icons";
import { toast } from "../components/overlay";
import { planCopy } from "../entitlements/distribution";
const rows = [
  ["棋譜の保存・再生\n戦績の集計", "✓", "✓"],
  [
    "対局の解析",
    "ふつうの解析\n週10局\n候補1手",
    "精密解析\n週20局\n候補3手・深い読み\n合計 週100局",
  ],
  ["分岐して手を試す", "✓", "✓"],
  ["リアルタイム解析", "—", "✓"],
  ...(COACH_ENABLED ? [["AIコーチ", "—", "解説と質問"]] : []),
];
export default function Plan() {
  const copy = planCopy(DISTRIBUTION);
  return (
    <StageScroll
      title="有料プラン"
      hero={
        <MascotHero
          image="onb-5"
          height={154}
          title={copy.heading}
          detail={
            COACH_ENABLED
              ? "精密解析、リアルタイム解析、AIコーチの解説と質問が使えます。"
              : "精密解析とリアルタイム解析が使えます。"
          }
        />
      }
    >
      <View>
        {/* 有料の列だけ、上から下まで1枚の黄色い札にする */}
        <View style={s.paid} />
        {[["できること", "無料", "有料"], ...rows].map((row, i) => (
          <View key={row[0]} style={[s.row, i > 1 && s.rule]}>
            {row.map((text, j) => (
              <View
                key={j}
                style={[s.cell, j === 0 && { alignItems: "flex-start" }]}
              >
                {text === "✓" ? (
                  <View accessibilityLabel="使えます" style={s.check}>
                    <Icon name="check" size={14} strokeWidth={3.4} />
                  </View>
                ) : i === 2 && j > 0 ? (
                  <Text style={[font(700, 12, 1.5), { textAlign: "center" }]}>
                    <Text style={font(900, 14, 1.5)}>
                      {text.split("\n").slice(0, 2).join("\n")}
                    </Text>
                    {"\n"}
                    {text.split("\n").slice(2).join("\n")}
                  </Text>
                ) : (
                  <Text
                    style={[
                      i === 0 && j > 0
                        ? font("display", 17, 1.3)
                        : font(
                            i === 0 ? 700 : 900,
                            13,
                            1.5,
                            text === "—" || (i === 0 && j === 0)
                              ? colors.ink2
                              : colors.ink,
                          ),
                      { textAlign: j === 0 ? "left" : "center" },
                    ]}
                  >
                    {text}
                  </Text>
                )}
              </View>
            ))}
          </View>
        ))}
      </View>
      <Hint>
        {COACH_ENABLED
          ? "リアルタイム解析は月300分（解析が動いている間を数えます）、AIコーチには週ごとの利用枠があり、設定で残りを確認できます。残りが少なくなったら、お知らせします。"
          : "リアルタイム解析は月300分（解析が動いている間を数えます）です。残りが少なくなったら、お知らせします。"}
      </Hint>
      <Button
        wide
        kind="pri"
        style={{ marginTop: 18, marginBottom: 10 }}
        onPress={() =>
          DISTRIBUTION === "invite"
            ? router.push("/invitation")
            : toast("ストアでの購入は準備中です")
        }
      >
        {copy.action}
      </Button>
      {copy.restore && (
        <TextButton onPress={() => toast("ストアでの購入の復元は準備中です")}>
          {copy.restore}
        </TextButton>
      )}
      <Hint>{copy.note}</Hint>
    </StageScroll>
  );
}
const s = StyleSheet.create({
  paid: {
    position: "absolute",
    top: 0,
    bottom: 0,
    right: 0,
    width: "34%",
    borderRadius: radius.card,
    backgroundColor: colors.you,
  },
  row: { flexDirection: "row", minHeight: 50 },
  rule: { borderTopWidth: 1.5, borderColor: colors.hair },
  cell: {
    width: "33%",
    flexGrow: 1,
    paddingVertical: 12,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  check: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.mint,
    alignItems: "center",
    justifyContent: "center",
  },
});
