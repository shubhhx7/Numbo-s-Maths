<div align="center">

# 🦊 Numbo's Math Adventure

**A pixel-art maths platformer for Grade 2. Jump, count, add and subtract your way across five worlds.**

![Phaser](https://img.shields.io/badge/Phaser-3.90-8c4fff?style=for-the-badge)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9_strict-3178c6?style=for-the-badge&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646cff?style=for-the-badge&logo=vite&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-106_tests-6e9f18?style=for-the-badge&logo=vitest&logoColor=white)
![Playwright](https://img.shields.io/badge/Playwright-31_e2e-2ead33?style=for-the-badge&logo=playwright&logoColor=white)
![Vercel](https://img.shields.io/badge/Deploy-Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white)

<img src="docs/screenshots/world-map.png" width="49%" alt="World map: a winding trail through forest, valley, cave, village and castle" />
<img src="docs/screenshots/gameplay.png" width="49%" alt="Numbo the fox in Addition Valley" />

[**Quick start**](#quick-start) · [**How it's built**](#how-its-built) · [**How to play**](#how-to-play) · [**The five worlds**](#the-five-worlds) · [**Architecture**](#architecture) · [**Testing**](#testing) · [**Deploy**](#deployment-vercel)

</div>

---

An original, friendly side-scrolling maths platformer for **Grade 2** learners (about 7–8 years old).
Numbo, a little fox explorer, travels through five worlds to bring the five magic **Number Stars**
back to Numberland. Every puzzle is part of the platforming: jump into answer blocks, collect exactly the
right number of coins, land on number switches, choose the right door and fix number bridges.

| | |
|---|---|
| 🎮 **Real platforming** | Coyote time, jump buffering, variable jump height, moving platforms, springs and checkpoints |
| 🧮 **Maths in the world** | 21 question kinds from counting to place value, every one generated, checked and seeded |
| 💛 **Kind by design** | Wrong answers never cost hearts, hints get gentler and more visual, and there is no game over |
| 📱 **Plays everywhere** | Desktop, tablet and phone, keyboard or touch, no letterboxing, safe-area aware |
| ♿ **Comfortable** | Calm motion mode, no flashing, keyboard menus, screen-reader announcements |
| 🚀 **Zero backend** | A static site: saves in the browser, deploys to Vercel or any static host |

Built with **Phaser 3 + TypeScript (strict) + Vite**, Arcade Physics, JSON-driven levels and LocalStorage
saves. It is a fully static site with no backend, ready for Vercel.

### Gallery

| | | |
|---|---|---|
| <img src="docs/screenshots/menu.png" alt="Main menu" /> | <img src="docs/screenshots/counting.png" alt="Counting challenge: put 2 coins back" /> | <img src="docs/screenshots/hint.png" alt="A picture hint after a wrong answer" /> |
| **Main menu** | **Counting:** "Put 2 coins back!" | **Gentle picture hints** |
| <img src="docs/screenshots/cave.png" alt="Subtraction Cave" /> | <img src="docs/screenshots/castle.png" alt="Pattern Castle" /> | <img src="docs/screenshots/results.png" alt="Level complete screen" /> |
| **Subtraction Cave** | **Pattern Castle** | **Level complete** |

---

## Quick start

```bash
npm install
npm run dev                    # http://localhost:5173
npm run dev -- --host 0.0.0.0  # test on a phone/tablet on the same Wi-Fi (use the Network URL)
npm run build                  # type-check + production build into dist/
npm run preview                # serve the production build (http://localhost:4173)
```

Other scripts:

| Command | What it does |
|---|---|
| `npm run typecheck` | TypeScript strict type check |
| `npm test` | Vitest unit tests (maths engine, level reachability, saves, rewards) |
| `npm run test:e2e` | Playwright end-to-end tests (builds, serves and plays the real game) |
| `npm run qa` | typecheck + unit tests + build + e2e |
| `npm run prepare-assets` | Re-discover, extract, select and pack the art and sound packs (SunnyLand, Kids GUI, Kenney) |

Node 18+ is required (developed with Node 24). Playwright browsers: `npx playwright install chromium`.

## How to play

| Action | Keyboard | Touch |
|---|---|---|
| Walk | ← → or A / D | Hold the arrow buttons (slide your thumb between them) |
| Jump (hold for higher) | Space, W or ↑ | Jump button (use a second thumb) |
| Pause | P or Esc | Pause button (top right) |
| Back to the last flag | Hold R for one second | Pause menu, then "Back to the flag" |
| Full screen | F | Full-screen button (top right) |
| Menus | Arrows / Tab, then Enter or Space | Tap |

Puzzles:

* **Answer blocks**: jump up into the block with the right answer (for example `12 + 5 = ?` with 15 / 17 / 19).
* **Counting coins**: collect *exactly* N blue coins, then walk to the gate. Took too many? Bump the **−1** crate to put one back.
  The question card always shows the live count and what to do next: "Collect 2 more!", "Put 1 coin back!", "Perfect!".
* **Number switches**: jump *onto* the switch with the answer (for example `18 − 6`), and the gate opens.
* **Two paths**: walk into the door with the right answer (for example, which is greater, 24 or 42?). The wrong door is just locked, never a trap.
* **Number bridge**: find the missing number (`2, 4, ?, 8, 10`) to complete the bridge.
* **Ordering**: bump the numbers from smallest to largest.
* **Friendly guardian** (Pattern Castle): answer three questions to pass.

Mistakes never cost hearts. Each wrong answer gives a gentler hint inside the question card: first a short
text hint, then a small picture (counters, groups, a number line, tens and ones, or a shape). Hearts are only lost by bumping into
critters, and losing all of them just returns Numbo to the last flag with everything collected kept.
There is no game over.

## The five worlds

| # | World | Maths | Highlights |
|---|---|---|---|
| 1 | Counting Forest | counting objects, exact counting (5 and 8), number recognition | jungle hills, pines, put-back crate, first critters |
| 2 | Addition Valley | addition within 20 (`12 + 5`), single-digit facts | open seaside with palms, answer blocks, switches, two paths |
| 3 | Subtraction Cave | subtraction (`18 − 6`), missing addends, counting back | dark cave, rocky ground, mushrooms, descending bridge |
| 4 | Number Kingdom | compare 2-digit numbers (24 vs 42), smallest, ordering, `<` `>` | village houses, moving platforms, sequence bridge |
| 5 | Pattern Castle | skip counting (2s, 5s, 10s), missing subtrahend, shapes | tree houses and boulders, `2, 4, ?, 8, 10` bridge, friendly frog guardian |

Levels unlock one after another and can always be replayed. Each completed level restores its **story
star** (5 in total). Separately, each level awards **1 to 3 performance stars**: 1 for finishing, +1 for
collecting at least half the coins, +1 for solving at least 60% of puzzles on the first try. Perfection is
never required. After all five worlds the finale shows the stars returning home and a simple learning
summary (questions per topic, first-try accuracy, strengths and "keep practising" topics).

## How it's built

Numbo is a browser game written from scratch in TypeScript on top of the Phaser engine. There is no game
editor and no backend: levels are JSON, art goes through a scripted asset pipeline, and every change is
checked by type checking, unit tests, an autopilot that plays the real game, and a screenshot matrix.

### The toolbox

| Layer | Tool | What it does here |
|---|---|---|
| Game engine | **[Phaser 3.90](https://phaser.io)** | WebGL rendering, scenes, Arcade Physics, tweens, sprite animation, input |
| Language | **TypeScript 5.9** (strict) | Every scene, system and level type is typed; `tsc --noEmit` gates every build |
| Build and dev server | **[Vite 8](https://vite.dev)** | Instant dev server with hot reload; hashed production bundles, Phaser split into its own cached chunk |
| Unit tests | **[Vitest 5](https://vitest.dev)** | Maths engine, level reachability, saves, rewards, viewport and map layout maths |
| End-to-end and visual QA | **[Playwright 1.65](https://playwright.dev)** | Plays the production build in headless Chromium with real input, at 12 screen sizes |
| Asset pipeline | **Node.js** + **fflate**, **Python 3** + **Pillow** | Finds and safely unzips the art packs, packs sprite atlases, draws the extra pixel art |
| Audio | **Web Audio API** | A small procedural music synthesiser (`MusicSynth`, a different key and tempo per world) plus sound effects (OGG with MP3 fallbacks) |
| Saves | **localStorage** | Versioned save with migration, sanitising and corrupt-save backup |
| Hosting | **[Vercel](https://vercel.com)** | Static deploy of `dist/`, long-term caching for hashed bundles |
| Art | **SunnyLand** (Ansimuz, CC0), **Kids Fantasy GUI** (CraftPix), **Kenney** (CC0) | Pixel-art world, painted interface, sounds and icons; plus original pixel art drawn in code |

### From zip files to game: the asset pipeline

The art packs are downloaded as zip files and never edited by hand. One command turns them into the few
files the game actually loads:

```mermaid
flowchart LR
    Z["Downloaded packs<br/>(SunnyLand, Kids GUI, Kenney zips)"] --> P["npm run prepare-assets<br/>scripts/prepare-assets.mjs"]
    P -->|"safe extraction<br/>(no path traversal, size limits)"| R["raw-assets/(one folder per pack)<br/>(git-ignored)"]
    R --> SL["prepare_sunnyland.py<br/>fox, critters, props, tiles,<br/>original coins / key / flag"]
    R --> KG["prepare_kids_gui.py<br/>buttons, panels, stars"]
    SL --> A["public/assets/<br/>sunny atlas (1024 x 1024)"]
    KG --> A2["public/assets/<br/>kidsgui atlas"]
    P --> M["manifest.ts (typed)<br/>+ ASSET_AUDIT.md"]
    A --> G(("Game"))
    A2 --> G
    M --> G
```

* **Discovery:** the script looks for the known packs in the project folder, `assets-source/`, `downloads/`
  and `~/Downloads`, and judges each one (pixel art for the play field, painted art for the interface).
* **Atlases:** SunnyLand's 16 px art is packed into one atlas with terrain pre-scaled 4x, so tiles draw 1:1
  on the 64 px grid. Pieces the pack lacks (coins, key, flag, spring, padlock) are drawn as original 16 px
  pixel art in its palette.
* **Manifest:** a typed `manifest.ts` lists every texture, frame and animation, so a typo is a compile error.
  `ASSET_AUDIT.md` records which file was used, which was skipped, and why.
* **At runtime** some art is generated directly in code: the world map's meadow, trail, castle, cave and
  valley (`src/ui/mapArt.ts`), the water, and a labelled placeholder for any frame that is ever missing.

### How the game runs

```mermaid
flowchart LR
    Boot --> Loading --> Menu["Main menu"]
    Menu -->|"first play"| Intro["Story intro"]
    Menu --> Map["World map"]
    Intro --> Map
    Map --> Game["Game + HUD"]
    Game <-->|"P / Esc"| Pause
    Game --> Results["Level complete"]
    Results -->|"Next level / Play again"| Game
    Results --> Map
    Map -->|"all 5 stars"| Final["Finale + learning summary"]
```

The code is layered, and each layer only talks to the one below it:

| Layer | Folder | Job |
|---|---|---|
| **Data** | `src/data/levels/*.json` | Each level is a list of segments: `flat`, `gap`, `stairs`, `moving`, `spring`, `checkpoint`, `challenge`, `goal`… |
| **Systems** | `src/systems/` | Maths engine, level builder and validator, saves, rewards, audio, input, responsive sizing |
| **Entities** | `src/entities/` | Numbo, critters, coins, answer blocks, switches, doors, gates, moving platforms |
| **Mechanics** | `src/mechanics/` | One class per puzzle type, all sharing a `Challenge` base: enter → answer → solve → the gate opens |
| **Scenes** | `src/scenes/` | Screens: menu, world map, game, HUD, pause, results, finale |
| **UI kit** | `src/ui/` | Design tokens, buttons with keyboard navigation, the layout and overlap audit, map layout |

A level is written like this, and the builder turns it into a tile grid, entities and puzzle geometry:

```json
{ "t": "flat", "len": 6, "coins": 3 },
{ "t": "gap", "width": 2 },
{ "t": "challenge", "c": { "kind": "blocks", "question": { "kind": "add", "max": 20,
  "fixed": { "a": 12, "b": 5, "options": [15, 17, 19] } } } },
{ "t": "checkpoint" },
{ "t": "moving", "axis": "x", "width": 6 }
```

Before a level ever reaches a player, `LevelValidator` proves that the goal, every challenge and every coin
can be reached with Numbo's real jump arc, and the `MathEngine` generates thousands of seeded questions to
prove each has exactly one right answer among unique options.

### The development workflow

Every feature goes through the same loop, and nothing is called done until the whole loop is green:

```mermaid
flowchart LR
    A["Change code,<br/>levels or art"] --> B["npm run typecheck"]
    B --> C["npm test<br/>(Vitest)"]
    C --> D["npm run build"]
    D --> E["npm run test:e2e<br/>(Playwright autopilot)"]
    E --> F["screenshots.mjs<br/>11 resolutions + overlap audit"]
    F --> G["Look at every<br/>screenshot"]
    G -->|"issue found"| A
    G -->|"all clean"| H["Before / after<br/>comparisons"]
    H --> I["Deploy to Vercel"]
```

1. **Develop** with `npm run dev`: Vite reloads the browser on save. In test mode, `?test=1&level=3` jumps
   straight into a level and `?test=1&scene=WorldMap` opens a screen (test mode also exposes the test hooks).
2. **Type check and unit test.** Strict TypeScript catches wiring mistakes; Vitest covers the maths engine,
   level reachability, saves, rewards, the counting status and the layout maths.
3. **Play it automatically.** Playwright builds and serves the production game, then an autopilot finishes
   all five levels through the real physics and collision code, solving every puzzle along the way.
4. **Look at it.** `scripts/screenshots.mjs` captures every screen (menus, each level, every counting state,
   hints, results, the map in three progress states) at 11 resolutions, from a 1920x1080 monitor down to a
   640x360 phone. A built-in layout audit (`window.__layoutAudit()`) reports any overlapping or off-screen
   interface element, and the world map checks its own composition (trail, landmarks, Numbo).
5. **Compare.** Visual changes come with side-by-side before / after images in `docs/`.
6. **Ship.** `npm run qa` runs the whole chain in one go; Vercel deploys the static `dist/` folder.

### Design rules the code enforces

* **No fixed coordinates.** Every screen lays itself out from the live screen size and safe area, and rebuilds
  when the size changes. `bh()` keeps every touch target at least 46 CSS px.
* **Crisp pixel art.** SunnyLand art is drawn only at whole-number scales with nearest-neighbour filtering;
  the painted interface keeps smooth filtering.
* **One source of truth.** For example, the coin counter and its hint both come from `countingStatus()`,
  so they can never disagree.
* **Kind feedback.** Mistakes trigger hints, never penalties; nothing flashes; Calm mode stops all motion.

---

## Architecture

```
src/
  main.ts                 Phaser game config (responsive size, Arcade physics) and services
  config/                 GameConfig (physics feel, depths, colours), themes per world
  data/levels/*.json      Five JSON level definitions (segments + challenge specs)
  data/asset-manifest/    Generated, typed asset manifest (do not edit by hand)
  types/                  math.ts (questions, hints), level.ts (segments, layout)
  systems/
    MathEngine.ts         Seeded question generator + validator (unique options, hints, visuals)
    LevelBuilder.ts       JSON segments -> tile grid, entities and challenge geometry
    LevelValidator.ts     Reachability check using the real jump envelope
    ProgressManager.ts    Versioned LocalStorage save: migration, sanitising, corrupt-save backup
    RewardManager.ts      1-3 performance stars with friendly reasons
    AudioManager.ts       SFX with overlap protection, procedural music (MusicSynth), toggles
    InputManager.ts       Keyboard + touch + autopilot input, jump buffer, hold-R restart
    ResponsiveManager.ts  Game size fitting, fullscreen / orientation lock attempts, rotate overlay
    viewport.ts           computeGameSize(): the responsive "expand" sizing rule (unit tested)
    AssetManager.ts       Loads the manifest, builds animations, generated textures, fallbacks
  entities/               Player, Enemy, Collectible, AnswerBlock, Gate, NumberSwitch, Door, ...
  mechanics/              One class per puzzle type, all implementing a common Challenge base
  scenes/                 Boot, Loading, MainMenu, Intro, WorldMap, HowToPlay, Game, HUD, Pause, Results, Final
  ui/                     Design tokens (theme.ts), layout helpers + overlap audit (layout.ts), buttons with
                          keyboard navigation, panels/text, hint visuals, DOM touch controls,
                          world map layout (mapLayout.ts), map pixel art (mapArt.ts), LevelNode
scripts/
  prepare-assets.mjs      Asset discovery, safe extraction, selection, manifest + ASSET_AUDIT.md
  transcode_audio.py      Optional OGG -> MP3 fallbacks for iOS Safari
tests/
  unit/                   Vitest
  e2e/                    Playwright
```

Key design points:

* **Platformer feel**: acceleration-based running, coyote time (120 ms), jump buffering (150 ms),
  variable jump height, camera deadzone with smoothing, one-way platforms, moving platforms that carry
  Numbo, springs, checkpoints and gentle knock-back.
* **Puzzles are part of the level**: each challenge owns its blocks, switches, doors or bridge planks and
  a gate that physically blocks the path until it is solved. Full-height gates cannot be jumped over.
  Bumping, landing and door checks have cooldowns, so one action can never count twice.
* **Maths engine**: deterministic (seeded), so tests can generate thousands of questions. Every question
  has exactly one correct option, unique options, no negative results, two progressive hints and a
  visual model. The fixed examples from the brief (`12 + 5`, `18 − 6`, 24 vs 42, `2, 4, ?, 8, 10`, exactly
  8 coins) are used on a level's first play; replays get fresh questions and avoid recent repeats.
* **Levels are data**: segments (flat, gap, stairs, platforms, moving, spring, bonus, checkpoint, challenge,
  goal) are assembled into a grid by `LevelBuilder`, then `LevelValidator` proves that the goal, every
  challenge and every coin can be reached with Numbo's real jump envelope.
* **HUD and game talk through an event bus**, and questions and feedback are also sent to an `aria-live`
  region for screen readers.

## Responsive and mobile behaviour

* **No letterboxing.** The game keeps a base of 1280x720 game pixels and grows in one dimension to match the
  screen's shape (`src/systems/viewport.ts`): a 19.5:9 phone gets a 1558x720 game (more of the level is
  visible), a 4:3 iPad gets 1280x960 (more sky). The canvas is then scaled uniformly, so it covers the whole
  screen and nothing is stretched. Very unusual shapes (narrower than 1.25:1 or wider than 2.4:1) are centred
  on a sky-coloured page background.
* Every screen lays out from the live size and safe area (`src/ui/layout.ts`) and rebuilds when the size
  changes (rotation, window resize, full screen). Gameplay is never restarted: the camera and background
  refit, and the HUD redraws with the current question.
* In levels, the camera is anchored to the bottom of the world, so taller screens show extra sky, never empty
  space below the ground.
* On touch devices every Phaser button is at least 46 CSS px tall (`bh()` / `minTouch()`).
* The HUD keeps the top-right corner clear for the pause and full-screen buttons. The question panel moves into
  the top row when it fits between the status pill and those buttons, otherwise it sits just below them. The
  picture hint sits in the free space between the touch controls.
* The page never scrolls or zooms (`100dvh`, `--app-height` from `visualViewport`, `touch-action: none`).
* DOM touch controls (64–120 CSS px, always at least 48 px) respect `env(safe-area-inset-*)`. Multitouch is
  supported: you can walk and jump at the same time, slide between left and right, and buttons never stick
  (they are released on blur or when the tab is hidden).
* **Play** (on touch devices) tries fullscreen and a landscape orientation lock. Both are optional; every
  refusal (for example on iPhone Safari) is handled silently.
* In portrait on phones (and on any touch device during gameplay) a friendly "turn your device" screen
  pauses the game.
* The game pauses when the tab is hidden or the window loses focus. It never resumes on its own over a pause
  the player chose, and rotating back only resumes if the player had not paused.

## Visual design system

Two art systems, each with one job:

* **SunnyLand (Ansimuz, CC0) is the play field.** Terrain, floating ledges and logs, the sky-and-sea and
  jungle parallax layers, trees, palms, houses, crates, signs, doors, the critters (opossum, eagle, frog
  guardian), pick-up and "pop" effects, and **Numbo himself: the SunnyLand fox** (idle, run, jump, hurt
  and victory animations), used in the levels, menus, story, results and finale.
* **Kids GUI (CraftPix) is the interface**: wooden plank and round buttons, parchment dialogs, the round level
  markers and name plates on the world map, and the HTML pause / full-screen / touch buttons. In the levels the HUD is kept
  slim (cream cards with a thin wooden edge) so it never dominates the play field.

**Pixel art rules.** SunnyLand is 16 px art. It is drawn only at whole-number scales with nearest-neighbour
filtering (per texture, so the painted Kids GUI stays smooth): characters, critters, pickups and props at
3x, terrain at 4x (16 px tiles to the 64 px grid, pre-scaled once so the tile blitter draws them 1:1), the
parallax layers at the smallest whole scale that covers the screen. No colour filters are applied to the
SunnyLand art. The pack has no coins, key, flag or spring, so those few pieces are drawn as original 16 px
pixel art in the same palette by `scripts/prepare_sunnyland.py`, which also packs everything into one
1024x1024 atlas (`sunny`, 161 frames). Old Kenney tile names used by entity code (blocks, doors, switches,
gates, bridges, platforms) are mapped to the SunnyLand pieces in `AssetManager.frame`.

**Each world has its own look** from the same tileset: jungle hills and pines (Counting Forest), open sea
and palms (Addition Valley), the dark cave with rocky ground and mushrooms (Subtraction Cave), village
houses (Number Kingdom) and tree houses with boulders (Pattern Castle).

**World map** (`WorldMapScene`): one connected island landscape, back to front: sky with SunnyLand's clouds
and sea, soft distant hills, a rolling meadow, then a sandy trail that winds from the forest down into the
valley, up to the cave, down to the village and up to the castle. Levels 1, 3 and 5 stand on raised hills,
levels 2 and 4 down in the meadow. Each level has a landmark standing on the ground (a big tree with bushes;
two hills with a stream; a rocky cave entrance with crystals; a cottage; a castle with flags and stars), a
slim name plate with the best reward stars, and a round marker on the trail (`LevelNode`: number, green when
completed, a glow on the level to play next, a padlock when locked, a small star badge once the magic
number star is found). Trail sections to locked levels are drawn as stepping stones. Numbo waits beside the
level to play and walks to another open level when it is chosen with the keyboard or pointer. The meadow,
trail, castle, cave and valley are drawn in SunnyLand's palette at one texel per art pixel
(`src/ui/mapArt.ts`) and shown, like the SunnyLand props, at a whole-number scale (3x, 2x or, on the
smallest phones, 1x: decoration shrinks before the level names or touch targets do). The positions come from
`src/ui/mapLayout.ts`, a pure function of the safe area that checks itself: no trail under a name plate or
landmark, no overlaps, nothing under the Celebrate button; the scene uses the largest pixel scale whose
layout is clean and rebuilds it on every resize or full-screen change.

**HUD** (`HUDScene`):

| Where | What |
|---|---|
| Top left | Hearts, coins, challenge progress (one slim card) |
| Top centre | The question card, only while a challenge is active |
| Top right | Pause and full screen (HTML buttons) |
| Bottom left / right | Touch move / jump (touch devices) |

The question card is sized from its rendered text: 30-45 % of the screen width on desktop (up to 56 % on
phones, where the text is scaled to stay at least ~16 CSS px), as tall as its content. It holds the
question, a progress badge (e.g. `3 / 5`), one short status or hint line and, after a second wrong try, a
small picture hint. If it does not fit between the status card and the corner buttons it moves to a row
below them. The camera's lower edge follows the ground near Numbo (about 1.6 tiles of earth on screen), so
most of the screen is play space and the HUD sits over open sky.

**Counting challenges** have one source of truth: `countingStatus(collected, target)` in
`src/mechanics/countingStatus.ts` gives the counter, the message and its colour, and it is re-evaluated
immediately after every collect and put-back. The counter and the message can no longer disagree.

**Level complete** shows, top to bottom: "Level Complete!", three equal star slots (gold when earned, muted
when not; stars pop in with a few sparks), one message ("Amazing work, Numbo!"), then three stats that keep
"maths challenges completed" separate from "answers right first try", and finally the buttons: **Next Level**
(primary), **Play Again** and **Map** (secondary, same height). If the row is too wide the buttons wrap to
two rows. The fox stands beside the card in its victory pose.

Layout tokens live in `src/ui/theme.ts` (spacing 8 / 16 / 24 / 32 / 48 game px with a 24 px edge margin plus
safe-area insets; a display / title / heading / body / small / caption type scale; hero / large / medium /
small / icon button sizes). Motion is limited to slow tweens and sprite animations: no flashing and no
screen shake, and **Calm mode** stops it.

To check layouts after a change, run `node scripts/screenshots.mjs http://localhost:4173 screenshots`
against `npm run preview`. It captures every screen at 11 resolutions and prints any overlaps the audit finds.

## Accessibility and comfort

* Large rounded text with outlines, high contrast and big touch targets.
* **Calm motion** setting (also follows `prefers-reduced-motion`): turns off bobbing, spinning, confetti,
  squash effects and background drift. The game has no flashing effects: even the "just got bumped"
  state is a slow fade, not a blink.
* All menus work with the keyboard (arrows / Tab + Enter / Space) and show a visible focus ring.
* Separate **music** and **sound effect** toggles, saved between sessions. Audio only starts after the
  first tap, click or key press, and sounds are throttled so they never pile up.

## Assets

The play-field art is **SunnyLand by Luis Zuno (Ansimuz)** (`Sunny-land-files.zip`, CC0 according to the
pack's `public-license.pdf`; recorded in `public/assets/licenses/sunnyland.txt`). The UI art comes from the
**CraftPix Kids Fantasy Game GUI** (`Kids-GUI.zip`, CraftPix file licence: https://craftpix.net/file-licenses/,
copied to `public/assets/licenses/kids-gui.txt`). Sounds, HUD hearts and UI icons come from Kenney packs (CC0).
The SunnyLand Phaser example project (`sunny-land-phaser-project.zip`) is detected but not used: its code is
never run, and its music loop has no licence of its own. Everything is discovered automatically by
`npm run prepare-assets`.

1. It searches the project folder, `assets-source/`, `downloads/` and `~/Downloads` for the known packs.
2. It extracts each archive safely into `raw-assets/<pack>/` (path traversal, absolute paths and oversized
   archives are rejected). The original downloads are never modified.
3. It inspects the contents (sizes, formats, 3D content) and judges compatibility with the SunnyLand
   pixel-art play field and the Kids GUI interface. `scripts/prepare_sunnyland.py` and
   `scripts/prepare_kids_gui.py` (Python 3 + Pillow) pack those two into atlases.
4. It copies only the files the game uses into `public/assets/`, builds atlases, writes the typed
   manifest `src/data/asset-manifest/manifest.ts` and documents every decision in **ASSET_AUDIT.md**.
5. With Python and `soundfile` available (set `NUMBO_PYTHON` to choose the interpreter) it adds MP3
   fallbacks for iOS Safari.

Raw archives, extraction folders and unused files are git-ignored and excluded from the build (`dist/`
contains about 1 MB of assets). If a frame is ever missing at runtime, a labelled placeholder is generated
so the game keeps working.

The music is generated live by a small WebAudio synthesiser (`MusicSynth`), with a different key, tempo
and mode per world. The unlicensed `chord_mask_1625.mp3` found in the downloads is **not** included unless
you run `npm run prepare-assets -- --with-unverified-music` (see ASSET_AUDIT.md).

## Saves

Progress lives in `localStorage` under `numbo-math-adventure-save` (versioned, currently v2):

* Older saves are migrated, and unknown or invalid values are sanitised.
* A corrupted save is copied to `…-corrupt` and the game starts fresh with a friendly message.
* A save from a newer version is kept as `…-backup`.
* If storage is unavailable (private mode), the game runs with an in-memory save.

Grown-ups can erase progress from **How to play → Grown-ups: start over** (with confirmation).

## Testing

`npm test` (Vitest) covers:

* thousands of seeded questions for every question kind (unique options, exactly one correct answer,
  ranges, no negatives, hints and visuals present);
* the fixed examples from the brief;
* every level's reachability (goal, challenges and all coins) with the real jump envelope, plus negative
  tests that prove the validator catches impossible gaps;
* save migration, corruption handling and the reward rules.

`npm run test:e2e` (Playwright) builds the game, serves it and checks:

* the menu → story → level flow and keyboard menu navigation;
* that **all five levels can be completed** by an autopilot that solves each puzzle through the real physics
  and collision code, the full campaign through to the finale, and the saves along the way;
* the controls, wrong answers (no hearts lost, progressive hints), the put-back mechanic, pause / resume,
  pause on a hidden tab, the restart and level-select menus, a corrupted save and the audio toggles;
* responsive layouts at 1920x1080, 1366x768, 1280x720, 1024x768, 1180x820, 768x1024, 844x390, 915x412, 667x375,
  640x360, 390x844 and 360x640, including an automated overlap audit (`window.__layoutAudit()` in test mode):
  no scrolling, the canvas fits with the correct aspect, touch buttons are at least 48 px and inside the
  screen, touch walking and jumping work, the rotate overlay pauses in portrait and resumes in landscape,
  and a pause the player chose is kept when rotating back.

Screenshots are written to `test-results/`.

> On Windows the e2e config enables the GPU for headless Chromium (`--use-angle=d3d11`). With software
> WebGL the game runs at only a few frames per second there, which slows down the physics tests.

### Latest results (8 December 2026, SunnyLand integration and world map redesign; Windows 11, Node 24, Playwright Chromium headless with GPU)

| Step | Result |
|---|---|
| `npm run typecheck` | passed, 0 errors (strict) |
| `npm test` | **106 / 106 passed** (6 files), including the world map layout at five screen shapes (connected trail, no overlaps, Celebrate button kept clear), the counting status (one source of truth for counter and hint, with the 7 / 5 regression), seeded question validation, level reachability and the viewport maths |
| `npm run build` | passed. Game code 204 kB, Phaser 1.2 MB; `dist/` is 1.7 MB in total (the SunnyLand atlas is one 1024 x 1024 PNG) |
| `npm run test:e2e` | **31 / 31 passed** in 6.0 min: menu flow, all 5 levels and the full campaign, controls, hints, put-back, moving platforms, pause / hidden tab / rotate, saves, toggles, 12 viewports with overlap audits |
| `scripts/screenshots.mjs` | 242 screenshots (22 screens x 11 resolutions, including every counting state and the wrong-answer hint), plus the world map for a new player, part-way and all complete at the 8 target resolutions: **no overlaps, off-screen UI or console errors** reported by the layout audit, and no problems from the map's own composition check |

Before / after comparisons of the world map redesign are in `docs/before-after-worldmap/`, of the SunnyLand integration in `docs/before-after-sunnyland/`; those of the earlier Kids GUI overhaul are in `docs/before-after-kidsgui/`.

Issues found and fixed during QA, among others:

* Buttons were only clickable in their top-left quarter (a Phaser container hit-area offset).
* The question panel could be hidden by the previous panel's fade-out.
* A visual hint covered the answer blocks.
* An opaque background strip drew a hard horizontal band across the sky.
* The cave backdrop rendered black (gradients are WebGL-only in generated textures).
* Overlapping tutorial bubbles on small phones.
* The goal star was out of reach without a jump.
* A moving platform could stall at the end of its track.
* Flashing effects (hurt flash, blink) were replaced by a gentle fade.
* On Windows, Vitest suites failed when the project was opened with a lower-case drive letter.

## Deployment (Vercel)

The project is a static Vite site. `vercel.json` sets the build command (`npm run build`), the output
folder (`dist`) and long-term caching for hashed bundles in `/build/`.

1. Push the repository to GitHub (raw downloads are git-ignored).
2. On vercel.com, choose **Add New → Project** and import the repository. The Vite preset is detected.
3. Deploy. No environment variables or backend are needed.

Or use the CLI: `npx vercel` (preview) / `npx vercel --prod`. `.vercelignore` keeps the raw asset zips out
of the upload. The build uses a relative base (`./`), so `dist/` also works from any static host or sub-folder.

## Known limitations

* Kenney **Retro Sounds 1** was not found. Jump, coin and bump sounds come from the New Platformer Pack instead.
* Fullscreen and orientation lock depend on the browser: iPhone Safari supports neither, so players there
  rotate the phone themselves (the rotate screen asks them to). "Add to Home Screen" gives the most
  immersive iOS experience.
* The music is procedural (synthesised). An optional music file is supported but none with a clear licence was provided.
* Text is in English only, and there is no voice-over. Screen readers get the questions through the
  `aria-live` region, but the platforming itself needs sight and motor control.
* Automated tests run in desktop Chromium with touch emulation. They cannot replace testing on physical devices.
* Characters and props (3x) and terrain (4x) use different whole-number scales: the fox at 4x would be wider
  than the jump clearances the levels were designed for. Both stay crisp, but their pixels differ in size.
* SunnyLand has one terrain tileset, so the five worlds differ by backdrop, props and ground (grass or rock)
  rather than by tile colour. The cave keeps its generated purple backdrop (SunnyLand has no cave background).
* Hearts in the HUD and the small UI icons are still Kenney / Kids GUI art (interface, not play field).
* Regenerating the SunnyLand or Kids GUI atlas needs Python 3 + Pillow (`scripts/prepare_sunnyland.py`, `scripts/prepare_kids_gui.py`). The generated files
  are committed in `public/assets`, so building and playing do not. The CraftPix licence file only links to
  https://craftpix.net/file-licenses/: check those terms before publishing commercially.
* On the smallest phones (640x360 CSS px) the hint text is small (about 11-12 CSS px), and the world map draws its
  landmarks at 1x so the level names (about 14 CSS px) and touch-size markers still fit.
* The world map's castle, cave entrance, valley hills, meadow and trail are original pixel art drawn in code in
  SunnyLand's palette (the pack has no castle, cave entrance or map tiles).

## Recommended real-device checks

* iPhone (Safari): rotate screen, safe areas around the notch and home bar, walking and jumping at the same
  time, the MP3 audio fallback, and audio starting after the first tap.
* Android phone (Chrome): fullscreen + landscape lock on Play, the back gesture, multitouch.
* iPad / Android tablet: both orientations, button sizes.
* A low-end Android device: frame rate in the longest levels (4 and 5).
* A desktop with a keyboard only: menu navigation and focus ring.
#   N u m b o - s - M a t h s  
 