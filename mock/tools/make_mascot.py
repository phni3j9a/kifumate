#!/usr/bin/env python3
"""マスコット素材集（リポジトリ直下の assets/mascot-kit）から、モックで使う分だけを小さくして
mock/assets/mascot（ポップ案）と mock/assets/crew（潮案）に書き出す。

  python3 mock/tools/make_mascot.py [素材集のフォルダ]

素材集は 1024px のPNG（約29MB）。ここで作るのは、モックの画面に実際に置く大きさに合わせた
WebP（透過あり）で、build.py がページに埋め込む。
余白を切り詰めてから縮小するので、画面側は「高さを決めて置く」だけでよい。
"""
import pathlib
import sys
from concurrent.futures import ThreadPoolExecutor

from PIL import Image, ImageFilter

ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = ROOT / "assets" / "mascot"
# 出力名: (素材集の中のパス, 長辺のピクセル数)。長辺は「画面に置く大きさ × 2〜3倍」を目安にしている
USE = {
    # オンボーディング（全身）
    "onb-1": ("01-onboarding/01-welcome.png", 600),
    "onb-2": ("01-onboarding/02-import.png", 600),
    "onb-3": ("01-onboarding/03-read-evaluation.png", 600),
    "onb-4": ("01-onboarding/04-try-variation.png", 600),
    "onb-5": ("01-onboarding/05-ask-coach.png", 600),
    "onb-6": ("01-onboarding/06-set-goal.png", 600),
    "onb-7": ("01-onboarding/07-ready.png", 600),
    # AIコーチの丸枠アイコン（表情）
    "chat-default": ("02-chat/512/01-default.png", 132),
    "chat-listening": ("02-chat/512/02-listening.png", 132),
    "chat-thinking": ("02-chat/512/03-thinking.png", 132),
    "chat-explaining": ("02-chat/512/04-explaining.png", 132),
    "chat-idea": ("02-chat/512/05-idea.png", 132),
    "chat-cheer": ("02-chat/512/06-cheer.png", 132),
    "chat-support": ("02-chat/512/07-support.png", 132),
    # 空の画面・状態表示
    "sys-empty": ("04-system/01-empty-library.png", 440),
    "sys-noresults": ("04-system/02-no-results.png", 360),
    "sys-invalid": ("04-system/03-invalid-record.png", 300),
    "sys-duplicate": ("04-system/04-duplicate.png", 300),
    "sys-offline": ("04-system/05-offline.png", 300),
    "sys-limit": ("04-system/06-limit.png", 320),
    "sys-backup": ("04-system/08-backup.png", 320),
    # 学習の節目
    "learn-first": ("05-learning/01-first-review.png", 400),
    # アプリアイコン
    "app-icon": ("00-app/app-icon.png", 192),
}

# 潮案で使う分。3つめが True のものは、色の強い背景でも輪郭が沈まないよう、シールのような白いふちを付ける
CREW_OUT = ROOT / "assets" / "crew"
CREW = {
    # 駒の舟に乗せる顔
    "face-float": ("06-layout/04-peek-bottom.png", 300, True),
    "face-good": ("03-analysis/good-move.png", 300, True),
    "face-oops": ("03-analysis/mistake.png", 300, True),
    "face-hmm": ("03-analysis/questionable-move.png", 260, True),
    "face-turn": ("03-analysis/01-turning-point.png", 220, True),
    "face-miss": ("03-analysis/04-missed-mate.png", 260, True),
    "face-mate": ("03-analysis/03-mate-line.png", 260, True),
    "face-work": ("03-analysis/analyzing.png", 260, True),
    "face-tea": ("05-learning/04-break.png", 260, True),
    "face-best": ("03-analysis/02-best-move.png", 280, True),
    "face-even": ("03-analysis/05-even-position.png", 260, True),
    "face-book": ("03-analysis/06-main-line.png", 260, True),
    # 全身
    "onb-1": ("01-onboarding/01-welcome.png", 560, True),
    "onb-2": ("01-onboarding/02-import.png", 400, True),
    "onb-6": ("01-onboarding/06-set-goal.png", 440, False),
    "onb-7": ("01-onboarding/07-ready.png", 440, True),
    "learn-first": ("05-learning/01-first-review.png", 440, True),
    "learn-routine": ("05-learning/02-routine.png", 400, True),
    "goal": ("05-learning/03-goal-reached.png", 440, True),
    "peek-side": ("06-layout/03-peek-side.png", 360, True),
    # 状態表示（白い地に置く）
    "sys-empty": ("04-system/01-empty-library.png", 440, True),
    "sys-noresults": ("04-system/02-no-results.png", 360, False),
    "sys-invalid": ("04-system/03-invalid-record.png", 300, False),
    "sys-duplicate": ("04-system/04-duplicate.png", 300, False),
    "sys-limit": ("04-system/06-limit.png", 320, False),
    "sys-offline": ("04-system/05-offline.png", 300, False),
    "sys-done": ("04-system/07-analysis-done.png", 360, True),
    "sys-backup": ("04-system/08-backup.png", 320, False),
    # 知らせの横に出す丸い顔とアプリアイコンは、ポップ案と同じ
    **{k: (*USE[k], False) for k in ("chat-cheer", "app-icon")},
}


def sticker(im: Image.Image) -> Image.Image:
    """透過画像のまわりに、長辺の2%ほどの白いふちを付ける。"""
    w = max(im.size) // 48
    big = Image.new("RGBA", (im.width + w * 2 + 4, im.height + w * 2 + 4), (255, 255, 255, 0))
    big.paste(im, (w + 2, w + 2), im)
    edge = big.getchannel("A").point(lambda v: 255 if v > 90 else 0)
    for _ in range(w):
        edge = edge.filter(ImageFilter.MaxFilter(3)) if _ % 3 else edge.filter(ImageFilter.GaussianBlur(1)).point(lambda v: 255 if v > 20 else 0)
    out = Image.new("RGBA", big.size, (255, 255, 255, 255))
    out.putalpha(edge.filter(ImageFilter.GaussianBlur(1)))
    out.alpha_composite(big)
    return out


def crew(kit: pathlib.Path) -> None:
    CREW_OUT.mkdir(parents=True, exist_ok=True)

    def one(item: tuple) -> int:
        name, (rel, size, edge) = item
        im = Image.open(kit / rel).convert("RGBA")
        im = im.crop(im.getchannel("A").getbbox())
        im.thumbnail((size * 2, size * 2), Image.LANCZOS)  # ふちの計算は、仕上がりの2倍の大きさで足りる
        if edge:
            im = sticker(im)
        im.thumbnail((size, size), Image.LANCZOS)
        out = CREW_OUT / f"{name}.webp"
        im.save(out, "WEBP", quality=86, method=6)
        return out.stat().st_size

    for f in CREW_OUT.glob("*.webp"):  # 使わなくなった画像が残ると、build.py がページに埋め込んでしまう
        if f.stem not in CREW:
            f.unlink()
    # 書き出し（WebPの圧縮）に時間がかかるので、並べて動かす
    with ThreadPoolExecutor() as pool:
        total = sum(pool.map(one, CREW.items()))
    print(f"crew: total {total / 1024:.0f} KB in {len(CREW)} files")


def main() -> None:
    kit = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT.parent / "assets" / "mascot-kit"
    OUT.mkdir(parents=True, exist_ok=True)
    total = 0
    for name, (rel, size) in USE.items():
        im = Image.open(kit / rel)
        if "A" in im.getbands():
            im = im.convert("RGBA")
            box = im.getchannel("A").getbbox()
            if box:
                im = im.crop(box)
        else:
            im = im.convert("RGB")
        im.thumbnail((size, size), Image.LANCZOS)
        out = OUT / f"{name}.webp"
        im.save(out, "WEBP", quality=86, method=6)
        total += out.stat().st_size
        print(f"{name:16s} {im.size[0]:4d}x{im.size[1]:<4d} {out.stat().st_size / 1024:6.1f} KB")
    print(f"total {total / 1024:.0f} KB in {len(USE)} files")
    crew(kit)


if __name__ == "__main__":
    main()
