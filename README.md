# Numbo's Math Adventure

An original, friendly side-scrolling maths platformer for **Grade 2** learners (about 7–8 years old).
Numbo, a little number explorer, travels through five worlds to bring the five magic **Number Stars**
back to Numberland. Every puzzle is part of the platforming: jump into answer blocks, collect exactly the
right number of coins, land on number switches, choose the right door and fix number bridges.

Built with **Phaser 3 + TypeScript (strict) + Vite**, Arcade Physics, JSON-driven levels and LocalStorage
saves. It is a fully static site with no backend, ready for Vercel.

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
| `npm run prepare-assets` | Re-discover, extract, select and organise the Kenney asset packs |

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
* **Counting coins**: collect *exactly* N silver coins, then walk to the gate. Took too many? Bump the blue **−1** block to put one back.
* **Number switches**: jump *onto* the switch with the answer (for example `18 − 6`), and the gate opens.
* **Two paths**: walk into the door with the right answer (for example, which is greater, 24 or 42?). The wrong door is just locked, never a trap.
* **Number bridge**: find the missing number (`2, 4, ?, 8, 10`) to complete the bridge.
* **Ordering**: bump the numbers from smallest to largest.
* **Friendly guardian** (Pattern Castle): answer three questions to pass.

Mistakes never cost hearts. Each wrong answer gives a gentler hint: first a text hint, then a picture
(counters, groups, a number line, tens and ones, or a shape). Hearts are only lost by bumping into
critters, and losing all of them just returns Numbo to the last flag with everything collected kept.
There is no game over.

## The five worlds

| # | World | Maths | Highlights |
|---|---|---|---|
| 1 | Counting Forest | counting objects, exact counting (5 and 8), number recognition | put-back block, first critters |
| 2 | Addition Valley | addition within 20 (`12 + 5`), single-digit facts | answer blocks, switches, two paths |
| 3 | Subtraction Cave | subtraction (`18 − 6`), missing addends, counting back | dark cave, torches, descending bridge |
| 4 | Number Kingdom | compare 2-digit numbers (24 vs 42), smallest, ordering, `<` `>` | moving platforms, sequence bridge |
| 5 | Pattern Castle | skip counting (2s, 5s, 10s), missing subtrahend, shapes | `2, 4, ?, 8, 10` bridge, friendly guardian |

Levels unlock one after another and can always be replayed. Each completed level restores its **story
star** (5 in total). Separately, each level awards **1 to 3 performance stars**: 1 for finishing, +1 for
collecting at least half the coins, +1 for solving at least 60% of puzzles on the first try. Perfection is
never required. After all five worlds the finale shows the stars returning home and a simple learning
summary (questions per topic, first-try accuracy, strengths and "keep practising" topics).

## Architecture

```
src/
  main.ts                 Phaser game config (1280x720, FIT + CENTER_BOTH, Arcade physics) and services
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
    ResponsiveManager.ts  Fullscreen / orientation lock attempts, rotate overlay, safe areas
    AssetManager.ts       Loads the manifest, builds animations, generated textures, fallbacks
  entities/               Player, Enemy, Collectible, AnswerBlock, Gate, NumberSwitch, Door, ...
  mechanics/              One class per puzzle type, all implementing a common Challenge base
  scenes/                 Boot, Loading, MainMenu, Intro, WorldMap, HowToPlay, Game, HUD, Pause, Results, Final
  ui/                     Buttons with keyboard navigation, text helpers, hint visuals, DOM touch controls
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

* Fixed 1280x720 logical resolution scaled with `FIT` + `CENTER_BOTH`, so nothing is ever cropped or stretched.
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

## Accessibility and comfort

* Large rounded text with outlines, high contrast and big touch targets.
* **Calm motion** setting (also follows `prefers-reduced-motion`): turns off bobbing, spinning, confetti,
  squash effects and background drift. The game has no flashing effects: even the "just got bumped"
  state is a slow fade, not a blink.
* All menus work with the keyboard (arrows / Tab + Enter / Space) and show a visible focus ring.
* Separate **music** and **sound effect** toggles, saved between sessions. Audio only starts after the
  first tap, click or key press, and sounds are throttled so they never pile up.

## Assets

All art and sounds come from Kenney packs (CC0), discovered automatically by `npm run prepare-assets`.

1. It searches the project folder, `assets-source/`, `downloads/` and `~/Downloads` for the known packs.
2. It extracts each archive safely into `raw-assets/<pack>/` (path traversal, absolute paths and oversized
   archives are rejected). The original downloads are never modified.
3. It inspects the contents (sizes, formats, 3D content) and judges compatibility with the flat,
   dark-outlined style of the Kenney New Platformer Pack.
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
* responsive layouts at 1920x1080, 1366x768, 1024x768, 768x1024, 844x390, 667x375, 390x844 and 360x640:
  no scrolling, the canvas fits with the correct aspect, touch buttons are at least 48 px and inside the
  screen, touch walking and jumping work, the rotate overlay pauses in portrait and resumes in landscape,
  and a pause the player chose is kept when rotating back.

Screenshots are written to `test-results/`.

> On Windows the e2e config enables the GPU for headless Chromium (`--use-angle=d3d11`). With software
> WebGL the game runs at only a few frames per second there, which slows down the physics tests.

### Latest results (7 December 2026, `npm run qa`, Windows 11, Node 24, Playwright 1.65 Chromium headless with GPU)

| Step | Result |
|---|---|
| `npm run typecheck` | passed, 0 errors (strict) |
| `npm test` | **79 / 79 passed**: 3 files, including 11,600 seeded questions (29 specs × 400 seeds) validated and all 5 levels' reachability proven |
| `npm run build` | passed. Game code 165 kB (50 kB gzip), Phaser 1.2 MB (319 kB gzip), assets about 1 MB; `dist/` is 1.7 MB in total |
| `npm run test:e2e` | **27 / 27 passed** in 5.7 min: menu flow, all 5 levels plus the full campaign to the finale, controls, hints, put-back, moving platforms (horizontal and vertical), pause / hidden tab / rotate, saves, toggles, 8 viewports |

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

## Recommended real-device checks

* iPhone (Safari): rotate screen, safe areas around the notch and home bar, walking and jumping at the same
  time, the MP3 audio fallback, and audio starting after the first tap.
* Android phone (Chrome): fullscreen + landscape lock on Play, the back gesture, multitouch.
* iPad / Android tablet: both orientations, button sizes.
* A low-end Android device: frame rate in the longest levels (4 and 5).
* A desktop with a keyboard only: menu navigation and focus ring.
#   N u m b o - s - M a t h s  
 