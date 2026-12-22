import { useEffect, useState } from "react";
import { Animated, Easing, Platform, StyleSheet, View } from "react-native";
import { Koma } from "./koma";
import { colors } from "./theme";
import { useReduceMotion } from "./use-reduce-motion";

const fills = [colors.white, colors.opp, colors.mint, colors.youKing];
const steps = Array.from({ length: 13 }, (_, i) => i / 12);
// 打ち上げの向きと強さ。毎回同じ形になるように、乱数は使わない
const pieces = Array.from({ length: 24 }, (_, i) => {
  const spread = ((i * 0.618) % 1) * 2 - 1;
  return {
    x: spread * (0.5 + 0.12 * (i % 3)),
    lift: 0.7 + 0.44 * ((i * i * 0.7549) % 1),
    delay: (i % 6) * 0.022,
    turn: (i % 2 ? 1 : -1) * (260 + 70 * (i % 5)),
    size: 17 + ((i * 7) % 15),
    fill: fills[i % fills.length]!,
  };
});

/** 勝った対局の終局で、駒が1度だけ舞い上がって落ちる。視差軽減のときは出さない */
export function Celebration({
  width,
  height,
}: {
  width: number;
  height: number;
}) {
  const reduce = useReduceMotion();
  const [time] = useState(() => new Animated.Value(0));
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (reduce) return;
    const animation = Animated.timing(time, {
      toValue: 1,
      duration: 2600,
      easing: Easing.linear,
      useNativeDriver: Platform.OS !== "web",
    });
    animation.start(({ finished }) => {
      if (finished) setDone(true);
    });
    return () => animation.stop();
  }, [reduce, time]);
  if (reduce || done) return null;
  return (
    <View
      aria-hidden
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, s.box]}
    >
      {pieces.map((p, i) => {
        // 0〜1 の時間を、遅れて始まる放物線にする
        const at = (t: number) => Math.max(0, t - p.delay) / (1 - p.delay);
        const over = (f: (t: number) => number) =>
          time.interpolate({
            inputRange: steps,
            outputRange: steps.map((t) => f(at(t))),
          });
        return (
          <Animated.View
            key={i}
            style={{
              position: "absolute",
              left: width / 2 - p.size / 2,
              top: height,
              transform: [
                {
                  translateX: over(
                    (t) => p.x * width * (1 - (1 - t) ** 2) * 1.05,
                  ),
                },
                {
                  translateY: over(
                    (t) => -4 * p.lift * height * t * (1 - t) + 40 * t,
                  ),
                },
                {
                  rotate: time.interpolate({
                    inputRange: [0, 1],
                    outputRange: ["0deg", `${p.turn}deg`],
                  }),
                },
              ],
            }}
          >
            <Koma size={p.size} fill={p.fill} outline={1.8} />
          </Animated.View>
        );
      })}
    </View>
  );
}
const s = StyleSheet.create({ box: { overflow: "hidden" } });
