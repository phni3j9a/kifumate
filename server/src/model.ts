export const MAX_MOVES = 512;
export const RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
export const DAY_MS = 24 * 60 * 60 * 1000;
export type Mode = 'std';
export interface Input { initial: string; moves: string[]; mode: Mode }
export type Score = {kind: 'cp'; value: number; bound?: string} | {kind: 'mate' | 'declaration'; winner: 'sente' | 'gote'; value?: number | null};
export interface PositionResult {ply: number; score: Score | null; mate: unknown; deep?: PositionResult}
export class ApiError extends Error {
  constructor(public status: number, public code: string) { super(code); }
}
export function dayStart(now: number): number {
  const jst = now + 9 * 3600_000;
  return Math.floor(jst / DAY_MS) * DAY_MS - 9 * 3600_000;
}
export function monthStart(now: number): number {
  const jst = new Date(now + 9 * 3600_000);
  return Date.UTC(jst.getUTCFullYear(), jst.getUTCMonth(), 1) - 9 * 3600_000;
}
export function nextMonth(now: number): number {
  const jst = new Date(now + 9 * 3600_000);
  return Date.UTC(jst.getUTCFullYear(), jst.getUTCMonth() + 1, 1) - 9 * 3600_000;
}
export function parseInput(value: unknown): Input {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new ApiError(400, 'invalid_input');
  const x = value as Record<string, unknown>;
  if (Object.keys(x).some(k => !['initial', 'moves', 'mode'].includes(k))) throw new ApiError(400, 'invalid_input');
  if ('mode' in x && x.mode !== 'std') throw new ApiError(400, 'invalid_mode');
  if (typeof x.initial !== 'string') throw new ApiError(400, 'invalid_position');
  const initial = x.initial.trim().replace(/\s+/g, ' ');
  if (initial !== 'startpos' && !/^[plnsgbrkPLNSGBRK1-9+/]+ [bw] (?:-|[0-9PLNSGBRplnsgbr]+) [1-9][0-9]{0,5}$/.test(initial)) throw new ApiError(400, 'invalid_position');
  if (!Array.isArray(x.moves) || x.moves.length > MAX_MOVES || x.moves.some(m => typeof m !== 'string' || !/^(?:[1-9][a-i][1-9][a-i]\+?|[PLNSGBR]\*[1-9][a-i])$/.test(m))) throw new ApiError(400, 'invalid_moves');
  return { initial, moves: x.moves, mode: 'std' };
}
export async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
}
export function json(data: unknown, status = 200): Response {
  return Response.json(data, {status, headers: {'Cache-Control': 'no-store'}});
}
export async function readJson(request: Request, maxBytes = 16_384): Promise<unknown> {
  if (!request.headers.get('content-type')?.startsWith('application/json')) throw new ApiError(415, 'json_required');
  // Content-Length は信用せず、ストリームの実バイト数でも止める。
  const reader = request.body?.getReader();
  if (!reader) throw new ApiError(400, 'invalid_json');
  let bytes = 0; const chunks: Uint8Array[] = [];
  let timedOut = false;
  const cancel = () => { void reader.cancel().catch(() => {}); };
  const timer = setTimeout(() => { timedOut = true; cancel(); }, 30_000);
  try {
    while (true) {
      const {done, value} = await reader.read();
      if (timedOut) throw new ApiError(408, 'request_timeout');
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) { cancel(); throw new ApiError(413, 'input_too_large'); }
      chunks.push(value);
    }
  } finally { clearTimeout(timer); }
  const body = new Uint8Array(bytes); let offset = 0;
  for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.length; }
  try { return JSON.parse(new TextDecoder().decode(body)); } catch { throw new ApiError(400, 'invalid_json'); }
}
