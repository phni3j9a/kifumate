import { Text, View } from "react-native";
import { router } from "expo-router";
import { DISTRIBUTION } from "../analysis/environment";
import { colors, font, line, radius, shadow } from "../components/theme";
import {
  Button,
  Card,
  Hint,
  MascotImage,
  PageHeader,
  PageScroll,
  Screen,
  TextButton,
} from "../components/ui";
import { Icon } from "../components/icons";
import { toast } from "../components/overlay";
import { planCopy } from "../entitlements/distribution";
const rows = [
  ["棋譜管理・再生\n戦績管理", "✓", "✓"],
  ["全局解析", "1日1局\n＋解析チケット\n月5枚", "1日10局"],
  [
    "勝負所の一覧",
    "利用可\n「深く読む」は\n有料案内（予定）",
    "利用可\n各手から\nリアルタイム解析（予定）",
  ],
  ["分岐で手を試す", "利用可\n（自動解析なし）", "利用可"],
  ["リアルタイム解析", "対象外", "月300分\n初動PV1→継続PV3（予定）"],
] as const;
export default function Plan() {
  const copy = planCopy(DISTRIBUTION);
  return (
    <Screen bottom>
      <PageHeader title="有料プラン" />
      <PageScroll>
        <Card
          style={{
            flexDirection: "row",
            gap: 12,
            alignItems: "center",
            paddingVertical: 12,
            paddingLeft: 10,
            paddingRight: 14,
          }}
        >
          <MascotImage name="onb-5" height={104} />
          <View style={{ flex: 1 }}>
            <Text style={font(900, 18, 1.2)}>{copy.heading}</Text>
            <Text style={[font(500, 11.5, 1.6, colors.ink2), { marginTop: 6 }]}>
              1日10局の全局解析とリアルタイム解析が使えます。
            </Text>
          </View>
        </Card>
        {copy.price && (
          <View style={s.price}>
            <Text style={font(700, 11, 1.4, colors.ink2)}>料金</Text>
            <Text style={[font(900, 14, 1.4), { flexShrink: 1 }]}>
              {copy.price}
            </Text>
          </View>
        )}
        <View style={s.table}>
          {([["できること", "無料", "有料"], ...rows] as const).map(
            (row, i) => (
              <View
                key={row[0]}
                style={{
                  flexDirection: "row",
                  borderTopWidth: i > 1 ? 1 : 0,
                  borderBottomWidth: i === 0 ? line.ol : 0,
                  borderColor: i === 0 ? colors.ink : colors.hair,
                }}
              >
                {row.map((text, j) => (
                  <View
                    key={j}
                    style={{
                      flex: j === 0 ? 1.15 : 1,
                      paddingVertical: i === 0 ? 9 : 8,
                      paddingHorizontal: j === 0 ? 8 : 5,
                      justifyContent: "center",
                      alignItems: j === 0 ? "flex-start" : "center",
                      borderLeftWidth: j ? 1 : 0,
                      borderColor: colors.hair,
                      backgroundColor:
                        i === 0
                          ? j === 2
                            ? colors.mint
                            : colors.sand
                          : colors.white,
                    }}
                  >
                    {text === "✓" ? (
                      <View accessibilityLabel="使えます" style={s.check}>
                        <Icon name="check" size={11} strokeWidth={3.2} />
                      </View>
                    ) : (
                      <Text
                        style={[
                          font(
                            i === 0 ? 900 : j === 0 ? 700 : 500,
                            i === 0 ? 11.5 : 11,
                            1.45,
                            text === "対象外" ? colors.ink2 : colors.ink,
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
            ),
          )}
        </View>
        <Hint>
          全局解析の回数は毎日0時（日本時間）にリセットします。無料プランでは、その日の2局目からチケットを1枚ずつ使います。中止・失敗した解析は回数に含めません。
        </Hint>
        <Hint>
          チケットとリアルタイム解析の時間は毎月1日0時（日本時間）にリセットします。チケットの繰り越しはなく、有料期間中は使いません。
        </Hint>
        <Hint>
          現在のリアルタイム解析は最善手1つを表示します。継続中に候補を3つに増やす機能と、勝負所の各手からの「深く読む」は追加予定です。
        </Hint>
        <Button
          wide
          kind="pri"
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
      </PageScroll>
    </Screen>
  );
}
const s = {
  table: {
    borderWidth: line.ol,
    borderColor: colors.ink,
    borderRadius: radius.card,
    overflow: "hidden",
    marginTop: 12,
    boxShadow: shadow.card,
    backgroundColor: colors.white,
  },
  check: {
    width: 20,
    height: 20,
    borderRadius: radius.pill,
    borderWidth: line.thin,
    borderColor: colors.ink,
    backgroundColor: colors.mint,
    alignItems: "center",
    justifyContent: "center",
  },
  price: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 12,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderWidth: line.thin,
    borderColor: colors.ink,
    borderRadius: radius.card,
    backgroundColor: colors.white,
  },
} as const;
