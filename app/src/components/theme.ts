import { Platform, type TextStyle } from "react-native";

// 「陣取り」の配色。黄＝あなた、青＝相手の2色で画面を分け、墨の枠と落ち影は操作のボタンだけに付ける。
// 画面側で色を直書きしない。黄・青・ミントの面の上の字は、必ず ink（ink2 はコントラストが足りない）。
export const colors = {
  ink: "#1F2344",
  ink2: "#565C85",
  ink3: "#8A90B4", // 墨の面の上の、選ばれていないもの
  bg: "#FFFFFF",
  well: "#F1F3FA", // 静的な内容を載せる、枠のない面
  neutral: "#E3E7F4", // まだ誰の陣地でもない（未解析）
  neutralStripe: "#D8DDEE",
  you: "#FFD23F",
  youSoft: "#FFF1BC",
  youPale: "#FFF9E3",
  youPiece: "#FFE79A",
  youKing: "#FFC21F",
  opp: "#9DB8FF",
  oppSoft: "#DFE8FF",
  oppPale: "#F1F5FF",
  oppPiece: "#CCDAFF",
  oppKing: "#7FA1FF",
  mint: "#19C6A5", // 操作（押すと進むもの）
  coral: "#FF6464",
  orange: "#FFA347",
  white: "#FFFFFF",
  hair: "rgba(31,35,68,0.12)",
  dash: "rgba(31,35,68,0.42)", // 破線の枠
  scrim: "rgba(31,35,68,0.5)",
  veil: "rgba(255,255,255,0.62)", // 色の面の上に置く、半透明の白
  sand: "#FFF1BC", // 自分側のタグ・行アイコン
  sky: "#DFE8FF", // 相手側のタグ
  advice: "#E1F8F3", // AIコーチの助言
  skeleton: "#E9ECF6",
  skeletonHighlight: "#FAFBFF",
  pausedStripe: "#FFD9A8",
  mintSoft: "#CDF4EC", // 分岐・進行中
  coralSoft: "#FFDAD6", // 注意（本譜に戻る・削除）
  badCard: "#FFE8E5",
  warnCard: "#FFF0DC",
  promoted: "#C6163A",
};
// 押せるものの枠（2px）と細い枠（1.5px）、角丸、影（ぼかしなしで下に落とす）
export const line = { ol: 2, thin: 1.5 };
export const radius = { pill: 99, card: 20, sheet: 28, dialog: 28, field: 16 };
export const shadow = {
  card: `0 3px 0 ${colors.ink}`,
  small: `0 2px 0 ${colors.ink}`,
  pressed: `0 1px 0 ${colors.ink}`,
};

// 本文と駒は Zen Maru Gothic、見出しと大きな数字は Dela Gothic One（display）。
// 太さごとに別ファミリーで読み込む（fontWeight を重ねると合成ボールドになる）。
export const fonts = {
  500: "ZenMaruGothic_500Medium",
  700: "ZenMaruGothic_700Bold",
  900: "ZenMaruGothic_900Black",
  display: "DelaGothicOne_400Regular",
} as const;
export type Weight = keyof typeof fonts;
// CSS の `font: <weight> <size>px/<line> var(--f-maru)` と同じ並び。
export function font(
  weight: Weight,
  size: number,
  lineHeight = 1,
  color: string = colors.ink,
): TextStyle {
  return {
    fontFamily: fonts[weight],
    fontSize: size,
    // Android は行の高さが足りない分を上下均等に削り、はみ出た字形を切る。
    // どちらの書体も ascent 1.16 / descent 0.288 em なので、1.0 だと基線下が 0.064 em しか残らず
    // 和文の下端（約 0.12 em）が欠ける。1.3 なら 0.214 em 残る。
    lineHeight:
      size *
      (Platform.OS === "android" ? Math.max(lineHeight, 1.3) : lineHeight),
    color,
    includeFontPadding: false,
  };
}
// --f-mono（KIFの本文）
export const mono = Platform.select({ ios: "Menlo", default: "monospace" });
