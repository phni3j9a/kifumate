import { useEffect, useState, type ComponentProps } from "react";
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { router, type Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, type IconName } from "./icons";
import { colors, font, line, radius, shadow } from "./theme";
import { useReduceMotion } from "./use-reduce-motion";

const HEIGHT = 62;
/** タブ画面の本文が、浮いているタブバーの下に隠れないように空ける高さ */
export const TAB_SPACE = HEIGHT + 34;
const icons: Record<string, IconName> = {
  index: "kifu",
  stats: "chart",
  settings: "gear",
};
type TabBarProps = Parameters<
  NonNullable<ComponentProps<typeof Tabs>["tabBar"]>
>[0];
/** 画面の下に浮くタブバー。選ばれたタブへ黄色い札がすべる。取り込みは、どのタブからでも始められる */
export function TabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
}: TabBarProps) {
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();
  const [width, setWidth] = useState(0);
  const tab = width / state.routes.length;
  const [at] = useState(() => new Animated.Value(state.index));
  useEffect(() => {
    if (reduce) {
      at.setValue(state.index);
      return;
    }
    const animation = Animated.timing(at, {
      toValue: state.index,
      duration: 260,
      easing: Easing.bezier(0.3, 1.25, 0.5, 1),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [at, reduce, state.index]);
  return (
    <View
      pointerEvents="box-none"
      style={[s.area, { bottom: Math.max(14, insets.bottom + 2) }]}
    >
      <View accessibilityRole="tablist" style={s.bar}>
        <View
          style={s.track}
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        >
          {width > 0 && (
            <Animated.View
              style={[
                s.thumb,
                {
                  width: tab,
                  transform: [
                    {
                      translateX: at.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0, tab],
                      }),
                    },
                  ],
                },
              ]}
            />
          )}
          {state.routes.map((route, i) => {
            const on = state.index === i;
            const title = descriptors[route.key]?.options.title ?? route.name;
            const color = on ? colors.ink : colors.white;
            return (
              <Pressable
                key={route.key}
                accessibilityRole="tab"
                aria-selected={on}
                accessibilityLabel={title}
                onPress={() => {
                  const event = emitter.emit({
                    type: "tabPress",
                    target: route.key,
                    canPreventDefault: true,
                  });
                  if (!on && !event.defaultPrevented) navigateToTab(route.key);
                }}
                style={s.tab}
              >
                <Icon
                  name={icons[route.name] ?? "kifu"}
                  size={21}
                  strokeWidth={2.2}
                  color={color}
                />
                <Text style={font(900, 11, 1.2, color)}>{title}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="取り込む"
        onPress={() => router.push("/import")}
        style={({ pressed }) => [
          s.add,
          pressed && { transform: [{ translateY: 3 }], boxShadow: "none" },
        ]}
      >
        <Icon name="plus" size={20} strokeWidth={3} />
        <Text style={font(900, 15, 1.2)}>取り込む</Text>
      </Pressable>
    </View>
  );
}
const s = StyleSheet.create({
  area: {
    position: "absolute",
    left: 14,
    right: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  bar: {
    flex: 1,
    height: HEIGHT,
    padding: 5,
    borderRadius: radius.pill,
    backgroundColor: colors.ink,
    boxShadow: "0 8px 22px rgba(31,35,68,0.26)",
  },
  track: { flex: 1, flexDirection: "row" },
  thumb: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    borderRadius: radius.pill,
    backgroundColor: colors.you,
  },
  tab: { flex: 1, alignItems: "center", justifyContent: "center", gap: 2 },
  add: {
    height: HEIGHT - 3,
    marginBottom: 3,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingLeft: 15,
    paddingRight: 19,
    borderWidth: line.ol,
    borderColor: colors.ink,
    borderRadius: radius.pill,
    backgroundColor: colors.mint,
    boxShadow: shadow.card,
  },
});
