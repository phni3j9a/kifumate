import { moveText } from "../core/format";
import type { Branch } from "../core/kif";
import {
  Color,
  formatMove,
  Move,
  Position,
  type ImmutablePosition,
  type Record as ShogiRecord,
} from "tsshogi";
import type { RealtimeInput } from "./realtime-types";
import type { AnalysisResult, Input, Score } from "./types";
export const preferredResult = (r?: AnalysisResult) => r?.deep ?? r;

export const comparisonPair = (prev?: AnalysisResult, curr?: AnalysisResult) =>
  prev?.deep && curr?.deep
    ? ([prev.deep, curr.deep] as const)
    : ([prev, curr] as const);

export const cp = (s?: Score | null): number | null =>
  !s ? null : s.kind === "cp" ? s.value : s.winner === "gote" ? -3000 : 3000;
export const winRate = (value: number) => 100 / (1 + Math.exp(-value / 600));
export const percent = (value: number) =>
  Math.max(1, Math.min(99, Math.round(winRate(value))));
export const signed = (n: number) =>
  n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "±0";
export function scoreText(s: Score | null | undefined, self: Color) {
  const value = cp(s);
  if (value === null) return "—";
  const v = (self === Color.BLACK ? 1 : -1) * value;
  return Math.abs(v) >= 3000 ? `${v < 0 ? "−" : "+"}3000以上` : signed(v);
}
export function analysisInput(record: ShogiRecord): Input {
  return {
    initial: record.initialPosition.sfen,
    moves: record.moves
      .filter((n) => n.move instanceof Move)
      .map((n) => (n.move as Move).usi),
    mode: "std",
  };
}
export function realtimeInput(
  record: ShogiRecord,
  ply: number,
  branch: Branch | null,
): RealtimeInput {
  const main = record.moves
    .filter((n) => n.move instanceof Move)
    .slice(0, branch?.base ?? ply);
  const variation = branch?.moves.slice(0, branch.at) ?? [];
  // shortcut: 512手より前の履歴は送らないため千日手を判定できない。長手数の千日手が問題になったらサーバーの上限か送り方を見直す
  const skip = Math.max(0, main.length + variation.length - 512);
  return {
    initial:
      (skip > main.length
        ? branch?.positions[skip - main.length]?.sfen
        : main[skip - 1]?.sfen) ?? record.initialPosition.sfen,
    moves: [
      ...main.slice(skip).map((n) => (n.move as Move).usi),
      ...variation.slice(Math.max(0, skip - main.length)).map((m) => m.usi),
    ],
  };
}
export type Mark = "悪手" | "疑問手" | "詰み逃し";
export interface Point {
  value: number | null;
  mark?: Mark;
  mate: boolean;
  self: boolean;
}
/** 勝率低下（20/10ポイント）と詰み逃しの印。序盤30手は印を付けない。 */
export function pointsFor(
  record: ShogiRecord,
  results: AnalysisResult[],
  self: Color,
): Point[] {
  const by = new Map(results.map((r) => [r.ply, r]));
  const moves = record.moves
    .filter((n) => n.move instanceof Move)
    .map((n) => n.move as Move);
  const pos = new Position();
  pos.resetBySFEN(record.initialPosition.sfen);
  const points: Point[] = [];
  for (let i = 0; i <= moves.length; i++) {
    const current = by.get(i);
    const shown = preferredResult(current);
    const [prev, r] = comparisonPair(by.get(i - 1), current);
    const before = cp(prev?.score),
      after = cp(r?.score);
    const mover = i ? moves[i - 1]!.color : pos.color;
    const point: Point = {
      value: cp(shown?.score),
      mate: !!shown?.mate,
      self: (shown?.mate ? pos.color : mover) === self,
    };
    if (i > 30 && prev && r && before !== null && after !== null) {
      const sign = mover === Color.BLACK ? 1 : -1;
      const best = prev.candidates[0],
        isBest = best?.move === moves[i - 1]!.usi;
      const drop = winRate(sign * before) - winRate(sign * after);
      if (!isBest && drop >= 20) point.mark = "悪手";
      else if (!isBest && drop >= 10) point.mark = "疑問手";
      if (prev.mate && prev.mate.pv[0] !== moves[i - 1]!.usi)
        point.mark = "詰み逃し";
    }
    points.push(point);
    if (i < moves.length) pos.doMove(moves[i]!);
  }
  return points;
}
export function startPly(points: Point[]) {
  let i = points.findIndex((p, i) => i > 30 && p.mark === "悪手" && p.self);
  if (i < 0) i = points.findIndex((p, i) => i > 30 && p.mark === "悪手");
  return Math.max(0, i);
}
export interface TurningPoint {
  /** 着手後の手数。行を押すとこの局面へ移る（最初の悪手から開くときと同じ選び方）。 */
  ply: number;
  text: string;
  self: boolean;
  mark?: Mark;
  /** 自分の側（観戦では先手）の勝率。着手の前と後。 */
  before: number;
  after: number;
  /** 本譜と違うおすすめの手。 */
  best?: string;
  /** 逃した詰みの手数。 */
  mate?: 1 | 3;
  /** 着手前後とも深読みがある手だけ。おすすめの手を指したときの評価と、その先の読み筋。 */
  deep?: { score: string; reading: string[] };
}
/** 勝負所の一覧：印の付いた手と、印がなくても着手前後とも深読みのある手。手数順。 */
export function turningPoints(
  record: ShogiRecord,
  results: AnalysisResult[],
  points: Point[],
  self: Color,
): TurningPoint[] {
  const by = new Map(results.map((r) => [r.ply, r]));
  const sign = self === Color.BLACK ? 1 : -1;
  const pos = new Position();
  pos.resetBySFEN(record.initialPosition.sfen);
  const out: TurningPoint[] = [];
  let i = 0;
  for (const node of record.moves) {
    if (!(node.move instanceof Move)) continue;
    const move = node.move;
    i++;
    const [prev, curr] = comparisonPair(by.get(i - 1), by.get(i));
    const deep = !!by.get(i - 1)?.deep && !!by.get(i)?.deep;
    const before = cp(prev?.score),
      after = cp(curr?.score);
    if (
      (points[i]?.mark || deep) &&
      prev &&
      before !== null &&
      after !== null
    ) {
      const mate = prev.mate && prev.mate.pv[0] !== move.usi ? prev.mate : null;
      const top = prev.candidates[0];
      const line = mate ?? top;
      const usi = mate ? mate.pv[0] : top?.move;
      out.push({
        ply: i,
        text: moveText(node.displayText),
        self: move.color === self,
        mark: points[i]?.mark,
        before: percent(sign * before),
        after: percent(sign * after),
        // 入玉宣言の候補には指し手がない。本譜の手（宣言しなかった）とは必ず違う
        best:
          !mate && top?.declarationWin
            ? "入玉宣言"
            : usi && usi !== move.usi
              ? readingText(pos, [usi])[0]
              : undefined,
        mate: mate?.plies,
        deep: deep
          ? {
              score: mate
                ? `${mate.plies}手詰め`
                : scoreText(top?.score ?? prev.score, self),
              reading: line ? readingText(pos, line.pv).slice(1) : [],
            }
          : undefined,
      });
    }
    pos.doMove(move);
  }
  return out;
}
export function phaseRanges(record: ShogiRecord) {
  const moves = record.moves
      .filter((n) => n.move instanceof Move)
      .map((n) => n.move as Move),
    n = moves.length;
  const capture = moves.findIndex((m) => m.capturedPieceType);
  const opening = Math.min(n, Math.max(1, capture < 0 ? n : capture));
  const pos = new Position();
  pos.resetBySFEN(record.initialPosition.sfen);
  let consecutive = 0,
    end = n + 1;
  moves.forEach((m, i) => {
    pos.doMove(m);
    if (i + 1 < opening + 8) return;
    const major = pos.board
      .listNonEmptySquares()
      .some((sq) => ["dragon", "horse"].includes(pos.board.at(sq)!.type));
    consecutive = major ? consecutive + 1 : 0;
    if (consecutive >= 4 && end > n) end = i - 2;
  });
  if (opening >= n) return [{ name: "序盤", a: 0, b: n }];
  return [
    { name: "序盤", a: 0, b: opening },
    { name: "中盤", a: opening + 1, b: Math.min(n, end - 1) },
    ...(end <= n ? [{ name: "終盤", a: end, b: n }] : []),
  ];
}

/** 分岐のグラフで、分かれた手から右に最低限とる幅と、1手の幅 */
const BRANCH_AREA = 150,
  BRANCH_STEP = 26;
/**
 * グラフの横の目盛り（手数と位置の対応）。数手の分岐は100手を超えるグラフの中では点にしか見えないので、
 * 分岐を描くときは、分かれた手から右だけ1手の幅を広げる。
 */
export function graphScale(
  total: number,
  left: number,
  right: number,
  branch?: { base: number; count: number },
) {
  const step = (right - left) / Math.max(1, total);
  if (!branch)
    return {
      step,
      x: (ply: number) => left + step * ply,
      ply: (x: number) => (x - left) / step,
    };
  const { base, count } = branch;
  const from = Math.max(
    left,
    Math.min(left + step * base, right - BRANCH_AREA),
  );
  const before = base ? (from - left) / base : 0;
  const wide = Math.min(
    Math.max(step, BRANCH_STEP),
    (right - from - 16) / (count + 0.6),
  );
  return {
    step: wide,
    x: (ply: number) =>
      ply <= base ? left + before * ply : from + wide * (ply - base),
    ply: (x: number) =>
      x > from
        ? base + (x - from) / wide
        : before
          ? Math.min(base, (x - left) / before)
          : base,
  };
}
/** 保存した読み筋のうち、分岐の手順がそのまま続いているもの */
export const followedLine = <T extends { pv: string[] }>(
  lines: T[],
  moves: string[],
) => lines.find((l) => moves.every((usi, i) => l.pv[i] === usi));

export interface CandidateRow {
  label: string;
  text: string;
  pv: string[];
  reading?: string[];
  move: Move | null;
  score: Score | null;
  mate?: number;
  game: boolean;
}
export function candidateRows(
  position: ImmutablePosition,
  analysis: AnalysisResult | undefined,
  next: Move | undefined,
  self: Color,
  own: boolean,
  source: "saved" | "realtime" = "saved",
): CandidateRow[] {
  const result = preferredResult(analysis);
  if (!result) return [];
  const candidates = result.candidates.map((c) => ({
    ...c,
    mate:
      result.mate && result.mate.pv[0] === c.move
        ? result.mate.plies
        : undefined,
    pv: result.mate && result.mate.pv[0] === c.move ? result.mate.pv : c.pv,
  }));
  if (result.mate && !candidates.some((c) => c.move === result.mate!.pv[0]))
    candidates.unshift({
      rank: 1,
      depth: 0,
      score: result.score,
      move: result.mate.pv[0],
      pv: result.mate.pv,
      mate: result.mate.plies,
    });
  const rows: CandidateRow[] = [];
  candidates.forEach((c) => {
    const move = c.move ? position.createMoveByUSI(c.move) : null;
    if (move && !position.isValidMove(move)) return;
    if (!move && !c.declarationWin) return;
    const game = !!move && !!next?.equals(move);
    const label = c.mate
      ? "詰み"
      : c.rank === 1
        ? !own
          ? "最善"
          : position.color === self
            ? "おすすめ"
            : "相手の最善"
        : `${c.rank}位`;
    rows.push({
      label,
      text: move ? moveText(formatMove(position, move)) : "入玉宣言",
      pv: c.pv,
      move: move || null,
      score: c.score,
      mate: c.mate,
      game,
    });
  });
  // リアルタイムには比較用の本譜行を足さない。詰みを先頭に加えた場合もPV数に収める。
  if (source === "realtime")
    return rows.slice(0, Math.min(3, result.candidates.length || 1));
  if (next && !rows.some((r) => r.game))
    rows.push({
      label: "本譜",
      text: moveText(formatMove(position, next)),
      move: next,
      pv: [next.usi],
      score: null,
      game: true,
    });
  return rows;
}
export interface RealtimeSelection {
  key: string;
  usi: string;
}
/** 順位が変わっても選んだ手を追い、候補から消えた手は再登場しても選び直さない。 */
export function resolveRealtimeSelection(
  selection: RealtimeSelection | null,
  key: string,
  rows: CandidateRow[],
) {
  if (selection?.key === key) {
    const index = rows.findIndex((row) => row.move?.usi === selection.usi);
    if (index >= 0) return { selection, index };
  }
  const usi = rows[0]?.move?.usi;
  return { selection: usi ? { key, usi } : null, index: 0 };
}
export function readingText(position: ImmutablePosition, pv: string[]) {
  const p = new Position();
  p.resetBySFEN(position.sfen);
  const words: string[] = [];
  let last: Move | undefined;
  for (const usi of pv) {
    const m = p.createMoveByUSI(usi);
    if (!m || !p.isValidMove(m)) break;
    words.push(moveText(formatMove(p, m, { lastMove: last })));
    p.doMove(m);
    last = m;
  }
  return words;
}
