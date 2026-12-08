"""
SunnyLand (Ansimuz, CC0) preparation step.

Reads the extracted pack under raw-assets/sunnyland (never modifies it) and writes:
  raw-assets/sunnyland/processed/spritesheets/sunny.png + .xml   one packed atlas (Starling XML)
  raw-assets/sunnyland/processed/bg/{back,middle}.png           parallax layers (copied as-is)

Frames keep their native pixel size (the game scales them by whole numbers with nearest-neighbour
filtering), except terrain tiles, which are pre-scaled 4x (16 px -> the game's 64 px grid) so the
tile blitter can draw them unscaled. Frame names and sizes come from the files themselves; tile cells
are picked from the 16 px grid of environment/tileset.png.

A few tiny pickups the pack does not include (coin, counting coin, key, goal star) are drawn here as
original 16 px pixel art in the same palette, so nothing on the play field mixes art styles.

Run (Pillow required):  python -I scripts/prepare_sunnyland.py
"""
from __future__ import annotations

import os
import sys

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, 'raw-assets', 'sunnyland')
OUT = os.path.join(RAW, 'processed')
T = 16  # tileset grid
TILE_SCALE = 4


def find_assets() -> str:
    for dirpath, _dirs, files in os.walk(RAW):
        if 'processed' in dirpath.split(os.sep):
            continue
        if 'tileset.png' in files and os.path.basename(dirpath) == 'environment':
            return os.path.dirname(dirpath)
    sys.exit(f'SunnyLand not extracted under {RAW}. Run: node scripts/prepare-assets.mjs')


def load(path: str) -> Image.Image:
    return Image.open(path).convert('RGBA')


def frames_in(folder: str) -> list[str]:
    return sorted(os.path.join(folder, f) for f in os.listdir(folder) if f.lower().endswith('.png'))


# --- original 16 px pickups -------------------------------------------------------------------
COIN = [
    '....oooo....',
    '..ooyyyyoo..',
    '.oyyYYYYyyo.',
    '.oyYyyyyYyo.',
    'oyYyyWyyyYyo',
    'oyYyWyyyyYyo',
    'oyYyWyyyyYyo',
    'oyYyyyyyyYyo',
    '.oyYyyyyYyo.',
    '.oyyYYYYyyo.',
    '..ooyyyyoo..',
    '....oooo....',
]
GOLD = {'o': (122, 59, 24), 'y': (248, 197, 58), 'Y': (255, 232, 140), 'W': (255, 255, 255)}
SILVER = {'o': (40, 64, 112), 'y': (120, 200, 255), 'Y': (205, 240, 255), 'W': (255, 255, 255)}
KEY = [
    '..oooo..........',
    '.oyyyyo.........',
    'oyYooyyoooooooo.',
    'oyo..oyyyyyyyyyo',
    'oyYooyyoooooyoyo',
    '.oyyyyo.....oooo',
    '..oooo..........',
]
STAR = [
    '.......oo.......',
    '......oyyo......',
    '......oyyo......',
    '.....oyYYyo.....',
    'oooooyyYYyyooooo',
    'oyyyyyyYYyyyyyyo',
    '.oyyyyyyyyyyyyo.',
    '..oyyyWyyWyyyo..',
    '...oyyWyyWyyo...',
    '...oyyyyyyyyo...',
    '..oyyyyooyyyyo..',
    '..oyyyo..oyyyo..',
    '.oyyyo....oyyyo.',
    '.oyoo......ooyo.',
    '.oo..........oo.',
]


FLAG = [  # 16x16, pole on the left; 'p' pennant colour
    'oo..............',
    'owoooooooo......',
    'owpppppppPo.....',
    'owpPppppPPPo....',
    'owppPPpppppPo...',
    'owpppppppppo....',
    'owppppppppo.....',
    'owoooooooo......',
    'ow..............',
    'ow..............',
    'ow..............',
    'ow..............',
    'ow..............',
    'ow..............',
    'oooo............',
    'owwwo...........',
]
SPRING = [  # 16x12
    '.oooooooooooooo.',
    'oyyyyyyyyyyyyyyo',
    'oYYYYYYYYYYYYYYo',
    '.oooooooooooooo.',
    '...owwwwwwwwo...',
    '....oooooooo....',
    '...owwwwwwwwo...',
    '....oooooooo....',
    '...owwwwwwwwo...',
    '.oooooooooooooo.',
    'oYYYYYYYYYYYYYYo',
    '.oooooooooooooo.',
]
PADLOCK = [  # 12x13
    '...oooooo...',
    '..oyyyyyyo..',
    '.oyoo..ooyo.',
    '.oyo....oyo.',
    '.oyo....oyo.',
    'oooooooooooo',
    'oyYYYYYYYYyo',
    'oyYyyooyyYyo',
    'oyYyyooyyYyo',
    'oyYyyyoyyYyo',
    'oyYyyyyyyYyo',
    'oyyyyyyyyyyo',
    'oooooooooooo',
]


def scale(im: Image.Image, k: int) -> Image.Image:
    return im.resize((im.width * k, im.height * k), Image.NEAREST)


def canvas(im: Image.Image, w: int, h: int, ax='c', ay='b') -> Image.Image:
    """Place im on a w x h transparent canvas (anchored centre/bottom by default)."""
    out = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    x = (w - im.width) // 2 if ax == 'c' else 0
    y = h - im.height if ay == 'b' else (h - im.height) // 2
    out.alpha_composite(im, (x, y))
    return out


def draw(rows: list[str], pal: dict[str, tuple[int, int, int]]) -> Image.Image:
    im = Image.new('RGBA', (max(len(r) for r in rows), len(rows)), (0, 0, 0, 0))
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch in pal:
                im.putpixel((x, y), pal[ch] + (255,))
    return im


def spin(face: Image.Image) -> list[Image.Image]:
    """4-frame coin spin: full, narrow, edge, narrow (nearest-neighbour horizontal squash)."""
    w, h = face.size
    out = []
    for width in (w, max(2, w * 2 // 3), max(2, w // 4), max(2, w * 2 // 3)):
        f = Image.new('RGBA', (w, h), (0, 0, 0, 0))
        f.alpha_composite(face.resize((width, h), Image.NEAREST), ((w - width) // 2, 0))
        out.append(f)
    return out


def pack(sprites: dict[str, Image.Image], max_w=1024):
    order = sorted(sprites.items(), key=lambda kv: (-kv[1].height, kv[0]))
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
    xml = ['<TextureAtlas imagePath="sunny.png">']
    for name in sorted(sprites):
        im = sprites[name]
        px, py = pos[name]
        xml.append(f'  <SubTexture name="{name}" x="{px}" y="{py}" width="{im.width}" height="{im.height}"/>')
    xml.append('</TextureAtlas>')
    return atlas, '\n'.join(xml) + '\n'


def main() -> None:
    A = find_assets()
    s: dict[str, Image.Image] = {}

    # Fox (Numbo): 33x32 frames.
    fox = os.path.join(A, 'Characters', 'Foxy')
    for anim, folder in {'idle': 'idle', 'run': 'run', 'jump': 'jump', 'hurt': 'hurt', 'crouch': 'crouch',
                         'victory': 'Victory', 'dizzy': 'Dizzy', 'lookup': 'LookUp', 'roll': 'Roll'}.items():
        for i, f in enumerate(frames_in(os.path.join(fox, folder, 'sprites'))):
            s[f'fox_{anim}_{i}'] = load(f)

    # Friendly critters, pickups and effects.
    ch = os.path.join(A, 'Characters')
    groups = {
        'opossum': os.path.join(ch, 'Opossum', 'opossum'),
        'eagle': os.path.join(ch, 'eagle', 'Sprites', 'attack'),
        'frog_idle': os.path.join(ch, 'frog', 'Sprites', 'idle'),
        'frog_jump': os.path.join(ch, 'frog', 'Sprites', 'jump'),
        'cherry': os.path.join(A, 'Misc', 'Sunnyland items', 'Sprites', 'cherry'),
        'gem': os.path.join(A, 'Misc', 'Sunnyland items', 'Sprites', 'gem'),
        'fx_pop': os.path.join(A, 'Misc', 'Sunnyland FX', 'Sprites', 'enemy-death'),
        'fx_item': os.path.join(A, 'Misc', 'Sunnyland FX', 'Sprites', 'item-feedback'),
    }
    for name, folder in groups.items():
        for i, f in enumerate(frames_in(folder)):
            s[f'{name}_{i}'] = load(f)

    # Props at native size.
    props = os.path.join(A, 'environment', 'Props')
    for f in frames_in(props):
        s['prop_' + os.path.splitext(os.path.basename(f))[0].replace('-', '_')] = load(f)

    # Terrain tiles, pre-scaled 4x. Cells are (column, row) on the 16 px grid.
    ts = load(os.path.join(A, 'environment', 'tileset.png'))
    cells = {
        'grass_0': (1, 1), 'grass_1': (3, 1), 'grass_2': (5, 1),
        'fill': (3, 3), 'fill_0': (1, 3), 'fill_1': (5, 3), 'fill_2': (1, 5), 'fill_3': (3, 5), 'fill_4': (5, 5),
        'fill_rock': (5, 7), 'fill_pebble': (7, 7),
        'plat_l': (15, 14), 'plat_m': (17, 14), 'plat_r': (19, 14),
        'log_l': (9, 1), 'log_m': (10, 1), 'log_r': (9, 5),
        'box_tl': (15, 7), 'box_t': (17, 7), 'box_tr': (19, 7),
        'box_l': (15, 9), 'box_m': (17, 9), 'box_r': (19, 9),
        'box_bl': (15, 11), 'box_b': (17, 11), 'box_br': (19, 11),
        'tuft_0': (1, 7), 'tuft_1': (3, 7), 'vine_0': (9, 7), 'vine_1': (11, 7),
        'cave_brick': (11, 16), 'cave_vine': (11, 17), 'cave_leaf_0': (10, 18), 'cave_leaf_1': (11, 18), 'cave_dark': (21, 18),
    }
    for name, (c, r) in cells.items():
        cell = ts.crop((c * T, r * T, c * T + T, r * T + T))
        s['t_' + name] = cell.resize((T * TILE_SCALE, T * TILE_SCALE), Image.NEAREST)

    # Original pickups in the same pixel style.
    for i, f in enumerate(spin(draw(COIN, GOLD))):
        s[f'coin_{i}'] = f
    for i, f in enumerate(spin(draw(COIN, SILVER))):
        s[f'scoin_{i}'] = f
    s['key'] = draw(KEY, GOLD)
    s['star'] = draw(STAR, GOLD)

    # 'k_' frames stand in for the 64 px Kenney cells the game used for blocks, doors, switches, flags,
    # springs, signs, gates and bridges (same cell size and anchoring, whole-number pixel scales).
    P = lambda n: s['prop_' + n]
    s['k_block'] = scale(P('block'), 4)
    s['k_crate'] = scale(P('crate'), 4)
    lock = scale(P('crate'), 4)
    lock.alpha_composite(scale(draw(PADLOCK, GOLD), 4), (8, 6))
    s['k_lock'] = lock
    door, opened = scale(P('door'), 4), scale(P('door_opened'), 4)  # 88x132
    for name, im in (('k_door', door), ('k_door_open', opened)):
        s[name] = im.crop((0, 68, im.width, 132))
        s[name + '_top'] = im.crop((0, 0, im.width, 68))
        s[name + '_full'] = im
    s['k_switch'] = canvas(scale(P('crank_up'), 3), 66, 64)
    s['k_switch_pressed'] = canvas(scale(P('crank_down'), 3), 66, 64)
    # The sign's board carries a little skull emblem: paint it out with the board colour (kid-friendly).
    sign = P('sign').copy()
    board = sign.getpixel((3, 4))
    for y in range(2, 11):
        for x in range(3, 15):
            if sign.getpixel((x, y))[3] and sign.getpixel((x, y)) != board:
                sign.putpixel((x, y), board)
    s['k_sign'] = scale(sign, 4)
    red = {'o': (74, 30, 40), 'w': (232, 220, 200), 'p': (230, 72, 70), 'P': (255, 150, 120)}
    grey = {'o': (74, 30, 40), 'w': (232, 220, 200), 'p': (150, 140, 150), 'P': (190, 182, 190)}
    s['k_flag_off'] = scale(draw(FLAG, grey), 4)
    s['k_flag_a'] = scale(draw(FLAG, red), 4)
    wave = [r[:2] + r[2:].replace('P', 'p') for r in FLAG]
    wave = [r if i in (0,) or i > 7 else r[:2] + r[3:] + '.' for i, r in enumerate(wave)]
    s['k_flag_b'] = scale(draw(wave, red), 4)
    spring = draw(SPRING, {'o': (74, 30, 40), 'y': (230, 72, 70), 'Y': (170, 40, 50), 'w': (200, 200, 210)})
    s['k_spring'] = canvas(scale(spring, 4), 64, 64)
    squashed = spring.crop((0, 0, 16, 4))
    sq = Image.new('RGBA', (16, 8), (0, 0, 0, 0)); sq.alpha_composite(squashed, (0, 0)); sq.alpha_composite(spring.crop((0, 8, 16, 12)), (0, 4))
    s['k_spring_out'] = canvas(scale(spring.resize((16, 16), Image.NEAREST), 4), 64, 64)
    s['k_spring_in'] = canvas(scale(sq, 4), 64, 64)
    s['k_coin'] = canvas(scale(s['coin_0'], 4), 64, 64, ay='c')
    s['k_scoin'] = canvas(scale(s['scoin_0'], 4), 64, 64, ay='c')

    os.makedirs(os.path.join(OUT, 'spritesheets'), exist_ok=True)
    os.makedirs(os.path.join(OUT, 'bg'), exist_ok=True)
    atlas, xml = pack(s)
    atlas.save(os.path.join(OUT, 'spritesheets', 'sunny.png'), optimize=True)
    with open(os.path.join(OUT, 'spritesheets', 'sunny.xml'), 'w', encoding='utf-8') as fh:
        fh.write(xml)
    for name in ('back', 'middle'):
        load(os.path.join(A, 'environment', 'Background', f'{name}.png')).save(os.path.join(OUT, 'bg', f'{name}.png'), optimize=True)
    print(f'  sunnyland: {len(s)} frames -> {atlas.width}x{atlas.height} atlas')


if __name__ == '__main__':
    main()
