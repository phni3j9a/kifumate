import { Redirect, Tabs } from "expo-router";
import { useAppData } from "../../components/data-provider";
import { TabBar } from "../../components/tab-bar";
import { colors } from "../../components/theme";

export default function TabLayout() {
  const { completed } = useAppData();
  if (!completed) return <Redirect href="/onboarding" />;
  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "棋譜" }} />
      <Tabs.Screen name="stats" options={{ title: "戦績" }} />
      <Tabs.Screen name="settings" options={{ title: "設定" }} />
    </Tabs>
  );
}
