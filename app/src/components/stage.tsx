import type { PropsWithChildren, ReactNode } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Svg, { G, Path } from "react-native-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { KOMA } from "./koma";
import { TAB_SPACE } from "./tab-bar";
import { colors, font, radius } from "./theme";
import { AppBar, MascotImage, PageHeader, type Mascot } from "./ui";

// どの画面も「色の舞台」の上に「白いシート」を重ねた形にそろえる。舞台は名前と主役、シートは中身。

/** 舞台に重ねる白いシート */
export function Body({
  children,
  style,
}: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  return <View style={[s.body, style]}>{children}</View>;
}

// 位置（％）、大きさ、傾き。まん中の主役を避けて散らす
const pieces = [
  [6, 10, 62, -18],
  [78, 4, 84, 14],
  [92, 44, 58, -10],
  [2, 52, 88, 12],
  [20, 84, 54, -24],
  [74, 80, 70, 22],
  [46, 2, 40, 8],
] as const;
/** 舞台の地に散らした、うっすらした駒 */
export function KomaScatter({
  width,
  height,
}: {
  width: number;
  height: number;
}) {
  return (
    <View
      aria-hidden
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { overflow: "hidden" }]}
    >
      <Svg width={width} height={height}>
        {pieces.map(([x, y, size, turn]) => (
          <G
            key={x}
            transform={`translate(${(x * width) / 100} ${(y * height) / 100}) rotate(${turn}) scale(${size / 108}) translate(-50 -54)`}
          >
            <Path
              d={KOMA}
              fill={colors.white}
              stroke={colors.white}
              strokeWidth={8}
              strokeLinejoin="round"
              opacity={0.3}
            />
          </G>
        ))}
      </Svg>
    </View>
  );
}

/** まだ何もないタブ。舞台にマスコット、シートに説明と始めるボタン */
export function EmptyStage({
  bar,
  image,
  title,
  detail,
  children,
}: PropsWithChildren<{
  /** タブの名前 */
  bar: string;
  image: Mascot;
  title: string;
  detail: string;
}>) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const mascot = Math.min(260, Math.max(130, height * 0.3));
  return (
    <ScrollView
      bounces={false}
      style={{ backgroundColor: colors.you }}
      contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top }}
    >
      <View style={{ flexGrow: 1 }}>
        <KomaScatter width={width} height={Math.max(300, height * 0.52)} />
        <AppBar title={bar} />
        <View style={s.hero}>
          <MascotImage name={image} height={mascot} />
        </View>
      </View>
      <View
        style={[
          s.emptySheet,
          { paddingBottom: insets.bottom + TAB_SPACE + 12 },
        ]}
      >
        <Text
          accessibilityRole="header"
          style={[font("display", 22, 1.4), { textAlign: "center" }]}
        >
          {title}
        </Text>
        <Text
          style={[
            font(500, 14, 1.75, colors.ink2),
            { textAlign: "center", maxWidth: 320 },
          ]}
        >
          {detail}
        </Text>
        {children}
      </View>
    </ScrollView>
  );
}
/** 重ねて開く画面で、舞台に主役（マスコットや見出し）を置く形。主役は中身といっしょに送られる */
export function StageScroll({
  title,
  hero,
  children,
}: PropsWithChildren<{ title: string; hero: ReactNode }>) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  return (
    <View
      style={{ flex: 1, paddingTop: insets.top, backgroundColor: colors.you }}
    >
      <KomaScatter width={width} height={insets.top + 250} />
      <PageHeader title={title} />
      {/* 送ったシートが見出しの下で切れるときも、角を丸いまま見せる */}
      <View style={[s.body, { backgroundColor: "transparent" }]}>
        <ScrollView
          bounces={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ flexGrow: 1 }}
        >
          {hero}
          <View style={[s.stageSheet, { paddingBottom: insets.bottom + 28 }]}>
            {children}
          </View>
        </ScrollView>
      </View>
    </View>
  );
}
/** マスコットがシートのふちに立ち、左に見出しと説明を置く主役 */
export function MascotHero({
  image,
  height = 150,
  title,
  detail,
}: {
  image: Mascot;
  height?: number;
  title?: string;
  detail: string;
}) {
  const { width } = useWindowDimensions();
  return (
    <View style={s.mascotHero}>
      <View style={{ flex: 1, paddingBottom: 20, gap: 8 }}>
        {title ? (
          <Text
            accessibilityRole="header"
            style={font("display", width < 380 ? 19 : 22, 1.4)}
          >
            {title}
          </Text>
        ) : null}
        <Text style={font(700, 13.5, 1.7)}>{detail}</Text>
      </View>
      <MascotImage name={image} height={height} />
    </View>
  );
}
const s = StyleSheet.create({
  body: {
    flex: 1,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    backgroundColor: colors.bg,
    overflow: "hidden",
  },
  // マスコットはシートのふちに立つ
  hero: {
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "flex-end",
    paddingTop: 12,
    zIndex: 1,
    marginBottom: -10,
  },
  stageSheet: {
    flexGrow: 1,
    paddingTop: 20,
    paddingHorizontal: 16,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    backgroundColor: colors.bg,
  },
  mascotHero: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 10,
    paddingTop: 4,
    paddingLeft: 20,
    paddingRight: 14,
    marginBottom: -4,
  },
  emptySheet: {
    alignItems: "center",
    gap: 9,
    paddingTop: 32,
    paddingHorizontal: 26,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    backgroundColor: colors.bg,
  },
});
