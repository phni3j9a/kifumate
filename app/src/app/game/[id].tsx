import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BackHandler,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import {
  router,
  useFocusEffect,
  useIsFocused,
  useLocalSearchParams,
} from "expo-router";
import { Color, formatMove, Move, Square, type PieceType } from "tsshogi";
import { Board } from "../../components/board";
import { ChanceBar } from "../../components/chance-bar";
import { EvaluationHelp } from "../../components/evaluation-help";
import ExportSheet from "../../components/export-sheet";
import { EvalGraph } from "../../components/graph";
import { Icon } from "../../components/icons";
import {
  ask,
  hideToast,
  MenuRow,
  Sheet,
  toast,
} from "../../components/overlay";
import { colors, font, line, radius, shadow } from "../../components/theme";
import {
  Button,
  PageHeader,
  Problem,
  RoundButton,
  Screen,
} from "../../components/ui";
import { useGame } from "../../components/use-game";
import { dateParts, moveText } from "../../core/format";
import { Branch, gameOutcome, legalMoves, readStoredKif } from "../../core/kif";
import { AnalysisPanel } from "../../components/analysis-panel";
import {
  TurningPointsButton,
  TurningPointsSheet,
} from "../../components/turning-points";
import { useAnalysis, useRealtime } from "../../analysis/provider";
import { useEntitlements } from "../../entitlements/provider";
import { positionKey } from "../../analysis/realtime-types";
import {
  DeepReadButton,
  RealtimeToggle,
  realtimeInfo,
} from "../../components/realtime-controls";
import {
  candidateRows,
  comparisonPair,
  followedLine,
  preferredResult,
  readingText,
  resolveRealtimeSelection,
  type CandidateRow,
  type RealtimeSelection,
  analysisInput,
  cp,
  percent,
  phaseRanges,
  pointsFor,
  realtimeInput,
  scoreText,
  startPly,
  signed,
  turningPoints,
} from "../../analysis/display";
import {
  needsRetryConfirmation,
  partialSaved,
} from "../../analysis/types";
import {
  formatJst,
  quotaExhausted,
  usableQuota,
} from "../../analysis/quota";
import { deleteGame, toggleFavorite } from "../../storage/repository";

/** 対局者名（.id）。手番の側はミント色になり「手番」と出る */
function PlayerName({
  name,
  color,
  turn,
  bottom,
}: {
  name: string;
  color: Color;
  turn: boolean;
  bottom: boolean;
}) {
  const avatar = (
    <View style={[s.av, { backgroundColor: bottom ? colors.you : colors.opp }]}>
      <Text style={font(500, 8)}>{color === Color.BLACK ? "☗" : "☖"}</Text>
    </View>
  );
  const tn = turn && <Text style={font(900, 9.5)}>手番</Text>;
  return (
    <View
      accessible
      accessibilityLabel={`${color === Color.BLACK ? "先手" : "後手"} ${name}${turn ? "、手番" : ""}`}
      style={[
        s.id,
        bottom
          ? { paddingLeft: 8, paddingRight: 1 }
          : { paddingLeft: 1, paddingRight: 8 },
        turn && { backgroundColor: colors.mint, borderColor: colors.ink },
      ]}
    >
      {bottom ? tn : avatar}
      <Text numberOfLines={1} style={[font(700, 11.5, 1.3), { flexShrink: 1 }]}>
        {name}
      </Text>
      {bottom ? avatar : tn}
    </View>
  );
}

/** リアルタイム解析で読んだ評価値。画面のグラフにだけ使い、保存した結果は変えない */
interface Reads {
  main: Readonly<Record<number, number>>;
  branch: Readonly<Record<string, number>>;
}
const NO_READS: Reads = { main: {}, branch: {} };
/** 分岐の `count` 手目の局面 */
const branchKey = (branch: Branch, count: number) =>
  [branch.base, ...branch.moves.slice(0, count).map((m) => m.usi)].join(" ");

export default function GameScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <GameView key={id} id={id} />;
}
function GameView({ id }: { id: string }) {
  const focused = useIsFocused();
  const { game, error, db } = useGame(id);
  const kif = game?.kif;
  const record = useMemo(
    () => (kif === undefined ? null : readStoredKif(kif)),
    [kif],
  );
  const [ply, setPly] = useState(0),
    [branch, setBranch] = useState<Branch | null>(null),
    [, redraw] = useState(0);
  const [shallowCandidatesAt, setShallowCandidatesAt] = useState<number | null>(
    null,
  );
  const [selected, setSelected] = useState<Square | PieceType | null>(null),
    [promotion, setPromotion] = useState<Move[]>([]),
    [flipped, setFlipped] = useState(false),
    [sheet, setSheet] = useState<
      "moves" | "turns" | "menu" | "export" | "evaluation" | null
    >(null),
    [favorite, setFavorite] = useState<number | null>(null);
  const told = useRef(false);
  const opened = useRef(false);
  const [initialized, setInitialized] = useState(false);
  const { records, offline, controller, ready, watchReview } = useAnalysis();
  const access = useEntitlements();
  const undoBranch = useRef<(() => void) | null>(null);
  const clearBranchUndo = useCallback(() => {
    if (undoBranch.current) hideToast(undoBranch.current);
    undoBranch.current = null;
  }, []);
  const [movesRow, setMovesRow] = useState<{
    y: number;
    height: number;
  } | null>(null);
  const loaded = !!record && !!game;
  const reviewJump = useRef(() => {});
  useFocusEffect(
    useCallback(() => {
      const unwatch = loaded
        ? watchReview({
            id,
            closeSheet: () => setSheet(null),
            jump: () => reviewJump.current(),
          })
        : undefined;
      return () => {
        unwatch?.();
        clearBranchUndo();
      };
    }, [watchReview, id, loaded, clearBranchUndo]),
  );
  const analysis = records[id];
  const rt = useRealtime();
  const rtController = rt.controller;
  const isBranch = !!branch;
  const rtInput = record && realtimeInput(record, ply, branch);
  const rtKey = rtInput ? positionKey(rtInput) : null;
  const inputRef = useRef(rtInput);
  inputRef.current = rtInput;
  useFocusEffect(
    useCallback(() => {
      rtController.setVisible(true);
      return () => rtController.setVisible(false);
    }, [rtController]),
  );
  useEffect(() => {
    if (!focused || !inputRef.current) return;
    if (isBranch) rtController.move(inputRef.current);
    else rtController.showMain(inputRef.current);
  }, [focused, isBranch, rtKey, rtController]);
  const lowTold = useRef(false);
  useEffect(() => {
    if (
      (isBranch || rt.hold) &&
      rt.quota?.low &&
      rt.quota.remainingMs > 0 &&
      !lowTold.current
    ) {
      lowTold.current = true;
      toast(
        `リアルタイム解析は、今月あと${Math.ceil(rt.quota.remainingMs / 60000)}分使えます`,
      );
    }
  }, [isBranch, rt.hold, rt.quota]);
  const rtResult =
    rtKey === rt.positionKey && isBranch !== rt.hold ? rt.result : null;
  // 本譜の分は「深く読む」を終えるまで、分岐の分はこの画面を閉じるまで覚えておく
  const [reads, setReads] = useState(NO_READS);
  const readNow = cp(rtResult?.score);
  const readAt = branch && branchKey(branch, branch.at);
  if (!rt.hold && reads.main !== NO_READS.main)
    setReads({ ...reads, main: NO_READS.main });
  else if (readNow !== null && readAt === null && reads.main[ply] !== readNow)
    setReads({ ...reads, main: { ...reads.main, [ply]: readNow } });
  else if (
    readNow !== null &&
    readAt !== null &&
    reads.branch[readAt] !== readNow
  )
    setReads({ ...reads, branch: { ...reads.branch, [readAt]: readNow } });
  const rtBusy =
    isBranch &&
    rt.enabled &&
    rt.paid === true &&
    (rtKey !== rt.positionKey ||
      rt.hold ||
      rt.status === "preparing" ||
      rt.status === "analyzing");
  const [candidateState, setCandidateState] = useState({ key: "", index: 0 });
  const [realtimePick, setRealtimePick] = useState<RealtimeSelection | null>(
    null,
  );
  const candidateKey = `${ply}:${branch?.at}`;
  const candidate =
    candidateState.key === candidateKey ? candidateState.index : 0;
  const setCandidate = (index: number) =>
    setCandidateState({ key: candidateKey, index });
  const results = useMemo(
    () =>
      analysis?.attempt
        ? analysis.attempt.results
        : analysis?.saved?.results || [],
    [analysis],
  );
  const evaluated = useMemo(
    () =>
      record
        ? pointsFor(
            record,
            results,
            game?.self_side === "white" ? Color.WHITE : Color.BLACK,
          )
        : [],
    [record, results, game?.self_side],
  );
  const phases = useMemo(() => (record ? phaseRanges(record) : []), [record]);
  // 勝負所の一覧は、解析がそろってから出す（解析中は候補の選び直しで行が入れかわる。復元した途中結果は全局の結果ではない）
  const turnsReady =
    !!analysis?.saved && !analysis.attempt && !partialSaved(analysis.saved);
  const turns = useMemo(
    () =>
      record && turnsReady
        ? turningPoints(
            record,
            results,
            evaluated,
            game?.self_side === "white" ? Color.WHITE : Color.BLACK,
          )
        : [],
    [record, turnsReady, results, evaluated, game?.self_side],
  );
  if (record && ready && !initialized) {
    setInitialized(true);
    if (analysis?.saved && !analysis.attempt) setPly(startPly(evaluated));
  }
  useEffect(() => {
    if (!record || !ready || opened.current) return;
    opened.current = true;
    if (analysis?.saved && !analysis.attempt) {
      const n = startPly(evaluated);
      if (n)
        toast(
          game?.self_side
            ? "あなたの最初の悪手から表示しています"
            : "最初の悪手から表示しています",
        );
    }
  }, [record, ready, analysis, evaluated, game?.self_side]);
  const { width: W, height: H } = useWindowDimensions();
  const base = branch?.base;
  // 戻る操作は、まず分岐を抜ける（モックの back()）。
  useFocusEffect(
    useCallback(() => {
      if (base === undefined) return;
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        setPly(base);
        setBranch(null);
        setSelected(null);
        setPromotion([]);
        return true;
      });
      return () => sub.remove();
    }, [base]),
  );
  if (!record || !game)
    return (
      <Screen>
        <PageHeader title="対局" />
        <Problem text={error || "棋譜を読み込んでいます…"} />
      </Screen>
    );
  // 画面の高さに合わせて少しだけ大きくする（app.css の --u：720px で 0、900px で 10）
  const u = Math.max(0, Math.min(10, (H - 720) / 18));
  const cb = 34 + u * 0.7;
  const total = game.plies;
  record.goto(Math.min(ply, total));
  const position = branch?.position || record.position;
  const own = !!game.self_side;
  const self = game.self_side === "white" ? Color.WHITE : Color.BLACK;
  const bottom = !own && flipped ? Color.WHITE : self;
  const top = bottom === Color.BLACK ? Color.WHITE : Color.BLACK;
  // 反転は盤だけ。形勢情報の軸は自分の側（観戦では先手）に固定する。
  const nameOf = (color: Color) =>
    color === Color.BLACK ? game.black : game.white;
  const sideOf = (color: Color) => (color === Color.BLACK ? "先手" : "後手");
  const over = !branch && ply >= total;
  const moves = selected ? legalMoves(position, selected) : [];
  const last = branch
    ? (branch.moves[branch.at - 1] ?? null)
    : record.current.move instanceof Move
      ? record.current.move
      : null;
  const mainText = (n: { displayText: string }) => moveText(n.displayText);
  const branchText = (i: number) =>
    moveText(
      formatMove(branch!.positions[i]!, branch!.moves[i]!, {
        lastMove: i ? branch!.moves[i - 1] : (mainLast ?? undefined),
      }),
    );
  const mainLast =
    record.current.move instanceof Move ? record.current.move : null;
  const at = branch?.at ?? ply,
    end = branch?.moves.length ?? total;
  const mainMoves = record.moves.filter((n) => n.move instanceof Move);
  function clear() {
    setSelected(null);
    setPromotion([]);
  }
  function leaveBranch() {
    setPly(branch?.base ?? ply);
    setBranch(null);
    clear();
  }
  function jumpMain(to: number) {
    setShallowCandidatesAt(null);
    setPly(Math.max(0, Math.min(total, to)));
    setBranch(null);
    clear();
    if (!branch || branch.moves.length < 2) return;
    const restore = () => {
      if (undoBranch.current !== restore) return;
      clearBranchUndo();
      setPly(branch.base);
      setShallowCandidatesAt(shallowCandidatesAt);
      setBranch(branch);
      clear();
    };
    undoBranch.current = restore;
    toast("本譜に戻りました", { label: "分岐に戻る", onPress: restore });
  }
  reviewJump.current = () =>
    jumpMain(
      startPly(
        pointsFor(
          record,
          controller.snapshot.records[id]?.saved?.results ?? [],
          self,
        ),
      ),
    );
  function commit(move: Move) {
    // 本譜の次の手と同じなら、分岐にせず本譜を1手進める（モックの commitMove と同じ）
    const next = mainMoves[ply]?.move;
    if (!branch && next instanceof Move && move.equals(next)) {
      step(ply + 1);
      return;
    }
    try {
      const b = branch ?? new Branch(ply, position);
      clearBranchUndo();
      b.play(move);
      setBranch(b);
      redraw((v) => v + 1);
      clear();
      if (!branch && !told.current) {
        told.current = true;
        toast("分岐は保存されません。本譜や戦績は変わりません");
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : "指せませんでした。");
    }
  }
  const turnName = () =>
    own
      ? position.color === self
        ? "あなた"
        : "相手"
      : (position.color === Color.BLACK ? "☗" : "☖") + sideOf(position.color);
  function square(sq: Square) {
    if (promotion.length) {
      clear();
      return;
    }
    const choices = moves.filter((m) => m.to.equals(sq));
    if (choices.length === 1) {
      commit(choices[0]!);
      return;
    }
    if (choices.length > 1) {
      setPromotion(choices);
      return;
    }
    const piece = position.board.at(sq);
    clear();
    if (!piece) return;
    if (piece.color !== position.color) {
      toast(`いまは${turnName()}の番です`);
      return;
    }
    if (!(selected instanceof Square && selected.equals(sq))) setSelected(sq);
  }
  function hand(color: Color, type: PieceType) {
    clear();
    if (color !== position.color) toast(`いまは${turnName()}の番です`);
    else setSelected(selected === type ? null : type);
  }
  function step(to: number) {
    clear();
    if (!branch) {
      setShallowCandidatesAt(null);
      setPly(Math.max(0, Math.min(total, to)));
    } else if (to < 1) leaveBranch();
    else {
      branch.step(to);
      redraw((v) => v + 1);
    }
  }
  const point = evaluated[ply];
  const current = !branch ? results.find((r) => r.ply === ply) : undefined;
  const shown = preferredResult(current);
  const nextMove = mainMoves[ply]?.move;
  const next = !branch && nextMove instanceof Move ? nextMove : undefined;
  const rows = candidateRows(
    position,
    over || !current
      ? undefined
      : shallowCandidatesAt === ply
        ? { ...current, deep: undefined }
        : current,
    next,
    self,
    own,
  );
  rows.forEach((r) => {
    r.reading = readingText(position, r.pv);
  });
  let branchRow: CandidateRow | undefined;
  let branchGraph: (number | null)[] = [];
  if (branch) {
    const baseResult = results.find((r) => r.ply === branch.base);
    const atBase =
      shallowCandidatesAt === branch.base
        ? baseResult
        : preferredResult(baseResult);
    const lines = [
      ...(atBase?.mate ? [{ pv: atBase.mate.pv, score: atBase.score }] : []),
      ...(atBase?.candidates || []),
    ];
    const usis = branch.moves.map((m) => m.usi);
    const matching = followedLine(lines, usis.slice(0, branch.at));
    // 読んだ値がなければ、保存した読み筋に沿うあいだはその値。いま読んでいる局面は、結果が届くまで描かない
    branchGraph = usis.map(
      (_, i) =>
        reads.branch[branchKey(branch, i + 1)] ??
        (rtBusy && i + 1 === branch.at
          ? null
          : cp(followedLine(lines, usis.slice(0, i + 1))?.score)),
    );
    if (matching) {
      const pv = matching.pv.slice(branch.at),
        move = pv[0] ? position.createMoveByUSI(pv[0]) : null;
      branchRow = {
        label: "おすすめ",
        text: move ? moveText(formatMove(position, move)) : "読み筋はここまで",
        pv,
        reading: readingText(position, pv),
        move,
        score: matching.score,
        game: false,
      };
    }
  }
  const rtRows = candidateRows(
    position,
    rtResult ?? undefined,
    next,
    self,
    own,
    "realtime",
  );
  const rtSelectionKey = `${branch ? "branch" : "main"}:${rtKey}`;
  const { selection, index: rtSelected } = resolveRealtimeSelection(
    realtimePick,
    rtSelectionKey,
    rtRows,
  );
  if (selection !== realtimePick) setRealtimePick(selection);
  const rtRow = rtRows[rtSelected];
  if (rtRow) rtRow.reading = readingText(position, rtRow.pv);
  if (branch && rtResult) {
    branchRow = rtRow || {
      label: "分岐",
      text: "読み筋はここまで",
      move: null,
      pv: [],
      score: rtResult.score,
      game: false,
    };
  }
  if (rtBusy) branchRow = undefined;
  const shownScore = branch ? branchRow?.score : shown?.score;
  const value = cp(shownScore);
  const comparablePly = branch ? branch.base + branch.at : -1;
  const comparable =
    branchRow && analysis?.saved && !analysis.attempt && comparablePly <= total
      ? preferredResult(results.find((r) => r.ply === comparablePly))
      : undefined;
  const previous = results.find((r) => r.ply === ply - 1);
  const [previousResult] = comparisonPair(previous, current);
  const mixedDepth = !!current?.deep !== !!previous?.deep;
  const textBefore = scoreText(previousResult?.score, self),
    textAfter = scoreText(shownScore, self);
  const deltaText =
    !mixedDepth &&
    !current?.deep &&
    previousResult?.score?.kind === "cp" &&
    shownScore?.kind === "cp"
      ? signed(
          ((cp(shownScore) || 0) - (cp(previousResult.score) || 0)) *
            (self === Color.BLACK ? 1 : -1),
        )
      : "";
  let recommendation = "";
  const best = previousResult?.candidates[0]?.move;
  if (
    !branch &&
    !over &&
    point?.mark &&
    best &&
    last &&
    best !== last.usi
  ) {
    const beforePosition = position.clone();
    beforePosition.undoMove(last);
    recommendation = previousResult?.mate
      ? `${previousResult.mate.plies}手詰めあり`
      : `${own && last.color === self ? "おすすめは" : "最善は"} ${readingText(beforePosition, [best])[0] || ""}`;
  }
  const winner = game.winner || gameOutcome(record);
  const winnerColor =
    winner === "black" ? Color.BLACK : winner === "white" ? Color.WHITE : null;
  const resultLabel =
    winnerColor !== null
      ? `${own ? (winnerColor === self ? "あなた" : "相手") : winnerColor === Color.BLACK ? "先手" : "後手"}の勝ち`
      : winner === "draw"
        ? "引き分け"
        : "結果は不明";
  const evaluationLabel = over
    ? `${total}手で${resultLabel}`
    : ply > 0 && shown && !mixedDepth
      ? textBefore === textAfter && textAfter.endsWith("以上")
        ? textAfter
        : `${textBefore} → ${textAfter}`
      : textAfter;
  const chance =
    over && winnerColor !== null
      ? winnerColor === self
        ? 100
        : 0
      : over || value === null
        ? null
        : percent((self === Color.BLACK ? 1 : -1) * value);
  const favored = over
    ? winnerColor
    : value === null || Math.abs(value) < 150
      ? null
      : value > 0
        ? Color.BLACK
        : Color.WHITE;
  const stateLabel = analysis?.attempt
    ? needsRetryConfirmation(analysis.attempt)
      ? "要確認"
      : offline
        ? "中断中"
        : analysis.attempt.job?.status === "queued"
          ? "解析待ち"
          : "解析中"
    : analysis?.saved && shown
      ? "解析済み"
      : "未解析";
  const advantage = over
    ? resultLabel
    : value === null
      ? stateLabel
      : Math.abs(value) < 150
        ? "ほぼ互角"
        : `${value > 0 === (self === Color.BLACK) ? (own ? "あなた" : "先手") : own ? "相手" : "後手"}が${Math.abs(value) < 450 ? "やや有利" : Math.abs(value) < 1000 ? "有利" : Math.abs(value) < 2000 ? "優勢" : "勝勢"}`;
  function start(confirmed = false) {
    const run = () => {
      const { offline } = controller.snapshot;
      if (
        needsRetryConfirmation(controller.snapshot.records[id]?.attempt) &&
        !confirmed
      ) {
        ask({
          title: "前回の依頼の結果が分かりません",
          text: "保存期間が過ぎている可能性があります。もう一度解析すると、今日の解析枠または解析チケットを新たに使うことがあります。",
          ok: "もう一度解析する",
          no: "やめる",
          onOk: () => start(true),
        });
        return;
      }
      if (offline) {
        ask({
          title: "通信できません",
          image: "sys-offline",
          text: "つながってから、もう一度お試しください。保存済みの棋譜と解析結果は見られます。",
          ok: "もう一度試す",
          onOk: () => {
            // 通信復帰時に解析APIだけでなく権利も照会し直す。sync内の不一致照会ともpendingで集約される。
            void Promise.all([
              controller.sync(),
              access.controller.refresh().catch(() => {}),
            ])
              .then(() => {
                if (!controller.snapshot.offline) start(confirmed);
                else toast("通信できません。つながってからお試しください");
              })
              .catch(() =>
                toast("通信できません。つながってからお試しください"),
              );
          },
          no: "閉じる",
        });
        return;
      }
      // ダイアログを開いた時点のクロージャではなく、同期後・ポーリング後の最新状態を使う。
      access.controller.expire();
      const latest = access.controller.snapshot;
      const quota =
        latest.checked && !latest.offline
          ? usableQuota(controller.snapshot.quota, latest.entitlement.paid)
          : null;
      if (quota && quotaExhausted(quota)) {
        ask({
          title: quota.paid
            ? "今日の解析は使い切りました"
            : "今日の解析枠と解析チケットを使い切りました",
          image: "sys-limit",
          text: quota.paid
            ? `毎日0時（日本時間）に、また使えます。次のリセット：${formatJst(quota.dailyResetsAt)}（日本時間）。保存済みの結果は見られます。`
            : `次のリセット：日次 ${formatJst(quota.dailyResetsAt)}・チケット ${formatJst(quota.ticketResetsAt)}（日本時間）。保存済みの結果は見られます。有料プランなら1日10局使えます。`,
          ok: quota.paid ? "閉じる" : "有料プランを見る",
          no: "閉じる",
          single: quota.paid,
          onOk: quota.paid ? undefined : () => router.push("/plan"),
        });
        return;
      }
      clearBranchUndo();
      setBranch(null);
      clear();
      void controller
        .start(id, analysisInput(record!), confirmed)
        .catch((e) =>
          toast(e instanceof Error ? e.message : "解析を依頼できませんでした"),
        );
    };
    run();
  }
  function tryRow(row: CandidateRow) {
    if (!row.move) return;
    commit(row.move);
  }
  /** 勝負所の手は、指す前の局面から読む。代わりの手を比べられるように */
  function deepReadAt(marked: number) {
    const target = Math.max(0, marked - 1);
    setSheet(null);
    if (rt.paid === false) {
      realtimeInfo();
      return;
    }
    const input = realtimeInput(record!, target, null);
    jumpMain(target);
    if (!rt.hold) rtController.startReading(input, realtimeInfo);
    else if (rt.positionKey !== positionKey(input)) rtController.showMain(input);
    else if (rt.status === "paused") rtController.resumeReading();
    else if (["offline", "failed", "off"].includes(rt.status))
      rtController.retry();
  }
  // 深く読んでいる局面の次の手が、勝負所の手か
  const reading =
    rt.hold && !branch ? turns.find((t) => t.ply === ply + 1) : undefined;
  const isFavorite = !!(favorite ?? game.favorite);
  async function fav() {
    setSheet(null);
    try {
      await toggleFavorite(db, { ...game!, favorite: +isFavorite });
      setFavorite(isFavorite ? 0 : 1);
      toast(isFavorite ? "お気に入りから外しました" : "お気に入りに入れました");
    } catch {
      toast("お気に入りを保存できませんでした");
    }
  }
  function remove() {
    setSheet(null);
    ask({
      title: "この棋譜を削除しますか",
      text: "解析結果もいっしょに消えます。戦績からも外れます。元には戻せません。使った回数は戻りません。",
      ok: "削除する",
      danger: true,
      onOk: async () => {
        try {
          if (controller.snapshot.records[id]?.attempt) {
            await controller.cancel(id);
            if (controller.snapshot.records[id]?.attempt) {
              toast(
                "通信できないため中止を確認できません。つながってから削除してください",
              );
              return;
            }
          }
          await deleteGame(db, id);
          router.dismissTo("/");
          toast("削除しました");
        } catch {
          toast("削除できませんでした。もう一度お試しください");
        }
      },
    });
  }
  const date = dateParts(game.played_at);
  const plyLabel = (n: number) => (n ? `${n}手目` : "開始局面");
  const evalHelp = (
    <Pressable
      accessibilityRole="button"
      onPress={() => setSheet("evaluation")}
      hitSlop={{ top: 10, bottom: 10, left: 5, right: 5 }}
    >
      <Text
        style={[
          font(700, 10.5, 1.3, colors.ink2),
          { textDecorationLine: "underline", textDecorationStyle: "dotted" },
        ]}
      >
        評価値
      </Text>
    </Pressable>
  );
  return (
    <Screen bottom>
      <ScrollView contentContainerStyle={{ flexGrow: 1 }}>
        <View style={[s.hd, { height: 42 + u * 0.4 }]}>
          <RoundButton
            icon="prev"
            label="戻る"
            onPress={() =>
              branch
                ? leaveBranch()
                : router.canGoBack()
                  ? router.back()
                  : router.replace("/")
            }
          />
          <View style={{ flex: 1, gap: 3 }}>
            <View style={s.wl}>
              <Text style={font(700, 10.5)}>
                {own ? "あなた" : sideOf(self)}
                {chance !== null && !over ? ` ${chance}%` : ""}
              </Text>
              <View
                style={[
                  s.jg,
                  {
                    backgroundColor:
                      favored === null
                        ? colors.white
                        : favored === self
                          ? colors.you
                          : colors.opp,
                  },
                ]}
              >
                <Text style={font(900, 10.5)}>
                  {branch && rtBusy
                    ? "解析中"
                    : branch && value === null
                      ? "分岐中"
                      : advantage}
                </Text>
              </View>
              <Text style={font(700, 10.5)}>
                {chance !== null && !over ? `${100 - chance}% ` : ""}
                {own
                  ? "相手"
                  : sideOf(self === Color.BLACK ? Color.WHITE : Color.BLACK)}
              </Text>
            </View>
            <ChanceBar
              chance={chance}
              terminal={over}
              visible={focused}
              label={
                over && winnerColor !== null
                  ? resultLabel
                  : chance === null
                    ? "形勢はまだ分かりません"
                    : `${own ? "あなた" : sideOf(self)}の勝率 ${chance}%`
              }
            />
          </View>
          <RoundButton
            icon="more"
            label="この対局のメニュー"
            onPress={() => setSheet("menu")}
          />
        </View>
        <View style={s.sp} />
        <View style={[s.nmr, { height: 21 + u * 0.2 }]}>
          <PlayerName
            name={nameOf(top)}
            color={top}
            turn={!over && position.color === top}
            bottom={false}
          />
          {branch ? (
            <RealtimeToggle state={rt} toggle={() => rtController.toggle()} />
          ) : (
            <DeepReadButton
              state={rt}
              start={() =>
                rtInput && rtController.startReading(rtInput, realtimeInfo)
              }
              end={() => void rtController.stop()}
            />
          )}
        </View>
        <Board
          position={position}
          bottom={bottom}
          selected={selected}
          moves={promotion.length ? [] : moves}
          onSquare={square}
          onHand={hand}
          last={last}
          promotion={promotion}
          onPromote={commit}
          over={over}
          arrow={
            branch
              ? branchRow?.move
              : rtResult
                ? rtRow && rtRow.move
                : !over && analysis?.saved && !analysis.attempt
                  ? rows[candidate]?.move
                  : null
          }
          mark={!branch ? point?.mark : undefined}
          label={`${branch ? `分岐${at}手目` : plyLabel(ply)}の盤面`}
        />
        <View
          style={[s.nmr, { height: 21 + u * 0.2, justifyContent: "flex-end" }]}
        >
          {branch ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="本譜に戻る"
              onPress={leaveBranch}
              hitSlop={{ top: 9, bottom: 9, left: 4, right: 4 }}
              style={s.brl}
            >
              <Icon name="undo" size={12} strokeWidth={2.2} />
              <Text style={font(900, 11)}>
                本譜（{plyLabel(branch.base)}）に戻る
              </Text>
            </Pressable>
          ) : (
            <TurningPointsButton
              count={turnsReady ? turns.length : null}
              onPress={() => {
                clear();
                hideToast(); // モックの openSheet と同じ。開いた直後の知らせが見出しに重ならないように
                setSheet("turns");
              }}
            />
          )}
          <PlayerName
            name={nameOf(bottom)}
            color={bottom}
            turn={!over && position.color === bottom}
            bottom
          />
        </View>
        <View style={s.sp} />
        <View
          style={[
            s.ct,
            { paddingTop: 2 + u * 0.2, paddingBottom: 6 + u * 0.2 },
          ]}
        >
          <RoundButton
            size={cb}
            warn={!!branch}
            icon={branch ? "undo" : "first"}
            label={branch ? "本譜に戻る" : "最初へ"}
            onPress={() => (branch ? leaveBranch() : step(0))}
          />
          <RoundButton
            size={cb}
            icon="prev"
            label="1手戻る"
            disabled={at === 0}
            onPress={() => step(at - 1)}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="棋譜を開く"
            onPress={() => {
              setMovesRow(null);
              setSheet("moves");
            }}
            style={({ pressed }) => [
              s.now,
              { height: cb },
              branch && { backgroundColor: colors.mintSoft },
              pressed && { transform: [{ translateY: 2 }], boxShadow: "none" },
            ]}
          >
            <Text style={font(700, 10.5, 1, colors.ink2)}>
              {branch ? `分岐${at}手目` : plyLabel(ply)}
            </Text>
            <Text
              numberOfLines={1}
              style={[font(900, 15 + u * 0.12), { flexShrink: 1 }]}
            >
              {!last
                ? ""
                : branch
                  ? branchText(at - 1)
                  : mainText(record.current)}
            </Text>
            <Icon name="down" size={14} strokeWidth={2.6} />
          </Pressable>
          <RoundButton
            size={cb}
            icon="next"
            label="1手進む"
            disabled={at >= end}
            onPress={() => step(at + 1)}
          />
          <RoundButton
            size={cb}
            icon="last"
            label="最後へ"
            disabled={at >= end}
            onPress={() => step(end)}
          />
        </View>
        <View style={s.sp} />
        <AnalysisPanel
          analysis={analysis}
          received={!!shown}
          branch={!!branch}
          branchRow={branchRow}
          realtime={branch || rt.hold ? rt : undefined}
          realtimeResult={rtResult}
          realtimeRows={rtRows}
          realtimeSelected={rtSelected}
          realtimeNote={
            reading && `${reading.ply}手目 ${reading.text} を指す前の局面`
          }
          onSelectRealtime={(i) => {
            const usi = rtRows[i]?.move?.usi;
            if (usi) setRealtimePick({ key: rtSelectionKey, usi });
            clear();
          }}
          resumeRealtime={rtController.resumeReading}
          retryRealtime={rtController.retry}
          toggleRealtime={() => rtController.toggle()}
          rows={rows}
          selected={candidate}
          onSelect={(i) => {
            setCandidate(i);
            clear();
          }}
          onTry={tryRow}
          self={self}
          u={u}
          start={start}
          ending={over ? `${total}手で${resultLabel}` : undefined}
        />
        <View style={s.sp} />
        <View
          style={[
            s.gc,
            { maxHeight: 29 + u * 0.3 + Math.min(0.4 * W, 0.18 * H) },
          ]}
        >
          <View style={[s.ro, { height: 20 + u * 0.3 }]}>
            {branch ? (
              <>
                <View style={s.bk}>
                  <Text style={font(900, 10.5)}>分岐 {at}手目</Text>
                </View>
                {branchRow && evalHelp}
                <Text
                  style={font(
                    branchRow ? 900 : 700,
                    branchRow ? 12.5 : 10.5,
                    1,
                    branchRow ? colors.ink : colors.ink2,
                  )}
                >
                  {branchRow
                    ? scoreText(shownScore, self)
                    : rtBusy
                      ? "解析中…"
                      : rt.paid === false
                        ? "評価値は出ません"
                        : !rt.enabled
                          ? "リアルタイム解析はオフ"
                          : rt.status === "offline"
                            ? "通信できないため、評価値は出ません"
                            : rt.status === "limit"
                              ? "今月のリアルタイム解析は残り0分"
                              : "評価値 —"}
                </Text>
                {comparable?.score ? (
                  <>
                    <Text style={font(700, 10.5, 1.3, colors.ink2)}>
                      本譜の{comparablePly}手目は
                    </Text>
                    <Text style={font(900, 12.5, 1.3)}>
                      {scoreText(comparable.score, self)}
                    </Text>
                  </>
                ) : branchRow && !rtResult ? (
                  <Text style={font(700, 10.5, 1.3, colors.ink2)}>
                    保存した読み筋
                  </Text>
                ) : null}
              </>
            ) : (
              <>
                {over || (shown && !ply) ? (
                  <Text style={font(700, 10.5, 1, colors.ink2)}>
                    {over ? "終局" : "開始局面"}
                  </Text>
                ) : (
                  evalHelp
                )}
                <Text style={font(900, 12.5)}>{evaluationLabel}</Text>
                {current?.deep && (
                  // 幅が足りないときはこの補足から縮め、おすすめの手へのリンクを切らない
                  <Text
                    numberOfLines={1}
                    style={[
                      font(700, 10.5, 1.5, colors.ink2),
                      { flexShrink: 1 },
                    ]}
                  >
                    深く読んだ局面
                  </Text>
                )}
                <Text style={font(700, 10.5, 1, colors.ink2)}>
                  {over
                    ? ""
                    : value === null
                      ? analysis?.attempt
                        ? needsRetryConfirmation(analysis.attempt)
                          ? "前回の依頼を確認してください"
                          : analysis.attempt.job?.status === "queued"
                            ? "順番が来たら解析します"
                            : offline
                              ? "通信が戻ると、続きから再開します"
                              : "アプリを閉じても解析は続きます"
                        : "まだ解析していません"
                      : deltaText}
                </Text>
                {recommendation && (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      if (rt.hold) void rtController.stop();
                      jumpMain(ply - 1);
                      setCandidateState({ key: "", index: 0 });
                      if (previous?.deep && previousResult === previous)
                        setShallowCandidatesAt(ply - 1);
                    }}
                  >
                    <Text style={font(900, 10.5, 1, colors.ink2)}>
                      {recommendation} ›
                    </Text>
                  </Pressable>
                )}
              </>
            )}
          </View>
          <EvalGraph
            ply={ply}
            total={total}
            points={evaluated}
            sign={self === Color.BLACK ? 1 : -1}
            phases={phases}
            labels={own ? ["あなた", "相手"] : ["先手", "後手"]}
            own={own}
            branch={
              branch
                ? { base: branch.base, at: branch.at, values: branchGraph }
                : undefined
            }
            reads={branch ? undefined : reads.main}
            onPly={jumpMain}
            onBranch={step}
          />
        </View>
        <View style={s.spb} />
      </ScrollView>
      {sheet === "moves" && (
        <Sheet
          visible
          title={
            branch
              ? "分岐の手順"
              : `棋譜（${date ? `${date.m}/${date.d}・` : ""}${total}手）`
          }
          onClose={() => setSheet(null)}
          scrollRow={movesRow}
        >
          {branch ? (
            <>
              <View style={s.mrh}>
                <Text style={[font(700, 11.5, 1.4, colors.ink2), { flex: 1 }]}>
                  {plyLabel(branch.base)}
                  から分かれた手順です。本譜と戦績は変わりません。
                </Text>
                <Button
                  size="sm"
                  onPress={() => {
                    setSheet(null);
                    leaveBranch();
                  }}
                >
                  本譜に戻る
                </Button>
              </View>
              {branch.moves.map((m, i) => (
                <Pressable
                  key={i}
                  accessibilityRole="button"
                  aria-selected={i + 1 === at}
                  onLayout={
                    i + 1 === at
                      ? (e) => setMovesRow(e.nativeEvent.layout)
                      : undefined
                  }
                  onPress={() => {
                    setSheet(null);
                    step(i + 1);
                  }}
                  style={[
                    s.mr,
                    i + 1 === at && { backgroundColor: colors.you },
                  ]}
                >
                  <Text style={s.mn}>{i + 1}</Text>
                  <Text style={font(700, 13.5, 1.2)}>{branchText(i)}</Text>
                </Pressable>
              ))}
            </>
          ) : (
            // shortcut: 全手を一度に描く。数千手の棋譜で開くのが遅ければ FlatList にする
            [null, ...mainMoves].map((n, i) => {
              const score = preferredResult(
                results.find((r) => r.ply === i),
              )?.score;
              return (
                <Pressable
                  key={i}
                  accessibilityRole="button"
                  aria-selected={i === ply}
                  onPress={() => jumpMain(i)}
                  onLayout={
                    i === ply
                      ? (e) => setMovesRow(e.nativeEvent.layout)
                      : undefined
                  }
                  style={[s.mr, i === ply && { backgroundColor: colors.you }]}
                >
                  <Text style={s.mn}>{i || ""}</Text>
                  <Text style={font(700, 13.5, 1.2)}>
                    {n ? mainText(n) : "開始局面"}
                  </Text>
                  <Text style={[font(900, 10, 1.2), { marginLeft: "auto" }]}>
                    {evaluated[i]?.mark ||
                      (evaluated[i]?.mate ? "詰みあり" : "")}
                  </Text>
                  {score && (
                    <Text style={font(700, 11, 1.2, colors.ink2)}>
                      {scoreText(score, self)}
                    </Text>
                  )}
                </Pressable>
              );
            })
          )}
        </Sheet>
      )}
      {sheet === "turns" && (
        <TurningPointsSheet
          onClose={() => setSheet(null)}
          state={
            turnsReady
              ? "done"
              : analysis?.attempt
                ? needsRetryConfirmation(analysis.attempt)
                  ? "none"
                  : "running"
                : analysis?.saved
                  ? "partial"
                  : "none"
          }
          list={turns}
          ply={reading?.ply ?? ply}
          own={own}
          you={own ? "あなた" : sideOf(self)}
          opponent={own ? "相手" : "後手"}
          onJump={(to) => {
            setSheet(null);
            jumpMain(to);
          }}
          onDeepRead={deepReadAt}
        />
      )}
      <Sheet
        auto
        visible={sheet === "menu"}
        title="この対局"
        onClose={() => setSheet(null)}
      >
        <MenuRow
          first
          icon="star"
          tone={isFavorite ? "on" : undefined}
          label={isFavorite ? "お気に入りから外す" : "お気に入りに入れる"}
          onPress={() => void fav()}
        />
        <MenuRow
          icon="info"
          label="対局情報"
          sub="対局者・結果・戦法と囲い（修正もここから）"
          onPress={() => {
            setSheet(null);
            router.push({ pathname: "/info", params: { id } });
          }}
        />
        {!own && (
          <MenuRow
            icon="refresh"
            label="盤の向きを変える"
            sub={`いまは${sideOf(bottom)}の側から見ています`}
            onPress={() => {
              setSheet(null);
              setFlipped(!flipped);
              clear();
            }}
          />
        )}
        <MenuRow
          icon="export"
          label="KIFを書き出す"
          sub={
            Platform.OS === "web"
              ? "コピー・ファイルに保存"
              : "コピー・ファイルに保存・共有"
          }
          onPress={() => setSheet("export")}
        />
        <MenuRow
          icon="trash"
          tone="danger"
          label="この棋譜を削除"
          onPress={remove}
        />
      </Sheet>
      <EvaluationHelp
        visible={sheet === "evaluation"}
        close={() => setSheet(null)}
        you={own ? "あなた" : sideOf(self)}
        opponent={own ? "相手" : "後手"}
      />
      <ExportSheet
        visible={sheet === "export"}
        onClose={() => setSheet(null)}
        id={id}
        kif={game.kif}
      />
    </Screen>
  );
}
const s = StyleSheet.create({
  sp: { flex: 1 },
  spb: { flexGrow: 1.5, flexShrink: 1, flexBasis: 10, minHeight: 10 },
  hd: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
  },
  wl: {
    height: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
  },
  jg: {
    // 高さ16の行からはみ出す分（18.5−16）。上下の余白で高さを作ると Android では文字の行が縮められて切れる
    height: 18.5,
    marginVertical: -1.25,
    justifyContent: "center",
    paddingHorizontal: 8,
    borderWidth: line.thin,
    borderColor: colors.ink,
    borderRadius: radius.pill,
    backgroundColor: colors.white,
  },
  nmr: { flexDirection: "row", alignItems: "center", paddingHorizontal: 4 },
  id: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    maxWidth: "52%",
    paddingVertical: 1,
    borderWidth: line.thin,
    borderColor: "transparent",
    borderRadius: radius.pill,
  },
  av: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: line.thin,
    borderColor: colors.ink,
    alignItems: "center",
    justifyContent: "center",
  },
  brl: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    height: 19,
    marginRight: "auto",
    paddingLeft: 5,
    paddingRight: 7,
    borderWidth: line.thin,
    borderColor: colors.ink,
    borderRadius: radius.pill,
    backgroundColor: colors.coralSoft,
  },
  ct: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 12,
  },
  now: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingHorizontal: 6,
    borderWidth: line.ol,
    borderColor: colors.ink,
    borderRadius: radius.pill,
    backgroundColor: colors.white,
    boxShadow: shadow.small,
  },
  gc: {
    flexGrow: 1000,
    flexShrink: 0,
    flexBasis: 112,
    marginTop: 5,
    marginHorizontal: 12,
    paddingTop: 4,
    paddingHorizontal: 5,
    paddingBottom: 1,
    backgroundColor: colors.white,
    borderWidth: line.ol,
    borderColor: colors.ink,
    borderRadius: radius.card,
    boxShadow: shadow.card,
  },
  ro: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 5,
    overflow: "hidden",
  },
  bk: {
    height: 18.5,
    justifyContent: "center",
    paddingHorizontal: 7,
    borderWidth: line.thin,
    borderColor: colors.ink,
    borderRadius: radius.pill,
    backgroundColor: colors.mintSoft,
  },
  mr: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    padding: 10,
    borderRadius: 10,
  },
  mn: {
    ...font(700, 11, 1.2, colors.ink2),
    width: 30,
    fontVariant: ["tabular-nums"],
  },
  mrh: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginHorizontal: 2,
    marginBottom: 8,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderWidth: line.thin,
    borderStyle: "dashed",
    borderColor: colors.dash,
    borderRadius: 12,
  },
});
