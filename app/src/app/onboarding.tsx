import { COACH_ENABLED } from "../analysis/environment";
import { GraphMarkIcon } from "../components/graph-mark";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentRef,
} from "react";
import {
  Animated,
  BackHandler,
  Easing,
  Image,
  KeyboardAvoidingView,
  PanResponder,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useCoach } from "../coach/provider";
import { practices } from "../coach/types";
import { useAppData } from "../components/data-provider";
import { Icon } from "../components/icons";
import { Koma } from "../components/koma";
import { KomaScatter } from "../components/stage";
import { Territory } from "../components/territory";
import { useReduceMotion } from "../components/use-reduce-motion";
import { toast } from "../components/overlay";
import {
  Button,
  Chip,
  Hint,
  Input,
  mascots,
  RoundButton,
  TextButton,
  type Mascot,
} from "../components/ui";
import { colors, font, line, radius } from "../components/theme";
import { listAliases, saveAliases } from "../storage/repository";
const scenes = [
  [
    "kifumateへ ようこそ",
    "指した将棋を取り込んで、形勢がどこで動いたかを振り返るアプリです。できることを順に紹介します。",
  ],
  [
    "棋譜を取り込む",
    "KIF形式の棋譜を、貼り付けるかファイルを選んで取り込みます。対局サービスへのログインは要りません。",
  ],
  [
    "形勢グラフを読む",
    "解析すると、形勢の動きがグラフになります。線が上にあるほど、あなたが有利です。印をタップすると、その手に移ります。",
  ],
  [
    "分岐を試す",
    "盤の駒を動かして、「こう指していたら？」を確かめられます。本譜（実際に指した手順）や戦績は変わりません。",
  ],
  [
    "コーチに質問",
    "解析結果をもとに、AIコーチが対局を言葉で解説します。気になったことは、続けて質問できます。",
  ],
  [
    "目標を決める",
    "練習中の戦法と目標を教えてください。コーチ（有料プラン）の解説に反映します。",
  ],
  ["さあ、はじめよう", "準備ができました。\nまずは1局、取り込んでみましょう。"],
] as const;
const steps = COACH_ENABLED ? [0, 1, 2, 3, 4, 5, 6] : [0, 1, 2, 3, 6];
export default function Onboarding() {
  const db = useSQLiteContext(),
    app = useAppData(),
    coach = useCoach(),
    replay = app.completed;
  const [{ step, direction }, setScene] = useState({ step: 0, direction: 1 }),
    [name, setName] = useState(""),
    [practice, setPractice] = useState<string[]>([]),
    [goal, setGoal] = useState(""),
    [saving, setSaving] = useState(false);
  const [stage, setStage] = useState({ width: 0, height: 0 });
  const [progress] = useState(() => new Animated.Value(0));
  const reduceMotion = useReduceMotion();
  const insets = useSafeAreaInsets(),
    { width, height } = useWindowDimensions();
  const initialized = useRef(false),
    scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    if (coach.ready && !initialized.current) {
      initialized.current = true;
      setPractice([...coach.profile.practice]);
      setGoal(coach.profile.goal);
    }
  }, [coach.ready, coach.profile]);
  useLayoutEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [step]);
  useLayoutEffect(() => {
    if (reduceMotion) return;
    progress.setValue(0);
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: 420,
      easing: Easing.bezier(0.2, 0.9, 0.3, 1),
      useNativeDriver: Platform.OS !== "web",
    });
    animation.start();
    return () => animation.stop();
  }, [step, progress, reduceMotion]);
  const go = useCallback(
    (direction: number) => {
      if (saving) return;
      setScene((previous) => {
        const step = previous.step + direction;
        return step < 0 || step >= steps.length
          ? previous
          : { step, direction };
      });
    },
    [saving],
  );
  const swipe = PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) =>
      Math.abs(g.dx) > 48 && Math.abs(g.dy) < 30,
    onPanResponderRelease: (_, g) => {
      if (Math.abs(g.dx) > 48 && Math.abs(g.dy) < 60) go(g.dx < 0 ? 1 : -1);
    },
  });
  async function finish(toImport: boolean) {
    if (saving || (COACH_ENABLED && !coach.ready)) return;
    setSaving(true);
    try {
      const n = name.trim();
      if (n)
        await saveAliases(db, [
          ...(await listAliases(db)).map((a) => a.name),
          n,
        ]);
      if (COACH_ENABLED)
        await coach.controller.setProfile({
          ...coach.profile,
          practice,
          goal: goal.trim(),
        });
      await app.complete();
      if (replay && !toImport) router.back();
      else router.replace(toImport ? "/import" : "/");
    } catch {
      toast("保存できませんでした。もう一度お試しください");
      setSaving(false);
    }
  }
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        if (saving) return true;
        if (step > 0) {
          go(-1);
          return true;
        }
        return false;
      });
      return () => sub.remove();
    }, [step, saving, go]),
  );
  const sceneId = steps[step]!,
    last = step === steps.length - 1,
    scene = scenes[sceneId]!,
    image = mascots[`onb-${sceneId + 1}` as Mascot];
  // 画像自体を contain 後の寸法にして、縦の余白を残さずシートのふちに立たせる。
  const imageHeight = Math.max(
    0,
    Math.min(stage.height * 0.96, (stage.width * 0.8) / image.ratio, 400),
  );
  // 進む向きから入ってくる。主役は文字より遠くから
  const enter = (distance: number) =>
    reduceMotion
      ? undefined
      : {
          opacity: progress.interpolate({
            inputRange: [0, 0.6, 1],
            outputRange: [0, 1, 1],
          }),
          transform: [
            {
              translateX: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [direction * distance, 0],
              }),
            },
          ],
        };
  const alt =
    step === 0
      ? replay
        ? ""
        : "バックアップから復元する"
      : sceneId === 5
        ? "あとで決める"
        : last
          ? replay
            ? "閉じる"
            : "あとで"
          : "";
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {/* 進むほど、自分の陣地（黄）が広がる */}
      <Territory
        share={30 + (70 * step) / (steps.length - 1)}
        from={0}
        slant={200}
        style={StyleSheet.absoluteFill}
      >
        <KomaScatter width={width} height={height * 0.6} />
      </Territory>
      <View style={[s.bar, { marginTop: insets.top }]}>
        <View style={{ width: 96 }}>
          {step ? (
            <RoundButton
              icon="prev"
              label="前へ"
              disabled={saving}
              onPress={() => go(-1)}
            />
          ) : (
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
            >
              <Image
                source={require("../assets/app-icon.png")}
                style={{
                  width: 32,
                  height: 32,
                  borderWidth: line.ol,
                  borderColor: colors.ink,
                  borderRadius: 10,
                }}
              />
              <Text style={font(900, 15.5, 1.3)}>kifumate</Text>
            </View>
          )}
        </View>
        <View
          accessibilityLabel={`${steps.length}枚中 ${step + 1}枚目`}
          accessibilityRole="image"
          style={{
            flex: 1,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: 3,
          }}
        >
          {steps.map((_, i) => (
            <Koma
              key={i}
              size={i === step ? 22 : 14}
              outline={i === step ? 2 : 0}
              fill={
                i < step ? colors.ink : i === step ? colors.white : colors.veil
              }
            />
          ))}
        </View>
        <View style={{ width: 96, alignItems: "flex-end" }}>
          {!last && (
            <TextButton onPress={() => void finish(false)}>スキップ</TextButton>
          )}
        </View>
      </View>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          ref={scroll}
          bounces={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ flexGrow: 1 }}
        >
          <View
            {...swipe.panHandlers}
            onLayout={({
              nativeEvent: {
                layout: { width, height },
              },
            }) => setStage({ width, height })}
            style={s.stage}
          >
            <Animated.View style={enter(120)}>
              <Image
                source={image.source}
                resizeMode="contain"
                accessibilityIgnoresInvertColors
                style={{
                  height: imageHeight,
                  width: imageHeight * image.ratio,
                }}
              />
            </Animated.View>
          </View>
          <View style={s.sheet}>
            <Animated.View testID="onboarding-scene" style={enter(36)}>
              <Text
                accessibilityRole="header"
                style={font("display", 27, 1.35)}
              >
                {scene[0]}
              </Text>
              <Text
                style={[font(500, 14.5, 1.75, colors.ink2), { marginTop: 8 }]}
              >
                {scene[1]}
              </Text>
              {sceneId === 1 && (
                <View style={{ marginTop: 16 }}>
                  <Text style={[font(900, 13, 1.5), { marginBottom: 7 }]}>
                    対局で使っている名前
                  </Text>
                  <Input
                    accessibilityLabel="対局で使っている名前"
                    maxLength={30}
                    autoCapitalize="none"
                    autoCorrect={false}
                    placeholder="例：tsubame"
                    value={name}
                    onChangeText={setName}
                  />
                  <Hint>
                    棋譜の中のあなたを見分けて、勝ち負けを数えるために使います（この端末の中だけ）。空のままでも進めます。あとで追加や変更ができます。
                  </Hint>
                </View>
              )}
              {sceneId === 2 && (
                <View
                  style={{
                    marginTop: 12,
                    flexDirection: "row",
                    flexWrap: "wrap",
                    gap: 8,
                  }}
                >
                  {(["悪手", "疑問手", "好手", "詰みあり"] as const).map(
                    (label) => (
                      <View
                        key={label}
                        style={{
                          height: 24,
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 5,
                          marginRight: 6,
                        }}
                      >
                        <GraphMarkIcon kind={label} size={22} />
                        <Text style={font(700, 13.5, 1.3)}>{label}</Text>
                      </View>
                    ),
                  )}
                </View>
              )}
              {sceneId === 4 && (
                <View
                  style={{
                    marginTop: 16,
                    paddingVertical: 12,
                    paddingHorizontal: 14,
                    borderRadius: radius.field,
                    backgroundColor: colors.well,
                    flexDirection: "row",
                    gap: 10,
                    alignItems: "center",
                  }}
                >
                  <Icon name="lock" size={18} />
                  <Text style={[font(700, 12.5, 1.6), { flex: 1 }]}>
                    AIコーチは有料プランの機能です。解析（週10局まで）と分岐は、無料で使えます。
                  </Text>
                </View>
              )}
              {sceneId === 5 && (
                <View style={{ marginTop: 16 }}>
                  <Text style={[font(900, 13, 1.5), { marginBottom: 7 }]}>
                    練習中の戦法（いくつでも）
                  </Text>
                  <View
                    accessibilityLabel="練習中の戦法"
                    style={{
                      flexDirection: "row",
                      flexWrap: "wrap",
                      gap: 6,
                      marginBottom: 10,
                    }}
                  >
                    {practices.map((p) => (
                      <Chip
                        key={p}
                        label={p}
                        multiple
                        selected={practice.includes(p)}
                        onPress={() => {
                          if (!practice.includes(p) && practice.length >= 10) {
                            toast("練習中の戦法は10個まで選べます");
                            return;
                          }
                          setPractice(
                            practice.includes(p)
                              ? practice.filter((v) => v !== p)
                              : [...practice, p],
                          );
                        }}
                      />
                    ))}
                  </View>
                  <Text
                    style={[
                      font(900, 13, 1.5),
                      { marginTop: 4, marginBottom: 6 },
                    ]}
                  >
                    目標
                  </Text>
                  <Input
                    accessibilityLabel="目標"
                    autoComplete="off"
                    maxLength={60}
                    placeholder="例：初段になりたい"
                    value={goal}
                    onChangeText={setGoal}
                  />
                </View>
              )}
            </Animated.View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
      <View style={[s.footer, { paddingBottom: insets.bottom + 12 }]}>
        <Button
          kind="pri"
          wide
          disabled={saving || (COACH_ENABLED && !coach.ready)}
          onPress={() => (last ? void finish(true) : go(1))}
        >
          {step === 0
            ? "はじめる"
            : last
              ? replay
                ? "棋譜を取り込む"
                : "最初の棋譜を取り込む"
              : "次へ"}
        </Button>
        <View
          style={{ height: 38, alignItems: "center", justifyContent: "center" }}
        >
          {!!alt && (
            <TextButton
              onPress={() => {
                if (step === 0)
                  router.push({
                    pathname: "/backup",
                    params: { restore: "1" },
                  });
                else if (last) void finish(false);
                else {
                  if (!replay) {
                    setPractice([]);
                    setGoal("");
                  }
                  go(1);
                }
              }}
            >
              {alt}
            </TextButton>
          )}
        </View>
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  bar: {
    height: 54,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
  },
  // 足もとがシートのふちに重なる
  stage: {
    flexGrow: 1,
    flexShrink: 1,
    minHeight: 170,
    alignItems: "center",
    justifyContent: "flex-end",
    marginBottom: -4,
  },
  sheet: {
    paddingTop: 24,
    paddingHorizontal: 22,
    paddingBottom: 12,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    backgroundColor: colors.bg,
    overflow: "hidden",
  },
  footer: {
    paddingTop: 8,
    paddingHorizontal: 20,
    backgroundColor: colors.bg,
  },
});
