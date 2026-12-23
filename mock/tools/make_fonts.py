#!/usr/bin/env python3
"""潮案（src/app-ushio.html）で使う書体を、モックに出てくる文字だけに絞って assets/fonts に書き出す。

  npm i --ignore-scripts @expo-google-fonts/mochiy-pop-one @expo-google-fonts/m-plus-rounded-1c
  pip install fonttools brotli
  python3 mock/tools/make_fonts.py <上の npm を実行したフォルダ>

書体はどれも SIL Open Font License 1.1（条文は assets/fonts/OFL-*.txt）。
画面の文言に新しい漢字を足したら、これを実行してから build.py を実行する。
"""
import pathlib
import shutil
import sys

from fontTools import subset

ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = ROOT / "assets" / "fonts"
# 出力名: (パッケージ, ファイル, 駒の字だけに絞るか)
USE = {
    "display": ("mochiy-pop-one", "400Regular/MochiyPopOne_400Regular.ttf", False),
    "ui-400": ("m-plus-rounded-1c", "500Medium/MPLUSRounded1c_500Medium.ttf", False),
    "ui-700": ("m-plus-rounded-1c", "800ExtraBold/MPLUSRounded1c_800ExtraBold.ttf", False),
    "koma": ("m-plus-rounded-1c", "900Black/MPLUSRounded1c_900Black.ttf", True),
}
KOMA = "王玉飛角金銀桂香歩と竜馬龍全圭杏成先手後"


def used() -> str:
    files = [ROOT / "src" / "app-ushio.html", ROOT / "src" / "app" / "shogi.js", ROOT / "data" / "ushio-games.json"]
    files += sorted((ROOT / "src" / "ushio").glob("*"))
    text = "".join(f.read_text(encoding="utf-8") for f in files)
    text += "".join(chr(c) for c in range(0x20, 0x7F)) + "".join(chr(c) for c in range(0x3041, 0x30FF))
    text += "０１２３４５６７８９〇一二三四五六七八九十百同成不打直右左上引寄▲△☗☖％−→←↑↓…・、。「」（）？！〜"
    return "".join(sorted({c for c in text if c >= " "}))


def main() -> None:
    src = pathlib.Path(sys.argv[1]) / "node_modules" / "@expo-google-fonts"
    OUT.mkdir(parents=True, exist_ok=True)
    text = used()
    for name, (pkg, file, koma) in USE.items():
        opt = subset.Options(flavor="woff2", layout_features=["kern", "palt", "vert", "vrt2", "tnum", "ccmp"], hinting=False)
        font = subset.load_font(str(src / pkg / file), opt)
        s = subset.Subsetter(opt)
        s.populate(text=KOMA if koma else text)
        s.subset(font)
        subset.save_font(font, str(OUT / f"{name}.woff2"), opt)
        lic = next(p for p in (src / pkg / "LICENSE_FONT", src / pkg / "LICENSE") if p.exists())
        shutil.copyfile(lic, OUT / f"OFL-{pkg}.txt")
        print(f"{name}: {(OUT / f'{name}.woff2').stat().st_size / 1024:.0f} KB")


if __name__ == "__main__":
    main()
