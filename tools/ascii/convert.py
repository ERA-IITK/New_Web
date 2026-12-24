"""Image -> ASCII, matching glyph *shape* rather than only brightness.

Every cell of the image is compared with every printable ASCII glyph (rendered
in a monospace font) and the closest one wins, so edges become / \\ | _ and
filled areas become dense characters.

    python tools/ascii/convert.py            # rebuilds src/recruit/art/*.txt
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "src/recruit/art"
CW, CH = 10, 20  # cell size in px; 1:2 like a terminal cell
FONTS = ["C:/Windows/Fonts/consolab.ttf", "/System/Library/Fonts/Menlo.ttc",
         "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf"]
CHARS = " .'`,:;-_~^\"/\\|()[]{}<>+=*!?ilrtcvxzjJLTYFCVUXZ7oaeshknwmbdpqgyOQ0DGAKHNMRBEPS8&%$#@W2345"


def glyphs(chars):
    font = next(ImageFont.truetype(f, 18) for f in FONTS if Path(f).exists())
    bank = []
    for ch in chars:
        im = Image.new("L", (CW, CH), 0)
        ImageDraw.Draw(im).text((CW / 2, 15), ch, 255, font=font, anchor="ms")
        bank.append(np.asarray(im.filter(ImageFilter.GaussianBlur(1.1)), float) / 255)
    bank = np.stack(bank)
    return bank / bank.mean((1, 2)).max() * 0.5  # densest glyph = half ink


def convert(ink, cols, chars=CHARS, gain=1.0, gamma=1.0, tone=2.0, floor=0.03):
    """ink: 2-D float array, 0 = empty, 1 = full ink."""
    h, w = ink.shape
    rows = max(1, round(cols * CW * h / w / CH))
    im = Image.fromarray((np.clip(ink, 0, 1) * 255).astype("uint8"))
    a = np.asarray(im.resize((cols * CW, rows * CH), Image.LANCZOS), float) / 255
    a = np.clip(a ** gamma * gain, 0, 1) * 0.5
    bank = glyphs(chars)
    bm = bank.mean((1, 2))
    lines = []
    for r in range(rows):
        line = ""
        for c in range(cols):
            cell = a[r * CH:(r + 1) * CH, c * CW:(c + 1) * CW]
            m = cell.mean()
            if m < floor:
                line += " "
                continue
            shape = ((bank - cell) ** 2).mean((1, 2))
            line += chars[int(np.argmin(shape + tone * (bm - m) ** 2))]
        lines.append(line.rstrip())
    while lines and not lines[0]:
        lines.pop(0)
    while lines and not lines[-1]:
        lines.pop()
    pad = min(len(l) - len(l.lstrip()) for l in lines if l)
    return "\n".join(l[pad:] for l in lines) + "\n"


def crop(a, t=0.04):
    ys, xs = np.where(a > t)
    return a[ys.min():ys.max() + 1, xs.min():xs.max() + 1]


def load(p):
    return np.asarray(Image.open(ROOT / p).convert("RGBA"), float) / 255


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    save = lambda n, t: (OUT / f"{n}.txt").write_text(t, encoding="ascii", newline="\n")

    logo = crop(load("tools/ascii/sources/logo-full.png")[..., 3])
    save("logo", convert(logo, 84, tone=0.5))
    save("logo-small", convert(logo, 44, tone=0.5))

    s1 = load("src/assets/shaq.png")
    s1 = crop(s1[..., :3].mean(-1) * s1[..., 3], 0.12)
    save("robomaster", convert(s1, 132, gain=1.25, gamma=1.25))
    save("robomaster-small", convert(s1, 76, gain=1.3, gamma=1.2))

    msl = load("tools/ascii/sources/Robo2.png")
    msl = crop((1 - msl[..., :3].mean(-1) * 0.93) * msl[..., 3], 0.1)
    save("msl", convert(msl, 78, gain=1.0, gamma=1.3))

    # the animated logo: one loop of the sliding stripes, frames joined by \f
    gif, frames = Image.open(ROOT / "public/logo.gif"), []
    for i in range(0, 21, 2):
        gif.seek(i)
        rgb = np.asarray(gif.convert("RGB"), float)[:262] / 255
        frames.append(convert(np.clip((0.97 - rgb[..., 0]) / 0.55, 0, 1), 56, tone=0.5))
    save("logo-loop", "\f".join(frames))

    # the same loop as a picture strip for the page header: 21 frames, one under the other, in ink
    gif = Image.open(ROOT / "src/assets/logo/logo.gif")
    strip = Image.new("RGBA", (196, 68 * 21))
    for i in range(21):
        gif.seek(i)
        alpha = gif.convert("RGBA").getchannel("A").crop((6, 5, 707, 250)).resize((196, 68), Image.LANCZOS)
        ink = Image.new("RGBA", alpha.size, "#141414")
        ink.putalpha(alpha)
        strip.paste(ink, (0, 68 * i))
    strip.save(OUT / "logo-strip.webp", quality=60, alpha_quality=70, method=6)

    # ink of every glyph in a 2x3 grid, for the live renderer (src/recruit/ascii.js)
    chars = " .'`,:;-_~^\"/\\|()[]{}<>+=*!?jLJTYFVXP7oQ0gqydbpk%#@W"
    g = glyphs(chars)
    vec = [[round(float(b[y:y2, x:x + 5].mean()), 3) for y, y2 in ((0, 7), (7, 13), (13, 20))
            for x in (0, 5)] for b in g]
    top = max(map(max, vec))
    vec = [[round(v / top, 2) for v in row] for row in vec]
    (OUT / "shapes.json").write_text(json.dumps({"chars": chars, "vec": vec}, separators=(",", ":")))

    for p in sorted(OUT.glob("*.txt")):
        t = p.read_text()
        print(f"{p.name}: {max(map(len, t.splitlines()))}x{len(t.splitlines())}")


if __name__ == "__main__":
    sys.exit(main())
