import Svg, { Path } from "react-native-svg";
import { colors } from "./theme";

// モック mock/src/app-pop.html の <symbol id="i-*">（24×24・線だけ）を1本のパスにしたもの。
const paths = {
  prev: "M15 5l-7 7 7 7",
  next: "M9 5l7 7-7 7",
  first: "M18 5l-7 7 7 7M6.5 5v14",
  last: "M6 5l7 7-7 7M17.5 5v14",
  star: "M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.6 9.7l5.8-.8z",
  lock: "M7.5 10.5H16.5A2 2 0 0 1 18.5 12.5V18A2 2 0 0 1 16.5 20H7.5A2 2 0 0 1 5.5 18V12.5A2 2 0 0 1 7.5 10.5ZM8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5",
  x: "M6 6l12 12M18 6L6 18",
  down: "M6 9l6 6 6-6",
  search: "M4.5 11a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0 -13 0ZM16 16l4.5 4.5",
  plus: "M12 5v14M5 12h14",
  more: "M5.5 12h.01M12 12h.01M18.5 12h.01",
  kifu: "M7 4H17A2.5 2.5 0 0 1 19.5 6.5V17.5A2.5 2.5 0 0 1 17 20H7A2.5 2.5 0 0 1 4.5 17.5V6.5A2.5 2.5 0 0 1 7 4ZM8.5 9h7M8.5 12.5h7M8.5 16h4",
  chart: "M5.5 19.5v-7M12 19.5V5M18.5 19.5v-10",
  gear: "M9 12a3 3 0 1 0 6 0a3 3 0 1 0 -6 0ZM19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1 -2.83 2.83l-.06-.06a1.65 1.65 0 0 0 -1.82 -.33 1.65 1.65 0 0 0 -1 1.51V21a2 2 0 0 1 -4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0 -1.82 .33l-.06.06a2 2 0 1 1 -2.83 -2.83l.06-.06a1.65 1.65 0 0 0 .33 -1.82 1.65 1.65 0 0 0 -1.51 -1H3a2 2 0 0 1 0 -4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0 -.33 -1.82l-.06-.06a2 2 0 1 1 2.83 -2.83l.06.06a1.65 1.65 0 0 0 1.82 .33H9a1.65 1.65 0 0 0 1 -1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82 -.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0 -.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0 -1.51 1z",
  filter:
    "M4 7h9M19 7h1M4 17h1M11 17h9M13.8 7a2.2 2.2 0 1 0 4.4 0a2.2 2.2 0 1 0 -4.4 0ZM5.8 17a2.2 2.2 0 1 0 4.4 0a2.2 2.2 0 1 0 -4.4 0Z",
  check: "M5 12.5l4.5 4.5L19 7.5",
  copy: "M10.5 8.5H17.5A2 2 0 0 1 19.5 10.5V17.5A2 2 0 0 1 17.5 19.5H10.5A2 2 0 0 1 8.5 17.5V10.5A2 2 0 0 1 10.5 8.5ZM15.5 8.5V6.5a2 2 0 0 0 -2 -2h-7a2 2 0 0 0 -2 2v7a2 2 0 0 0 2 2h2",
  trash: "M5 7h14M10 7V4.8h4V7M7 7l1 12.5h8L17 7",
  info: "M3.8 12a8.2 8.2 0 1 0 16.4 0a8.2 8.2 0 1 0 -16.4 0ZM12 11v5.2M12 7.8v.2",
  file: "M7 3.5h7l4 4v13H7zM14 3.5v4h4",
  paste:
    "M8 5H16A2 2 0 0 1 18 7V18.5A2 2 0 0 1 16 20.5H8A2 2 0 0 1 6 18.5V7A2 2 0 0 1 8 5ZM9.5 5V3.6h5V5M9 11h6M9 14.5h6",
  undo: "M9 6.5L4.5 11 9 15.5M5 11h9a5 5 0 0 1 0 10h-2.5",
  play: "M8 5.5v13l10-6.5z",
  user: "M8.4 8.5a3.6 3.6 0 1 0 7.2 0a3.6 3.6 0 1 0 -7.2 0ZM5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5",
  flag: "M6 21V4M6 5h11l-2.5 4 2.5 4H6",
  box: "M5.5 5H18.5A1.5 1.5 0 0 1 20 6.5V8.5A1.5 1.5 0 0 1 18.5 10H5.5A1.5 1.5 0 0 1 4 8.5V6.5A1.5 1.5 0 0 1 5.5 5ZM5.5 10v8.5h13V10M10 14h4",
  bolt: "M13 3L5.5 13.5H11L10 21l8-11h-5.5z",
  export: "M12 15V4M8 8l4-4 4 4M5 13v6.5h14V13",
  refresh: "M19 12a7 7 0 1 1 -2.2 -5.1M19 4.5V8h-3.5",
} as const;
export type IconName = keyof typeof paths;
export function Icon({
  name,
  size = 20,
  color = colors.ink,
  strokeWidth = 1.8,
  fill = "none",
}: {
  name: IconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
  fill?: string;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <Path
        d={paths[name]}
        fill={fill}
        stroke={color}
        strokeWidth={name === "more" ? 3.4 : strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
