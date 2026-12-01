"""Build the static assets the renderer uses.

Run from the project root:  python3 scripts/generate_assets.py
Needs Pillow (pip install pillow).

Inputs  (assets-src/):
  texture-strip.jpg   the people-free strip of the green smoke texture (from the team post)
  logo-emblem.png     the logo emblem (tulip, crescent, book) on white — used in the post roundel
  logo-full.png       the full circular logo with the association name — used on the login page
  logo-original.jpg   the logo image as received (source for the two crops above)

Outputs (public/):
  brand/emblem.png, brand/logo-full.png        logo on white (post roundel, login fallback)
  brand/logo-{emblem,full}-transparent.png      no background — for light backgrounds (original colours)
  brand/logo-{emblem,full}-transparent-dark.png no background — for dark backgrounds (black/grey turned light)
  textures/green.jpg, textures/grey.jpg      1080 x 1920 (posts use the top 1350 px)
  masks/<shape>-post.png, masks/<shape>-story.png
      white + alpha; alpha is the soft shadow shape. The renderer fills the shape with
      either the texture or solid green. Shape geometry MUST match src/lib/render/shapes.ts.
"""
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageEnhance, ImageOps

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets-src"
OUT = ROOT / "public"

W = 1080
POST_H, STORY_H = 1350, 1920
STORY_DY = STORY_H - POST_H - 200          # bottom-anchored shapes rise 200 px in stories (safe zone)
STORY_TOP_DY = 200                         # top-anchored shapes move down to clear the top safe zone
CONGRATS_SY = (STORY_H - 200) / POST_H     # congrats oval stretches but keeps the bottom safe zone
PAD = 160


def texture():
    strip = Image.open(SRC / "texture-strip.jpg").convert("RGB").resize((W, 370), Image.LANCZOS)
    full = Image.new("RGB", (W, STORY_H))
    ramp = Image.new("L", (W, 370), 255)
    d = ImageDraw.Draw(ramp)
    overlap = 90
    for y in range(overlap):
        d.line([(0, y), (W, y)], fill=int(255 * y / overlap))
    y, i = 0, 0
    while y < STORY_H:
        tile = ImageOps.mirror(strip) if i % 2 else strip
        if i == 0:
            full.paste(tile, (0, 0))
        else:
            full.paste(tile, (0, y), ramp)
        y += 280
        i += 1
    green = ImageEnhance.Brightness(full).enhance(0.82)
    grey = ImageEnhance.Brightness(ImageOps.grayscale(green).convert("RGB")).enhance(0.75)
    (OUT / "textures").mkdir(parents=True, exist_ok=True)
    green.save(OUT / "textures/green.jpg", quality=85, optimize=True)
    grey.save(OUT / "textures/grey.jpg", quality=85, optimize=True)


def bez(p0, p1, p2, p3, tf, n=240):
    pts = []
    for k in range(n + 1):
        t = k / n
        u = 1 - t
        x = u**3 * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t**3 * p3[0]
        y = u**3 * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t**3 * p3[1]
        x, y = tf(x, y)
        pts.append((x + PAD, y + PAD))
    return pts


def mask(name, story):
    H = STORY_H if story else POST_H
    Wp, Hp = W + 2 * PAD, H + 2 * PAD
    m = Image.new("L", (Wp, Hp), 0)
    d = ImageDraw.Draw(m)
    shift = (lambda x, y: (x, y + STORY_DY)) if story else (lambda x, y: (x, y))

    def bottom(c, tf=shift):
        pts = bez(*c, tf)
        return [(0, pts[0][1])] + pts + [(Wp, pts[-1][1]), (Wp, Hp), (0, Hp)]

    def up(c, r):  # raise a curve by r px (room for larger, phone-readable text)
        return tuple((x, y - r) for x, y in c)

    # RAISE / DX values MUST match the arc offsets in src/lib/templates.ts (SHAPE_RAISE, ANNOUNCE_DX)
    blur = 30
    if name == "visit":
        d.polygon(bottom(((-120, 1110), (300, 1040), (780, 1020), (1200, 1070))), fill=255)
    elif name == "invite":
        d.polygon(bottom(up(((-120, 1240), (300, 1200), (620, 990), (1200, 820)), 90)), fill=255)
    elif name == "recap":
        blur = 26
        d.polygon(bottom(up(((-120, 1190), (300, 1160), (780, 1150), (1200, 1170)), 90)), fill=255)
    elif name == "announce":
        sy = H / POST_H
        dx = -40  # column 40 px wider
        pts = bez((650 + dx, -60), (540 + dx, 350), (540 + dx, 950), (660 + dx, 1410), lambda x, y: (x, y * sy))
        d.polygon([(pts[0][0], 0)] + pts + [(pts[-1][0], Hp), (Wp, Hp), (Wp, 0)], fill=255)
    elif name == "congrats":
        blur = 34
        sy = CONGRATS_SY if story else 1
        d.rectangle((0, 0, Wp, Hp), fill=255)
        d.ellipse((20 + PAD, -70 * sy + PAD, 1060 + PAD, (1070 - 90) * sy + PAD), fill=0)
    elif name == "eid":
        # shallower, higher bowl: room for the logo above the greeting
        d.polygon(bottom(((-120, 880), (220, 990), (860, 990), (1200, 880))), fill=255)
    elif name == "national":
        tdy = STORY_TOP_DY if story else 0
        top = bez((-120, 150), (300, 185), (780, 190), (1200, 150), lambda x, y: (x, y + tdy))
        d.polygon([(0, 0), (Wp, 0), (Wp, top[-1][1])] + list(reversed(top)) + [(0, top[0][1])], fill=255)
        d.polygon(bottom(up(((-120, 1120), (300, 1075), (780, 1065), (1200, 1095)), 40)), fill=255)
    elif name == "condolence":
        d.polygon(bottom(up(((-120, 1080), (300, 1068), (780, 1068), (1200, 1080)), 110)), fill=255)
    else:
        raise ValueError(name)

    m = m.filter(ImageFilter.GaussianBlur(blur)).crop((PAD, PAD, PAD + W, PAD + H))
    out = Image.merge("LA", (Image.new("L", (W, H), 255), m))
    (OUT / "masks").mkdir(parents=True, exist_ok=True)
    out.save(OUT / f"masks/{name}-{'story' if story else 'post'}.png", optimize=True)


def emblem():
    (OUT / "brand").mkdir(parents=True, exist_ok=True)
    Image.open(SRC / "logo-emblem.png").save(OUT / "brand/emblem.png", optimize=True)
    Image.open(SRC / "logo-full.png").save(OUT / "brand/logo-full.png", optimize=True)


def knockout(img, thr=232):
    """White background (and white holes inside letters) -> transparent, with clean anti-aliased edges.
    The book pages are light grey (min channel ~217-222), below the threshold, so they stay solid."""
    rgb = img.convert("RGB")
    r, g, b = rgb.split()
    mn = ImageChops.darker(ImageChops.darker(r, g), b)
    bg = mn.point(lambda v: 255 if v > thr else 0)
    band = ImageChops.subtract(bg.filter(ImageFilter.MaxFilter(5)), bg)
    out = []
    for (pr, pg, pb), isbg, isband in zip(rgb.get_flattened_data(), bg.get_flattened_data(), band.get_flattened_data()):
        lo, hi = min(pr, pg, pb), max(pr, pg, pb)
        if isbg:
            out.append((255, 255, 255, 0))
        elif isband or (lo > 90 and (hi - lo > 25 or pr - min(pg, pb) > 8)):
            # edge pixels and tinted JPEG fringe (pink around the red text): colour blended with white -> pull the white out
            a = min(255, int((255 - lo) * 1.1))
            if a <= 3:
                out.append((255, 255, 255, 0))
                continue
            k = 255 / a
            f = lambda c: max(0, min(255, int(round((c - (255 - a)) * k))))
            out.append((f(pr), f(pg), f(pb), a))
        else:
            out.append((pr, pg, pb, 255))
    res = Image.new("RGBA", rgb.size)
    res.putdata(out)
    return res.crop(res.getbbox())


def for_dark(img):
    """Black / grey parts -> near white so the logo reads on dark backgrounds; red and green are kept."""
    out = []
    for r, g, b, a in img.get_flattened_data():
        if a and max(r, g, b) - min(r, g, b) < 40:
            v = int(255 - (255 - (r + g + b) / 3) * 0.14)
            out.append((v, v, v, a))
        else:
            out.append((r, g, b, a))
    res = Image.new("RGBA", img.size)
    res.putdata(out)
    return res


def transparent_logos():
    src = Image.open(SRC / "logo-original.jpg").convert("RGB")
    cx, cy, R = 644.5, 918.5, 414  # the white circle in logo-original.jpg
    m = Image.new("L", src.size, 0)
    ImageDraw.Draw(m).ellipse((cx - R, cy - R, cx + R, cy + R), fill=255)
    clean = Image.composite(src, Image.new("RGB", src.size, (255, 255, 255)), m)  # drop the grey outside the circle
    full = knockout(clean.crop((300, 540, 1000, 1200)))
    emblem_t = knockout(clean.crop((480, 540, 825, 985)))
    full.save(OUT / "brand/logo-full-transparent.png", optimize=True)
    emblem_t.save(OUT / "brand/logo-emblem-transparent.png", optimize=True)
    for_dark(full).save(OUT / "brand/logo-full-transparent-dark.png", optimize=True)
    for_dark(emblem_t).save(OUT / "brand/logo-emblem-transparent-dark.png", optimize=True)


if __name__ == "__main__":
    texture()
    emblem()
    transparent_logos()
    for shape in ["visit", "invite", "recap", "announce", "congrats", "eid", "national", "condolence"]:
        mask(shape, False)
        mask(shape, True)
    print("done")
