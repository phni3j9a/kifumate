import { useSyncExternalStore } from "react";
import { AccessibilityInfo } from "react-native";

// 設定は起動時に1度だけ読み、変更イベントで更新する。画面ごとに読むと、開いた直後の動きに間に合わない。
// 読めるまでは動かさない。変更イベントの後に古い初期値を適用しない。
let reduce = true,
  pending = true;
const listeners = new Set<() => void>();
function apply(value: boolean) {
  pending = false;
  if (reduce === value) return;
  reduce = value;
  listeners.forEach((f) => f());
}
AccessibilityInfo.addEventListener("reduceMotionChanged", apply);
void AccessibilityInfo.isReduceMotionEnabled().then(
  (value) => {
    if (pending) apply(value);
  },
  () => {},
);
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
const snapshot = () => reduce;

export function useReduceMotion() {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}
