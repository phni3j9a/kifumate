import { COACH_ENABLED } from "../../analysis/environment";
import { useCoach } from "../../coach/provider";
import { useCallback, useRef, useState, type ComponentRef } from "react";
import { ScrollView } from "react-native";
import { router, useFocusEffect, useScrollToTop } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppBar, Card, Row, Screen, SectionTitle } from "../../components/ui";
import { useAnalysis } from "../../analysis/provider";
import { Body } from "../../components/stage";
import { TAB_SPACE } from "../../components/tab-bar";
import { AnalysisQuota } from "../../components/analysis-quota";
import { listAliases } from "../../storage/repository";
export default function Settings() {
  const db = useSQLiteContext();
  const insets = useSafeAreaInsets();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  useScrollToTop(scroll);
  const { profile, controller: coach } = useCoach();
  const { controller } = useAnalysis();
  const [names, setNames] = useState("");
  useFocusEffect(
    useCallback(() => {
      void controller.sync();
      if (COACH_ENABLED) void coach.sync();
      listAliases(db)
        .then((a) => setNames(a.map((n) => n.name).join("、")))
        .catch(() => setNames(""));
    }, [db, controller, coach]),
  );
  return (
    <Screen>
      <AppBar title="設定" />
      <Body>
        <ScrollView
          ref={scroll}
          contentContainerStyle={{
            paddingTop: 16,
            paddingHorizontal: 14,
            paddingBottom: insets.bottom + TAB_SPACE + 8,
          }}
        >
          <AnalysisQuota />
          <SectionTitle>招待コード</SectionTitle>
          <Card>
            <Row
              first
              icon="lock"
              title="招待コードを入力"
              sub="有料機能をこの端末で使う"
              onPress={() => router.push("/invitation")}
            />
          </Card>
          <SectionTitle>{COACH_ENABLED ? "対局と解説" : "対局"}</SectionTitle>
          <Card>
            <Row
              first
              icon="user"
              title="自分の対局者名"
              sub={names || "未登録"}
              onPress={() => router.push("/names")}
            />
            {COACH_ENABLED && (
              <Row
                icon="flag"
                title="学習プロフィール"
                sub={`練習中の戦法：${profile.practice.join("・") || "なし"}`}
                onPress={() => router.push("/profile")}
              />
            )}
          </Card>
          <SectionTitle>データ</SectionTitle>
          <Card>
            <Row
              first
              icon="box"
              title="バックアップと復元"
              sub="機種変更のときはここから"
              onPress={() => router.push("/backup")}
            />
          </Card>
          <SectionTitle>このアプリ</SectionTitle>
          <Card>
            <Row
              first
              icon="play"
              title="使い方をもう一度見る"
              sub="はじめの紹介を最初から"
              onPress={() => router.push("/onboarding")}
            />
            <Row
              icon="info"
              title="このアプリについて"
              sub="利用規約・ライセンス"
              onPress={() => router.push("/about")}
            />
          </Card>
        </ScrollView>
      </Body>
    </Screen>
  );
}
