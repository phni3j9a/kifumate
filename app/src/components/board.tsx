import { memo, useEffect, useState, type PropsWithChildren } from "react";
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Svg, {
  Circle,
  ClipPath,
  Defs,
  G,
  Line,
  Path,
  Rect,
  Text as SvgText,
} from "react-native-svg";
import {
  Color,
  Square,
  standardPieceName,
  type ImmutablePosition,
  type Move,
  type PieceType,
} from "tsshogi";
import { GraphMarkIcon } from "./graph-mark";
import { KOMA } from "./koma";
import { colors, font, fonts, line, shadow } from "./theme";
import { useReduceMotion } from "./use-reduce-motion";
import type { Mark } from "../analysis/display";

// 1マス 100×108。右に段の文字、上に筋の数字。墨の枠の中に白い盤面を置く。
const CW = 100,
  CH = 108,
  OX = 12,
  OY = 38,
  BW = OX + 900 + 34,
  BH = OY + 972 + 12;
const RANKS = "一二三四五六七八九";
// 盤の上の字と、駒ごとの大きさ（歩は小さく、玉は大きく）
const faces: Record<PieceType, [string, number, boolean]> = {
  pawn: ["歩", 0.9, false],
  lance: ["香", 0.93, false],
  knight: ["桂", 0.94, false],
  silver: ["銀", 0.97, false],
  gold: ["金", 0.97, false],
  bishop: ["角", 1, false],
  rook: ["飛", 1, false],
  king: ["玉", 1.03, false],
  promPawn: ["と", 0.9, true],
  promLance: ["杏", 0.93, true],
  promKnight: ["圭", 0.94, true],
  promSilver: ["全", 0.97, true],
  horse: ["馬", 1, true],
  dragon: ["竜", 1, true],
};
const faceOf = (type: PieceType, color: Color) =>
  type === "king" && color === Color.WHITE ? "王" : faces[type][0];
const centered = (y: number, size: number) => y + 0.35 * size; // SVG の dy=".35em"

/** 駒1枚の絵（駒台と「成る／成らない」で使う。モックの faceSVG） */
function Face({
  type,
  color,
  mine,
  width,
  height,
}: {
  type: PieceType;
  color: Color;
  mine: boolean;
  width: number;
  height: number;
}) {
  return (
    <Svg width={width} height={height} viewBox="0 0 100 108" aria-hidden>
      <Path
        d={KOMA}
        fill={mine ? colors.youPiece : colors.oppPiece}
        stroke={colors.ink}
        strokeWidth={7}
        strokeLinejoin="round"
      />
      <SvgText
        x={50}
        y={centered(64, 56)}
        textAnchor="middle"
        fontFamily={fonts[900]}
        fontSize={56}
        fill={faces[type][2] ? colors.promoted : colors.ink}
      >
        {faceOf(type, color)}
      </SvgText>
    </Svg>
  );
}

const pieceFill = (type: PieceType, mine: boolean) =>
  type === "king"
    ? mine
      ? colors.youKing
      : colors.oppKing
    : mine
      ? colors.youPiece
      : colors.oppPiece;
/** 盤の上の駒1枚（100×108 の中）。相手の駒は逆さまに置く */
const Piece = memo(function Piece({
  type,
  color,
  mine,
  x = 0,
  y = 0,
  lift = false,
}: {
  type: PieceType;
  color: Color;
  mine: boolean;
  x?: number;
  y?: number;
  lift?: boolean;
}) {
  const [, scale, promoted] = faces[type];
  const turn =
    (mine ? "" : "rotate(180 50 54) ") +
    (scale !== 1
      ? `translate(${(50 * (1 - scale)).toFixed(2)} ${(58 * (1 - scale)).toFixed(2)}) scale(${scale})`
      : "");
  const edge = {
    stroke: colors.ink,
    strokeWidth: 3.6,
    strokeLinejoin: "round" as const,
  };
  return (
    <G transform={`translate(${x} ${y})`}>
      <Path
        d={KOMA}
        fill={colors.ink}
        {...edge}
        transform={`translate(0 ${lift ? 8 : 6}) ${turn}`}
      />
      <G transform={`translate(0 ${lift ? -9 : 0}) ${turn}`}>
        <Path d={KOMA} {...edge} fill={pieceFill(type, mine)} />
        <SvgText
          x={50}
          y={centered(64, 54)}
          textAnchor="middle"
          fontFamily={fonts[900]}
          fontSize={54}
          fill={promoted ? colors.promoted : colors.ink}
        >
          {faceOf(type, color)}
        </SvgText>
      </G>
    </G>
  );
});

/** 盤に出ている手から、すべらせる駒を決める。1手進む・1手戻るのときだけ動かす */
type Slide = {
  id: number;
  at: Square;
  from: Square | null;
};
function slideOf(
  before: string[],
  after: string[],
  last: Move | null,
  undone: Move | null,
): Omit<Slide, "id"> | null {
  const changed = Square.all.filter((_, i) => before[i] !== after[i]);
  const has = (sq: Square) => changed.some((c) => c.equals(sq));
  if (last && has(last.to)) {
    if (last.from instanceof Square) {
      if (changed.length === 2 && has(last.from))
        return { at: last.to, from: last.from };
    } else if (changed.length === 1) return { at: last.to, from: null };
  }
  if (
    undone?.from instanceof Square &&
    changed.length === 2 &&
    has(undone.from) &&
    has(undone.to)
  )
    return { at: undone.from, from: undone.to };
  return null;
}
function useSlide(position: ImmutablePosition, last: Move | null) {
  const squares = Square.all.map((sq) => {
    const p = position.board.at(sq);
    return p ? `${p.color}${p.type}` : "";
  });
  const key = squares.join();
  const [state, setState] = useState<{
    key: string;
    squares: string[];
    last: Move | null;
    slide: Slide | null;
  }>({ key, squares, last, slide: null });
  if (state.key === key) return state.slide;
  const slide = slideOf(state.squares, squares, last, state.last);
  const next = {
    key,
    squares,
    last,
    slide: slide && { ...slide, id: (state.slide?.id ?? 0) + 1 },
  };
  setState(next);
  return next.slide;
}
/** 指した駒。元のマスから持ち上がって進み、置いたところで沈む。打った駒は上から降りる */
function MovingPiece({
  dx,
  dy,
  drop,
  still,
  children,
}: PropsWithChildren<{
  dx: number;
  dy: number;
  drop: boolean;
  still: boolean;
}>) {
  const [t] = useState(() => new Animated.Value(still ? 1 : 0));
  useEffect(() => {
    if (still) {
      t.setValue(1);
      return;
    }
    const animation = Animated.timing(t, {
      toValue: 1,
      duration: drop ? 170 : 150 + Math.min(90, Math.hypot(dx, dy) * 0.4),
      easing: Easing.bezier(0.35, 0, 0.2, 1),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [t, drop, still, dx, dy]);
  const to = (from: number) =>
    t.interpolate({ inputRange: [0, 1], outputRange: [from, 0] });
  return (
    <Animated.View
      style={{
        width: "100%",
        height: "100%",
        opacity: drop
          ? t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 1] })
          : 1,
        transform: [
          { translateX: to(dx) },
          { translateY: to(dy) },
          {
            scale: t.interpolate({
              inputRange: [0, 0.6, 1],
              outputRange: drop ? [1.7, 1.25, 1] : [1.04, 1.18, 1],
            }),
          },
        ],
      }}
    >
      {children}
    </Animated.View>
  );
}
/** 駒を置いた後に出るもの。矢印は薄いところから、印は弾んで出る */
function Appear({
  children,
  pop = false,
  still,
  style,
}: PropsWithChildren<{
  pop?: boolean;
  still: boolean;
  style: StyleProp<ViewStyle>;
}>) {
  const [t] = useState(() => new Animated.Value(still ? 1 : 0));
  useEffect(() => {
    if (still) {
      t.setValue(1);
      return;
    }
    const animation = Animated.sequence([
      Animated.delay(pop ? 150 : 90),
      pop
        ? Animated.spring(t, {
            toValue: 1,
            speed: 22,
            bounciness: 16,
            useNativeDriver: true,
          })
        : Animated.timing(t, {
            toValue: 1,
            duration: 160,
            useNativeDriver: true,
          }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [t, pop, still]);
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        style,
        pop
          ? {
              opacity: t.interpolate({
                inputRange: [0, 0.2],
                outputRange: [0, 1],
                extrapolate: "clamp",
              }),
              transform: [{ scale: t }],
            }
          : { opacity: t },
      ]}
    >
      {children}
    </Animated.View>
  );
}

export function Board({
  position,
  bottom,
  selected,
  moves,
  onSquare,
  onHand,
  last,
  promotion,
  onPromote,
  label,
  over = false,
  arrow,
  mark,
}: {
  position: ImmutablePosition;
  bottom: Color;
  selected: Square | PieceType | null;
  moves: Move[];
  onSquare: (sq: Square) => void;
  onHand: (color: Color, type: PieceType) => void;
  last: Move | null;
  promotion: Move[];
  onPromote: (move: Move) => void;
  label: string;
  /** 終局した局面では王手の印を出さない */
  over?: boolean;
  arrow?: Move | null;
  mark?: Mark;
}) {
  const still = useReduceMotion();
  const slide = useSlide(position, last);
  const [width, setWidth] = useState(0);
  const cell = (width * CW) / BW;
  const flip = bottom === Color.WHITE;
  const top = flip ? Color.BLACK : Color.WHITE;
  const xy = (sq: Square): [number, number] =>
    flip
      ? [OX + (sq.file - 1) * CW, OY + (9 - sq.rank) * CH]
      : [OX + (9 - sq.file) * CW, OY + (sq.rank - 1) * CH];
  const picked = selected instanceof Square ? selected : null;
  const king =
    !over && position.checked
      ? position.board.findKing(position.color)
      : undefined;

  function arrowSVG(arrow: Move) {
    const [tx, ty] = xy(arrow.to),
      ex = tx + 50,
      ey = ty + 54;
    if (!(arrow.from instanceof Square)) {
      const mine = position.color === bottom;
      return (
        <G>
          <G transform={`translate(${tx} ${ty})`} opacity={0.5}>
            <G transform={mine ? undefined : "rotate(180 50 54)"}>
              <Path
                d={KOMA}
                fill={mine ? colors.youPiece : colors.oppPiece}
                stroke={colors.ink}
                strokeWidth={3.4}
              />
              <SvgText
                x={50}
                y={centered(64, 56)}
                textAnchor="middle"
                fontFamily={fonts[900]}
                fontSize={56}
                fill={colors.ink}
              >
                {faces[arrow.pieceType][0]}
              </SvgText>
            </G>
          </G>
          <Circle
            cx={ex}
            cy={ey}
            r={47}
            fill="none"
            stroke={colors.mint}
            strokeWidth={6}
          />
        </G>
      );
    }
    const [fx, fy] = xy(arrow.from),
      sx = fx + 50,
      sy = fy + 54,
      dx = ex - sx,
      dy = ey - sy,
      length = Math.hypot(dx, dy) || 1,
      ux = dx / length,
      uy = dy / length,
      px = -uy,
      py = ux;
    const tipOff = position.board.at(arrow.to) ? 34 : 12,
      head = Math.min(46, Math.max(26, length - tipOff - 44)),
      start = Math.max(0, Math.min(44, length - tipOff - head - 2)),
      hw = (30 * head) / 46;
    const ax = sx + ux * start,
      ay = sy + uy * start,
      tipX = ex - ux * tipOff,
      tipY = ey - uy * tipOff,
      bx = tipX - ux * head,
      by = tipY - uy * head;
    const d = `M${tipX} ${tipY}L${bx + px * hw} ${by + py * hw}L${bx - px * hw} ${by - py * hw}Z`;
    return (
      <G>
        <Line
          x1={ax}
          y1={ay}
          x2={bx}
          y2={by}
          stroke={colors.ink}
          strokeWidth={25}
          strokeLinecap="round"
        />
        <Path
          d={d}
          fill={colors.ink}
          stroke={colors.ink}
          strokeWidth={10}
          strokeLinejoin="round"
        />
        <Line
          x1={ax}
          y1={ay}
          x2={bx}
          y2={by}
          stroke={colors.mint}
          strokeWidth={15}
          strokeLinecap="round"
        />
        <Path d={d} fill={colors.mint} />
      </G>
    );
  }
  const hero = slide;
  const pieceAt = (sq: Square, lift = false) => {
    const p = position.board.at(sq)!;
    const [x, y] = xy(sq);
    return (
      <Piece
        key={`${sq.file}${sq.rank}`}
        type={p.type}
        color={p.color}
        mine={p.color === bottom}
        x={x}
        y={y}
        lift={lift}
      />
    );
  };
  /** マスの上に重ねる View の位置 */
  const box = (sq: Square) => {
    const [x, y] = xy(sq);
    return {
      position: "absolute" as const,
      left: `${(x / BW) * 100}%` as const,
      top: `${(y / BH) * 100}%` as const,
      width: `${(CW / BW) * 100}%` as const,
      height: `${(CH / BH) * 100}%` as const,
    };
  };
  const tone =
    mark === "悪手"
      ? "rgba(255,100,100,0.4)"
      : mark === "好手"
        ? "rgba(25,198,165,0.36)"
        : mark
          ? "rgba(255,163,71,0.42)"
          : "rgba(31,35,68,0.13)";
  function tray(color: Color) {
    // 飛・角・金・銀・桂・香・歩の順（tsshogi の counts の並び）
    const pieces = position.hand(color).counts.filter((p) => p.count > 0);
    return (
      <View style={[s.col, color === bottom && { justifyContent: "flex-end" }]}>
        <View>
          <View
            accessibilityLabel={
              color === bottom ? "自分側の駒台" : "相手側の駒台"
            }
            style={[s.tray, !pieces.length && s.trayNone]}
          >
            {pieces.length ? (
              pieces.map((p) => (
                <View
                  key={p.type}
                  style={[
                    s.hk,
                    selected === p.type &&
                      position.color === color && {
                        backgroundColor: colors.mint,
                      },
                  ]}
                >
                  <Face
                    type={p.type}
                    color={color}
                    mine={color === bottom}
                    width={19}
                    height={20.5}
                  />
                  {p.count > 1 && (
                    <View style={s.hkCount}>
                      <Text
                        style={[
                          font(900, 8, 11 / 8, colors.white),
                          { textAlign: "center" },
                        ]}
                      >
                        {p.count}
                      </Text>
                    </View>
                  )}
                </View>
              ))
            ) : (
              <Text style={s.none}>{"な\nし"}</Text>
            )}
          </View>
          {/* 押せる範囲は駒台の上に重ねる。幅は列いっぱいの30、高さは駒＋駒の間で26。隣の駒とは重ならない */}
          <View style={s.hits}>
            {pieces.map((p) => (
              <Pressable
                key={p.type}
                accessibilityRole="button"
                accessibilityLabel={`${color === Color.BLACK ? "先手" : "後手"}の持ち駒 ${standardPieceName(p.type)} ${p.count}枚`}
                onPress={() => onHand(color, p.type)}
                style={{ height: 26 }}
              />
            ))}
          </View>
        </View>
      </View>
    );
  }
  const ask = promotion[0];
  const askAt = ask ? xy(ask.to) : null;
  const squares = position.board.listNonEmptySquares();
  return (
    <View style={s.mid}>
      {tray(top)}
      <View style={s.board}>
        <View
          accessibilityRole="image"
          accessibilityLabel={label}
          style={StyleSheet.absoluteFill}
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        >
          <Svg width="100%" height="100%" viewBox={`0 0 ${BW} ${BH}`}>
            <Defs>
              <ClipPath id="sfc">
                <Rect x={OX} y={OY} width={900} height={972} rx={10} />
              </ClipPath>
            </Defs>
            <Rect
              x={0}
              y={0}
              width={BW}
              height={BH}
              rx={36}
              fill={colors.ink}
            />
            <G clipPath="url(#sfc)">
              <Rect
                x={OX}
                y={OY}
                width={900}
                height={972}
                fill={colors.white}
              />
              {/* 上の3段は相手の陣、下の3段は自分の陣 */}
              <Rect
                x={OX}
                y={OY}
                width={900}
                height={CH * 3}
                fill={colors.oppPale}
              />
              <Rect
                x={OX}
                y={OY + CH * 6}
                width={900}
                height={CH * 3}
                fill={colors.youPale}
              />
              {last && (
                <Rect
                  x={xy(last.to)[0]}
                  y={xy(last.to)[1]}
                  width={CW}
                  height={CH}
                  fill={tone}
                />
              )}
              {king && (
                <Rect
                  x={xy(king)[0]}
                  y={xy(king)[1]}
                  width={CW}
                  height={CH}
                  fill="rgba(255,100,100,0.5)"
                />
              )}
              {picked && (
                <Rect
                  x={xy(picked)[0]}
                  y={xy(picked)[1]}
                  width={CW}
                  height={CH}
                  fill={colors.mint}
                />
              )}
            </G>
            {Array.from({ length: 8 }, (_, i) => (
              <G key={i} stroke={colors.ink} strokeWidth={1.8} opacity={0.24}>
                <Line
                  x1={OX + (i + 1) * CW}
                  y1={OY}
                  x2={OX + (i + 1) * CW}
                  y2={OY + 972}
                />
                <Line
                  x1={OX}
                  y1={OY + (i + 1) * CH}
                  x2={OX + 900}
                  y2={OY + (i + 1) * CH}
                />
              </G>
            ))}
            {[
              [3, 3],
              [6, 3],
              [3, 6],
              [6, 6],
            ].map(([i, j]) => (
              <Circle
                key={`${i}${j}`}
                cx={OX + i! * CW}
                cy={OY + j! * CH}
                r={7}
                fill={colors.ink}
                opacity={0.55}
              />
            ))}
            {Array.from({ length: 9 }, (_, i) => (
              <G
                key={i}
                fontFamily={fonts[900]}
                fontSize={26}
                fill={colors.white}
                opacity={0.8}
                textAnchor="middle"
              >
                <SvgText
                  x={xy(new Square(i + 1, 1))[0] + 50}
                  y={centered(OY / 2, 26)}
                >
                  {i + 1}
                </SvgText>
                <SvgText
                  x={OX + 900 + 17}
                  y={centered(xy(new Square(1, i + 1))[1] + 54, 26)}
                >
                  {RANKS[i]}
                </SvgText>
              </G>
            ))}
            {/* 駒が離れたマスには、駒の形の跡を残す */}
            {last?.from instanceof Square && !position.board.at(last.from) && (
              <Path
                d={KOMA}
                transform={`translate(${xy(last.from)[0]} ${xy(last.from)[1]}) ${last.color === bottom ? "" : "rotate(180 50 54) "}translate(8 9) scale(0.84)`}
                fill="rgba(31,35,68,0.05)"
                stroke="rgba(31,35,68,0.42)"
                strokeWidth={4}
                strokeDasharray="11 9"
                strokeLinejoin="round"
              />
            )}
            {squares
              .filter((sq) => !picked?.equals(sq) && !hero?.at.equals(sq))
              .map((sq) => pieceAt(sq))}
          </Svg>
          {hero && position.board.at(hero.at) && (
            // 選んでいる間は、上の層に持ち上げた駒を描く。外すと動きがもう一度始まるので、消さずに隠す
            <View
              style={[box(hero.at), picked?.equals(hero.at) && { opacity: 0 }]}
            >
              <MovingPiece
                key={hero.id}
                still={still || !width}
                drop={!hero.from}
                dx={
                  hero.from
                    ? ((xy(hero.from)[0] - xy(hero.at)[0]) / CW) * cell
                    : 0
                }
                dy={
                  hero.from
                    ? ((xy(hero.from)[1] - xy(hero.at)[1]) / CW) * cell
                    : 0
                }
              >
                <Svg width="100%" height="100%" viewBox={`0 0 ${CW} ${CH}`}>
                  <Piece
                    type={position.board.at(hero.at)!.type}
                    color={position.board.at(hero.at)!.color}
                    mine={position.board.at(hero.at)!.color === bottom}
                  />
                </Svg>
              </MovingPiece>
            </View>
          )}
          <Svg
            width="100%"
            height="100%"
            viewBox={`0 0 ${BW} ${BH}`}
            style={StyleSheet.absoluteFill}
          >
            {picked && position.board.at(picked) && pieceAt(picked, true)}
            {moves.map((m) => {
              const [x, y] = xy(m.to);
              return position.board.at(m.to) ? (
                <Circle
                  key={m.usi}
                  cx={x + 50}
                  cy={y + 54}
                  r={45}
                  fill="none"
                  stroke={colors.coral}
                  strokeWidth={9}
                />
              ) : (
                <Circle
                  key={m.usi}
                  cx={x + 50}
                  cy={y + 54}
                  r={17}
                  fill={colors.mint}
                  stroke={colors.ink}
                  strokeWidth={4}
                />
              );
            })}
            {king &&
              (() => {
                const [x, y] = xy(king);
                const bx = Math.max(OX + 6, Math.min(OX + 900 - 96, x + 4));
                const by = y > OY + 20 ? y - 28 : y + CH - 10;
                return (
                  <G>
                    <Rect
                      x={bx}
                      y={by}
                      width={92}
                      height={40}
                      rx={20}
                      fill={colors.coral}
                      stroke={colors.ink}
                      strokeWidth={4}
                    />
                    <SvgText
                      x={bx + 46}
                      y={centered(by + 20, 26)}
                      textAnchor="middle"
                      fontFamily={fonts[900]}
                      fontSize={26}
                      fill={colors.ink}
                    >
                      王手
                    </SvgText>
                  </G>
                );
              })()}
          </Svg>
          {arrow && !selected && !promotion.length && (
            <Appear
              key={`${label}${arrow.usi}`}
              still={still}
              style={StyleSheet.absoluteFill}
            >
              <Svg width="100%" height="100%" viewBox={`0 0 ${BW} ${BH}`}>
                {arrowSVG(arrow)}
              </Svg>
            </Appear>
          )}
          {mark && last && width > 0 && (
            <Appear
              key={`${label}${mark}`}
              pop
              still={still}
              style={{
                position: "absolute",
                left: Math.min(
                  width - 27,
                  ((xy(last.to)[0] + 90) / BW) * width - 14,
                ),
                top: ((xy(last.to)[1] + 12) / BW) * width - 14,
              }}
            >
              <GraphMarkIcon kind={mark} size={28} />
            </Appear>
          )}
        </View>
        {Square.all.map((sq) => {
          const p = position.board.at(sq);
          const target = moves.some((m) => m.to.equals(sq));
          return (
            <Pressable
              key={`${sq.file}${sq.rank}`}
              testID={`square-${sq.file}-${sq.rank}`}
              accessibilityRole="button"
              accessibilityLabel={`${sq.file}${RANKS[sq.rank - 1]} ${p ? (p.color === Color.BLACK ? "先手" : "後手") + standardPieceName(p.type) : "空"}${target ? " 移動できる" : ""}`}
              onPress={() => onSquare(sq)}
              style={box(sq)}
            />
          );
        })}
        {ask && askAt && (
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel="成りますか"
            style={[
              s.prm,
              {
                left: `${Math.max(22, Math.min(78, ((askAt[0] + 50) / BW) * 100))}%`,
                top: `${Math.max(12, Math.min(88, ((askAt[1] + 54) / BH) * 100))}%`,
              },
            ]}
          >
            {[...promotion]
              .sort((a, b) => +b.promote - +a.promote)
              .map((m) => (
                <Pressable
                  key={m.usi}
                  accessibilityRole="button"
                  accessibilityLabel={m.promote ? "成る" : "成らない"}
                  onPress={() => onPromote(m)}
                  style={[
                    s.prmButton,
                    m.promote && {
                      backgroundColor: colors.you,
                      borderColor: colors.ink,
                    },
                  ]}
                >
                  <Face
                    type={m.promote ? promotedType(m.pieceType) : m.pieceType}
                    color={m.color}
                    mine
                    width={28}
                    height={30}
                  />
                  <Text style={font(900, 10)}>
                    {m.promote ? "成る" : "成らない"}
                  </Text>
                </Pressable>
              ))}
          </View>
        )}
      </View>
      {tray(bottom)}
    </View>
  );
}
const promotedType = (type: PieceType): PieceType =>
  (
    ({
      pawn: "promPawn",
      lance: "promLance",
      knight: "promKnight",
      silver: "promSilver",
      bishop: "horse",
      rook: "dragon",
    }) as Partial<Record<PieceType, PieceType>>
  )[type] ?? type;
const s = StyleSheet.create({
  mid: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: 3,
    paddingHorizontal: 3,
  },
  // 見た目は幅24の列（.col）。押せる範囲のために左右の余白（3）まで含めた幅30にし、負の余白で戻す
  col: {
    width: 30,
    marginHorizontal: -3,
    alignItems: "stretch",
    paddingTop: 2,
    paddingBottom: 8,
  },
  tray: {
    alignSelf: "center",
    width: 24,
    alignItems: "center",
    gap: 3,
    paddingVertical: 3,
    borderWidth: line.thin,
    borderColor: colors.ink,
    borderRadius: 9,
    backgroundColor: colors.white,
  },
  trayNone: {
    borderColor: "transparent",
    backgroundColor: colors.veil,
  },
  // 縦書きの「なし」（writing-mode の代わりに1字ずつ改行。1字の送りは縦の字幅＋.2em で 10.7px）
  none: {
    ...font(700, 8.5, 10.7 / 8.5),
    textAlign: "center",
    paddingVertical: 3,
  },
  // 駒台の枠（1.5）＋内側（3）から、駒の間の半分（1.5）を引いた位置から並べる
  hits: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    paddingVertical: 3,
  },
  hk: {
    width: 22,
    height: 23,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 6,
  },
  hkCount: {
    position: "absolute",
    right: 0,
    bottom: -1,
    minWidth: 11,
    height: 11,
    paddingHorizontal: 2,
    borderRadius: 6,
    backgroundColor: colors.ink,
  },
  board: { flex: 1, aspectRatio: BW / BH },
  prm: {
    position: "absolute",
    zIndex: 3,
    flexDirection: "row",
    gap: 5,
    padding: 5,
    backgroundColor: colors.white,
    borderWidth: line.ol,
    borderColor: colors.ink,
    borderRadius: 18,
    boxShadow: shadow.card,
    transform: [{ translateX: "-50%" }, { translateY: "-50%" }],
  },
  prmButton: {
    alignItems: "center",
    gap: 3,
    minWidth: 56,
    paddingTop: 5,
    paddingHorizontal: 6,
    paddingBottom: 4,
    borderRadius: 12,
    borderWidth: line.thin,
    borderColor: "transparent",
  },
});
