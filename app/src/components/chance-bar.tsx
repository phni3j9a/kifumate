import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Line } from "react-native-svg";
import { SeamFill } from "./territory";
import { colors } from "./theme";
import { useReduceMotion } from "./use-reduce-motion";

/**
 * 対局画面の舞台。画面の上半分をまるごと勝率にして、左から自分の陣地（黄）を塗る。
 * 形勢が分からないうちは、どちらの色でもない面に縞を出す。
 */
export function ChanceBar({
  chance,
  label,
  terminal,
  visible,
}: {
  chance: number | null;
  label: string;
  terminal: boolean;
  visible: boolean;
}) {
  const reduce = useReduceMotion();
  // 未知や画面離脱では塗りをマウントし直す。古い幅を次の局面に持ち越さない。
  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={label}
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        {
          overflow: "hidden",
          backgroundColor: chance === null ? colors.neutral : colors.opp,
        },
      ]}
    >
      {chance === null ? (
        <BarStripes color={colors.neutralStripe} size={14} />
      ) : (
        <SeamFill
          key={String(visible)}
          target={terminal ? chance : Math.max(4, Math.min(96, chance))}
          slant={132}
          animate={visible && !reduce}
        />
      )}
    </View>
  );
}

/** 135°の静止柄。ゲージの未知状態と解析進捗で使う。 */
export function BarStripes({ color, size }: { color: string; size: number }) {
  const [{ width, height }, setSize] = useState({ width: 0, height: 0 });
  const lines = [];
  const stride = size * 2 * Math.SQRT2;
  for (let x = stride * 0.75; x < width + height; x += stride) lines.push(x);
  return (
    <View
      aria-hidden
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      onLayout={(e) => setSize(e.nativeEvent.layout)}
    >
      <Svg width={width} height={height}>
        {lines.map((x) => (
          <Line
            key={x}
            x1={x + size}
            y1={-size}
            x2={x - height - size}
            y2={height + size}
            stroke={color}
            strokeWidth={size}
          />
        ))}
      </Svg>
    </View>
  );
}
