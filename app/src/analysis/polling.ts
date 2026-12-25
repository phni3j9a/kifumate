import { active, type Analysis } from "./types";

export const POLL_MS = 2000;
// 端末API全体は300回/60秒。複数ジョブとquotaフォールバックでも圧迫しない間隔にする。
const MAX_POLLS_PER_MINUTE = 240;

export function pollDelay(records: Record<string, Analysis>): number {
  const jobs = Object.values(records).filter(active);
  const job = jobs.length === 1 ? jobs[0]?.attempt?.job : undefined;
  if (job && job.total - job.next <= 10) return 500;
  const requests = jobs.length + 1; // 各ジョブと、必要なら回数の取得
  return Math.max(POLL_MS, Math.ceil((requests * 60_000) / MAX_POLLS_PER_MINUTE));
}
