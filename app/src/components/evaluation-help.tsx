import { StyleSheet, Text, View } from "react-native";
import { GraphMarkIcon } from "./graph-mark";
import { Sheet } from "./overlay";
import { winRate } from "../analysis/display";
import { Territory } from "./territory";
import { colors, font } from "./theme";

const levels = [
  // 最後は、その評価値のときの勝つ見込み（陣地の広さで見せる）
  ["±150", "くらいまで", "ほぼ互角", 50],
  ["500", "前後", "有利", winRate(500)],
  ["1000", "以上", "大きな差", winRate(1000)],
] as const;
const marks = [
  ["好手", "解析のおすすめと同じ手で、ほかの手より良かった手"],
  ["疑問手", "候補1位ではなく、指した側の勝つ見込みが10ポイント以上下がった手"],
  ["悪手", "候補1位ではなく、指した側の勝つ見込みが20ポイント以上下がった手"],
  ["詰みあり", "1手か3手で詰む手があった局面"],
] as const;

export function EvaluationHelp({
  visible,
  close,
  you,
  opponent,
}: {
  visible: boolean;
  close: () => void;
  you: string;
  opponent: string;
}) {
  return (
    <Sheet auto visible={visible} title="評価値と印の見かた" onClose={close}>
      <Text style={font(500, 14, 1.75)}>
        評価値は、解析が出した形勢の点数です。
        <Text style={font(900, 14, 1.75)}>プラスは{you}が有利</Text>
        、マイナスは{opponent}が有利です。
      </Text>
      <View style={s.levels}>
        {levels.map(([value, qualifier, label, share]) => (
          <Territory key={value} share={share} slant={34} style={s.level}>
            <Text style={font("display", 19, 1.3)}>{value}</Text>
            <Text style={font(700, 12, 1.4)}>{qualifier}</Text>
            <Text style={[font(900, 13, 1.4), { marginTop: 6 }]}>{label}</Text>
          </Territory>
        ))}
      </View>
      <Text style={[font(500, 14, 1.75), { marginTop: 8 }]}>
        上の「{you}{" "}
        ○%」は、評価値から見積もった勝つ見込みです。戦績の勝率とは別のものです。
      </Text>
      {marks.map(([kind, detail]) => (
        <View key={kind} style={s.mark}>
          <GraphMarkIcon kind={kind} size={30} />
          <View style={{ flex: 1 }}>
            <Text style={font(900, 14.5, 1.4)}>{kind}</Text>
            <Text style={font(500, 12.5, 1.55, colors.ink2)}>{detail}</Text>
          </View>
        </View>
      ))}
      <Text style={[font(500, 12.5, 1.65, colors.ink2), { marginTop: 12 }]}>
        グラフでは、塗りの印が{you}の手、白抜きの印が{opponent}
        の手です。グラフには深く読んだ局面の評価値が優先して出ます。印は、前後の局面を同じ条件で読んだ結果どうしで比べて付けます。
      </Text>
      <Text style={[font(500, 12.5, 1.65, colors.ink2), { marginTop: 12 }]}>
        3000を超える大きな差は、「3000以上」と表します。
      </Text>
    </Sheet>
  );
}

const s = StyleSheet.create({
  levels: { flexDirection: "row", gap: 8, marginVertical: 14 },
  level: {
    flex: 1,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 18,
  },
  mark: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 14 },
});
