#!/usr/bin/env node
/**
 * Numbo's Math Adventure - asset preparation script.
 *
 * 1. Discovers asset packs (zip archives, extracted folders, loose audio) in the
 *    project root, ./assets-source, ./downloads, the user's Downloads folder and
 *    any directories listed in NUMBO_ASSET_DIRS (path-delimiter separated).
 * 2. Safely extracts archives into ./raw-assets/<pack-id>/ (never touching the originals),
 *    rejecting entries that would escape the extraction directory.
 * 3. Inspects every pack (file types, 3D/pixel-art detection, atlases, audio).
 * 4. Copies ONLY the selected files into ./public/assets, reads real PNG dimensions,
 *    parses XML texture atlases and OGG durations.
 * 5. Generates a typed manifest (src/data/asset-manifest/manifest.ts) and ASSET_AUDIT.md.
 *
 * Usage:  node scripts/prepare-assets.mjs [--with-unverified-music] [--force-extract]
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { unzipSync } from 'fflate';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const RAW_DIR = path.join(ROOT, 'raw-assets');
const OUT_DIR = path.join(ROOT, 'public', 'assets');
const MANIFEST_FILE = path.join(ROOT, 'src', 'data', 'asset-manifest', 'manifest.ts');
const AUDIT_FILE = path.join(ROOT, 'ASSET_AUDIT.md');

const args = new Set(process.argv.slice(2));
const WITH_UNVERIFIED_MUSIC = args.has('--with-unverified-music');
const FORCE_EXTRACT = args.has('--force-extract');

const MAX_TOTAL_UNCOMPRESSED = 600 * 1024 * 1024; // zip-bomb guard
const MAX_ENTRIES = 20000;

// ---------------------------------------------------------------------------
// Pack definitions: how to recognise each pack and what we think of its style.
// ---------------------------------------------------------------------------
const PACKS = [
  { id: 'new-platformer', label: 'Kenney New Platformer Pack', match: /new platformer pack/, role: 'secondary', expected: true,
    note: 'Since the SunnyLand integration only the HUD hearts / key icons, a fallback tile atlas and the sound effects are used; the play field (terrain, characters, critters, pickups, blocks, doors) is SunnyLand pixel art.' },
  { id: 'platformer-characters', label: 'Kenney Platformer Characters', match: /^kenney platformer characters/, role: 'excluded', expected: true,
    note: 'Human characters with limb rigs and no dark outline; different proportions from the New Platformer Pack. Includes a zombie (unsuitable). Not used.' },
  { id: 'kids-gui', label: 'CraftPix Kids Fantasy Game GUI (Kids-GUI.zip)', match: /^kids gui/, role: 'primary', expected: true,
    note: 'Primary UI design system (interface only; the play field is SunnyLand): painted wooden-plank and round buttons, parchment panels, mushroom level houses, lock, coins and flowers. The pack ships flat sheets without an atlas, so scripts/prepare_kids_gui.py cuts them into one Starling atlas (kidsgui) and composes the HTML overlay buttons.' },
  { id: 'sunnyland', label: 'SunnyLand by Ansimuz (Sunny-land-files.zip)', match: /^sunny ?land files/, role: 'primary', expected: true,
    note: 'Primary gameplay art (CC0, Luis Zuno aka Ansimuz): 16 px pixel-art terrain tileset, sky/sea and jungle parallax layers, props (trees, palms, houses, crates, signs), the fox hero used for Numbo, opossum/frog/eagle critters, gems, cherries and pick-up/pop effects. scripts/prepare_sunnyland.py packs the selected frames into one Starling atlas (sunny); terrain tiles are pre-scaled 4x to the 64 px grid. The licence ships as public-license.pdf; its CC0 statement is copied to licenses/sunnyland.txt.' },
  { id: 'sunnyland-project', label: 'SunnyLand Phaser example project (sunny-land-phaser-project.zip)', match: /sunny ?land phaser project/, role: 'excluded', expected: false,
    note: 'Example game code plus copies of the same art. Code is never run or copied; its music loop has no licence of its own, so it is not used. The art comes from Sunny-land-files.zip instead.' },
  { id: 'background-elements', label: 'Kenney Background Elements Remastered', match: /background elements/, role: 'secondary', expected: true },
  { id: 'ui-pack', label: 'Kenney UI Pack', match: /^kenney ui pack(?! space)/, role: 'secondary', expected: true },
  { id: 'ui-pack-space', label: 'Kenney UI Pack Space Expansion', match: /ui pack space/, role: 'excluded', expected: true,
    note: 'Sci-fi styled bars and crosshairs; the base UI Pack covers every need with a friendlier look. Not used.' },
  { id: 'mobile-controls', label: 'Kenney Mobile Controls', match: /mobile controls/, role: 'secondary', expected: true },
  { id: 'medals', label: 'Kenney Medals', match: /medals/, role: 'secondary', expected: true },
  { id: 'interface-sounds', label: 'Kenney Interface Sounds', match: /interface sounds/, role: 'secondary', expected: true },
  { id: 'impact-sounds', label: 'Kenney Impact Sounds', match: /impact sounds/, role: 'secondary', expected: true },
  { id: 'music-jingles', label: 'Kenney Music Jingles', match: /music jingles/, role: 'secondary', expected: true },
  { id: 'retro-sounds', label: 'Kenney Retro Sounds 1', match: /retro sounds/, role: 'secondary', expected: true,
    note: 'Not found. Jump/coin/bump sounds come from the New Platformer Pack instead.' },
  { id: 'extended-enemies', label: 'Kenney Platformer Art Extended Enemies', match: /extended enemies/, role: 'excluded', expected: true,
    note: 'Older "Platformer Art" style without dark outlines; includes ghosts/bats. The New Platformer Pack enemies are used instead.' },
  { id: 'pixel-food', label: 'Kenney Pixel Platformer Food Expansion', match: /pixel platformer food/, role: 'excluded', expected: true,
    note: '18px pixel-art tiles; incompatible with the smooth vector style. Not used.' },
  { id: 'food-kit', label: 'Kenney Food Kit', match: /food kit/, role: 'excluded', expected: true,
    note: '3D models (FBX/GLB/OBJ) with isometric renders; incompatible with a 2D flat platformer. Not used.' },
  { id: 'animated-protagonists', label: 'Kenney Animated Characters Protagonists', match: /animated characters/, role: 'excluded', expected: true,
    note: '3D rigged characters and skins (FBX/GLB); incompatible with 2D sprites. Not used.' },
  { id: 'fantasy-ruins', label: 'Fantasy Ruins Pack', match: /fantasy ruins/, role: 'excluded', expected: true,
    note: '3D ruin models (DAE/DTS) with photographic textures; incompatible with the cartoon style. Not used.' },
  { id: 'chord-mask', label: 'chord_mask_1625.mp3', match: /chord mask/, role: 'conditional', expected: true, single: true,
    note: 'Guitar Pro 8 export (ID3: "Chord Mask: 1625 in C Major"), ~114 s steady chord loop. No licence information is embedded or supplied, so it is only copied with --with-unverified-music. By default the game plays its own procedurally generated music.' },
];

// ---------------------------------------------------------------------------
// Selection: exactly which files are copied into public/assets.
// src = regex matched against the lower-cased, forward-slash relative path in the pack.
// ---------------------------------------------------------------------------
const SEL = [];
const atlas = (key, pack, base, purpose) => SEL.push({ kind: 'atlas', key, pack, src: new RegExp(`spritesheets/${base}\\.png$`), xml: new RegExp(`spritesheets/${base}\\.xml$`), dest: `atlases/${key}.png`, purpose });
const image = (key, pack, src, dest, purpose) => SEL.push({ kind: 'image', key, pack, src, dest, purpose });
const audio = (key, pack, src, dest, purpose) => SEL.push({ kind: 'audio', key, pack, src, dest, purpose });
const font = (key, pack, src, dest, purpose) => SEL.push({ kind: 'font', key, pack, src, dest, purpose });
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const file = (rel) => new RegExp(`(^|/)${esc(rel.toLowerCase())}$`);

atlas('tiles', 'new-platformer', 'spritesheet-tiles-default', 'Terrain, blocks, coins, keys, flags, switches, signs, doors, decorations (64x64 frames)');
// Kids GUI (primary UI): generated by scripts/prepare_kids_gui.py into raw-assets/kids-gui/processed.
SEL.push({ kind: 'atlas', key: 'kidsgui', pack: 'kids-gui', src: /processed\/spritesheets\/kidsgui\.png$/, xml: /processed\/spritesheets\/kidsgui\.xml$/, dest: 'atlases/kidsgui.png',
  purpose: 'Kids GUI: buttons, panels, level houses, lock, coins, flower' });
for (const name of ['pause', 'fullscreen', 'fullscreen_exit', 'left', 'right', 'jump']) {
  image(`kg-dom-${name}`, 'kids-gui', new RegExp(`processed/dom/${name}\.png$`), `kidsgui/${name}.png`, 'HTML overlay button (Kids GUI base + gold icon)');
}
// SunnyLand (primary gameplay art): generated by scripts/prepare_sunnyland.py into raw-assets/sunnyland/processed.
SEL.push({ kind: 'atlas', key: 'sunny', pack: 'sunnyland', src: /processed\/spritesheets\/sunny\.png$/, xml: /processed\/spritesheets\/sunny\.xml$/, dest: 'atlases/sunny.png',
  purpose: 'SunnyLand pixel art: fox hero, critters, gems, cherries, effects, props, terrain tiles (4x) and pixel coins/key/star' });
image('sl-back', 'sunnyland', /processed\/bg\/back\.png$/, 'sunnyland/back.png', 'Far parallax: pixel sky and sea (384x240, tiles horizontally)');
image('sl-middle', 'sunnyland', /processed\/bg\/middle\.png$/, 'sunnyland/middle.png', 'Middle parallax: jungle hills (176x368, tiles horizontally)');
// SunnyLand replaces the Kenney characters/enemies atlases, far backdrops, scenery decorations and medals:
// they are no longer copied into public/assets (see the SunnyLand selection above).

for (const c of ['yellow', 'blue', 'green', 'red', 'grey']) {
  const C = c[0].toUpperCase() + c.slice(1);
  image(`ui-btn-${c}`, 'ui-pack', file(`png/${C}/default/button_rectangle_depth_gradient.png`), `ui/btn-${c}.png`, 'Menu button (nine-slice)');
  image(`ui-round-${c}`, 'ui-pack', file(`png/${C}/default/button_round_depth_gradient.png`), `ui/round-${c}.png`, 'Round icon button');
}
image('ui-star', 'ui-pack', file('png/yellow/default/star.png'), 'ui/star.png', 'Performance star (earned)');
image('ui-star-outline', 'ui-pack', file('png/grey/default/star_outline_depth.png'), 'ui/star-outline.png', 'Performance star (not yet earned)');
// Kenney Future fonts were inspected and rejected: all-caps techno style, "<" renders tiny and
// "5"/"S" are easy to confuse - poor for 7-year-old readers. A rounded system font stack is used.

for (const name of ['direction_left', 'direction_right', 'button_circle']) {
  image(`ctl-${name}`, 'mobile-controls', new RegExp(`sprites/style b/large[^/]*/${name}\\.png$`), `controls/${name}.png`, 'Touch control button (large 2x)');
}
const ICONS = ['icon_jump', 'icon_pause', 'icon_play', 'icon_music', 'icon_music_disabled', 'icon_sound', 'icon_sound_disabled', 'icon_size_larger', 'icon_size_smaller', 'icon_arrow_rotate', 'icon_menu', 'icon_star', 'icon_lock', 'icon_checkmark', 'icon_cross', 'icon_arrow'];
for (const name of ICONS) image(`icon-${name.replace('icon_', '')}`, 'mobile-controls', new RegExp(`sprites/icons/large[^/]*/${name}\\.png$`), `icons/${name.replace('icon_', '')}.png`, 'White UI icon (large 2x)');


const NP = 'new-platformer';
audio('sfx-jump', NP, file('sounds/sfx_jump.ogg'), 'audio/jump.ogg', 'Jump');
audio('sfx-spring', NP, file('sounds/sfx_jump-high.ogg'), 'audio/spring.ogg', 'Spring bounce');
audio('sfx-coin', NP, file('sounds/sfx_coin.ogg'), 'audio/coin.ogg', 'Reward coin');
audio('sfx-gem', NP, file('sounds/sfx_gem.ogg'), 'audio/gem.ogg', 'Challenge coin / gem / key');
audio('sfx-bump', NP, file('sounds/sfx_bump.ogg'), 'audio/bump.ogg', 'Block hit');
audio('sfx-hurt', NP, file('sounds/sfx_hurt.ogg'), 'audio/hurt.ogg', 'Gentle enemy bump');
audio('sfx-magic', NP, file('sounds/sfx_magic.ogg'), 'audio/magic.ogg', 'Star / sparkle');
audio('sfx-pop', NP, file('sounds/sfx_disappear.ogg'), 'audio/pop.ogg', 'Friendly critter hops away');
audio('sfx-select', NP, file('sounds/sfx_select.ogg'), 'audio/select.ogg', 'Map selection');
audio('sfx-correct', 'interface-sounds', file('audio/confirmation_001.ogg'), 'audio/correct.ogg', 'Correct answer (rising)');
audio('sfx-try-again', 'interface-sounds', file('audio/question_004.ogg'), 'audio/try-again.ogg', 'Gentle incorrect feedback (neutral tone)');
audio('sfx-hint', 'interface-sounds', file('audio/question_002.ogg'), 'audio/hint.ogg', 'Hint appears');
audio('sfx-gate', 'interface-sounds', file('audio/open_002.ogg'), 'audio/gate.ogg', 'Gate opening (rising)');
audio('sfx-bridge', 'interface-sounds', file('audio/maximize_006.ogg'), 'audio/bridge.ogg', 'Bridge piece appears');
audio('sfx-switch', 'interface-sounds', file('audio/switch_002.ogg'), 'audio/switch.ogg', 'Floor switch press');
audio('sfx-click', 'ui-pack', file('sounds/click-b.ogg'), 'audio/click.ogg', 'Button click');
audio('sfx-land', 'impact-sounds', file('audio/footstep_grass_000.ogg'), 'audio/land.ogg', 'Soft landing');
audio('sfx-soft', 'impact-sounds', file('audio/impactSoft_medium_000.ogg'), 'audio/soft.ogg', 'Soft bonk');
audio('jingle-challenge', 'music-jingles', file('audio/pizzicato jingles/jingles_PIZZI02.ogg'), 'audio/jingle-challenge.ogg', 'Challenge solved (rising pizzicato)');
audio('jingle-checkpoint', 'music-jingles', file('audio/pizzicato jingles/jingles_PIZZI16.ogg'), 'audio/jingle-checkpoint.ogg', 'Checkpoint reached (short rising)');
audio('jingle-complete', 'music-jingles', file('audio/steel jingles/jingles_STEEL03.ogg'), 'audio/jingle-complete.ogg', 'Level complete (rising steel drum)');
audio('jingle-victory', 'music-jingles', file('audio/steel jingles/jingles_STEEL10.ogg'), 'audio/jingle-victory.ogg', 'Final victory (rising steel drum)');
audio('jingle-star', 'music-jingles', file('audio/8-bit jingles/jingles_NES12.ogg'), 'audio/jingle-star.ogg', 'Story star recovered (rising 8-bit)');
if (WITH_UNVERIFIED_MUSIC) audio('music-main', 'chord-mask', /chord_mask_1625\.mp3$/, 'audio/music-main.mp3', 'Background music (licence unverified - opt-in)');

// Animations derived from atlas frame names (only frames that really exist are used).
const ANIMATIONS = [
  // Numbo is the SunnyLand fox (frames named fox_<anim>_<i> by scripts/prepare_sunnyland.py).
  { key: 'numbo-idle', atlas: 'sunny', frames: ['fox_idle_0', 'fox_idle_1', 'fox_idle_2', 'fox_idle_3'], frameRate: 7, repeat: -1 },
  { key: 'numbo-walk', atlas: 'sunny', frames: ['fox_run_0', 'fox_run_1', 'fox_run_2', 'fox_run_3', 'fox_run_4', 'fox_run_5'], frameRate: 13, repeat: -1 },
  { key: 'numbo-jump', atlas: 'sunny', frames: ['fox_jump_0'], frameRate: 1, repeat: 0 },
  { key: 'numbo-fall', atlas: 'sunny', frames: ['fox_jump_1'], frameRate: 1, repeat: 0 },
  { key: 'numbo-hit', atlas: 'sunny', frames: ['fox_hurt_0', 'fox_hurt_1'], frameRate: 8, repeat: -1 },
  { key: 'numbo-cheer', atlas: 'sunny', frames: ['fox_victory_0', 'fox_jump_0', 'fox_victory_0', 'fox_idle_0'], frameRate: 4, repeat: -1 },
  { key: 'numbo-victory', atlas: 'sunny', frames: ['fox_victory_0'], frameRate: 1, repeat: 0 },
  { key: 'numbo-dizzy', atlas: 'sunny', frames: ['fox_dizzy_0', 'fox_dizzy_1', 'fox_dizzy_2', 'fox_dizzy_3', 'fox_dizzy_4', 'fox_dizzy_5'], frameRate: 10, repeat: -1 },
  { key: 'opossum-walk', atlas: 'sunny', frames: ['opossum_0', 'opossum_1', 'opossum_2', 'opossum_3', 'opossum_4', 'opossum_5'], frameRate: 10, repeat: -1 },
  { key: 'eagle-fly', atlas: 'sunny', frames: ['eagle_0', 'eagle_1', 'eagle_2', 'eagle_3'], frameRate: 8, repeat: -1 },
  { key: 'sl-frog-idle', atlas: 'sunny', frames: ['frog_idle_0', 'frog_idle_1', 'frog_idle_2', 'frog_idle_3'], frameRate: 6, repeat: -1 },
  { key: 'sl-frog-jump', atlas: 'sunny', frames: ['frog_jump_0', 'frog_jump_1'], frameRate: 6, repeat: 0 },
  { key: 'gem-spin', atlas: 'sunny', frames: ['gem_0', 'gem_1', 'gem_2', 'gem_3', 'gem_4'], frameRate: 10, repeat: -1 },
  { key: 'cherry-bob', atlas: 'sunny', frames: ['cherry_0', 'cherry_1', 'cherry_2', 'cherry_3', 'cherry_4', 'cherry_5', 'cherry_6'], frameRate: 10, repeat: -1 },
  { key: 'px-coin-spin', atlas: 'sunny', frames: ['coin_0', 'coin_1', 'coin_2', 'coin_3'], frameRate: 8, repeat: -1 },
  { key: 'px-scoin-spin', atlas: 'sunny', frames: ['scoin_0', 'scoin_1', 'scoin_2', 'scoin_3'], frameRate: 8, repeat: -1 },
  { key: 'fx-pop', atlas: 'sunny', frames: ['fx_pop_0', 'fx_pop_1', 'fx_pop_2', 'fx_pop_3', 'fx_pop_4', 'fx_pop_5'], frameRate: 16, repeat: 0 },
  { key: 'fx-item', atlas: 'sunny', frames: ['fx_item_0', 'fx_item_1', 'fx_item_2', 'fx_item_3'], frameRate: 16, repeat: 0 },
  { key: 'slime-walk', atlas: 'enemies', frames: ['slime_normal_walk_a', 'slime_normal_walk_b'], frameRate: 4, repeat: -1 },
  { key: 'snail-walk', atlas: 'enemies', frames: ['snail_walk_a', 'snail_walk_b'], frameRate: 3, repeat: -1 },
  { key: 'ladybug-walk', atlas: 'enemies', frames: ['ladybug_walk_a', 'ladybug_walk_b'], frameRate: 6, repeat: -1 },
  { key: 'mouse-walk', atlas: 'enemies', frames: ['mouse_walk_a', 'mouse_walk_b'], frameRate: 7, repeat: -1 },
  { key: 'bee-fly', atlas: 'enemies', frames: ['bee_a', 'bee_b'], frameRate: 10, repeat: -1 },
  { key: 'fly-fly', atlas: 'enemies', frames: ['fly_a', 'fly_b'], frameRate: 10, repeat: -1 },
  { key: 'frog-idle', atlas: 'enemies', frames: ['frog_idle', 'frog_rest'], frameRate: 1.2, repeat: -1 },
  { key: 'frog-jump', atlas: 'enemies', frames: ['frog_jump'], frameRate: 1, repeat: 0 },
  { key: 'worm-move', atlas: 'enemies', frames: ['worm_normal_move_a', 'worm_normal_move_b'], frameRate: 4, repeat: -1 },
  { key: 'flag-wave', atlas: 'sunny', frames: ['k_flag_a', 'k_flag_b'], frameRate: 4, repeat: -1 },
  { key: 'flag-yellow-wave', atlas: 'tiles', frames: ['flag_yellow_a', 'flag_yellow_b'], frameRate: 5, repeat: -1 },
  { key: 'flag-red-wave', atlas: 'tiles', frames: ['flag_red_a', 'flag_red_b'], frameRate: 5, repeat: -1 },
  { key: 'torch-burn', atlas: 'tiles', frames: ['torch_on_a', 'torch_on_b'], frameRate: 6, repeat: -1 },
  { key: 'coin-spin', atlas: 'tiles', frames: ['coin_gold', 'coin_gold_side'], frameRate: 4, repeat: -1 },
  { key: 'silver-spin', atlas: 'tiles', frames: ['coin_silver', 'coin_silver_side'], frameRate: 4, repeat: -1 },
];

// ---------------------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------------------
const norm = (s) => s.toLowerCase().replace(/\.(zip|mp3|ogg|wav)$/i, '').replace(/[_\-\s.()[\]]+/g, ' ').trim();
const rel = (p) => path.relative(ROOT, p).split(path.sep).join('/');
const displayPath = (p) => {
  const home = os.homedir();
  if (p.startsWith(ROOT)) return `<project>/${rel(p)}`;
  if (p.startsWith(home)) return `~/${path.relative(home, p).split(path.sep).join('/')}`;
  return p;
};
const ensureDir = (d) => fs.mkdirSync(d, { recursive: true });
const walk = (dir, out = []) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isSymbolicLink()) continue;
    if (e.isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
};

// Kids GUI sheets have no atlas: cut them with the Python (Pillow) step when the output is missing.
function prepareKidsGui(dir, fresh) {
  const out = path.join(dir, 'processed', 'spritesheets', 'kidsgui.png');
  if (!fresh && fs.existsSync(out)) return;
  for (const py of ['python', 'python3', 'py']) {
    const r = spawnSync(py, ['-I', path.join(ROOT, 'scripts', 'prepare_kids_gui.py')], { stdio: 'inherit' });
    if (r.status === 0) return;
    if (!r.error) break;
  }
  console.warn('  WARNING  Kids GUI could not be processed (Python 3 + Pillow needed): the game falls back to its built-in UI.');
}

// SunnyLand: pack the selected frames with Pillow and record the CC0 licence as text.
function prepareSunnyland(dir, fresh) {
  const out = path.join(dir, 'processed', 'spritesheets', 'sunny.png');
  ensureDir(path.join(dir, 'processed'));
  fs.writeFileSync(path.join(dir, 'processed', 'LICENSE.txt'), [
    'SunnyLand asset pack by Luis Zuno (Ansimuz) - https://ansimuz.itch.io',
    '',
    'From the pack public-license.pdf: "All assets included in this package are licensed under the Creative Commons Zero (CC0) license."',
    'CC0 1.0 Universal (public domain dedication): https://creativecommons.org/publicdomain/zero/1.0/',
    '',
    'Coin, counting-coin, key and goal-star pixel sprites in the same atlas are original art drawn by scripts/prepare_sunnyland.py.',
    '',
  ].join('\n'));
  if (!fresh && fs.existsSync(out)) return;
  for (const py of ['python', 'python3', 'py']) {
    const r = spawnSync(py, ['-I', path.join(ROOT, 'scripts', 'prepare_sunnyland.py')], { stdio: 'inherit' });
    if (r.status === 0) return;
    if (!r.error) break;
  }
  console.warn('  WARNING  SunnyLand could not be processed (Python 3 + Pillow needed): the game falls back to generated shapes.');
}

function pngSize(buf) {
  if (buf.length < 24 || buf.readUInt32BE(0) !== 0x89504e47) return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

function oggDuration(buf) {
  // Sample rate from the Vorbis identification header; last granule position from the final page.
  const idx = buf.indexOf(Buffer.from([0x01, 0x76, 0x6f, 0x72, 0x62, 0x69, 0x73]));
  if (idx < 0) return null;
  const rate = buf.readUInt32LE(idx + 12);
  let last = buf.lastIndexOf(Buffer.from('OggS'));
  if (last < 0 || !rate) return null;
  const granule = Number(buf.readBigUInt64LE(last + 6));
  return Math.round((granule / rate) * 1000) / 1000;
}

function parseAtlasXml(xml) {
  const frames = [];
  const re = /<SubTexture\s+name="([^"]+)"\s+x="(\d+)"\s+y="(\d+)"\s+width="(\d+)"\s+height="(\d+)"/g;
  let m;
  while ((m = re.exec(xml))) frames.push({ name: m[1], x: +m[2], y: +m[3], w: +m[4], h: +m[5] });
  return frames;
}

// ---------------------------------------------------------------------------
// 1. Discovery
// ---------------------------------------------------------------------------
function discover() {
  const dirs = [ROOT, path.join(ROOT, 'assets-source'), path.join(ROOT, 'downloads'), path.join(os.homedir(), 'Downloads')];
  if (process.env.NUMBO_ASSET_DIRS) dirs.push(...process.env.NUMBO_ASSET_DIRS.split(path.delimiter).filter(Boolean));
  const searched = [];
  const found = new Map(); // packId -> { source, type }
  for (const dir of [...new Set(dirs.map((d) => path.resolve(d)))]) {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); searched.push({ dir, ok: true }); }
    catch { searched.push({ dir, ok: false }); continue; }
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (full === RAW_DIR || e.name === 'node_modules' || e.name === 'public' || e.name.startsWith('.')) continue;
      const isZip = e.isFile() && /\.zip$/i.test(e.name);
      const isAudio = e.isFile() && /\.(mp3|ogg|wav)$/i.test(e.name);
      const isDir = e.isDirectory();
      if (!isZip && !isAudio && !isDir) continue;
      const n = norm(e.name);
      for (const pack of PACKS) {
        if (!pack.match.test(n)) continue;
        if (pack.single && !isAudio) continue;
        if (!pack.single && isAudio) continue;
        const prev = found.get(pack.id);
        // Prefer archives over folders, and project-local copies over Downloads.
        const rank = (isZip ? 2 : 1) + (full.startsWith(ROOT) ? 1 : 0);
        if (!prev || rank > prev.rank) found.set(pack.id, { source: full, type: isZip ? 'zip' : isAudio ? 'file' : 'dir', rank });
      }
    }
  }
  return { searched, found };
}

// ---------------------------------------------------------------------------
// 2. Safe extraction
// ---------------------------------------------------------------------------
function safeExtract(zipPath, dest) {
  const stat = fs.statSync(zipPath);
  const marker = path.join(dest, '.extracted.json');
  const sig = { size: stat.size, mtimeMs: Math.round(stat.mtimeMs) };
  if (!FORCE_EXTRACT && fs.existsSync(marker)) {
    try {
      const prev = JSON.parse(fs.readFileSync(marker, 'utf8'));
      if (prev.size === sig.size && prev.mtimeMs === sig.mtimeMs) return { skipped: true, rejected: prev.rejected ?? [] };
    } catch { /* re-extract */ }
  }
  fs.rmSync(dest, { recursive: true, force: true });
  ensureDir(dest);
  const rejected = [];
  let total = 0;
  let count = 0;
  const data = new Uint8Array(fs.readFileSync(zipPath));
  const files = unzipSync(data, {
    filter: (f) => {
      count += 1;
      total += f.originalSize;
      if (count > MAX_ENTRIES || total > MAX_TOTAL_UNCOMPRESSED) { rejected.push(`${f.name} (size limit)`); return false; }
      return true;
    },
  });
  const destResolved = path.resolve(dest);
  for (const [rawName, bytes] of Object.entries(files)) {
    const name = rawName.replace(/\\/g, '/');
    const parts = name.split('/').filter(Boolean);
    if (name.startsWith('/') || /^[a-zA-Z]:/.test(name) || parts.some((p) => p === '..')) { rejected.push(name); continue; }
    // Windows-safe names: replace non-ASCII and reserved characters.
    const safeParts = parts.map((p) => p.replace(/[^\x20-\x7e]/g, '_').replace(/[<>:"|?*]/g, '_'));
    const target = path.resolve(destResolved, ...safeParts);
    if (!target.startsWith(destResolved + path.sep)) { rejected.push(name); continue; }
    if (name.endsWith('/')) { ensureDir(target); continue; }
    ensureDir(path.dirname(target));
    fs.writeFileSync(target, bytes);
  }
  fs.writeFileSync(marker, JSON.stringify({ ...sig, rejected }, null, 2));
  return { skipped: false, rejected };
}

// ---------------------------------------------------------------------------
// 3. Inspection
// ---------------------------------------------------------------------------
function inspectPack(dir) {
  const files = walk(dir).filter((f) => !f.endsWith('.extracted.json'));
  const byExt = {};
  for (const f of files) { const ext = path.extname(f).slice(1).toLowerCase() || '(none)'; byExt[ext] = (byExt[ext] ?? 0) + 1; }
  const has3D = ['fbx', 'glb', 'gltf', 'obj', 'dae', 'dts'].some((e) => byExt[e]);
  const atlases = files.filter((f) => f.toLowerCase().endsWith('.xml')).map((f) => rel(f));
  // Sample tile size from up to 40 PNGs.
  const sizes = {};
  for (const f of files.filter((x) => x.toLowerCase().endsWith('.png')).slice(0, 400)) {
    const s = pngSize(fs.readFileSync(f).subarray(0, 32));
    if (s) { const k = `${s.width}x${s.height}`; sizes[k] = (sizes[k] ?? 0) + 1; }
  }
  const commonSizes = Object.entries(sizes).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${k} (${v})`);
  const license = files.find((f) => /licen[cs]e\.txt$/i.test(f)) ?? null;
  return { files, byExt, has3D, atlases, commonSizes, license };
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
function main() {
  console.log('Numbo asset preparation');
  const { searched, found } = discover();
  for (const s of searched) console.log(`  search ${s.ok ? 'ok  ' : 'skip'} ${displayPath(s.dir)}`);
  ensureDir(RAW_DIR);

  const packInfo = {};
  for (const pack of PACKS) {
    const hit = found.get(pack.id);
    if (!hit) { packInfo[pack.id] = { pack, status: 'missing' }; console.log(`  MISSING  ${pack.label}`); continue; }
    let dir = hit.source;
    let extraction = null;
    if (hit.type === 'zip') {
      dir = path.join(RAW_DIR, pack.id);
      extraction = safeExtract(hit.source, dir);
      console.log(`  ${extraction.skipped ? 'cached ' : 'extract'}  ${pack.label} <- ${displayPath(hit.source)}${extraction.rejected.length ? ` (${extraction.rejected.length} unsafe entries rejected)` : ''}`);
      if (pack.id === 'kids-gui') prepareKidsGui(dir, !extraction.skipped);
      if (pack.id === 'sunnyland') prepareSunnyland(dir, !extraction.skipped);
    } else if (hit.type === 'file') {
      console.log(`  found    ${pack.label} <- ${displayPath(hit.source)}`);
      packInfo[pack.id] = { pack, status: 'found', source: hit.source, dir: path.dirname(hit.source), single: hit.source, inspection: { byExt: { [path.extname(hit.source).slice(1)]: 1 }, has3D: false, atlases: [], commonSizes: [], license: null, files: [hit.source] } };
      continue;
    } else {
      console.log(`  folder   ${pack.label} <- ${displayPath(hit.source)}`);
    }
    packInfo[pack.id] = { pack, status: 'found', source: hit.source, dir, extraction, inspection: inspectPack(dir) };
  }

  // Clean only the generated output folder, then copy selections.
  // Keep previously transcoded MP3 fallbacks: they are re-used when no transcoder is available.
  const keptMp3 = new Map();
  const audioDir = path.join(OUT_DIR, 'audio');
  if (fs.existsSync(audioDir)) for (const f of fs.readdirSync(audioDir)) if (f.endsWith('.mp3')) keptMp3.set(f, fs.readFileSync(path.join(audioDir, f)));
  fs.rmSync(OUT_DIR, { recursive: true, force: true });
  ensureDir(OUT_DIR);
  const manifest = { atlases: {}, images: {}, audio: {}, fonts: {}, animations: {} };
  const selected = [];
  const missingSelections = [];
  const usedPacks = new Set();

  for (const s of SEL) {
    const info = packInfo[s.pack];
    if (!info || info.status !== 'found') { missingSelections.push({ ...s, reason: 'pack missing' }); continue; }
    const files = info.single ? [info.single] : info.inspection.files;
    const match = (re) => files.find((f) => re.test(path.relative(info.dir, f).split(path.sep).join('/').toLowerCase()) || re.test(path.basename(f).toLowerCase()));
    const srcFile = match(s.src);
    if (!srcFile) { missingSelections.push({ ...s, reason: 'file not found in pack' }); continue; }
    const destFile = path.join(OUT_DIR, s.dest);
    ensureDir(path.dirname(destFile));
    fs.copyFileSync(srcFile, destFile);
    usedPacks.add(s.pack);
    const buf = fs.readFileSync(destFile);
    const url = `assets/${s.dest}`;
    const entry = { key: s.key, kind: s.kind, pack: s.pack, source: path.relative(info.dir, srcFile).split(path.sep).join('/'), dest: url, bytes: buf.length, purpose: s.purpose };
    if (s.kind === 'atlas') {
      const xmlFile = match(s.xml);
      if (!xmlFile) { missingSelections.push({ ...s, reason: 'atlas xml missing' }); fs.rmSync(destFile); continue; }
      const xmlDest = destFile.replace(/\.png$/, '.xml');
      // Point the atlas XML at the renamed image.
      const xml = fs.readFileSync(xmlFile, 'utf8').replace(/imagePath="[^"]+"/, `imagePath="${path.basename(destFile)}"`);
      fs.writeFileSync(xmlDest, xml);
      const frames = parseAtlasXml(xml);
      const size = pngSize(buf);
      const sizes = [...new Set(frames.map((f) => `${f.w}x${f.h}`))];
      Object.assign(entry, { width: size.width, height: size.height, xml: url.replace(/\.png$/, '.xml'), frameCount: frames.length, frameSizes: sizes });
      manifest.atlases[s.key] = { png: url, xml: entry.xml, width: size.width, height: size.height, frameSizes: sizes, frames: frames.map((f) => f.name) };
    } else if (s.kind === 'image') {
      const size = pngSize(buf);
      Object.assign(entry, size);
      manifest.images[s.key] = { path: url, width: size.width, height: size.height };
    } else if (s.kind === 'audio') {
      const dur = url.endsWith('.ogg') ? oggDuration(buf) : null;
      entry.durationSec = dur;
      manifest.audio[s.key] = { path: url, durationSec: dur };
    } else if (s.kind === 'font') {
      manifest.fonts[s.key] = { path: url, family: s.key === 'font-future' ? 'Kenney Future' : 'Kenney Future Narrow' };
    }
    selected.push(entry);
  }

  // Optional MP3 fallbacks for browsers without Ogg Vorbis support (older iOS Safari).
  const oggFiles = Object.values(manifest.audio).filter((a) => a.path.endsWith('.ogg')).map((a) => path.join(ROOT, 'public', a.path));
  const transcode = transcodeToMp3(oggFiles);
  if (!transcode.count) {
    let restored = 0;
    for (const ogg of oggFiles) {
      const name = path.basename(ogg).replace(/\.ogg$/, '.mp3');
      if (keptMp3.has(name)) { fs.writeFileSync(path.join(path.dirname(ogg), name), keptMp3.get(name)); restored += 1; }
    }
    if (restored) transcode.note += ` Kept ${restored} existing MP3 fallbacks.`;
  }
  for (const [key, a] of Object.entries(manifest.audio)) {
    const mp3 = path.join(ROOT, 'public', a.path.replace(/\.ogg$/, '.mp3'));
    if (a.path.endsWith('.ogg') && fs.existsSync(mp3)) manifest.audio[key] = { ...a, fallback: a.path.replace(/\.ogg$/, '.mp3') };
  }

  // Animations: keep only frames present in the copied atlases.
  const droppedAnimFrames = [];
  for (const a of ANIMATIONS) {
    const at = manifest.atlases[a.atlas];
    if (!at) { droppedAnimFrames.push(`${a.key}: atlas ${a.atlas} missing (generated fallback used)`); continue; }
    const frames = a.frames.filter((f) => at.frames.includes(f));
    a.frames.filter((f) => !at.frames.includes(f)).forEach((f) => droppedAnimFrames.push(`${a.key}: frame ${f} missing`));
    if (frames.length) manifest.animations[a.key] = { atlas: a.atlas, frames, frameRate: a.frameRate, repeat: a.repeat };
  }

  // Licences for every pack we actually use.
  ensureDir(path.join(OUT_DIR, 'licenses'));
  const licenses = [];
  for (const id of usedPacks) {
    const info = packInfo[id];
    const lic = info.inspection?.license;
    if (lic) {
      fs.copyFileSync(lic, path.join(OUT_DIR, 'licenses', `${id}.txt`));
      const text = fs.readFileSync(lic, 'utf8');
      const cc0 = /Creative Commons Zero|CC0|public ?domain/i.test(text);
      licenses.push({ id, label: info.pack.label, license: cc0 ? 'CC0 1.0 (public domain)' : 'see file', file: `assets/licenses/${id}.txt` });
    } else {
      licenses.push({ id, label: info.pack.label, license: 'UNVERIFIED - no licence file', file: null });
    }
  }
  fs.writeFileSync(path.join(OUT_DIR, 'licenses', 'ATTRIBUTION.txt'),
    `Numbo's Math Adventure uses the following third-party assets:\n\n${licenses.map((l) => `- ${l.label}: ${l.license}${l.file ? ` (${l.file})` : ''}`).join('\n')}\n\nKenney assets: www.kenney.nl - thank you Kenney!\n`);

  writeManifest(manifest);
  writeAudit({ searched, packInfo, selected, missingSelections, droppedAnimFrames, licenses, manifest, transcode });
  console.log(`Audio MP3 fallbacks: ${transcode.note}`);
  const totalBytes = selected.reduce((a, s) => a + s.bytes, 0);
  console.log(`\nCopied ${selected.length} files (${(totalBytes / 1024).toFixed(0)} KB) to public/assets.`);
  if (missingSelections.length) console.log(`WARNING: ${missingSelections.length} selections missing - generated fallbacks will be used:`, missingSelections.map((m) => m.key).join(', '));
  console.log(`Manifest: ${rel(MANIFEST_FILE)}\nAudit:    ${rel(AUDIT_FILE)}`);
}

function transcodeToMp3(files) {
  if (!files.length) return { count: 0, note: 'no OGG files' };
  const candidates = [process.env.NUMBO_PYTHON, 'python', 'python3', 'py'].filter(Boolean);
  const script = path.join(__dirname, 'transcode_audio.py');
  for (const py of candidates) {
    const probe = spawnSync(py, ['-I', '-c', 'import soundfile'], { encoding: 'utf8' });
    if (probe.status !== 0) continue;
    const run = spawnSync(py, ['-I', script, ...files], { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 });
    try {
      const out = JSON.parse(run.stdout.trim().split('\n').pop());
      const ok = Object.values(out.results ?? {}).filter((v) => typeof v === 'number').length;
      return { count: ok, note: `${ok}/${files.length} created with Python (${path.basename(py)}) + soundfile` };
    } catch {
      return { count: 0, note: `transcoder failed (${run.stderr?.slice(0, 200)})` };
    }
  }
  return { count: 0, note: 'skipped - no Python with the "soundfile" package found (pip install soundfile, or set NUMBO_PYTHON). OGG only.' };
}

function writeManifest(m) {
  const header = `/* AUTO-GENERATED by scripts/prepare-assets.mjs - do not edit by hand. */\n/* eslint-disable */\n`;
  const body = `export const ASSET_MANIFEST = ${JSON.stringify(m, null, 2)} as const;\n\n` +
    `export type AtlasKey = keyof typeof ASSET_MANIFEST.atlases;\n` +
    `export type ImageKey = keyof typeof ASSET_MANIFEST.images;\n` +
    `export type AudioKey = keyof typeof ASSET_MANIFEST.audio;\n` +
    `export type AnimationKey = keyof typeof ASSET_MANIFEST.animations;\n` +
    `export type TileFrame = (typeof ASSET_MANIFEST.atlases)['tiles']['frames'][number];\n`;
  ensureDir(path.dirname(MANIFEST_FILE));
  fs.writeFileSync(MANIFEST_FILE, header + body);
}

function writeAudit({ searched, packInfo, selected, missingSelections, droppedAnimFrames, licenses, manifest, transcode }) {
  const L = [];
  L.push('# ASSET_AUDIT.md - Numbo\'s Math Adventure', '');
  L.push(`_Generated by \`npm run prepare-assets\` on ${new Date().toISOString().slice(0, 10)}. Re-run the script to refresh this file._`, '');
  L.push('## Search locations', '');
  for (const s of searched) L.push(`- ${s.ok ? 'searched' : 'not accessible / absent'}: \`${displayPath(s.dir)}\``);
  L.push('', 'Archives are extracted into `raw-assets/<pack-id>/` (git-ignored, excluded from the build). Entries with absolute paths, `..` segments or paths resolving outside the extraction folder are rejected; total size and entry count are capped. Original downloads are only read, never modified or deleted.', '');
  L.push('## Discovered packs', '', '| Pack | Status | Source | Contents | Common PNG sizes | Decision |', '|---|---|---|---|---|---|');
  for (const { pack, status, source, inspection, extraction } of Object.values(packInfo)) {
    const contents = inspection ? Object.entries(inspection.byExt).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${v} ${k}`).join(', ') : '-';
    let decision = pack.role === 'primary' ? '**Primary art style**' : pack.role === 'secondary' ? 'Used selectively (compatible flat style / audio)' : pack.role === 'conditional' ? (WITH_UNVERIFIED_MUSIC ? 'Included (opt-in flag used)' : 'Not included by default') : 'Excluded';
    if (status === 'missing') decision = 'Missing';
    if (inspection?.has3D && pack.role === 'excluded') decision += ' (3D content detected)';
    const rej = extraction?.rejected?.length ? `; ${extraction.rejected.length} unsafe entries rejected` : '';
    L.push(`| ${pack.label} | ${status}${rej} | ${source ? `\`${displayPath(source)}\`` : '-'} | ${contents} | ${inspection?.commonSizes?.join(', ') || '-'} | ${decision}${pack.note ? ` - ${pack.note}` : ''} |`);
  }
  L.push('', '## Selected files', '', `${selected.length} files copied to \`public/assets\` (${(selected.reduce((a, s) => a + s.bytes, 0) / 1024).toFixed(0)} KB).`, '');
  L.push('| Key | Kind | Pack | Source | Output | Dimensions / duration | Purpose |', '|---|---|---|---|---|---|---|');
  for (const s of selected) {
    const dim = s.kind === 'atlas' ? `${s.width}x${s.height}, ${s.frameCount} frames (${s.frameSizes.join(', ')})` : s.kind === 'image' ? `${s.width}x${s.height}` : s.kind === 'audio' ? (s.durationSec != null ? `${s.durationSec}s` : `${(s.bytes / 1024).toFixed(0)} KB`) : '-';
    L.push(`| \`${s.key}\` | ${s.kind} | ${s.pack} | \`${s.source}\` | \`${s.dest}\` | ${dim} | ${s.purpose} |`);
  }
  L.push('', '## Animations', '', '| Animation | Atlas | Frames | FPS |', '|---|---|---|---|');
  for (const [k, a] of Object.entries(manifest.animations)) L.push(`| \`${k}\` | ${a.atlas} | ${a.frames.join(', ')} | ${a.frameRate} |`);
  L.push('', 'Player sprite: 128x128 frames, visible pixels span x 22-106 and y 26-128 (feet on the frame bottom). The game scales Numbo to 0.7 and uses a forgiving 56x84 (unscaled) body.', '');
  L.push('## Licences', '', '| Pack | Licence | File |', '|---|---|---|');
  for (const l of licenses) L.push(`| ${l.label} | ${l.license} | ${l.file ? `\`${l.file}\`` : '-'} |`);
  L.push('', 'A combined attribution file is written to `public/assets/licenses/ATTRIBUTION.txt` and shipped with the build.', '');
  L.push('## Missing, incompatible and fallback assets', '');
  const missingPacks = Object.values(packInfo).filter((p) => p.status === 'missing');
  if (missingPacks.length) for (const p of missingPacks) L.push(`- **Missing pack:** ${p.pack.label}${p.pack.note ? ` - ${p.pack.note}` : ''}`);
  if (missingSelections.length) for (const m of missingSelections) L.push(`- **Missing file:** \`${m.key}\` (${m.reason}) - the game generates a fallback.`);
  if (droppedAnimFrames.length) for (const d of droppedAnimFrames) L.push(`- **Animation:** ${d}`);
  L.push('- **Font:** the UI Pack\'s Kenney Future / Future Narrow fonts were rendered and rejected for readability (all caps, a tiny "<" glyph, "5" and "S" look alike). The game uses a rounded, bold system font stack (Arial Rounded MT Bold / Trebuchet MS / Segoe UI / Roboto) with dark outlines for contrast; no font files are downloaded.');
  L.push('- **Numbers and symbols** are never images: every question, number block, counter and sign is rendered as live text (the pack\'s `hud_character_*` digit sprites are deliberately unused).');
  L.push('- **Background music:** no licensed looping music track is available (Music Jingles are 0.4-1.6 s stingers). The game synthesises gentle original background music at runtime with the Web Audio API. `chord_mask_1625.mp3` has no licence information; run `npm run prepare-assets -- --with-unverified-music` only if you hold the rights - the game then prefers it automatically.');
  L.push('- **Runtime fallbacks:** if any atlas frame or image fails to load, `AssetManager` generates a coloured placeholder texture with the same key/frame so the game stays playable. Particles, panels, the cave backdrop and the guardian\'s speech bubble are drawn with Phaser Graphics.');
  L.push(`- **Audio formats:** Kenney audio ships as Ogg Vorbis only. MP3 fallbacks for older iOS Safari: ${transcode.note}. Phaser picks the first format the browser supports.`);
  L.push('- **Excluded 3D packs** (Food Kit, Animated Characters Protagonists, Fantasy Ruins) are not converted or rendered.', '');
  fs.writeFileSync(AUDIT_FILE, L.join('\n') + '\n');
}

main();
