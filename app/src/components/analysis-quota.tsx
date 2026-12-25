import { router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { useAnalysis } from "../analysis/provider";
import { quotaExhausted, quotaLimitText } from "../analysis/quota";
import { useEntitlements } from "../entitlements/provider";
import { colors, font, line, radius, shadow } from "./theme";
import { Button } from "./ui";

export function AnalysisQuota() {
  const { quota: q, offline, problem } = useAnalysis();
  const { entitlement, checked, offline: accessOffline } = useEntitlements();
  const meter = (
    accessibilityLabel: string,
    label: string,
    value: string,
    left: number,
    max: number,
  ) => (
    <View accessibilityLabel={accessibilityLabel} style={s.meterRow}>
      <View style={s.meterHead}>
        <Text style={[font(700, 11), { flexShrink: 1 }]}>{label}</Text>
        <Text style={font(900, 11)}>{value}</Text>
      </View>
      <View style={s.meter}>
        <View
          style={{
            width: `${(left * 100) / max}%`,
            height: "100%",
            backgroundColor: colors.mint,
          }}
        />
      </View>
    </View>
  );
  const exhausted = !!q && quotaExhausted(q);
  return (
    <View style={s.card}>
      <View style={s.head}>
        <Text style={[font(900, 16), { flexShrink: 1 }]}>
          {!checked
            ? "権利を確認しています…"
            : accessOffline
              ? "今の権利を確認できません"
              : entitlement.paid
                ? "有料プラン"
                : "無料プラン"}
        </Text>
        {q?.paid && <Text style={s.using}>利用中</Text>}
      </View>
      {entitlement.paid && (
        <Text style={[font(500, 11, 1.5, colors.ink2), { marginTop: 6 }]}>
          {entitlement.expiresAt === null
            ? "期限なし"
            : `期限：${new Date(entitlement.expiresAt).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" })}（日本時間）`}
        </Text>
      )}
      {q ? (
        <>
          {meter(
            `今日の残り ${q.dailyRemaining}/${q.dailyLimit}局`,
            "今日の残り",
            `${q.dailyRemaining}/${q.dailyLimit}局`,
            q.dailyRemaining,
            q.dailyLimit,
          )}
          {!q.paid &&
            meter(
              `解析チケット 残り${q.ticketRemaining}/${q.ticketLimit}枚`,
              "解析チケット",
              `残り ${q.ticketRemaining}/${q.ticketLimit}枚`,
              q.ticketRemaining,
              q.ticketLimit,
            )}
          <Text style={[font(500, 10.5, 1.55, colors.ink2), s.note]}>
            日次枠は毎日0時（日本時間）にリセットされます。
          </Text>
          {!q.paid && (
            <Text style={[font(500, 10.5, 1.55, colors.ink2), s.note]}>
              解析チケットは毎月1日0時（日本時間）に{q.ticketLimit}
              枚へリセットされます（繰り越しなし）。
            </Text>
          )}
          {!q.paid && q.dailyRemaining <= 0 && q.ticketRemaining > 0 && (
            <Text style={[font(700, 10.5, 1.55, colors.ink2), s.note]}>
              今日の日次枠は使い切りました。次の解析は解析チケットを1枚使います。
            </Text>
          )}
          {exhausted && (
            <View accessibilityLiveRegion="polite" style={s.limit}>
              <Text style={font(700, 11.5, 1.55)}>{quotaLimitText(q)}</Text>
              {!q.paid && (
                <Text style={[font(500, 11, 1.55, colors.ink2), s.note]}>
                  有料プランなら1日10局使えます。
                </Text>
              )}
            </View>
          )}
        </>
      ) : (
        <Text style={[font(500, 12, 1.5, colors.ink2), s.problem]}>
          {!checked
            ? "権利を確認しています…"
            : problem ||
              (accessOffline || offline
                ? "通信できないため、回数を確認できません。"
                : "回数を確認しています…")}
        </Text>
      )}
      {(offline || accessOffline) && q && (
        <Text style={[font(700, 11, 1.5, colors.ink2), { marginTop: 8 }]}>
          通信できません。残り回数は最後に確認したものです。
        </Text>
      )}
      <Button
        size="sm"
        wide
        style={{ marginTop: 12 }}
        onPress={() => router.push("/plan")}
      >
        {entitlement.paid ? "プランの内容を見る" : "有料プランを見る"}
      </Button>
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    padding: 14,
    borderWidth: line.ol,
    borderColor: colors.ink,
    borderRadius: radius.card,
    backgroundColor: colors.white,
    boxShadow: shadow.card,
  },
  head: { flexDirection: "row", gap: 8, alignItems: "center" },
  meterRow: { gap: 5, marginTop: 10 },
  meterHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  meter: {
    height: 10,
    borderWidth: line.thin,
    borderColor: colors.ink,
    borderRadius: radius.pill,
    overflow: "hidden",
    backgroundColor: colors.white,
  },
  note: { marginTop: 5 },
  problem: { marginVertical: 10 },
  limit: {
    marginTop: 10,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderWidth: line.thin,
    borderColor: colors.ink,
    borderRadius: 12,
    backgroundColor: colors.warnCard,
  },
  using: {
    ...font(900, 10, 1.4),
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderWidth: line.thin,
    borderColor: colors.ink,
    borderRadius: radius.pill,
    backgroundColor: colors.you,
  },
});
