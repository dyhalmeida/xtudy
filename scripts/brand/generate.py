"""Generate the Xtudy brand assets: symbol, logo (wordmark as outlines), icon tile, apple icon.

Run it from the repository root with a Python venv that has `fonttools brotli pillow`
installed, and with `rsvg-convert` on the PATH (`brew install librsvg`):

    python -m venv .venv-brand && .venv-brand/bin/pip install fonttools brotli pillow
    .venv-brand/bin/python scripts/brand/generate.py <geist-variable.woff2> <out-dir>

The first argument is a Geist variable `.woff2`, such as the Latin one that next/font
downloads into `.next/static/media/` (the file whose name table says "Geist", not
"Geist Mono"). The second is the output folder. It writes the SVGs, `apple-icon.png`
(180x180) and `favicon.ico` (16 and 32 px, each one rendered from `icon.svg`, not resized).

Copy the results to:

    xtudy-logo.svg, xtudy-symbol.svg -> public/brand/
    icon.svg                         -> src/app/icon.svg and public/brand/xtudy-icon.svg
    favicon.ico, apple-icon.png      -> src/app/
    apple-icon.svg                   -> public/brand/xtudy-apple-icon.svg
"""
import io
import os
import subprocess
import sys

from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from PIL import Image

FONT = sys.argv[1]
OUT = sys.argv[2]
os.makedirs(OUT, exist_ok=True)

PURPLE, GOLD, FG, WHITE = "#7b52ee", "#f5b740", "#ededf2", "#ffffff"
N = 7
GOLD_CELLS = {(4, 0), (5, 0), (6, 0), (6, 1), (6, 2)}
X_CELLS = ({(i, i) for i in range(N)} | {(i, N - 1 - i) for i in range(N)}) - GOLD_CELLS


def cells_path(cells, ox, oy, step):
    """One path of axis-aligned squares, row by row, merging horizontal runs."""
    parts = []
    for r in range(N):
        row = sorted(c for c, rr in cells if rr == r)
        run = []
        for c in row + [None]:
            if run and (c is None or c != run[-1] + 1):
                x = ox + run[0] * step
                y = oy + r * step
                w = len(run) * step
                parts.append(f"M{fmt(x)} {fmt(y)}h{fmt(w)}v{fmt(step)}h{fmt(-w)}z")
                run = []
            if c is not None:
                run.append(c)
    return "".join(parts)


def fmt(v):
    v = round(v, 2)
    return str(int(v)) if v == int(v) else str(v)


def mark(ox, oy, step, x_color, gold_color=GOLD):
    return (
        f'<path fill="{x_color}" d="{cells_path(X_CELLS, ox, oy, step)}"/>'
        f'<path fill="{gold_color}" d="{cells_path(GOLD_CELLS, ox, oy, step)}"/>'
    )


def write(name, content):
    with open(os.path.join(OUT, name), "w") as f:
        f.write(content + "\n")


# Symbol alone: 7x7 cells of 4 units.
write(
    "xtudy-symbol.svg",
    f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" role="img" aria-label="Xtudy">'
    f"{mark(0, 0, 4, FG)}</svg>",
)

# Favicon tile: 32x32, cells of 4 units with a margin of 2, so 16 px and 32 px land on whole pixels.
write(
    "icon.svg",
    f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">'
    f'<rect width="32" height="32" rx="6" fill="{PURPLE}"/>{mark(2, 2, 4, WHITE)}</svg>',
)

# Apple touch icon: square (iOS rounds it), cells of 20 px with a margin of 20, clear of the iOS corner mask.
write(
    "apple-icon.svg",
    f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 180" width="180" height="180">'
    f'<rect width="180" height="180" fill="{PURPLE}"/>{mark(20, 20, 20, WHITE)}</svg>',
)

# Logo: the symbol stands in for the X, followed by "tudy" in Geist SemiBold as outlines.
font = TTFont(FONT)
instantiateVariableFont(font, {"wght": 600}, inplace=True)
upm = font["head"].unitsPerEm
cap = font["OS/2"].sCapHeight
glyphset = font.getGlyphSet()
cmap = font.getBestCmap()
hmtx = font["hmtx"]

step = cap / N  # the symbol is exactly one cap height tall
gap = step * 0.75  # space between symbol and "t"
tracking = -0.02 * upm

pen = SVGPathPen(glyphset, ntos=lambda v: fmt(v))
bounds = BoundsPen(glyphset)
x = N * step + gap
for ch in "tudy":
    gname = cmap[ord(ch)]
    lsb = hmtx[gname][1]
    if ch == "t":
        x -= lsb  # optical start: the stem begins right after the gap
    # flip y: font units grow upwards, SVG grows downwards; baseline at y = 0
    t = (1, 0, 0, -1, x, 0)
    glyphset[gname].draw(TransformPen(pen, t))
    glyphset[gname].draw(TransformPen(bounds, t))
    x += hmtx[gname][0] + tracking
text_d = pen.getCommands()
xmin, ymin, xmax, ymax = bounds.bounds
top = min(ymin, -cap)
bottom = ymax
width = xmax
height = bottom - top
symbol = mark(0, -cap, step, FG)
write(
    "xtudy-logo.svg",
    f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 {fmt(top)} {fmt(width)} {fmt(height)}" role="img" aria-label="Xtudy">'
    f'{symbol}<path fill="{FG}" d="{text_d}"/></svg>',
)


def render(svg_name, size):
    """Rasterize one of the SVGs above to a size x size PNG with rsvg-convert."""
    png = subprocess.run(
        ["rsvg-convert", "-w", str(size), "-h", str(size), os.path.join(OUT, svg_name)],
        check=True,
        capture_output=True,
    ).stdout
    return Image.open(io.BytesIO(png)).convert("RGBA")


render("apple-icon.svg", 180).save(os.path.join(OUT, "apple-icon.png"))
# Each size is rendered on its own so the cells land on whole pixels; Pillow would resize otherwise.
icon16, icon32 = render("icon.svg", 16), render("icon.svg", 32)
icon32.save(os.path.join(OUT, "favicon.ico"), sizes=[(16, 16), (32, 32)], append_images=[icon16])
print("upm", upm, "cap", cap, "viewBox", 0, fmt(top), fmt(width), fmt(height))
