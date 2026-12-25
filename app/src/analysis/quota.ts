import type { Quota } from "./types";

const count = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

function counter(value: unknown): value is Quota["completed"] {
  return (
    !!value &&
    typeof value === "object" &&
    "daily" in value &&
    count(value.daily) &&
    "ticket" in value &&
    count(value.ticket)
  );
}

/** 旧版（週次）も含め、新APIの形を満たさない保存値は使わない。 */
export function parseQuota(value: unknown): Quota | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const q = value as Partial<Quota>;
  if (
    typeof q.paid !== "boolean" ||
    !count(q.dayStart) ||
    !count(q.monthStart) ||
    !count(q.dailyResetsAt) ||
    !count(q.ticketResetsAt) ||
    q.dailyResetsAt <= q.dayStart ||
    q.ticketResetsAt <= q.monthStart ||
    !count(q.dailyLimit) ||
    !count(q.ticketLimit) ||
    q.dailyLimit === 0 ||
    q.ticketLimit === 0 ||
    !count(q.dailyRemaining) ||
    !count(q.ticketRemaining) ||
    q.dailyRemaining > q.dailyLimit ||
    q.ticketRemaining > q.ticketLimit ||
    !counter(q.completed) ||
    !counter(q.reserved)
  )
    return null;
  return {
    paid: q.paid,
    dayStart: q.dayStart,
    monthStart: q.monthStart,
    dailyResetsAt: q.dailyResetsAt,
    ticketResetsAt: q.ticketResetsAt,
    dailyLimit: q.dailyLimit,
    dailyRemaining: q.dailyRemaining,
    ticketLimit: q.ticketLimit,
    ticketRemaining: q.ticketRemaining,
    completed: { daily: q.completed.daily, ticket: q.completed.ticket },
    reserved: { daily: q.reserved.daily, ticket: q.reserved.ticket },
  };
}

/** 日次・チケットのどちらの区切りも過ぎていない値だけを使う。 */
export const quotaFresh = (q: Quota, now = Date.now()) =>
  Number.isFinite(now) && now < q.dailyResetsAt && now < q.ticketResetsAt;

export function usableQuota(
  q: Quota | null | undefined,
  paid: boolean,
  now = Date.now(),
): Quota | null {
  return q && q.paid === paid && quotaFresh(q, now) ? q : null;
}

/** 無料は日次枠とチケットの両方、有料は日次枠だけが上限。 */
export const quotaExhausted = (q: Quota) =>
  q.paid
    ? q.dailyRemaining <= 0
    : q.dailyRemaining <= 0 && q.ticketRemaining <= 0;

export const dailyQuotaText = (q: Quota) =>
  `今日の残り ${q.dailyRemaining}/${q.dailyLimit}局`;
export const ticketQuotaText = (q: Quota) =>
  `解析チケット 残り${q.ticketRemaining}/${q.ticketLimit}枚`;
export const quotaSummary = (q: Quota) =>
  q.paid ? dailyQuotaText(q) : `${dailyQuotaText(q)}・${ticketQuotaText(q)}`;

/** 画面で読みやすい JST 表記（秒は省き、年/月/日 時:分）。 */
export const formatJst = (time: number) => {
  const d = new Date(time + 9 * 3600000);
  return `${d.getUTCFullYear()}/${d.getUTCMonth() + 1}/${d.getUTCDate()} ${d.getUTCHours()}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
};

export function quotaLimitText(q: Quota) {
  return q.paid
    ? `今日の解析は残り0局です。次のリセット：${formatJst(q.dailyResetsAt)}（日本時間）`
    : `今日の解析枠と解析チケットを使い切りました。次のリセット：日次 ${formatJst(q.dailyResetsAt)}・チケット ${formatJst(q.ticketResetsAt)}（日本時間）`;
}

export function quotaCompactNote(q: Quota) {
  if (q.paid) return `${quotaSummary(q)}。\n毎日0時（日本時間）にリセット`;
  const next =
    q.dailyRemaining === 0 && q.ticketRemaining > 0
      ? "次は解析チケットを1枚使います。\n"
      : "";
  return `${quotaSummary(q)}\n${next}チケットは毎月1日0時（日本時間）にリセット`;
}
