import { useEffect, useRef } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Icon, type IconName } from "./icons";
import { colors, font, radius } from "./theme";

const HOLD = 350,
  REPEAT = 140;
/** 操作列の丸いボタン。repeat を付けると、押し続けている間くり返す */
function BarButton({
  icon,
  label,
  onPress,
  size,
  disabled = false,
  repeat = false,
  fill = "transparent",
  color = colors.white,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  size: number;
  disabled?: boolean;
  repeat?: boolean;
  fill?: string;
  color?: string;
}) {
  const latest = useRef({ onPress, disabled });
  useEffect(() => {
    latest.current = { onPress, disabled };
  });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const repeated = useRef(false);
  const stop = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => stop, []);
  const tick = () => {
    if (latest.current.disabled) return stop();
    repeated.current = true;
    latest.current.onPress();
    timer.current = setTimeout(tick, REPEAT);
  };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPressIn={() => {
        repeated.current = false;
        stop();
        if (repeat) timer.current = setTimeout(tick, HOLD);
      }}
      onPressOut={stop}
      onPress={() => {
        // 長押しで送った分に、指を離したときの1手を足さない
        if (!repeated.current) onPress();
      }}
      hitSlop={{ top: 6, bottom: 6, left: 1, right: 1 }}
      style={({ pressed }) => [
        s.button,
        { width: size, height: size, backgroundColor: fill },
        pressed && { transform: [{ scale: 0.9 }] },
        disabled && { opacity: 0.32 },
      ]}
    >
      <Icon name={icon} size={21} strokeWidth={2.7} color={color} />
    </Pressable>
  );
}

/** 盤の下の操作列。進む・戻るは大きくし、押し続けると手順が流れる */
export function PlayerBar({
  height,
  at,
  end,
  branch,
  ply,
  move,
  step,
  leave,
  open,
}: {
  height: number;
  at: number;
  end: number;
  branch: boolean;
  /** 「48手目」「分岐2手目」「開始局面」 */
  ply: string;
  move: string;
  step: (to: number) => void;
  leave: () => void;
  open: () => void;
}) {
  const big = height - 8,
    small = height - 14;
  return (
    <View style={[s.bar, { height }]}>
      <BarButton
        size={small}
        icon={branch ? "undo" : "first"}
        label={branch ? "本譜に戻る" : "最初へ"}
        fill={branch ? colors.coral : undefined}
        color={branch ? colors.ink : undefined}
        onPress={() => (branch ? leave() : step(0))}
      />
      <BarButton
        size={big}
        repeat
        icon="prev"
        label="1手戻る"
        fill="rgba(255,255,255,0.16)"
        disabled={at === 0}
        onPress={() => step(at - 1)}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="棋譜を開く"
        onPress={open}
        style={({ pressed }) => [
          s.now,
          { height: big },
          branch && { backgroundColor: colors.mintSoft },
          pressed && { opacity: 0.7 },
        ]}
      >
        <View style={{ alignItems: "center", flexShrink: 1 }}>
          <Text
            style={font(
              700,
              move ? 11 : 14,
              1.25,
              branch ? colors.ink : move ? colors.oppPiece : colors.white,
            )}
          >
            {ply}
          </Text>
          {!!move && (
            <Text
              numberOfLines={1}
              style={font(900, 16, 1.25, branch ? colors.ink : colors.white)}
            >
              {move}
            </Text>
          )}
        </View>
        <Icon
          name="down"
          size={14}
          strokeWidth={3}
          color={branch ? colors.ink : colors.oppPiece}
        />
      </Pressable>
      <BarButton
        size={big}
        repeat
        icon="next"
        label="1手進む"
        fill={colors.mint}
        color={colors.ink}
        disabled={at >= end}
        onPress={() => step(at + 1)}
      />
      <BarButton
        size={small}
        icon="last"
        label="最後へ"
        disabled={at >= end}
        onPress={() => step(end)}
      />
    </View>
  );
}
const s = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginHorizontal: 12,
    paddingHorizontal: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.ink,
  },
  button: {
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.pill,
  },
  now: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 8,
    borderRadius: radius.pill,
  },
});
