import { Image, Text, View } from "react-native";
import { router } from "expo-router";
import Constants from "expo-constants";
import * as Linking from "expo-linking";
import { ask, toast } from "../components/overlay";
import { colors, font, line, shadow } from "../components/theme";
import { StageScroll } from "../components/stage";
import { Card, Hint, Row } from "../components/ui";
export default function About() {
  return (
    <StageScroll
      title="このアプリについて"
      hero={
        <View
          style={{ alignItems: "center", paddingTop: 6, paddingBottom: 24 }}
        >
          <View style={{ borderRadius: 26, boxShadow: shadow.card }}>
            <Image
              source={require("../assets/app-icon.png")}
              accessibilityIgnoresInvertColors
              style={{
                width: 96,
                height: 96,
                borderRadius: 26,
                borderWidth: line.ol,
                borderColor: colors.ink,
              }}
            />
          </View>
          <Text style={[font("display", 28, 1.3), { marginTop: 12 }]}>
            kifumate
          </Text>
          <Text style={font(700, 13.5, 1.5)}>棋譜の記録と振り返り</Text>
        </View>
      }
    >
      <Card>
        <Row
          first
          title="利用規約"
          onPress={() =>
            router.push({ pathname: "/legal", params: { kind: "terms" } })
          }
        />
        <Row
          title="プライバシーポリシー"
          onPress={() =>
            router.push({ pathname: "/legal", params: { kind: "privacy" } })
          }
        />
        <Row
          title="お問い合わせ"
          onPress={() =>
            ask({
              title: "お問い合わせ",
              text: "配布者へ直接ご連絡ください。不具合は公開の報告先にも送れますが、棋譜・名前・招待コード・バックアップなどの個人情報を載せないでください。",
              ok: "公開の報告先を開く",
              onOk: () => {
                void Linking.openURL(
                  "https://github.com/phni3j9a/kifumate/issues",
                ).catch(() =>
                  toast("開けませんでした。配布者へご連絡ください"),
                );
              },
            })
          }
        />
        <Row
          title="ライセンス"
          sub="このアプリに含まれるソフトウェア"
          onPress={() => router.push("/licenses")}
        />
      </Card>
      <Hint>バージョン {Constants.expoConfig?.version}</Hint>
    </StageScroll>
  );
}
