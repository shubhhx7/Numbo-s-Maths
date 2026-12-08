"""
Kids GUI (CraftPix "Kids Fantasy Game GUI") preparation step.

Reads the extracted pack in raw-assets/kids-gui/png (never modifies it) and writes:
  raw-assets/kids-gui/processed/spritesheets/kidsgui.png + .xml   one packed atlas (Starling XML,
                                                                   same format as the Kenney atlases)
  raw-assets/kids-gui/processed/dom/*.png                          composited buttons for the HTML
                                                                   overlay (pause, full screen, touch)
The sheets ship without an atlas, so sprites are located by connected-component analysis and
picked by their position on the sheet. Blank button bases are made by painting out the baked-in
icon / words. scripts/prepare-assets.mjs then copies these into public/assets and the manifest.

Run (Pillow required):  python -I scripts/prepare_kids_gui.py
"""
from __future__ import annotations

import os
import sys
from collections import deque
from statistics import median

from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'raw-assets', 'kids-gui', 'png')
OUT = os.path.join(ROOT, 'raw-assets', 'kids-gui', 'processed')
ICONS = os.path.join(ROOT, 'raw-assets', 'mobile-controls', 'Sprites', 'Icons', 'Large (2_)')  # Kenney Mobile Controls
P = 2.5  # bounding boxes below are measured on a 1600 px wide preview of the 4000 px sheets


def load(name: str) -> Image.Image:
    return Image.open(os.path.join(SRC, name)).convert('RGBA')


def crop(sheet: Image.Image, box, scale: float, pad: int = 6) -> Image.Image:
    x0, y0, x1, y1 = (round(v * P) for v in box)
    im = sheet.crop((max(0, x0 - pad), max(0, y0 - pad), min(sheet.width, x1 + pad), min(sheet.height, y1 + pad)))
    # Only keep the main sprite (neighbours can poke into a padded box).
    bb = im.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox()
    if bb:
        im = im.crop(bb)
    if scale != 1:
        im = im.resize((max(1, round(im.width * scale)), max(1, round(im.height * scale))), Image.LANCZOS)
    return im


def is_gold(r, g, b, a):
    return a > 40 and r > 170 and g > 120 and b < 150 and g > 0.55 * r


def keep_largest(im: Image.Image, min_frac: float = 0.03) -> Image.Image:
    """Drop stray bits of neighbouring sprites: keep the largest opaque island and any island at
    least 3% of its size (so a sprite's own detached parts survive)."""
    w, h = im.size
    a = im.getchannel('A').load()
    seen = bytearray(w * h)
    comps: list[list] = []
    for y in range(h):
        for x in range(w):
            if seen[y * w + x] or a[x, y] <= 8:
                continue
            comp, q = [], deque([(x, y)])
            seen[y * w + x] = 1
            while q:
                cx, cy = q.popleft()
                comp.append((cx, cy))
                for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                    if 0 <= nx < w and 0 <= ny < h and not seen[ny * w + nx] and a[nx, ny] > 8:
                        seen[ny * w + nx] = 1
                        q.append((nx, ny))
            comps.append(comp)
    biggest = max((len(c) for c in comps), default=0)
    keep = Image.new('L', (w, h), 0)
    kp = keep.load()
    for comp in comps:
        if len(comp) >= biggest * min_frac:
            for x, y in comp:
                kp[x, y] = 255
    keep = keep.filter(ImageFilter.MaxFilter(3))
    out = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    out.paste(im, (0, 0), keep)
    bb = out.getchannel('A').getbbox()
    return out.crop(bb) if bb else out


def cut_circle(sheet: Image.Image, centre, radius_hint) -> Image.Image:
    """Cut a round button from a flat (opaque) mock-up: find its painted extent, mask a circle."""
    bg = sheet.getpixel((10, 10))[:3]
    cx, cy = (round(v * P) for v in centre)
    R = round(radius_hint * P * 1.25)
    win = sheet.crop((cx - R, cy - R, cx + R, cy + R)).convert('RGB')
    wp = win.load()
    m = Image.new('L', win.size, 0)
    mp = m.load()
    for y in range(win.height):
        for x in range(win.width):
            r, g, b = wp[x, y]
            if abs(r - bg[0]) + abs(g - bg[1]) + abs(b - bg[2]) > 90:
                mp[x, y] = 255
    x0, y0, x1, y1 = m.getbbox()
    d = min(x1 - x0, y1 - y0)
    ccx, ccy = (x0 + x1) / 2, (y0 + y1) / 2
    im = win.crop((round(ccx - d / 2), round(ccy - d / 2), round(ccx + d / 2), round(ccy + d / 2))).convert('RGBA')
    big = Image.new('L', (d * 4, d * 4), 0)
    ImageDraw.Draw(big).ellipse((2, 2, d * 4 - 3, d * 4 - 3), fill=255)
    im.putalpha(big.resize((d, d), Image.LANCZOS))
    return im


def synth_round(src: Image.Image, size=160) -> Image.Image:
    """A clean blank round button in the pack's style, coloured from a painted button's rim
    (light top-left, dark bottom-right, dark outline, inner rim shade and a soft highlight)."""
    import math
    w, h = src.size
    def sample(deg, r=0.8):
        a = math.radians(deg)
        x, y = w / 2 + math.cos(a) * w / 2 * r, h / 2 + math.sin(a) * h / 2 * r
        return src.getpixel((int(x), int(y)))[:3]
    light, dark = sample(225), sample(45)
    S = size * 4
    grad = Image.new('RGB', (S, S))
    gp = grad.load()
    for y in range(S):
        for x in range(S):
            t = min(1.0, max(0.0, ((x + y) / (2 * S) - 0.15) / 0.7))
            gp[x, y] = tuple(round(light[i] * (1 - t) + dark[i] * t) for i in range(3))
    out = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    m = Image.new('L', (S, S), 0)
    ImageDraw.Draw(m).ellipse((0, 0, S - 1, S - 1), fill=255)
    out.paste((40, 12, 20, 255), (0, 0), m)
    ow = round(S * 0.025)
    inner = Image.new('L', (S, S), 0)
    ImageDraw.Draw(inner).ellipse((ow, ow, S - 1 - ow, S - 1 - ow), fill=255)
    out.paste(grad, (0, 0), inner)
    # inner rim shade (lower right) and highlight crescent (upper left)
    shade = Image.new('L', (S, S), 0)
    ImageDraw.Draw(shade).ellipse((ow, ow, S - 1 - ow, S - 1 - ow), fill=110)
    ImageDraw.Draw(shade).ellipse((ow + S * 0.02, ow + S * 0.02, S - 1 - ow - S * 0.07, S - 1 - ow - S * 0.07), fill=0)
    out.paste(tuple(max(0, round(c * 0.55)) for c in dark) + (255,), (0, 0), shade.filter(ImageFilter.GaussianBlur(S * 0.01)))
    hl = Image.new('L', (S, S), 0)
    ImageDraw.Draw(hl).ellipse((S * 0.06, S * 0.05, S * 0.9, S * 0.86), fill=90)
    ImageDraw.Draw(hl).ellipse((S * 0.11, S * 0.11, S * 0.97, S * 0.97), fill=0)
    out.paste((255, 255, 255, 255), (0, 0), hl.filter(ImageFilter.GaussianBlur(S * 0.012)))
    return out.resize((size, size), Image.LANCZOS)


def blank_plank(plank: Image.Image) -> Image.Image:
    """Paint out the baked-in word on a wooden plank button: each row's cream span (between the
    wooden rims) is refilled with that row's median cream colour, then softened."""
    im = plank.copy()
    px = im.load()
    w, h = im.size
    cream = lambda r, g, b, a: a > 200 and r > 200 and g > 165 and b < 175
    region = Image.new('L', (w, h), 0)
    rp = region.load()
    for y in range(int(h * 0.1), int(h * 0.92)):
        xs = [x for x in range(int(w * 0.04), int(w * 0.96)) if cream(*px[x, y])]
        if len(xs) < w * 0.3:
            continue
        a, b = min(xs) + 2, max(xs) - 2
        col = tuple(int(median(px[x, y][i] for x in xs)) for i in range(3)) + (255,)
        for x in range(a, b + 1):
            px[x, y] = col
            rp[x, y] = 255
    blurred = im.filter(ImageFilter.GaussianBlur(2))
    im.paste(blurred, (0, 0), region.filter(ImageFilter.MinFilter(5)))
    return im

def components(sheet: Image.Image, step=4, thr=20, minpix=30):
    W, H = sheet.size
    a = sheet.getchannel('A').resize((W // step, H // step), Image.NEAREST)
    w, h = a.size
    p = a.load()
    seen = bytearray(w * h)
    out = []
    for y in range(h):
        for x in range(w):
            if seen[y * w + x] or p[x, y] <= thr:
                continue
            q = deque([(x, y)])
            seen[y * w + x] = 1
            x0 = x1 = x
            y0 = y1 = y
            n = 0
            while q:
                cx, cy = q.popleft()
                n += 1
                x0, x1, y0, y1 = min(x0, cx), max(x1, cx), min(y0, cy), max(y1, cy)
                for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                    if 0 <= nx < w and 0 <= ny < h and not seen[ny * w + nx] and p[nx, ny] > thr:
                        seen[ny * w + nx] = 1
                        q.append((nx, ny))
            if n >= minpix:
                out.append(tuple(round(v * step / P) for v in (x0, y0, x1 + 1, y1 + 1)))
    return out


def find(comps, approx, tol=14):
    """Component whose box best matches an approximate preview box (robust to small offsets)."""
    best = min(comps, key=lambda c: sum(abs(c[i] - approx[i]) for i in range(4)))
    if sum(abs(best[i] - approx[i]) for i in range(4)) > tol * 4:
        sys.exit(f'Kids GUI: could not find sprite near {approx}; has the pack changed?')
    return best


def gold_icon(path: str, size: int) -> Image.Image:
    """Recolour a white Kenney icon to the Kids GUI gold with a dark-red drop shadow."""
    ic = Image.open(path).convert('RGBA').resize((size, size), Image.LANCZOS)
    a = ic.getchannel('A')
    gold = Image.new('RGBA', ic.size, (255, 214, 82, 255))
    gold.putalpha(a)
    shadow = Image.new('RGBA', ic.size, (110, 14, 22, 200))
    shadow.putalpha(a.point(lambda v: v * 200 // 255))
    out = Image.new('RGBA', (size + 6, size + 6), (0, 0, 0, 0))
    out.alpha_composite(shadow, (3, 6))
    out.alpha_composite(gold, (3, 2))
    return out


def compose(base: Image.Image, icon: Image.Image, scale=0.5, flip=False) -> Image.Image:
    out = base.copy()
    s = round(base.width * scale)
    ic = icon.resize((s, s), Image.LANCZOS)
    if flip:
        ic = ic.transpose(Image.FLIP_LEFT_RIGHT)
    out.alpha_composite(ic, ((base.width - s) // 2, (base.height - s) // 2 - round(base.height * 0.02)))
    return out


def pack(sprites: dict[str, Image.Image], max_w=2048):
    order = sorted(sprites.items(), key=lambda kv: -kv[1].height)
    x = y = row_h = 0
    pos = {}
    for name, im in order:
        if x + im.width + 2 > max_w:
            x, y, row_h = 0, y + row_h + 2, 0
        pos[name] = (x, y)
        x += im.width + 2
        row_h = max(row_h, im.height)
    H = y + row_h
    H2 = 1
    while H2 < H:
        H2 *= 2
    atlas = Image.new('RGBA', (max_w, H2), (0, 0, 0, 0))
    for name, im in sprites.items():
        atlas.alpha_composite(im, pos[name])
    xml = ['<TextureAtlas imagePath="kidsgui.png">']
    for name in sorted(sprites):
        im = sprites[name]
        x, y = pos[name]
        xml.append(f'  <SubTexture name="{name}" x="{x}" y="{y}" width="{im.width}" height="{im.height}"/>')
    xml.append('</TextureAtlas>')
    return atlas, '\n'.join(xml) + '\n'


def main() -> None:
    if not os.path.isdir(SRC):
        sys.exit(f'Kids GUI not extracted at {SRC}. Run: node scripts/prepare-assets.mjs (it extracts Kids-GUI.zip), then this script.')
    e1, e2, menu = load('elements1.png'), load('elements2.png'), load('Main.png')
    c1, c2 = components(e1), components(e2)
    s: dict[str, Image.Image] = {}

    # Level-select mushroom houses (cap spots show 1-3 stars; wooden door = open; boarded = locked).
    for i, x in enumerate([21, 202, 382, 562, 739, 918]):
        s[f'house_{i}'] = crop(e1, find(c1, (x, 27, x + 169, 182)), 0.5)
    # (The star-rating mushroom caps are no longer used: results show three plain star slots.)
    # Round icon buttons (red with gold icons).
    rounds = {'music': (1110, 37, 1186, 112), 'music_off': (1110, 123, 1186, 197), 'sound': (1110, 210, 1186, 283), 'sound_off': (1110, 294, 1186, 370),
              'play': (1218, 189, 1307, 278), 'info': (1325, 189, 1414, 278), 'trophy': (1430, 189, 1520, 278),
              'settings': (1219, 296, 1309, 386), 'home': (1328, 296, 1418, 386), 'gift': (1437, 296, 1526, 386), 'close': (1227, 411, 1301, 485)}
    for name, box in rounds.items():
        s[f'round_{name}'] = crop(e1, find(c1, box), 0.62)
    # Colourful round buttons from the main-menu mock-up (teal, red, orange, purple), blanked.
    for name, centre in {'teal': (739, 744), 'red': (970, 744), 'orange': (1202, 744), 'purple': (1432, 744)}.items():
        im = cut_circle(menu, centre, 96)
        s[f'base_{name}'] = synth_round(im, 160)
    s['base_red_small'] = synth_round(s['round_play'], s['round_play'].width)
    # Wooden plank buttons: blank (words painted out), for any label.
    s['plank'] = blank_plank(crop(e1, find(c1, (616, 323, 834, 427)), 0.5))
    # Parchment panels with leafy corners (nine-slice) and the lock.
    s['parchment'] = crop(e2, find(c2, (1102, 24, 1310, 226)), 0.5)
    s['parchment_tall'] = crop(e2, find(c2, (1320, 26, 1574, 363)), 0.5)
    s['lock'] = crop(e2, find(c2, (1149, 245, 1250, 365)), 0.45)
    # Coins and flowers. (The half-body paint fairy is not used: it clashed with the SunnyLand pixel art.)
    s['coins'] = crop(e2, find(c2, (1160, 747, 1222, 811)), 0.5)
    s['flower'] = crop(e2, find(c2, (981, 747, 1045, 810)), 0.5)
    # Paging arrows and dots.
    s['arrow_left'] = crop(e1, find(c1, (1291, 123, 1328, 166)), 0.5)
    s['arrow_right'] = crop(e1, find(c1, (1432, 123, 1467, 165)), 0.5)
    s['dot_red'] = crop(e1, find(c1, (1331, 130, 1360, 158)), 0.5)
    s['dot_gold'] = crop(e1, find(c1, (1365, 130, 1394, 158)), 0.5)

    os.makedirs(os.path.join(OUT, 'spritesheets'), exist_ok=True)
    atlas, xml = pack(s)
    # 256-colour palette PNG: about 190 kB instead of 1.1 MB, no visible loss on this painted art.
    atlas = atlas.quantize(colors=256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.FLOYDSTEINBERG)
    atlas.save(os.path.join(OUT, 'spritesheets', 'kidsgui.png'), optimize=True)
    with open(os.path.join(OUT, 'spritesheets', 'kidsgui.xml'), 'w', encoding='utf8') as f:
        f.write(xml)

    # HTML overlay buttons (pause, full screen, touch controls) in the same red-and-gold style.
    dom = os.path.join(OUT, 'dom')
    os.makedirs(dom, exist_ok=True)
    big = s['base_red']
    for name, icon, flip, base in [('pause', 'pause', False, big), ('fullscreen', 'size_larger', False, big), ('fullscreen_exit', 'size_smaller', False, big),
                                   ('left', 'arrow', True, s['base_purple']), ('right', 'arrow', False, s['base_purple']), ('jump', 'jump', False, s['base_orange'])]:
        compose(base, gold_icon(os.path.join(ICONS, f'icon_{icon}.png'), 128), 0.5, flip).save(os.path.join(dom, f'{name}.png'), optimize=True)
    print(f'Kids GUI: {len(s)} sprites packed into a {atlas.width}x{atlas.height} atlas; 6 overlay buttons written.')


if __name__ == '__main__':
    main()
