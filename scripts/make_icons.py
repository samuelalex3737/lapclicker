"""Draw the LapClicker logo and write every icon and launch image made from it.

    uv run --project agent python scripts/make_icons.py

The mark is original: a pointer with two rings spreading from its tip, in blue on a night
tile. This file is the one place it is drawn. It writes the web icons, the iOS launch images,
the Android launcher icons and launch images, the website's icons, both ``favicon.svg`` files
and the ``logoMark.ts`` that the two React ``Logo`` components draw from. The Windows program,
its installer and the Microsoft Store package take theirs from ``icon-512.png``.

Shapes are drawn with Pillow at high resolution, then scaled down, so edges stay smooth.
"""

from __future__ import annotations

import math
import sys
from functools import cache
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
WEB = ROOT / "web" / "public"
SITE = ROOT / "site" / "public"
ANDROID = ROOT / "web" / "android" / "app" / "src" / "main" / "res"

Point = tuple[float, float]
Colour = tuple[int, int, int]

# The drawing, in a 100 x 100 box.
NIGHT: tuple[Colour, Colour] = (
    (23, 26, 43),
    (10, 11, 20),
)  # tile, top left to bottom right
BLUE: tuple[Colour, Colour] = ((90, 209, 255), (59, 107, 255))  # mark, same direction
BACKGROUND: Colour = (7, 7, 11)  # the app's own background, #07070b
CORNER = 22.5
RIM = 0.11  # a faint light edge, so the night tile still shows on a dark screen
SHIFT = 4.2  # the mark reaches further left than right: this puts it in the middle
RING: Point = (42 + SHIFT, 40)
RINGS = ((13.0, 6.5, 1.0), (27.0, 6.0, 0.55))  # radius, line width, opacity
ARROW_AT: Point = (46 + SHIFT, 44)
ARROW_SCALE = 1.06
ARROW: tuple[Point, ...] = (
    (0, 0), (0, 34), (8.4, 26.4), (14.4, 40.4), (21.2, 37.4), (15.4, 24), (26.6, 24),
)  # fmt: skip
ARROW_ROUND = 5.0  # line width that rounds the pointer's corners
ARROW_GAP = 15.0  # line width of the space the pointer cuts out of the rings
INK: tuple[Point, Point] = ((15 + SHIFT, 13), (75 + SHIFT, 88))

WORK = 2048

# iOS launch images (portrait, device pixels) and the device-width/height/ratio they match.
SPLASHES: tuple[tuple[int, int, int, int, int], ...] = (
    (1290, 2796, 430, 932, 3),  # iPhone 15 Plus / 15 Pro Max / 14 Pro Max
    (1179, 2556, 393, 852, 3),  # iPhone 15 / 15 Pro / 14 Pro
    (1284, 2778, 428, 926, 3),  # iPhone 14 Plus / 13 Pro Max / 12 Pro Max
    (1170, 2532, 390, 844, 3),  # iPhone 14 / 13 / 12
    (1125, 2436, 375, 812, 3),  # iPhone 13 mini / 12 mini / 11 Pro / X
    (828, 1792, 414, 896, 2),  # iPhone 11 / XR
    (750, 1334, 375, 667, 2),  # iPhone SE (2nd and 3rd gen) / 8
)

# Android screen densities: name, scale, launch image (long side, short side).
DENSITIES: tuple[tuple[str, float, int, int], ...] = (
    ("mdpi", 1, 480, 320),
    ("hdpi", 1.5, 800, 480),
    ("xhdpi", 2, 1280, 720),
    ("xxhdpi", 3, 1600, 960),
    ("xxxhdpi", 4, 1920, 1280),
)


def gradient(colours: tuple[Colour, Colour], start: Point, end: Point) -> Image.Image:
    """A WORK-sized diagonal gradient; ``start`` and ``end`` are in the 100 x 100 box."""
    small = 256
    img = Image.new("RGB", (small, small))
    dx, dy = end[0] - start[0], end[1] - start[1]
    length = dx * dx + dy * dy
    for y in range(small):
        for x in range(small):
            at = (
                (x + 0.5) * 100 / small - start[0],
                (y + 0.5) * 100 / small - start[1],
            )
            t = min(1.0, max(0.0, (at[0] * dx + at[1] * dy) / length))
            r, g, b = (round(a + (b - a) * t) for a, b in zip(*colours, strict=True))
            img.putpixel((x, y), (r, g, b))
    return img.resize((WORK, WORK), Image.Resampling.BICUBIC)


def arrow_mask(line: float) -> Image.Image:
    """The pointer, grown by a round-cornered line of the given width."""
    mask = Image.new("L", (WORK, WORK), 0)
    draw = ImageDraw.Draw(mask)
    k = WORK / 100
    points = [
        ((ARROW_AT[0] + x * ARROW_SCALE) * k, (ARROW_AT[1] + y * ARROW_SCALE) * k) for x, y in ARROW
    ]
    draw.polygon(points, fill=255)
    r = line * ARROW_SCALE * k / 2
    for a, b in zip(points, points[1:] + points[:1], strict=True):
        length = math.dist(a, b)
        nx, ny = (b[1] - a[1]) / length * r, (a[0] - b[0]) / length * r
        side = [(a[0] + nx, a[1] + ny), (b[0] + nx, b[1] + ny)]
        draw.polygon([*side, (b[0] - nx, b[1] - ny), (a[0] - nx, a[1] - ny)], fill=255)
        draw.ellipse((a[0] - r, a[1] - r, a[0] + r, a[1] + r), fill=255)
    return mask


@cache
def pointer() -> Image.Image:
    """The mark alone, on nothing, WORK px wide."""
    k = WORK / 100
    rings = Image.new("L", (WORK, WORK), 0)
    draw = ImageDraw.Draw(rings)
    for radius, line, opacity in RINGS:
        r = (radius + line / 2) * k
        x, y = RING[0] * k, RING[1] * k
        draw.ellipse(
            (x - r, y - r, x + r, y + r),
            outline=round(255 * opacity),
            width=round(line * k),
        )
    rings = ImageChops.subtract(rings, arrow_mask(ARROW_GAP))
    image = gradient(BLUE, *INK).convert("RGBA")
    image.putalpha(ImageChops.lighter(rings, arrow_mask(ARROW_ROUND)))
    return image


@cache
def tile(shape: str) -> Image.Image:
    """The night background: a "rounded" tile, a "round" one, or the full "square"."""
    image = gradient(NIGHT, (0, 0), (100, 100)).convert("RGBA")
    if shape == "square":
        return image
    k = WORK / 100
    radius = WORK / 2 if shape == "round" else CORNER * k
    box = (0, 0, WORK - 1, WORK - 1)
    rim = Image.new("RGBA", (WORK, WORK), (255, 255, 255, 0))
    ImageDraw.Draw(rim).rounded_rectangle(
        box,
        radius=radius,
        outline=(255, 255, 255, round(255 * RIM)),
        width=round(1.5 * k),
    )
    image.alpha_composite(rim)
    mask = Image.new("L", (WORK, WORK), 0)
    ImageDraw.Draw(mask).rounded_rectangle(box, radius=radius, fill=255)
    image.putalpha(mask)
    return image


@cache
def placed(scale: float) -> Image.Image:
    """The mark on nothing, made smaller around the middle."""
    if scale == 1:
        return pointer()
    side = round(WORK * scale)
    image = Image.new("RGBA", (WORK, WORK), (*BLUE[1], 0))
    at = (WORK - side) // 2
    image.paste(pointer().resize((side, side), Image.Resampling.LANCZOS), (at, at))
    return image


@cache
def drawing(shape: str, scale: float) -> Image.Image:
    image = tile(shape).copy()
    image.alpha_composite(placed(scale))
    return image


def logo(size: int, shape: str = "rounded", scale: float = 1) -> Image.Image:
    """The whole logo at ``size`` px."""
    return drawing(shape, scale).resize((size, size), Image.Resampling.LANCZOS)


def splash(width: int, height: int) -> Image.Image:
    img = Image.new("RGB", (width, height), BACKGROUND)
    mark = logo(int(min(width, height) * 0.28))
    img.paste(mark, ((width - mark.width) // 2, (height - mark.height) // 2), mark)
    return img


def save(img: Image.Image, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path, compress_level=9)
    print(f"wrote {path.relative_to(ROOT).as_posix()} ({img.width}x{img.height})")


def write(text: str, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8", newline="\n")
    print(f"wrote {path.relative_to(ROOT).as_posix()}")


def hexed(colour: Colour) -> str:
    return "#{:02x}{:02x}{:02x}".format(*colour)


def num(value: float) -> str:
    return f"{value:.2f}".rstrip("0").rstrip(".")


def arrow_path() -> str:
    points = [
        f"{num(ARROW_AT[0] + x * ARROW_SCALE)} {num(ARROW_AT[1] + y * ARROW_SCALE)}"
        for x, y in ARROW
    ]
    return "M" + " L".join(points) + " Z"


def favicon() -> str:
    def stops(colours: tuple[Colour, Colour]) -> str:
        return (
            f'<stop stop-color="{hexed(colours[0])}"/>'
            f'<stop offset="1" stop-color="{hexed(colours[1])}"/>'
        )

    (x1, y1), (x2, y2) = INK
    units = 'gradientUnits="userSpaceOnUse"'
    ink = f'{units} x1="{num(x1)}" y1="{num(y1)}" x2="{num(x2)}" y2="{num(y2)}"'
    path = arrow_path()
    joined = 'stroke-linejoin="round"'
    gap = f'stroke="#000" stroke-width="{num(ARROW_GAP * ARROW_SCALE)}" {joined}'
    solid = f'stroke="url(#b)" stroke-width="{num(ARROW_ROUND * ARROW_SCALE)}" {joined}'
    edge = f'fill="none" stroke="#fff" stroke-opacity="{num(RIM)}" stroke-width="1.5"'
    inner = f'x=".75" y=".75" width="98.5" height="98.5" rx="{num(CORNER - 0.75)}"'
    rings = "\n".join(
        f'    <circle cx="{num(RING[0])}" cy="{num(RING[1])}" r="{num(radius)}"'
        f' stroke-width="{num(line)}" opacity="{num(opacity)}"/>'
        for radius, line, opacity in RINGS
    )
    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <defs>
    <linearGradient id="n" x1="0" y1="0" x2="1" y2="1">{stops(NIGHT)}</linearGradient>
    <linearGradient id="b" {ink}>{stops(BLUE)}</linearGradient>
    <mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100">
      <rect width="100" height="100" fill="#fff"/>
      <path d="{path}" {gap}/>
    </mask>
  </defs>
  <rect width="100" height="100" rx="{num(CORNER)}" fill="url(#n)"/>
  <rect {inner} {edge}/>
  <g mask="url(#m)" fill="none" stroke="url(#b)">
{rings}
  </g>
  <path d="{path}" fill="url(#b)" {solid}/>
</svg>
"""


def logo_module() -> str:
    """The numbers the React components draw with, so they can't differ from the icons."""
    (x1, y1), (x2, y2) = INK
    rings = "\n".join(
        f"    {{ r: {num(radius)}, width: {num(line)}, opacity: {num(opacity)} }},"
        for radius, line, opacity in RINGS
    )
    return f"""// Written by scripts/make_icons.py. Change the logo there, not here.
export const LOGO = {{
  night: ['{hexed(NIGHT[0])}', '{hexed(NIGHT[1])}'],
  blue: ['{hexed(BLUE[0])}', '{hexed(BLUE[1])}'],
  ink: {{ x1: {num(x1)}, y1: {num(y1)}, x2: {num(x2)}, y2: {num(y2)} }},
  corner: {num(CORNER)},
  rim: {num(RIM)},
  ring: {{ cx: {num(RING[0])}, cy: {num(RING[1])} }},
  rings: [
{rings}
  ],
  arrow: '{arrow_path()}',
  arrowRound: {num(ARROW_ROUND * ARROW_SCALE)},
  arrowGap: {num(ARROW_GAP * ARROW_SCALE)},
}} as const
"""


def android() -> None:
    for name, scale, long, short in DENSITIES:
        folder = ANDROID / f"mipmap-{name}"
        save(logo(round(48 * scale)), folder / "ic_launcher.png")
        save(logo(round(48 * scale), "round", 0.86), folder / "ic_launcher_round.png")
        # Adaptive icons are 108 wide, and phones show at least the middle 66 as a circle.
        side = round(108 * scale)
        front = placed(0.68).resize((side, side), Image.Resampling.LANCZOS)
        save(front, folder / "ic_launcher_foreground.png")
        save(splash(long, short), ANDROID / f"drawable-land-{name}" / "splash.png")
        save(splash(short, long), ANDROID / f"drawable-port-{name}" / "splash.png")
    save(splash(480, 320), ANDROID / "drawable" / "splash.png")
    write(
        f"""<?xml version="1.0" encoding="utf-8"?>
<!-- Written by scripts/make_icons.py. -->
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <gradient
        android:angle="315"
        android:endColor="{hexed(NIGHT[1])}"
        android:startColor="{hexed(NIGHT[0])}" />
</shape>
""",
        ANDROID / "drawable" / "ic_launcher_background.xml",
    )


def main() -> int:
    icons = WEB / "icons"
    save(logo(192), icons / "icon-192.png")
    save(logo(512), icons / "icon-512.png")
    # Maskable icons keep the mark inside the central 80% safe zone.
    save(logo(512, "square", 0.86), icons / "maskable-512.png")
    save(logo(180, "square", 0.94).convert("RGB"), icons / "apple-touch-icon.png")
    save(logo(32), icons / "favicon-32.png")
    for width, height, _w, _h, _ratio in SPLASHES:
        save(splash(width, height), WEB / "splash" / f"splash-{width}x{height}.png")

    save(logo(192), SITE / "icon-192.png")
    save(logo(180, "square", 0.94).convert("RGB"), SITE / "apple-touch-icon.png")
    for folder in (WEB, SITE):
        write(favicon(), folder / "favicon.svg")
    write(logo_module(), ROOT / "web" / "src" / "ui" / "logoMark.ts")
    write(logo_module(), ROOT / "site" / "src" / "logoMark.ts")
    android()
    return 0


if __name__ == "__main__":
    sys.exit(main())
