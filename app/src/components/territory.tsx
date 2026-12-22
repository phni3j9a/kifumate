import { useLayoutEffect, useState, type PropsWithChildren } from "react";
import {
  Animated,
  Easing,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Svg, { Path } from "react-native-svg";
import { colors } from "./theme";
import { useReduceMotion } from "./use-reduce-motion";

const easing = Easing.bezier(0.3, 0.9, 0.4, 1);

/**
 * 左からの陣地（黄）。右端は斜めの境目で、値が変わるとすべる。
 * 境目は「＼」に傾く。盤と同じで、手前（下）が自分、奥（上）が相手の側になる。
 */
export function SeamFill({
  target,
  slant,
  animate,
  from = target,
  duration = 280,
  color = colors.you,
}: {
  /** 0〜100 */
  target: number;
  slant: number;
  animate: boolean;
  /** 出てきたときに、この値から動き始める */
  from?: number;
  duration?: number;
  color?: string;
}) {
  const [fill] = useState(() => {
    const value = new Animated.Value(animate ? from : target);
    return {
      value,
      width: value.interpolate({
        inputRange: [0, 100],
        outputRange: ["0%", "100%"],
      }),
      // 0% と 100% では斜めの部分まで画面の外へ出し、相手か自分の色だけにする
      shift: value.interpolate({
        inputRange: [0, 100],
        outputRange: [-slant / 2, slant / 2],
      }),
    };
  });
  useLayoutEffect(() => {
    // 幅は useNativeDriver を使えない。stop() は今の値を保ち、次の timing がそこから始まる。
    if (!animate) {
      fill.value.setValue(target);
      return;
    }
    const animation = Animated.timing(fill.value, {
      toValue: target,
      duration,
      easing,
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [target, animate, duration, fill]);
  return (
    <Animated.View style={[s.fill, { width: fill.width }]}>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { transform: [{ translateX: fill.shift }] },
        ]}
      >
        <View
          style={[
            s.body,
            { left: -slant, right: slant / 2 - 1.5, backgroundColor: color },
          ]}
        />
        <View style={[s.body, { right: -slant / 2, width: slant }]}>
          <Svg
            width={slant}
            height="100%"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
          >
            <Path d="M0 0L100 100H0Z" fill={color} />
          </Svg>
        </View>
      </Animated.View>
    </Animated.View>
  );
}

/** 左右を割合で分けた面（戦績の勝率、紹介の進み具合など）。初めて出たときだけ、まん中から動く */
export function Territory({
  share,
  slant = 36,
  soft = false,
  duration = 700,
  from = 50,
  style,
  children,
}: PropsWithChildren<{
  share: number;
  slant?: number;
  soft?: boolean;
  duration?: number;
  from?: number;
  style?: StyleProp<ViewStyle>;
}>) {
  const reduce = useReduceMotion();
  return (
    <View
      style={[
        s.box,
        { backgroundColor: soft ? colors.oppSoft : colors.opp },
        style,
      ]}
    >
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <SeamFill
          key={String(reduce)}
          target={share}
          from={from}
          slant={slant}
          animate={!reduce}
          duration={duration}
          color={soft ? colors.youSoft : colors.you}
        />
      </View>
      {children}
    </View>
  );
}

/** 勝ち・負けの細い帯。分け・不明しかないときは中立の色 */
export function ShareBar({
  share,
  height = 10,
}: {
  share: number | null;
  height?: number;
}) {
  return (
    <View
      aria-hidden
      style={[
        s.box,
        {
          height,
          borderRadius: height / 2,
          backgroundColor: share === null ? colors.neutral : colors.opp,
        },
      ]}
    >
      {share !== null && (
        <SeamFill target={share} slant={height * 0.8} animate={false} />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  box: { overflow: "hidden" },
  fill: { position: "absolute", left: 0, top: 0, bottom: 0 },
  body: { position: "absolute", top: 0, bottom: 0 },
});
