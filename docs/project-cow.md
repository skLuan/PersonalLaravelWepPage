# Project Cow

A browser game on the site's 3D engine: you are a UFO over a quiet pasture; cows graze and poop, poop is your fuel, your noise scares them, and a held beam abducts them.

- **Play:** `/{locale}/project-cow` (short link `/cow`). Route `games.cow`, `noindex`.
- **GDD (source of truth for the vision):** [Project The Cow Project](https://erazoluan.notion.site/Project-The-Cow-Project-cd1166d794aa413ea97bc422bf0c4a38) on Notion (GDD Global v1.0, Alpha 3.0, Objetivos iniciales). Pitch, art bible and lore pages are empty as of 2026-12-20.
- **Decisions:** [adr/](adr/README.md) 0001–0007. **Engine guide for any game:** [games.md](games.md).

## 1. The GDD in one page

> The player is a spaceship that crashed on Earth. To escape it abducts animals, which are resources to upgrade the ship. It must move carefully: the ship flies, but animals listen. (GDD, "El centro", Alpha 3.0)

- **Genre / tone:** arcade, simulation, roguelike; UFO, humour (dark, cartoon gore). Lovecraftian but saturated and cartoonish. Audience 16+.
- **Dynamics:** weight and handling (more weight → clumsier ship), fuel (less fuel → slower ship; fuel is dung), lights, anti-sound system (stealth), inventory × upgrade, altitude system (high = scan zone with a map but no abduction; low = abduction, no map).
- **Mechanics:** movement, abduction, scout movement (rise to the scan zone).
- **Upgrades from animals:** speed, hold size, mouth size, beam power, abduction speed; beam width and power are inversely proportional.
- **Maps ("last farms"):** desert, tundra, ocean, island, swamps, forests. Camera like Animal Crossing; UI in game (Dead Space).
- **Short-term goal:** an MVP/alpha that runs in the browser and can be shown in production and at game jams.

## 2. What exists vs. the GDD

| GDD item | Now (2026-12-20) | Where |
|---|---|---|
| Fly freely | ✅ Spring towards the pointer / W A S D; max speed, glide on empty | `CowGame` `#substep` (UFO) |
| Fuel = dung | ✅ Energy; beam sucks poop (+14 %); empty → slow glide | `COW_CONFIG.energy`, `poop` |
| Anti-sound / stealth | ✅ Noise = speed², ring on the grass, cows hear it and flee | `noise`, `fear`; `audio.js` hum |
| Abduction | ✅ Held beam lifts the nearest cow if slow enough | `beam`, events `grab` / `abduct` |
| Sound of the ship | ✅ Synthesised hum that follows the noise, beam, one-shots | `audio.js` (ADR 0004) |
| UI in game | ✅ Energy on the rim lights, noise ring, "!" marks; no HTML HUD | `meshes.js` `createUfo` (ADR 0003) |
| Camera "Animal Crossing" | ✅ Tilted top-down view fitted to the screen | `CowLevel.placeCamera` |
| Weight and handling | ❌ | Roadmap A1 |
| Obstacles / no-go zones | ❌ (only field bounds) | Roadmap A1 |
| Fuel slows the ship | ◐ Only on empty (glide) | Roadmap A2 |
| Time / fuel limit, a goal | ❌ | Roadmap A2 |
| Altitude / scan zone | ❌ | Roadmap A3 |
| Upgrades, inventory | ❌ | Roadmap B |
| Lights, enemies with memory, biomes, multiplayer | ❌ | Later |

## 3. Roadmap

Mapped from the GDD's "Objetivos iniciales" (alpha 1–3) to this web version. Each step: rules + unit test first (ADR 0002), then meshes, sound, docs. Tracked in [plan.md](plan.md) → Phase 2c.

| Step | Scope | Done when |
|---|---|---|
| **A0 Showable** (G4a) | Full-viewport frame, sound, `/cow`, energy on the ship, deployed unlisted | Playable at luane.online/cow on desktop and phone |
| **A1 Weight** | Cows in the hold add mass: lower acceleration and max speed, more noise; obstacles (fences, trees) the cows hide behind and the ship must avoid at low altitude | Holding 3 cows feels clearly clumsier; tests on mass → speed |
| **A2 Fuel and a round** | Energy lowers max speed gradually; a round with a goal (N cows before the fuel or the night runs out), end screen | A round can be won and lost |
| **A3 Altitude** | Two heights: high = scan (field overview, no beam), low = play (beam, no overview); Shift/scroll/two fingers to change | Scouting changes how you play |
| **B Upgrades** | Abducted animals become parts: speed, hold, mouth, beam power vs. width; saved in `localStorage` (ADR 0005) | A second run is different from the first |
| **C More** | Other animals (+1/−1, +5/−5), biomes, farmer/enemy AI that remembers, HTML UI (menus, settings, back to site) | — |

## 4. Code by section

### Rules: `resources/js/World/games/cow/CowGame.js`
- No three.js. `new CowGame({ seed, config })`; `config` deep-merges over `COW_CONFIG`.
- `step(delta, { target, pressed })` runs fixed sub-steps and returns events: `poop`, `scared`, `grab`, `drop`, `land`, `abduct`, `arrive`, `collect`.
- State: `ufo { x, z, vx, vz, speed, noise, energy, beam }`, `cows[]` (`walk | graze | flee | lifted | falling | gone`, `fear`, `lift`), `poops[]`, `patches[]` (grass), `score { abducted, poops }`, `holding`.
- `setBounds({ minX, maxX, minZ, maxZ })` from the level; `noiseRadius`, `canLift`.
- Tuning: everything in `COW_CONFIG` (herd, cow, fear, grass, ufo, noise, beam, energy, poop). Try values live with `window.__cow.game.config` in the console.

### Meshes: `resources/js/World/games/cow/meshes.js`
- `createHerd(n)`: InstancedMesh cows (merged geometry, vertex colours) + "!" marks. `createPasture(patches)`: ground, patch discs, grass tufts. `createPoopPiles(n)`: pool. `createUfo({ y, beamRadius, bulbs })`: hull, rim, dome, energy bulbs, beam, ground spot, shadow, noise ring.
- Fixed pools built at load; hidden = scale 0. `update(state)` only writes numbers. Each returns `dispose()`.

### Sound: `resources/js/World/games/cow/audio.js`
- `CowSound`: `start()` (inside a gesture), `update(game, delta)` (hum and beam follow the state), `play(event)` (one-shots), `toggleMute()`, `dispose()`. No-op without `AudioContext`. ADR 0004.

### Level: `resources/js/World/games/cow/CowLevel.js`
- World options: no submarine, comb jelly, food, squids or light shafts; tilted camera (`placeCamera`, `VIEW`).
- `#measure()`: projects the canvas corners onto the ground → game bounds.
- Input on `document` (the canvas is under the page): held mouse / touch / Space = beam; W A S D / arrows fly; `M` mutes; presses on `[data-cow-ui]`, links, buttons are ignored; `blur` releases all.
- First press: starts sound and, with reduced motion, the loop (ADR 0006).
- Optional HTML HUD through `data-cow-*` (none on the page now; kept for G5).
- `window.__cow` for the console.

### Page: `resources/views/games/project-cow.blade.php` + `layouts/game.blade.php`
- Full-viewport frame, 4 px margin, no scroll (ADR 0003). `<x-three-canvas level="cow" framed />`.
- Screen-reader text only: `messages.cow.*` (en + es).
- Routes: `games.cow` in the `{locale}` group; `/cow` and `/{locale}/cow` redirect to it (`routes/web.php`).

### Tests
- `tests/js/unit/cow.test.js`: rules, level, input, sound no-op, energy bulbs.
- `tests/js/memory/world.spec.js`: `cow` steady state (no GL objects or listeners leak).
- `tests/Feature/ProjectCowPageTest.php`: en/es page, `noindex`, game layout (no navbar), redirects.

## 5. Shipping

Production deploys on push to `main` (`deploy.yml`: tests → build → rsync). The game needs no migration, env var or server change.

Before merging:
1. `npm test` and `npm run test:memory` green.
2. `php artisan test` green (except the known sitemap `short_open_tag` failure, tracked in plan.md).
3. `npm run build` and open `/es/project-cow`, `/en/project-cow`, `/cow` on desktop and at 375×812: no scroll, sound after the first press, `M` mutes.
4. Merge to `main`; after the deploy, check `https://luane.online/cow`.

Rollback: revert the merge commit and push (the deploy runs again).
