import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentRef,
  type PropsWithChildren,
  type ReactNode,
} from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ensureVisibleY } from "../core/scroll";
import { Icon, type IconName } from "./icons";
import { Koma } from "./koma";
import { colors, font, line, radius } from "./theme";
import { Button, MascotImage, RoundButton, type Mascot } from "./ui";
import { useReduceMotion } from "./use-reduce-motion";

// 知らせ（toast）・シート・確認ダイアログは1種類ずつ。

/* ---------- 知らせ。盤を隠さないように画面の下に出す。label を付けると、操作を1つ添える ---------- */
type Toast = { text: string; label?: string; onPress?: () => void };
let current: { toast: Toast | null; top: string } = { toast: null, top: "" };
let timer: ReturnType<typeof setTimeout> | undefined;
let hosts: string[] = [];
const listeners = new Set<() => void>();
function set(toast: Toast | null) {
  current = { toast, top: hosts[hosts.length - 1] ?? "" };
  listeners.forEach((f) => f());
}
const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => {
    listeners.delete(f);
  };
};
export function toast(
  text: string,
  action?: { label: string; onPress: () => void },
) {
  clearTimeout(timer);
  set({ text, ...action });
  timer = setTimeout(() => set(null), action ? 6000 : 2600);
  AccessibilityInfo.announceForAccessibility(text);
}
export function hideToast(onPress?: Toast["onPress"]) {
  if (onPress && current.toast?.onPress !== onPress) return;
  clearTimeout(timer);
  if (current.toast) set(null);
}
/** 知らせの表示先。シートやダイアログ（別ウィンドウ）の中にも置き、いちばん手前の1つだけが描く */
export function ToastHost() {
  const id = useId();
  const insets = useSafeAreaInsets();
  const state = useSyncExternalStore(
    subscribe,
    () => current,
    () => current,
  );
  useEffect(() => {
    hosts.push(id);
    set(current.toast);
    return () => {
      hosts = hosts.filter((h) => h !== id);
      set(current.toast);
    };
  }, [id]);
  const t = state.toast;
  if (!t || state.top !== id) return null;
  return (
    <View
      pointerEvents="box-none"
      style={[s.toastArea, { bottom: 104 + insets.bottom }]}
    >
      <Rise key={t.text} style={s.toastBox}>
        <View
          accessibilityLiveRegion="polite"
          pointerEvents={t.label ? "auto" : "none"}
          style={[s.toast, !!t.label && s.toastAct]}
        >
          <Text
            numberOfLines={t.label ? 1 : undefined}
            style={[font(700, 13.5, 1.5, colors.white), { flexShrink: 1 }]}
          >
            {t.text}
          </Text>
          {t.label && (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                hideToast();
                t.onPress?.();
              }}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              style={({ pressed }) => [
                s.toastButton,
                pressed && { opacity: 0.7 },
              ]}
            >
              <Text style={font(900, 13)}>{t.label}</Text>
            </Pressable>
          )}
        </View>
      </Rise>
    </View>
  );
}

const glide = Easing.bezier(0.2, 0.85, 0.25, 1);
/** 下から少し上がって出る。from は出始めの大きさ */
function Rise({
  children,
  style,
  from = 1,
  distance = 22,
}: PropsWithChildren<{
  style?: ViewStyle;
  from?: number;
  distance?: number;
}>) {
  const reduce = useReduceMotion();
  const [t] = useState(() => new Animated.Value(reduce ? 1 : 0));
  useEffect(() => {
    if (reduce) {
      t.setValue(1);
      return;
    }
    const animation = Animated.timing(t, {
      toValue: 1,
      duration: 240,
      easing: glide,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [reduce, t]);
  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        style,
        {
          opacity: t,
          transform: [
            {
              translateY: t.interpolate({
                inputRange: [0, 1],
                outputRange: [distance, 0],
              }),
            },
            {
              scale: t.interpolate({
                inputRange: [0, 1],
                outputRange: [from, 1],
              }),
            },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

/** 画面の下からせり上がる位置。「視差効果を減らす」設定のときは動かさない */
export function useSlideUp(visible: boolean, distance = 420) {
  const reduce = useReduceMotion();
  const [y] = useState(() => new Animated.Value(0));
  useLayoutEffect(() => {
    if (!visible || reduce) {
      y.setValue(0);
      return;
    }
    y.setValue(distance);
    const animation = Animated.timing(y, {
      toValue: 0,
      duration: 300,
      easing: glide,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [visible, reduce, distance, y]);
  return y;
}

/* ---------- 下から出るシート。高さは既定で画面の58%、auto は中身に合わせる。見出しを下へ引いても閉じる ---------- */
const SHEET_TRAVEL = 520;
export function Sheet({
  visible,
  title,
  onClose,
  children,
  height = "58%",
  auto = false,
  footer,
  scrollRow,
}: PropsWithChildren<{
  visible: boolean;
  title: string;
  onClose: () => void;
  height?: `${number}%`;
  auto?: boolean;
  footer?: ReactNode;
  /** スクロール内容内で実測した、開いたときに見せる行（棋譜のいまの手）。 */
  scrollRow?: { y: number; height: number } | null;
}>) {
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();
  const y = useSlideUp(visible, SHEET_TRAVEL);
  const latest = useRef({ onClose, reduce, closing: false });
  useEffect(() => {
    latest.current = { onClose, reduce, closing: false };
  }, [onClose, reduce, visible]);
  // 利用者が閉じるときだけ、下へ送ってから閉じる
  const [dismiss] = useState(() => () => {
    const now = latest.current;
    if (now.closing) return;
    if (now.reduce) return now.onClose();
    now.closing = true;
    Animated.timing(y, {
      toValue: SHEET_TRAVEL,
      duration: 170,
      easing: Easing.in(Easing.quad),
      useNativeDriver: true,
    }).start(() => latest.current.onClose());
  });
  const [drag] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) =>
        g.dy > 6 && g.dy > Math.abs(g.dx) * 1.5,
      onPanResponderMove: (_, g) => y.setValue(Math.max(0, g.dy)),
      onPanResponderRelease: (_, g) => {
        if (g.dy > 90 || g.vy > 0.7) dismiss();
        else
          Animated.spring(y, {
            toValue: 0,
            bounciness: 4,
            useNativeDriver: true,
          }).start();
      },
      onPanResponderTerminate: () =>
        Animated.spring(y, {
          toValue: 0,
          bounciness: 0,
          useNativeDriver: true,
        }).start(),
    }),
  );
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [viewport, setViewport] = useState(0);
  const [contentHeight, setContentHeight] = useState(0);
  const positioned = useRef(false);
  useEffect(() => {
    if (
      !visible ||
      !scrollRow ||
      !viewport ||
      !contentHeight ||
      positioned.current
    )
      return;
    const y = ensureVisibleY(scrollRow.y, scrollRow.height, 0, viewport);
    positioned.current = true;
    if (y > 0)
      scroll.current?.scrollTo({
        y: Math.min(y, Math.max(0, contentHeight - viewport)),
        animated: false,
      });
  }, [visible, scrollRow, viewport, contentHeight]);
  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={dismiss}
    >
      <View style={{ flex: 1, justifyContent: "flex-end" }}>
        <Animated.View
          style={[
            s.scrim,
            {
              opacity: y.interpolate({
                inputRange: [0, SHEET_TRAVEL],
                outputRange: [1, 0],
                extrapolate: "clamp",
              }),
            },
          ]}
        >
          <Pressable
            focusable={false}
            aria-hidden
            onPress={dismiss}
            style={{ flex: 1 }}
          />
        </Animated.View>
        <Animated.View
          accessibilityViewIsModal
          style={[
            s.shb,
            auto ? { maxHeight: "86%" } : { height },
            { paddingBottom: insets.bottom, transform: [{ translateY: y }] },
          ]}
        >
          <View {...drag.panHandlers} style={s.shh}>
            <View style={s.grip} />
            <Text
              accessibilityRole="header"
              numberOfLines={1}
              style={[font("display", 18, 1.3), { flex: 1 }]}
            >
              {title}
            </Text>
            <RoundButton icon="x" label="閉じる" onPress={dismiss} />
          </View>
          <ScrollView
            ref={scroll}
            keyboardShouldPersistTaps="handled"
            onLayout={
              scrollRow === undefined
                ? undefined
                : (e) => setViewport(e.nativeEvent.layout.height)
            }
            onContentSizeChange={
              scrollRow === undefined
                ? undefined
                : (_, height) => setContentHeight(height)
            }
            onScrollBeginDrag={
              scrollRow === undefined
                ? undefined
                : () => {
                    positioned.current = true;
                  }
            }
            contentContainerStyle={[
              s.shc,
              footer ? { paddingBottom: 8 } : null,
            ]}
          >
            {children}
          </ScrollView>
          {footer ? <View style={s.shFooter}>{footer}</View> : null}
        </Animated.View>
        <ToastHost />
      </View>
    </Modal>
  );
}
/** シートの中のメニュー行。tone は駒の色（on＝選択中、danger＝削除） */
export function MenuRow({
  icon,
  label,
  sub,
  onPress,
  tone,
  first = false,
}: {
  icon: IconName;
  label: string;
  sub?: string;
  onPress: () => void;
  tone?: "on" | "danger";
  first?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        s.mn2,
        !first && { borderTopWidth: line.thin, borderTopColor: colors.hair },
        pressed && { opacity: 0.55 },
      ]}
    >
      <View style={s.mi}>
        <View style={{ position: "absolute" }}>
          <Koma
            size={42}
            outline={0}
            fill={
              tone === "on"
                ? colors.you
                : tone === "danger"
                  ? colors.coralSoft
                  : colors.well
            }
          />
        </View>
        <View style={{ marginTop: 6 }}>
          <Icon name={icon} size={18} strokeWidth={2.3} />
        </View>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={font(900, 15.5, 1.3)}>{label}</Text>
        {sub ? (
          <Text style={font(500, 12, 1.45, colors.ink2)}>{sub}</Text>
        ) : null}
      </View>
    </Pressable>
  );
}

/* ---------- 確認ダイアログ。image を付けると、マスコットが札の上から顔を出す ---------- */
type Ask = {
  title: string;
  lead?: string;
  text: string;
  ok: string;
  onOk?: () => void;
  no?: string;
  single?: boolean;
  danger?: boolean;
  image?: Mascot;
};
let asking: Ask | null = null;
const askListeners = new Set<() => void>();
let confirming = 0;
function notifyAsk() {
  askListeners.forEach((f) => f());
}
function setAsk(next: Ask | null) {
  asking = next;
  notifyAsk();
}
/** 自動で出す案内は、利用者のダイアログと確認操作の完了を待つ。 */
export function whenDialogIdle(): Promise<void> | undefined {
  if (!asking && !confirming) return;
  return new Promise((resolve) => {
    const listener = () => {
      if (asking || confirming) return;
      askListeners.delete(listener);
      resolve();
    };
    askListeners.add(listener);
  });
}
export function ask(options: Ask) {
  hideToast();
  setAsk(options);
}
export function DialogHost() {
  const a = useSyncExternalStore(
    (f) => {
      askListeners.add(f);
      return () => {
        askListeners.delete(f);
      };
    },
    () => asking,
    () => asking,
  );
  const close = () => setAsk(null);
  return (
    <Modal
      visible={!!a}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={close}
    >
      <View style={s.dlg}>
        <Pressable
          focusable={false}
          aria-hidden
          onPress={close}
          style={s.scrim}
        />
        {a && (
          <Rise from={0.92} distance={14} style={{ alignSelf: "stretch" }}>
            {a.image && (
              <View style={s.dlm}>
                <MascotImage name={a.image} height={148} />
              </View>
            )}
            <View
              accessibilityRole="alert"
              accessibilityViewIsModal
              style={s.dlb}
            >
              <Text
                accessibilityRole="header"
                style={font("display", 18, 1.45)}
              >
                {a.title}
              </Text>
              {a.lead && (
                <Text style={[font(900, 16, 1.4), { marginTop: 8 }]}>
                  {a.lead}
                </Text>
              )}
              <Text style={[font(500, 14, 1.7), { marginTop: 8 }]}>
                {a.text}
              </Text>
              <View style={s.dla}>
                {!a.single && (
                  <Button size="md" style={{ flex: 1 }} onPress={close}>
                    {a.no ?? "やめる"}
                  </Button>
                )}
                <Button
                  size="md"
                  kind={a.danger ? "danger" : "pri"}
                  style={{ flex: 1 }}
                  onPress={async () => {
                    confirming++;
                    close();
                    try {
                      await a.onOk?.();
                    } finally {
                      confirming--;
                      notifyAsk();
                    }
                  }}
                >
                  {a.ok}
                </Button>
              </View>
            </View>
          </Rise>
        )}
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  toastArea: {
    position: "absolute",
    left: 0,
    right: 0,
    alignItems: "center",
  },
  toastBox: { maxWidth: "90%" },
  toast: {
    paddingVertical: 11,
    paddingHorizontal: 20,
    borderRadius: 24,
    backgroundColor: colors.ink,
    boxShadow: "0 6px 20px rgba(31,35,68,0.28)",
  },
  toastAct: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 8,
    paddingRight: 8,
  },
  toastButton: {
    height: 36,
    paddingHorizontal: 16,
    borderRadius: radius.pill,
    backgroundColor: colors.mint,
    justifyContent: "center",
  },
  scrim: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: colors.scrim,
  },
  shb: {
    backgroundColor: colors.bg,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
  },
  shh: {
    height: 68,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingTop: 10,
    paddingLeft: 20,
    paddingRight: 14,
  },
  grip: {
    position: "absolute",
    top: 8,
    left: "50%",
    width: 40,
    height: 4,
    marginLeft: -20,
    borderRadius: 2,
    backgroundColor: colors.neutralStripe,
  },
  shc: { paddingTop: 2, paddingHorizontal: 14, paddingBottom: 20 },
  shFooter: {
    gap: 2,
    alignItems: "center",
    paddingTop: 12,
    paddingHorizontal: 16,
    paddingBottom: 16,
    borderTopWidth: line.thin,
    borderTopColor: colors.hair,
  },
  mn2: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    minHeight: 62,
    paddingVertical: 8,
    paddingHorizontal: 6,
  },
  mi: {
    width: 40,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
  },
  dlg: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  // 札の後ろから顔を出す高さだけ重ねる
  dlm: { alignItems: "center", marginBottom: -26 },
  dlb: {
    paddingTop: 24,
    paddingHorizontal: 22,
    paddingBottom: 20,
    backgroundColor: colors.bg,
    borderRadius: radius.dialog,
  },
  dla: { flexDirection: "row", gap: 10, marginTop: 20 },
});
