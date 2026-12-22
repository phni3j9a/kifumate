import { router } from "expo-router";
import { Pressable, StyleSheet, Text } from "react-native";
import type { RealtimeState } from "../analysis/realtime-types";
import { Icon } from "./icons";
import { ask, toast } from "./overlay";
import { colors, font, line, radius } from "./theme";
export function realtimeInfo() {
  ask({
    title: "リアルタイム解析は、有料プランで使えます",
    text: "本譜の「深く読む」や分岐で、その局面の評価値・最善手・読み筋が出ます。",
    ok: "有料プランを見る",
    no: "閉じる",
    onOk: () => router.push("/plan"),
  });
}
export function realtimeLabel(state: RealtimeState) {
  if (state.paid === false) return "";
  if (!state.enabled) return "オフ";
  if (state.status === "offline") return "通信なし";
  if (state.status === "limit") return "残り0分";
  return `オン${state.quota?.low ? `・残り${Math.ceil(state.quota.remainingMs / 60000)}分` : ""}`;
}
export function RealtimeToggle({
  state,
  toggle,
}: {
  state: RealtimeState;
  toggle: () => void;
}) {
  const label = realtimeLabel(state);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`リアルタイム解析 ${label || "有料プラン"}${state.status === "paused" ? "、休止中" : ""}`}
      hitSlop={{ top: 12, bottom: 12, left: 4, right: 4 }}
      onPress={() => {
        if (state.paid !== true) {
          realtimeInfo();
          return;
        }
        toggle();
        toast(
          state.enabled
            ? "リアルタイム解析をオフにしました"
            : "リアルタイム解析をオンにしました。次に指した手から評価値が出ます",
        );
      }}
      style={({ pressed }) => [s.toggle, pressed && { opacity: 0.6 }]}
    >
      <Icon name="bolt" size={13} strokeWidth={2.4} />
      <Text style={font(700, 12, 1.2)}>
        リアルタイム解析{label ? " " : ""}
        <Text style={font(900, 12, 1.2)}>{label}</Text>
      </Text>
      {state.paid !== true && <Icon name="lock" size={13} strokeWidth={2.2} />}
    </Pressable>
  );
}
export function DeepReadButton({
  state,
  start,
  end,
}: {
  state: RealtimeState;
  start: () => void;
  end: () => void;
}) {
  const label = state.hold ? "終了" : "深く読む";
  const locked = !state.hold && state.paid === false;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={locked ? "有料プランの案内を開きます" : undefined}
      hitSlop={{ top: 12, bottom: 12, left: 4, right: 4 }}
      onPress={state.hold ? end : locked ? realtimeInfo : start}
      style={({ pressed }) => [
        s.toggle,
        state.hold && { backgroundColor: colors.mint },
        pressed && { opacity: 0.6 },
      ]}
    >
      {!state.hold && <Icon name="bolt" size={13} strokeWidth={2.4} />}
      <Text style={font(900, 12, 1.2)}>{label}</Text>
      {locked && <Icon name="lock" size={13} strokeWidth={2.2} />}
    </Pressable>
  );
}
const s = StyleSheet.create({
  toggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    height: 24,
    marginLeft: "auto",
    paddingLeft: 8,
    paddingRight: 10,
    borderWidth: line.thin,
    borderColor: colors.ink,
    borderRadius: radius.pill,
    backgroundColor: colors.white,
  },
});
