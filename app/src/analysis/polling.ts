import { active, type Analysis } from "./types";

export const POLL_MS = 2000;

export function pollDelay(records: Record<string, Analysis>, retrying = false) {
  const jobs = Object.values(records).filter(active);
  const job = jobs.length === 1 ? jobs[0]?.attempt?.job : undefined;
  if (!retrying && job && job.total - job.next <= 10) return 500;
  // 端末の300回/分のうち、リアルタイムの350ms間隔などに180回分を残す。
  const requests = jobs.length + 2; // 各ジョブと、必要なら回数・権利の取得が各1回
  return Math.max(POLL_MS, requests * 500);
}
