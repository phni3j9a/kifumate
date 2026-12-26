import { useRef, useState } from "react";
import { View } from "react-native";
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
import { graphScale, type Point } from "../analysis/display";
import { GraphMark } from "./graph-mark";
import { colors, fonts } from "./theme";
const AXIS = [3000, 2000, 1000, 0, -1000, -2000, -3000];
type XY = readonly [number, number];
/** 値のない所で切れる折れ線と、0の線までの面 */
function trace(list: (XY | null)[], mid: number) {
  const areas: string[] = [];
  let line = "",
    run: XY[] = [];
  const close = () => {
    if (run.length) {
      const d = `M${run.map((p) => p.join(" ")).join("L")}`;
      line += d;
      areas.push(
        `${d}L${run[run.length - 1]![0]} ${mid}L${run[0]![0]} ${mid}Z`,
      );
    }
    run = [];
  };
  list.forEach((p) => (p ? run.push(p) : close()));
  close();
  return { line, areas };
}
const range = (from: number, to: number) =>
  Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);
/**
 * 形勢グラフ。分岐と「深く読む」のあいだは、その値でグラフそのものを描き変え、保存した本譜の線は薄く残す。
 * 変えるのは画面の上だけで、`branch` と `reads` がなくなると保存した解析のグラフに戻る。
 */
export function EvalGraph({
  ply,
  total,
  points = [],
  sign = 1,
  onPly,
  onBranch,
  phases = [],
  labels = ["あなた", "相手"],
  own = true,
  branch,
  reads = {},
}: {
  ply: number;
  total: number;
  points?: Point[];
  sign?: number;
  onPly?: (ply: number) => void;
  /** 分岐の中の手（1手目から）へ移る。0は分岐の手前 */
  onBranch?: (at: number) => void;
  labels?: string[];
  /** 自分の対局。相手の印を小さくして、自分の手の印を主役にする */
  own?: boolean;
  /** 分かれた手数、いまの手、分岐の1手ごとの評価値（先手から見た値。分からなければnull） */
  branch?: { base: number; at: number; values: (number | null)[] };
  /** 「深く読む」で読んだ本譜の局面の評価値 */
  reads?: Readonly<Record<number, number>>;
  phases?: { name: string; a: number; b: number }[];
}) {
  const [{ W, H }, setSize] = useState({ W: 0, H: 0 });
  const padL = 35,
    padR = 10,
    bot = H - 19,
    y0 = 6,
    y1 = bot - 5,
    xl = padL - 5,
    xr = W - 2;
  // 値がひとつも分からない分岐では、保存したグラフのままにする
  const live = branch?.values.some((v) => v !== null) ? branch : undefined;
  const count = live?.values.length ?? 0;
  const end = live ? live.base : total;
  const plain = graphScale(total, padL, W - padR);
  const scale = live
    ? graphScale(total, padL, W - padR, { base: live.base, count })
    : plain;
  const X = scale.x;
  const Y = (v: number) =>
    y0 + ((y1 - y0) * (3000 - Math.max(-3000, Math.min(3000, v)))) / 6000;
  const x = X(ply),
    hx = Math.max(16, Math.min(W - 16, x)),
    mid = Y(0);
  const at = (i: number, v: number | null | undefined): XY | null =>
    v == null ? null : [X(i), Y(sign * v)];
  const saved = (i: number) => at(i, points[i]?.value);
  const value = (i: number) => reads[i] ?? points[i]?.value;
  const available =
    !!live ||
    Object.keys(reads).length > 0 ||
    points.some((p) => p.value !== null);
  const before = live ? phases.filter((p) => p.a <= end) : phases;
  const halfStep = (X(1) - X(0)) / 2;
  const bands = available
    ? before.map((p, i) => ({
        name: p.name,
        a: i ? X(p.a) - halfStep : xl,
        b: i < before.length - 1 ? X(p.b) + halfStep : live ? X(end) : xr,
      }))
    : [];
  if (live) bands.push({ name: "分岐", a: X(end), b: xr });
  // 分岐の中で値の分からない手は、前後の値をつなぐ
  const tried = (live?.values ?? []).flatMap((v, i) => {
    const p = at(end + i + 1, v);
    return p ? [{ at: i + 1, p }] : [];
  });
  const { line: d, areas } = trace(
    [...range(0, end).map((i) => at(i, value(i))), ...tried.map(({ p }) => p)],
    mid,
  );
  // 描き変えた所には、保存した本譜の線を薄く残す
  const past = live
    ? trace(
        range(end, total)
          .filter((i) => X(i - 1) < xr)
          .map(saved),
        mid,
      ).line
    : Object.keys(reads)
        .map((i) => trace([+i - 1, +i, +i + 1].map(saved), mid).line)
        .join("");
  // 1手の幅が狭いときは、点がつながって線が見えなくなるので、いまの局面だけに置く
  const readDots = (
    scale.step < 12
      ? []
      : live
        ? tried.filter((t) => t.at !== live.at).map((t) => t.p)
        : Object.entries(reads).map(([i, v]) => at(+i, v)!)
  ).filter(([cx]) => live || cx !== x);
  const here = live
    ? tried.find((t) => t.at === live.at)?.p
    : reads[ply] !== undefined
      ? at(ply, reads[ply])
      : null;
  const lastSeen = live
    ? Math.min(total, Math.floor(scale.ply(xr - 4)))
    : total;
  const pastEnd = live && lastSeen > end + count ? saved(lastSeen) : null;
  // 「本譜」の文字は、線にも0の線にも重ねない
  const pastName = (y: number) =>
    y < y0 + 24 ? y + 15 : (y > mid + 24 ? y : Math.min(y, mid)) - 6;
  /** 指を置いた所が分岐の線なら分岐の中を、ほかなら本譜を動かす。分岐を出ると目盛りが変わるので、ずれた分を引く */
  const drag = useRef({ branch: false, shift: 0 });
  const clampTo = (i: number, max: number) =>
    Math.max(0, Math.min(max, Math.round(i)));
  function choose(locationX: number, start: boolean) {
    if (start) {
      let i = clampTo(scale.ply(locationX), Math.max(total, end + count));
      const inBranch = !!live && i > end && locationX < X(end + count) + 14;
      drag.current = { branch: inBranch, shift: 0 };
      if (!inBranch) {
        for (const delta of [0, -1, 1, -2, 2])
          if (
            i + delta <= end &&
            (points[i + delta]?.mark || points[i + delta]?.mate)
          ) {
            i += delta;
            break;
          }
        i = Math.min(total, i);
        if (live) drag.current.shift = locationX - plain.x(i);
        onPly?.(i);
        return;
      }
    }
    if (!drag.current.branch)
      onPly?.(clampTo(plain.ply(locationX - drag.current.shift), total));
    else if (live) {
      const to = Math.max(
        1,
        Math.min(count, Math.round(scale.ply(locationX)) - end),
      );
      if (to !== live.at) onBranch?.(to);
    }
  }
  function nudge(by: 1 | -1) {
    if (live) onBranch?.(Math.min(count, live.at + by));
    else onPly?.(clampTo(ply + by, total));
  }
  return (
    <View
      accessibilityRole="adjustable"
      accessibilityLabel={
        live
          ? "形勢グラフ。分かれた手から先は、分岐の形勢です。タップして手数を移動"
          : available
            ? "形勢グラフ。タップして手数を移動"
            : "形勢グラフ。まだ解析していません"
      }
      accessibilityValue={{
        min: 0,
        max: Math.max(total, end + count),
        now: live ? end + live.at : ply,
      }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(e) =>
        nudge(e.nativeEvent.actionName === "increment" ? 1 : -1)
      }
      onStartShouldSetResponder={() => !!onPly}
      onResponderGrant={(e) => choose(e.nativeEvent.locationX, true)}
      onResponderMove={(e) => choose(e.nativeEvent.locationX, false)}
      onLayout={(e) =>
        setSize({
          W: e.nativeEvent.layout.width,
          H: e.nativeEvent.layout.height,
        })
      }
      style={{ flex: 1 }}
    >
      {W >= 60 && H >= 50 && (
        <Svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
          <Defs>
            <ClipPath id="above">
              <Rect width={W} height={Math.max(0, mid)} />
            </ClipPath>
            <ClipPath id="below">
              <Rect y={mid} width={W} height={H} />
            </ClipPath>
            <ClipPath id="plot">
              <Rect x={xl} width={xr - xl} height={H} />
            </ClipPath>
          </Defs>
          {bands.map(({ name, a, b }, i) => {
            const tint = live && i === bands.length - 1;
            return tint || i % 2 === 0 ? (
              <Rect
                key={name}
                x={a}
                y={y0}
                width={Math.max(0, b - a)}
                height={y1 - y0}
                fill={tint ? colors.mintSoft : colors.graphPhase}
                opacity={tint ? 0.5 : 1}
              />
            ) : null;
          })}
          {AXIS.map((v) => (
            <G key={v}>
              <Line
                x1={xl}
                x2={xr}
                y1={Y(v)}
                y2={Y(v)}
                stroke={colors.ink}
                opacity={v ? 0.11 : 0.4}
              />
              {((y1 - y0) / 6 >= 12 || Math.abs(v) !== 2000) && (
                <SvgText
                  x={xl - 3}
                  y={Y(v) + 3.15}
                  textAnchor="end"
                  fontFamily={fonts[700]}
                  fontSize={9}
                  fill={colors.ink2}
                >
                  {v > 0 ? `+${v}` : v < 0 ? `−${-v}` : "0"}
                </SvgText>
              )}
            </G>
          ))}
          {areas.map((a, i) => (
            <G key={i}>
              <Path d={a} fill={colors.trend} clipPath="url(#above)" />
              <Path d={a} fill={colors.graphDown} clipPath="url(#below)" />
            </G>
          ))}
          {bands.map(({ name, a, b }, i) => {
            const center = (a + b) / 2;
            return (
              <G key={name}>
                {i > 0 && (
                  <Line
                    x1={a}
                    x2={a}
                    y1={y0}
                    y2={bot + 6}
                    stroke={colors.ink}
                    opacity={0.3}
                  />
                )}
                {Math.abs(center - hx) >= 30 && (!live || b - a >= 24) && (
                  <SvgText
                    x={center}
                    y={H - 5}
                    textAnchor="middle"
                    fontFamily={fonts[900]}
                    fontSize={10}
                    fill={colors.ink2}
                  >
                    {name}
                  </SvgText>
                )}
              </G>
            );
          })}
          {!!past && (
            <Path
              d={past}
              fill="none"
              stroke={colors.ink}
              strokeWidth={2}
              strokeLinejoin="round"
              opacity={0.28}
              clipPath="url(#plot)"
            />
          )}
          {pastEnd && (
            <SvgText
              x={xr - 5}
              y={pastName(pastEnd[1])}
              textAnchor="end"
              fontFamily={fonts[700]}
              fontSize={10}
              fill={colors.ink2}
            >
              本譜
            </SvgText>
          )}
          {d && (
            <Path
              d={d}
              fill="none"
              stroke={colors.ink}
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}
          {!available ? (
            <G textAnchor="middle" fontFamily={fonts[700]} fontSize={10.5}>
              <SvgText
                x={(padL + W - padR) / 2}
                y={mid - 13}
                stroke={colors.white}
                strokeWidth={6}
                fill={colors.white}
              >
                解析すると、ここに形勢グラフが出ます
              </SvgText>
              <SvgText
                x={(padL + W - padR) / 2}
                y={mid - 13}
                fill={colors.ink2}
              >
                解析すると、ここに形勢グラフが出ます
              </SvgText>
            </G>
          ) : (
            <G fontFamily={fonts[900]} fontSize={10} fill={colors.ink2}>
              <Circle
                cx={padL + 4}
                cy={y0 + 9}
                r={4}
                fill={colors.you}
                stroke={colors.ink}
                strokeWidth={1.5}
              />
              <SvgText x={padL + 11} y={y0 + 12}>
                {labels[0]}
              </SvgText>
              <Circle
                cx={padL + 4}
                cy={y1 - 9}
                r={4}
                fill={colors.opp}
                stroke={colors.ink}
                strokeWidth={1.5}
              />
              <SvgText x={padL + 11} y={y1 - 6}>
                {labels[1]}
              </SvgText>
            </G>
          )}
          <Line
            x1={x}
            x2={x}
            y1={y0 - 3}
            y2={bot + 2}
            stroke={colors.ink}
            strokeWidth={2}
          />
          {(() => {
            const lastX = [
              [-99, -99],
              [-99, -99],
            ];
            return points.flatMap((p, i) => {
              const v = value(i);
              if ((!p.mark && !p.mate) || v == null || i > end) return [];
              const lane = p.self ? 0 : 1,
                row = X(i) - lastX[lane]![0]! >= 13 ? 0 : 1;
              lastX[lane]![row] = X(i);
              const y = p.self ? y0 + 9 + row * 11.5 : y1 - 9 - row * 11.5;
              return [
                <G key={i} transform={`translate(${X(i)} ${y})`}>
                  {Math.abs(Y(v * sign) - y) > 9 && (
                    <Line
                      y2={Y(v * sign) - y}
                      stroke={colors.ink}
                      opacity={0.4}
                    />
                  )}
                  <G
                    scale={
                      !branch && i === ply ? 1.3 : own && !p.self ? 0.86 : 1
                    }
                  >
                    <GraphMark
                      kind={p.mate ? "詰みあり" : p.mark!}
                      hollow={!p.self}
                    />
                  </G>
                </G>,
              ];
            });
          })()}
          {points[ply]?.value != null && reads[ply] === undefined && (
            <Circle
              cx={x}
              cy={Y(points[ply]!.value! * sign)}
              r={4.5}
              fill={colors.white}
              stroke={colors.ink}
              strokeWidth={2}
            />
          )}
          {readDots.map(([cx, cy]) => (
            <Circle
              key={cx}
              cx={cx}
              cy={cy}
              r={3}
              fill={colors.mint}
              stroke={colors.ink}
              strokeWidth={1.5}
            />
          ))}
          {here && (
            <Circle
              cx={here[0]}
              cy={here[1]}
              r={5}
              fill={colors.mint}
              stroke={colors.ink}
              strokeWidth={2}
            />
          )}
          <G transform={`translate(${hx} ${bot + 2})`}>
            <Rect x={-15} width={30} height={16} rx={8} fill={colors.ink} />
            <SvgText
              y={11.6}
              textAnchor="middle"
              fontFamily={fonts[900]}
              fontSize={10}
              fill={colors.white}
            >
              {ply}
            </SvgText>
          </G>
        </Svg>
      )}
    </View>
  );
}
