import {
  useState,
  type ComponentRef,
  type PropsWithChildren,
  type ReactNode,
  type Ref,
} from "react";
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ImageSourcePropType,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, type IconName } from "./icons";
import { Koma } from "./koma";
import { colors, font, line, mono, radius, shadow } from "./theme";

// 立体の決まり：墨の枠と落ち影は、操作のボタンだけに付け、押すと沈む。
// 説明やまとめなどの静的な内容は、枠のない色の面（Card）に平らに置く。

// マスコット（mock/assets/mascot）。RN は height だけでは幅が決まらないので縦横比を持つ。
export const mascots = {
  peek: { source: require("../assets/peek.webp"), ratio: 330 / 297 },
  "learn-first": {
    source: require("../assets/learn-first.webp"),
    ratio: 332 / 400,
  },
  "onb-1": { source: require("../assets/onb-1.webp"), ratio: 387 / 600 },
  "onb-2": { source: require("../assets/onb-2.webp"), ratio: 391 / 600 },
  "onb-3": { source: require("../assets/onb-3.webp"), ratio: 573 / 600 },
  "onb-4": { source: require("../assets/onb-4.webp"), ratio: 571 / 600 },
  "onb-6": { source: require("../assets/onb-6.webp"), ratio: 477 / 600 },
  "onb-7": { source: require("../assets/onb-7.webp"), ratio: 523 / 600 },
  "sys-backup": {
    source: require("../assets/sys-backup.webp"),
    ratio: 317 / 320,
  },
  "chat-default": { source: require("../assets/chat-default.webp"), ratio: 1 },
  "chat-cheer": { source: require("../assets/chat-cheer.webp"), ratio: 1 },
  "chat-listening": {
    source: require("../assets/chat-listening.webp"),
    ratio: 1,
  },
  "chat-thinking": {
    source: require("../assets/chat-thinking.webp"),
    ratio: 1,
  },
  "chat-explaining": {
    source: require("../assets/chat-explaining.webp"),
    ratio: 1,
  },
  "onb-5": { source: require("../assets/onb-5.webp"), ratio: 459 / 600 },
  "sys-offline": {
    source: require("../assets/sys-offline.webp"),
    ratio: 193 / 300,
  },
  "sys-limit": {
    source: require("../assets/sys-limit.webp"),
    ratio: 302 / 320,
  },
  "sys-empty": {
    source: require("../assets/sys-empty.webp"),
    ratio: 440 / 423,
  },
  "sys-noresults": {
    source: require("../assets/sys-noresults.webp"),
    ratio: 360 / 337,
  },
  "sys-invalid": {
    source: require("../assets/sys-invalid.webp"),
    ratio: 240 / 300,
  },
  "sys-duplicate": {
    source: require("../assets/sys-duplicate.webp"),
    ratio: 278 / 300,
  },
} satisfies Record<string, { source: ImageSourcePropType; ratio: number }>;
export type Mascot = keyof typeof mascots;
export function MascotImage({
  name,
  height,
}: {
  name: Mascot;
  height: number;
}) {
  return (
    <Image
      source={mascots[name].source}
      resizeMode="contain"
      accessibilityIgnoresInvertColors
      style={{ height, width: Math.round(height * mascots[name].ratio) }}
    />
  );
}

/** 画面の土台。ステータスバーの分だけ上を空ける（モックの .screen） */
export function Screen({
  children,
  bottom = false,
}: PropsWithChildren<{ bottom?: boolean }>) {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: colors.you,
        paddingTop: insets.top,
        paddingBottom: bottom ? insets.bottom : 0,
      }}
    >
      {children}
    </View>
  );
}
/** タブ画面の見出し */
export function AppBar({
  title,
  note,
  children,
}: PropsWithChildren<{ title: string; note?: string }>) {
  return (
    <View style={s.ab}>
      <Text accessibilityRole="header" style={s.abTitle}>
        {title}
      </Text>
      <Text style={s.abNote}>{note}</Text>
      {children}
    </View>
  );
}
/** 重ねて開く画面の見出し。close は × で閉じる画面 */
export function PageHeader({
  title,
  close = false,
  subtitle,
}: {
  title: string;
  close?: boolean;
  subtitle?: string;
}) {
  return (
    <View style={s.ph}>
      <RoundButton
        icon={close ? "x" : "prev"}
        label={close ? "閉じる" : "戻る"}
        onPress={() =>
          router.canGoBack() ? router.back() : router.replace("/")
        }
      />
      {subtitle ? (
        <View style={{ flex: 1 }}>
          <Text
            accessibilityRole="header"
            numberOfLines={1}
            style={[s.phTitle, { flex: undefined }]}
          >
            {title}
          </Text>
          <Text style={[font(700, 12, 1.2), { marginTop: 3 }]}>{subtitle}</Text>
        </View>
      ) : (
        <Text accessibilityRole="header" numberOfLines={1} style={s.phTitle}>
          {title}
        </Text>
      )}
    </View>
  );
}
/** 画面の本文。入力中はキーボードを避ける */
export function PageScroll({
  children,
  ref,
}: PropsWithChildren<{ ref?: Ref<ComponentRef<typeof ScrollView>> }>) {
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView
      style={s.sheet}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        ref={ref}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[s.pgc, { paddingBottom: 28 + insets.bottom }]}
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** 丸いアイコンボタン */
export function RoundButton({
  icon,
  label,
  onPress,
  warn = false,
  disabled = false,
  size = 38,
  style,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  warn?: boolean;
  disabled?: boolean;
  size?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
      style={({ pressed }) => [
        s.rb,
        { width: size, height: size },
        warn && { backgroundColor: colors.coralSoft },
        style,
        pressed && s.down2,
        disabled && { opacity: 0.4, boxShadow: "none" },
      ]}
    >
      <Icon name={icon} size={18} strokeWidth={2.5} />
    </Pressable>
  );
}
const buttonSizes = {
  lg: { height: 54, pad: 24, text: 16, drop: 3 },
  md: { height: 48, pad: 8, text: 14, drop: 3 },
  sm: { height: 36, pad: 15, text: 13, drop: 2 },
};
/** ピル型のボタン。md はダイアログと2つ並びの大きさ */
export function Button({
  children,
  onPress,
  kind = "plain",
  size = "lg",
  icon,
  wide = false,
  disabled = false,
  style,
}: {
  children: string;
  onPress: () => void;
  kind?: "plain" | "pri" | "danger";
  size?: keyof typeof buttonSizes;
  icon?: IconName;
  wide?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const z = buttonSizes[size];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={
        size === "sm" ? { top: 4, bottom: 4, left: 2, right: 2 } : undefined
      }
      style={({ pressed }) => [
        s.bt,
        {
          height: z.height,
          paddingHorizontal: z.pad,
          boxShadow: z.drop === 3 ? shadow.card : shadow.small,
        },
        kind === "pri" && { backgroundColor: colors.mint },
        kind === "danger" && { backgroundColor: colors.coral },
        wide && { alignSelf: "stretch" },
        pressed && { transform: [{ translateY: z.drop }], boxShadow: "none" },
        disabled && { opacity: 0.45, boxShadow: "none" },
        style,
      ]}
    >
      {icon && (
        <Icon name={icon} size={size === "sm" ? 15 : 18} strokeWidth={2.6} />
      )}
      <Text numberOfLines={1} style={font(900, z.text)}>
        {children}
      </Text>
    </Pressable>
  );
}
/** 下線つきの文字。RN は下線の位置を選べないので、枠線で text-underline-offset:3px と同じ位置に引く */
export function Underlined({
  children,
  weight = 900,
  size = 12,
}: {
  children: string;
  weight?: 700 | 900;
  size?: number;
}) {
  return (
    <View style={s.underline}>
      <Text style={font(weight, size)}>{children}</Text>
    </View>
  );
}
/** 下線だけのボタン（.tx-b） */
export function TextButton({
  children,
  onPress,
}: {
  children: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
      style={{ paddingVertical: 8, paddingHorizontal: 6 }}
    >
      <Underlined weight={700} size={13}>
        {children}
      </Underlined>
    </Pressable>
  );
}
/** 選べるピル。raised は「絞り込み」のようにシートを開くもの、block は縦に並べる大きい形 */
export function Chip({
  label,
  selected = false,
  onPress,
  icon,
  count = 0,
  raised = false,
  block = false,
  multiple = false,
  onColor = false,
}: {
  label: string;
  selected?: boolean;
  onPress: () => void;
  icon?: IconName;
  count?: number;
  raised?: boolean;
  block?: boolean;
  multiple?: boolean;
  /** 黄や青の面の上に置くとき */
  onColor?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      aria-selected={raised ? undefined : selected}
      onPress={onPress}
      hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
      style={[
        s.ch,
        onColor && { backgroundColor: colors.veil },
        selected && { backgroundColor: colors.ink },
        raised && s.chRaised,
        block && { height: 48, justifyContent: "center" },
      ]}
    >
      {multiple && selected && (
        <Icon name="check" size={12} strokeWidth={2.8} color={colors.white} />
      )}
      {icon && <Icon name={icon} size={14} strokeWidth={2.4} />}
      <Text
        numberOfLines={1}
        style={font(
          700,
          block ? 14.5 : 13,
          1,
          selected ? colors.white : colors.ink,
        )}
      >
        {label}
      </Text>
      {count > 0 && (
        <View style={s.chCount}>
          <Text style={[font(900, 10, 1.6), { textAlign: "center" }]}>
            {count}
          </Text>
        </View>
      )}
    </Pressable>
  );
}
/** どれか1つを選ぶ切り替え */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  small = false,
  onColor = false,
}: {
  options: readonly (readonly [T, string])[];
  value: T | null;
  onChange: (value: T) => void;
  label?: string;
  small?: boolean;
  /** 黄や青の面の上に置くとき */
  onColor?: boolean;
}) {
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={[s.sg, onColor && { backgroundColor: colors.veil }]}
    >
      {options.map(([v, text]) => (
        <Pressable
          key={v}
          accessibilityRole="radio"
          aria-checked={value === v}
          onPress={() => onChange(v)}
          hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
          style={[
            s.sgItem,
            small && { height: 32 },
            value === v && { backgroundColor: colors.ink },
          ]}
        >
          <Text
            numberOfLines={1}
            style={font(
              900,
              small ? 12 : 13,
              1,
              value === v ? colors.white : colors.ink,
            )}
          >
            {text}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
/** 静的な内容を載せる面。押せないので枠も影も付けない */
export function Card({
  children,
  style,
}: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  return <View style={[s.cd, style]}>{children}</View>;
}
/** カードの上の小見出し */
export function SectionTitle({
  children,
  first = false,
}: {
  children: string;
  first?: boolean;
}) {
  return (
    <Text accessibilityRole="header" style={[s.st, first && { marginTop: 4 }]}>
      {children}
    </Text>
  );
}
/** カードの中の、次の画面へ進む行 */
export function Row({
  icon,
  title,
  sub,
  onPress,
  first = false,
}: {
  icon?: IconName;
  title: string;
  sub?: string;
  onPress: () => void;
  first?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        s.rw,
        !first && s.hairTop,
        pressed && { opacity: 0.55 },
      ]}
    >
      {icon && (
        <View style={s.rwIcon}>
          <View style={{ position: "absolute" }}>
            <Koma size={40} fill={colors.white} outline={0} />
          </View>
          <View style={{ marginTop: 6 }}>
            <Icon name={icon} size={17} strokeWidth={2.3} />
          </View>
        </View>
      )}
      <View style={{ flex: 1 }}>
        <Text style={font(900, 14.5, 1.35)}>{title}</Text>
        {sub ? (
          <Text numberOfLines={1} style={font(500, 12, 1.45, colors.ink2)}>
            {sub}
          </Text>
        ) : null}
      </View>
      <Icon name="next" size={16} strokeWidth={2.6} color={colors.ink2} />
    </Pressable>
  );
}
/** 補足の文章 */
export function Hint({
  children,
  style,
}: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  return (
    <View style={[{ marginTop: 8, marginHorizontal: 4 }, style]}>
      <Text style={font(500, 12, 1.7, colors.ink2)}>{children}</Text>
    </View>
  );
}
/** カードの中の「まだありません」 */
export function EmptyNote({ children }: { children: string }) {
  return (
    <Text style={[font(700, 12.5, 1.7, colors.ink2), s.emptyNote]}>
      {children}
    </Text>
  );
}
function useFocusRing() {
  const [focused, setFocused] = useState(false);
  return {
    focused,
    onFocus: () => setFocused(true),
    onBlur: () => setFocused(false),
  };
}
/** 1行の入力 */
// フォーカスの輪（影）は外側の View に描く。Android は TextInput の影を変えると内側の余白が消える。
export function Input({
  style,
  ...props
}: Omit<TextInputProps, "style"> & { style?: StyleProp<ViewStyle> }) {
  const ring = useFocusRing();
  return (
    <View style={[s.inpBox, ring.focused && s.ring, style]}>
      <TextInput
        placeholderTextColor={placeholder}
        {...props}
        onFocus={ring.onFocus}
        onBlur={ring.onBlur}
        style={s.inp}
      />
    </View>
  );
}
/** 複数行の入力 */
export function TextArea({
  height = 120,
  ...props
}: Omit<TextInputProps, "style"> & { height?: number }) {
  const ring = useFocusRing();
  return (
    <View style={[s.taBox, ring.focused && s.ring]}>
      <TextInput
        multiline
        placeholderTextColor={placeholder}
        {...props}
        onFocus={ring.onFocus}
        onBlur={ring.onBlur}
        style={[s.ta, font(500, 16, 1.45), { height }]}
      />
    </View>
  );
}
/** KIFの本文を入れる・見せる欄。invalid は読み取れないとき */
export function KifArea({
  invalid = false,
  height = 132,
  size = 12,
  ...props
}: TextInputProps & { invalid?: boolean; height?: number; size?: number }) {
  const ring = useFocusRing();
  return (
    <View
      style={[
        s.taBox,
        invalid && {
          outlineWidth: 2,
          outlineStyle: "solid",
          outlineColor: colors.coralSoft,
        },
        ring.focused && s.ring,
      ]}
    >
      <TextInput
        multiline
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        placeholderTextColor={placeholder}
        {...props}
        onFocus={ring.onFocus}
        onBlur={ring.onBlur}
        style={[
          s.ta,
          { height, fontFamily: mono, fontSize: size, lineHeight: size * 1.5 },
          invalid && { borderColor: colors.coral },
        ]}
      />
    </View>
  );
}
/** マスコット付きの空の状態。small は一覧の中に出す小さい形 */
export function EmptyState({
  image,
  title,
  detail,
  small = false,
  children,
}: PropsWithChildren<{
  image: Mascot;
  title: string;
  detail?: string;
  small?: boolean;
}>) {
  return (
    <View style={small ? s.empSmall : s.emp}>
      <View style={{ marginBottom: 6 }}>
        <MascotImage name={image} height={small ? 128 : 208} />
      </View>
      <Text
        accessibilityRole="header"
        style={[
          small ? font(900, 16, 1.4) : font("display", 22, 1.4),
          s.center,
        ]}
      >
        {title}
      </Text>
      {detail ? (
        <Text
          style={[
            font(500, 13.5, 1.75, colors.ink2),
            s.center,
            { maxWidth: 320 },
          ]}
        >
          {detail}
        </Text>
      ) : null}
      {children}
    </View>
  );
}
/** マスコット付きの知らせカード。bad は読み取れない、warn は重複 */
export function NoticeCard({
  kind,
  image,
  title,
  detail,
}: {
  kind: "bad" | "warn";
  image: Mascot;
  title: string;
  detail: string;
}) {
  return (
    <Card
      style={[
        s.vri,
        { backgroundColor: kind === "bad" ? colors.badCard : colors.warnCard },
      ]}
    >
      <MascotImage name={image} height={96} />
      <View accessibilityLiveRegion="polite" style={{ flex: 1 }}>
        <Text style={font(900, 15, 1.4)}>{title}</Text>
        <Text selectable style={[font(500, 12, 1.65), { marginTop: 3 }]}>
          {detail}
        </Text>
      </View>
    </Card>
  );
}
/** 画面を開けなかったときの説明（マスコットなしの .emp） */
export function Problem({
  text,
  children,
}: {
  text: string;
  children?: ReactNode;
}) {
  return (
    <View style={s.emp}>
      <Text
        accessibilityLiveRegion="polite"
        style={[font(700, 14, 1.7), s.center]}
      >
        {text}
      </Text>
      {children}
    </View>
  );
}

const placeholder = "rgba(86,92,133,0.8)";
const pill = {
  borderWidth: line.ol,
  borderColor: colors.ink,
  borderRadius: radius.pill,
  backgroundColor: colors.white,
} as const;
export const s = StyleSheet.create({
  center: { textAlign: "center" },
  underline: {
    borderBottomWidth: 1,
    borderBottomColor: colors.ink,
    paddingBottom: 1.5,
    marginBottom: -2.5,
  },
  hairTop: { borderTopWidth: line.thin, borderTopColor: colors.hair },
  down2: { transform: [{ translateY: 2 }], boxShadow: "none" },
  // .inp:focus-visible の box-shadow 2px。Android は影だと角丸に沿わないので輪郭線で描く
  ring: { outlineWidth: 2, outlineStyle: "solid", outlineColor: colors.mint },
  ab: {
    height: 62,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingLeft: 18,
    paddingRight: 14,
  },
  abTitle: font("display", 30, 1.2),
  abNote: {
    ...font(700, 13, 1.2),
    paddingTop: 11,
    marginRight: "auto",
  },
  ph: {
    minHeight: 58,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
  },
  phTitle: { ...font("display", 19, 1.3), flex: 1 },
  sheet: {
    flex: 1,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    backgroundColor: colors.bg,
    overflow: "hidden",
  },
  pgc: { paddingTop: 18, paddingHorizontal: 16 },
  rb: {
    ...pill,
    alignItems: "center",
    justifyContent: "center",
    boxShadow: shadow.small,
  },
  bt: {
    ...pill,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  ch: {
    height: 36,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.well,
  },
  chRaised: {
    borderWidth: line.ol,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    boxShadow: shadow.small,
    paddingHorizontal: 12,
  },
  chCount: {
    minWidth: 17,
    height: 17,
    paddingHorizontal: 4,
    borderRadius: 9,
    backgroundColor: colors.coral,
  },
  sg: {
    flexDirection: "row",
    padding: 4,
    gap: 3,
    borderRadius: radius.pill,
    backgroundColor: colors.well,
  },
  sgItem: {
    flex: 1,
    height: 38,
    paddingHorizontal: 6,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  cd: { backgroundColor: colors.well, borderRadius: radius.card },
  st: {
    ...font(900, 14, 1.3),
    marginTop: 24,
    marginHorizontal: 4,
    marginBottom: 8,
  },
  rw: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 62,
    paddingVertical: 9,
    paddingHorizontal: 14,
  },
  rwIcon: {
    width: 38,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyNote: {
    paddingVertical: 40,
    paddingHorizontal: 20,
    textAlign: "center",
  },
  // 背景色がないと Android は角丸を輪郭線に使わない（中の欄と同じ白で隠れる）
  inpBox: { borderRadius: radius.pill, backgroundColor: colors.white },
  taBox: { borderRadius: radius.field, backgroundColor: colors.white },
  inp: {
    ...pill,
    ...font(500, 16),
    lineHeight: undefined,
    height: 48,
    paddingHorizontal: 16,
    paddingVertical: 0,
    outlineWidth: 0,
    outlineStyle: "solid", // Web: auto のままだと幅0でも既定のフォーカス枠が出る
  },
  ta: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: line.ol,
    borderColor: colors.ink,
    borderRadius: radius.field,
    backgroundColor: colors.white,
    color: colors.ink,
    textAlignVertical: "top",
    outlineWidth: 0,
    outlineStyle: "solid", // Web: auto のままだと幅0でも既定のフォーカス枠が出る
  },
  emp: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingTop: 10,
    paddingHorizontal: 30,
    paddingBottom: 44,
  },
  empSmall: {
    alignItems: "center",
    gap: 8,
    paddingTop: 26,
    paddingHorizontal: 30,
    paddingBottom: 30,
  },
  vri: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 12,
    paddingVertical: 12,
    paddingLeft: 12,
    paddingRight: 16,
  },
});
