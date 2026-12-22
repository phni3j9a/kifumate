import { StyleSheet, View } from "react-native";
import Svg, { Path, Rect } from "react-native-svg";
import { cp, preferredResult, winRate } from "../analysis/display";
import type { AnalysisResult } from "../analysis/types";
import { colors } from "./theme";

/** 手数ごとの、自分（観戦では先手）の陣地の割合（0〜100）。解析していない手は null */
export function sharesOf(
  results: AnalysisResult[],
  plies: number,
  self: "black" | "white" | null,
): (number | null)[] {
  const shares: (number | null)[] = Array(plies + 1).fill(null);
  for (const r of results) {
    const value = cp(preferredResult(r)?.score);
    if (value !== null && r.ply <= plies)
      shares[r.ply] = winRate(self === "white" ? -value : value);
  }
  return shares;
}
/** 分けた面の、自分の側（下）の形。x は 0〜100、y は 0〜100。途切れたところで分ける */
export function ridgePaths(shares: (number | null)[]) {
  const last = Math.max(1, shares.length - 1);
  const areas: { fill: string; edge: string; from: number; to: number }[] = [];
  let points: string[] = [],
    from = 0;
  const close = (to: number) => {
    if (points.length > 1) {
      const edge = `M${points.join("L")}`;
      areas.push({
        fill: `${edge}L${to} 100L${from} 100Z`,
        edge,
        from,
        to,
      });
    }
    points = [];
  };
  shares.forEach((share, i) => {
    const x = (100 * i) / last;
    if (share === null) return close((100 * (i - 1)) / last);
    if (!points.length) from = x;
    points.push(`${x.toFixed(2)} ${(100 - share).toFixed(1)}`);
  });
  close(100);
  return areas;
}
/**
 * 対局の流れを、陣地の取り合いの風景にしたもの。下の黄が自分、上の青が相手。
 * 右端がどちらの色で終わるかで、最後の形勢まで分かる。
 */
export function Ridge({
  shares,
  soft = false,
}: {
  shares: (number | null)[];
  soft?: boolean;
}) {
  const areas = ridgePaths(shares);
  return (
    <View
      aria-hidden
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { backgroundColor: colors.well }]}
    >
      <Svg
        width="100%"
        height="100%"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
      >
        {areas.map((a) => (
          <Rect
            key={`o${a.from}`}
            x={a.from}
            y={0}
            width={a.to - a.from}
            height={100}
            fill={soft ? colors.oppSoft : colors.opp}
          />
        ))}
        {areas.map((a) => (
          <Path
            key={`y${a.from}`}
            d={a.fill}
            fill={soft ? colors.youSoft : colors.you}
          />
        ))}
        {areas.map((a) => (
          <Path
            key={`e${a.from}`}
            d={a.edge}
            fill="none"
            stroke={soft ? colors.white : colors.ink}
            strokeWidth={soft ? 2 : 2.5}
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </Svg>
    </View>
  );
}
