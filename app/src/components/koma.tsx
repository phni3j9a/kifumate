import Svg, { G, Path, Text as SvgText } from "react-native-svg";
import { colors, fonts } from "./theme";

// 盤の駒と同じ五角形（100×108）。勝ち・自分は上向き、負け・相手は下向きに置く。字はどちらも読める向きのまま。
export const KOMA = "M50 9L79 25L89 99L11 99L21 25Z";
export function Koma({
  size,
  fill,
  label,
  down = false,
  outline = 2,
  dashed = false,
  textColor = colors.ink,
  stroke = colors.ink,
}: {
  /** 高さ */
  size: number;
  fill: string;
  label?: string;
  down?: boolean;
  /** 枠の太さ（画面上の大きさ）。0 で枠なし */
  outline?: number;
  dashed?: boolean;
  textColor?: string;
  stroke?: string;
}) {
  const unit = 108 / size;
  return (
    <Svg
      width={(size * 100) / 108}
      height={size}
      viewBox="0 0 100 108"
      aria-hidden
    >
      <G transform={down ? "rotate(180 50 54)" : undefined}>
        <Path
          d={KOMA}
          fill={fill}
          // 枠なしでも角を丸めるために、面と同じ色の線を引く
          stroke={outline ? stroke : fill}
          strokeWidth={outline ? outline * unit : 8}
          strokeDasharray={dashed ? `${3 * unit} ${2.4 * unit}` : undefined}
          strokeLinejoin="round"
        />
      </G>
      {label ? (
        <SvgText
          x={50}
          y={(down ? 45 : 63) + 0.36 * 46}
          textAnchor="middle"
          fontFamily={fonts.display}
          fontSize={46}
          fill={textColor}
        >
          {label}
        </SvgText>
      ) : null}
    </Svg>
  );
}
