import { useState } from "react";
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
import type { Point } from "../analysis/display";
import { GraphMark } from "./graph-mark";
import { colors, fonts } from "./theme";
// 手数と形勢を、陣地の取り合いとして描く。線の下の黄が自分（観戦では先手）、上の青が相手。
// 線が上に行くほど、自分の陣地が広い＝有利。
const AXIS = [3000, 2000, 1000, 0, -1000, -2000, -3000];
export function EvalGraph({
  ply,
  total,
  points = [],
  sign = 1,
  onPly,
  phases = [],
  labels = ["あなた", "相手"],
  own = true,
  branch,
}: {
  ply: number;
  total: number;
  points?: Point[];
  sign?: number;
  onPly?: (ply: number) => void;
  labels?: string[];
  /** 自分の対局。相手の印を小さくして、自分の手の印を主役にする */
  own?: boolean;
  branch?: { base: number; at: number; value: number | null };
  phases?: { name: string; a: number; b: number }[];
}) {
  const [{ W, H }, setSize] = useState({ W: 0, H: 0 });
  const padL = 38,
    padR = 6,
    bot = H - 24,
    y0 = 4,
    y1 = bot - 4,
    xr = W - padR;
  const X = (i: number) => padL + ((W - padL - padR) * i) / Math.max(1, total);
  const Y = (v: number) =>
    y0 + ((y1 - y0) * (3000 - Math.max(-3000, Math.min(3000, v)))) / 6000;
  const x = X(ply),
    hx = Math.max(19, Math.min(W - 19, x)),
    mid = Y(0);
  const branchBase = branch ? points[branch.base]?.value : null;
  const branchX = branch ? X(Math.min(total, branch.base + branch.at)) : x;
  const available = points.some((p) => p.value !== null);
  const halfStep = (X(1) - X(0)) / 2;
  const bands = available
    ? phases.map((p, i) => ({
        name: p.name,
        a: i ? X(p.a) - halfStep : padL,
        b: i === phases.length - 1 ? xr : X(p.b) + halfStep,
      }))
    : [];
  const areas: { fill: string; a: number; b: number }[] = [];
  let d = "",
    segment = "",
    first = 0,
    last = 0;
  const close = () => {
    if (segment)
      areas.push({
        fill: `${segment}L${X(last)} ${y1}L${X(first)} ${y1}Z`,
        a: X(first),
        b: X(last),
      });
    segment = "";
  };
  points.forEach((p, i) => {
    if (p.value === null) return close();
    const step = `${X(i)} ${Y(sign * p.value)}`;
    if (!segment) {
      first = i;
      segment = `M${step}`;
      d += `M${step}`;
    } else {
      segment += `L${step}`;
      d += `L${step}`;
    }
    last = i;
  });
  close();
  function choose(locationX: number, snap: boolean) {
    let i = Math.max(
      0,
      Math.min(
        total,
        Math.round(((locationX - padL) / (W - padL - padR)) * total),
      ),
    );
    if (snap)
      for (const delta of [0, -1, 1, -2, 2])
        if (points[i + delta]?.mark || points[i + delta]?.mate) {
          i += delta;
          break;
        }
    onPly?.(i);
  }
  return (
    <View
      accessibilityRole="adjustable"
      accessibilityLabel={
        available
          ? "形勢グラフ。タップして手数を移動"
          : "形勢グラフ。まだ解析していません"
      }
      accessibilityValue={{ min: 0, max: total, now: ply }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(e) =>
        onPly?.(
          Math.max(
            0,
            Math.min(
              total,
              ply + (e.nativeEvent.actionName === "increment" ? 1 : -1),
            ),
          ),
        )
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
            <ClipPath id="field">
              <Rect
                x={padL}
                y={y0}
                width={Math.max(0, xr - padL)}
                height={Math.max(0, y1 - y0)}
                rx={10}
              />
            </ClipPath>
          </Defs>
          <G clipPath="url(#field)">
            <Rect
              x={padL}
              y={y0}
              width={Math.max(0, xr - padL)}
              height={Math.max(0, y1 - y0)}
              fill={colors.neutral}
            />
            {areas.map(({ a, b }) => (
              <Rect
                key={a}
                x={a}
                y={y0}
                width={b - a}
                height={y1 - y0}
                fill={colors.opp}
              />
            ))}
            {areas.map(({ fill, a }) => (
              <Path key={a} d={fill} fill={colors.you} />
            ))}
            {AXIS.slice(1, -1)
              .filter((v) => v || available)
              .map((v) => (
                <Line
                  key={v}
                  x1={padL}
                  x2={xr}
                  y1={Y(v)}
                  y2={Y(v)}
                  stroke={colors.ink}
                  opacity={v ? 0.1 : 0.34}
                  strokeDasharray={v ? undefined : "3 3"}
                />
              ))}
            {bands.slice(1).map(({ name, a }) => (
              <Line
                key={name}
                x1={a}
                x2={a}
                y1={y0}
                y2={y1}
                stroke={colors.white}
                strokeWidth={2}
                opacity={0.75}
              />
            ))}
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
            {/* いまの局面より先は薄くする */}
            {available && (
              <Rect
                x={x}
                y={y0}
                width={Math.max(0, xr - x)}
                height={Math.max(0, y1 - y0)}
                fill={colors.white}
                opacity={0.58}
              />
            )}
          </G>
          {AXIS.map(
            (v) =>
              ((y1 - y0) / 6 >= 13 || Math.abs(v) !== 2000) && (
                <SvgText
                  key={v}
                  x={padL - 5}
                  y={
                    v === 3000 ? y0 + 7.5 : v === -3000 ? y1 - 0.5 : Y(v) + 3.3
                  }
                  textAnchor="end"
                  fontFamily={fonts[700]}
                  fontSize={9.5}
                  fill={colors.ink2}
                >
                  {v > 0 ? `+${v}` : v < 0 ? `−${-v}` : "0"}
                </SvgText>
              ),
          )}
          {bands.map(({ name, a, b }) => {
            const center = (a + b) / 2;
            return Math.abs(center - hx) >= 34 ? (
              <SvgText
                key={name}
                x={center}
                y={H - 7}
                textAnchor="middle"
                fontFamily={fonts[900]}
                fontSize={11}
                fill={colors.ink2}
              >
                {name}
              </SvgText>
            ) : null;
          })}
          {!available ? (
            <SvgText
              x={(padL + xr) / 2}
              y={mid + 4}
              textAnchor="middle"
              fontFamily={fonts[700]}
              fontSize={12}
              fill={colors.ink2}
            >
              解析すると、ここに形勢グラフが出ます
            </SvgText>
          ) : (
            <G fontFamily={fonts[900]} fontSize={11} fill={colors.ink}>
              <SvgText x={padL + 8} y={y0 + 15}>
                {labels[1]}
              </SvgText>
              <SvgText x={padL + 8} y={y1 - 8}>
                {labels[0]}
              </SvgText>
            </G>
          )}
          <Line
            x1={x}
            x2={x}
            y1={y0 - 4}
            y2={bot + 4}
            stroke={colors.ink}
            strokeWidth={2.5}
          />
          {(() => {
            const lastX = [
              [-99, -99],
              [-99, -99],
            ];
            return points.flatMap((p, i) => {
              if ((!p.mark && !p.mate) || p.value === null) return [];
              const lane = p.self ? 0 : 1,
                row = X(i) - lastX[lane]![0]! >= 14 ? 0 : 1;
              lastX[lane]![row] = X(i);
              // 印は、指した側の陣地の端に並べる
              const y = p.self ? y1 - 10 - row * 12.5 : y0 + 10 + row * 12.5;
              return [
                <G key={i} transform={`translate(${X(i)} ${y})`}>
                  {Math.abs(Y(p.value * sign) - y) > 9 && (
                    <Line
                      y2={Y(p.value * sign) - y}
                      stroke={colors.ink}
                      opacity={0.4}
                    />
                  )}
                  <G
                    scale={
                      !branch && i === ply ? 1.4 : own && !p.self ? 0.92 : 1.08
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
          {points[ply]?.value != null && (
            <Circle
              cx={x}
              cy={Y(points[ply]!.value! * sign)}
              r={5.5}
              fill={colors.white}
              stroke={colors.ink}
              strokeWidth={2.5}
            />
          )}
          {branch?.value != null && branchBase != null && (
            <G>
              <Line
                x1={X(branch.base)}
                y1={Y(sign * branchBase)}
                x2={branchX}
                y2={Y(sign * branch.value)}
                stroke={colors.mint}
                strokeWidth={2.5}
                strokeDasharray="4 3"
                strokeLinecap="round"
              />
              <Circle
                cx={branchX}
                cy={Y(sign * branch.value)}
                r={4}
                fill={colors.mint}
                stroke={colors.ink}
                strokeWidth={1.5}
              />
            </G>
          )}
          {/* つまみ。駒の形で、いまの手数を持つ */}
          <G transform={`translate(${hx} ${bot + 1})`}>
            <Path
              d="M0 0L13 5L16 21H-16L-13 5Z"
              fill={colors.ink}
              stroke={colors.ink}
              strokeWidth={3}
              strokeLinejoin="round"
            />
            <SvgText
              y={17}
              textAnchor="middle"
              fontFamily={fonts[900]}
              fontSize={12}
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
