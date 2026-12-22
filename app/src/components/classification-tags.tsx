import { StyleSheet, Text, View } from "react-native";
import {
  families,
  opposite,
  strategyNames,
  tagName,
  tagsOf,
  unclassified,
  type Dimension,
  type GameFilter,
} from "../core/stats";
import type { Game } from "../storage/repository";
import { Chip } from "./ui";
import { colors, font, radius } from "./theme";
export function Tag({
  name,
  mark,
  other = false,
  large = false,
}: {
  name: string;
  mark?: string;
  other?: boolean;
  large?: boolean;
}) {
  return (
    <View
      style={[
        s.tag,
        large && { minHeight: 28, paddingHorizontal: 11 },
        name === unclassified && !other && s.un,
      ]}
    >
      {mark && (
        <Text style={[font(700, 10.5, 1.2, colors.ink2), { marginRight: 3 }]}>
          {mark}
        </Text>
      )}
      <Text
        style={font(
          700,
          large ? 13 : 11.5,
          1.2,
          name === unclassified ? colors.ink2 : colors.ink,
        )}
      >
        {name}
      </Text>
    </View>
  );
}
export function GameTags({ game }: { game: Game }) {
  if (!game.self_side)
    return (
      <>
        {(["black", "white"] as const).map((side) => (
          <Tag
            key={side}
            other
            mark={side === "black" ? "☗" : "☖"}
            name={strategyNames(tagsOf(game, side))[0] ?? unclassified}
          />
        ))}
      </>
    );
  const mine = tagsOf(game, game.self_side),
    op = strategyNames(tagsOf(game, opposite(game.self_side)));
  const names = [
    ...strategyNames(mine),
    ...(mine.castles.length ? [tagName("castles", mine.castles.at(-1)!)] : []),
  ];
  return (
    <>
      {(names.length ? names : [unclassified]).map((n, i) => (
        <Tag key={`${n}-${i}`} name={n} />
      ))}
      {op.length > 0 && <Tag other mark="相手" name={op[0]!} />}
    </>
  );
}
export const dimensionLabels: Record<Dimension, string> = {
  myst: "自分の戦法",
  opst: "相手の戦法",
  mycs: "自分の囲い",
};
export function TagFilterGroups({
  games,
  filter,
  onChange,
}: {
  games: Game[];
  filter: GameFilter;
  onChange: (filter: GameFilter) => void;
}) {
  const own = games.filter((g) => g.self_side);
  return (
    <>
      {(["myst", "mycs", "opst"] as const).map((dim) => {
        const kind = dim === "mycs" ? "castles" : "strategies";
        const ids = new Set(
          own.flatMap(
            (g) =>
              tagsOf(g, dim === "opst" ? opposite(g.self_side!) : g.self_side!)[
                kind
              ],
          ),
        );
        const options = [
          ["", "すべて"],
          ...(kind === "strategies"
            ? families.map((f) => [f, `${f}（全部）`])
            : []),
          ...[...ids].map((id) => [id, tagName(kind, id)]),
          ...(dim === "opst" ? [] : [[unclassified, unclassified]]),
        ];
        return (
          <View key={dim}>
            <Text accessibilityRole="header" style={s.label}>
              {dimensionLabels[dim]}
            </Text>
            <View style={s.options}>
              {options.map(([id, label]) => (
                <Chip
                  key={id}
                  label={label!}
                  selected={(filter[dim] ?? "") === id}
                  onPress={() => onChange({ ...filter, [dim]: id })}
                />
              ))}
            </View>
          </View>
        );
      })}
    </>
  );
}
const s = StyleSheet.create({
  // 色の面（一覧の風景や Card）の上に置くので、白を透かす
  tag: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 22,
    paddingHorizontal: 9,
    borderRadius: radius.pill,
    backgroundColor: "rgba(255,255,255,0.78)",
  },
  un: { backgroundColor: "rgba(255,255,255,0.4)" },
  label: {
    ...font(900, 14, 1.3),
    marginTop: 20,
    marginHorizontal: 4,
    marginBottom: 9,
  },
  options: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
});
