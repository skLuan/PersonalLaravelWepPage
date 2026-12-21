# Games on the 3D engine

The site's 3D engine (`resources/js/World/`, see [architecture.md](architecture.md) → 3D engine) also runs small games. A game is a **level** like the home or the blog, but it lives in its own folder and its own JS chunk.

## Games

| Game | URL | Docs |
|---|---|---|
| Project Cow | `/{locale}/project-cow` (short link `/cow`) | [project-cow.md](project-cow.md) |

Decisions that apply to every game are in [adr/](adr/README.md) (0001 levels on the World, 0002 rules apart from rendering, 0003 full-viewport frame, 0004 procedural sound, 0005 saving, 0006 reduced motion, 0007 unlisted prototypes, 0008 menu holds the loop).

## Adding another game

1. **Folder**: `resources/js/World/games/<name>/` with the rules (no three.js, seeded RNG, testable headless), the meshes and a `Level` subclass. Copy the cow layout.
2. **Register** it in `levels/index.js` → `games` (`{ path, load: () => import(...) }`). `resolveLevel()` (used by `3dMain.js`) picks it by `data-level` or by the URL segment and downloads its chunk only on its page; `levelFor()` stays sync for the site's levels.
3. **Route + view**: inside the `{locale}` group, `Route::view('/<path>', 'games.<name>')->name('games.<name>')`. The view extends `layouts.game` (full-viewport frame, no navbar/footer, loads `3dMain.js`; ADR 0003) and renders `<x-three-canvas level="<id>" framed />`. Unique route names (`AccessControlTest`). A feature test like `ProjectCowPageTest`.
4. **Strings** in `resources/lang/{en,es}/messages.php` (`<name>.*`); the JS reads translated text from `data-*` attributes, never hard-coded.
5. **World options** a level can set in `static config` (and `world.hold()` to pause, ADR 0008): `submarine: false` (hide the sub and pause its food), `avatar: false` (no comb jelly), `dayNight` and `lightShafts: false` (day/night lights without the underwater shafts), `pointerPark`, and override `placeCamera(camera, scrollY)` for another view. `load()` can skip `super.load()` (no path, no squids) as long as everything goes under `this.root` / `this.disposables`.
6. **Same rules as every level**: no objects or listeners per frame; DOM listeners on a level `AbortController` aborted in `dispose()`; fixed pools (hide by scale 0 or `visible`). `npm test` and `npm run test:memory` (add the level id to `world.spec.js`) must pass.
7. **Input**: listeners go on `document` (HTML overlays sit above the canvas); ignore presses on links/buttons/`[data-<name>-ui]`; the framed canvas is `touch-none select-none` so a held finger doesn't scroll or select.
8. **Menu and pause** (ADR 0008): start on a menu with the loop held (`world.hold(true)`), Play starts sound and motion (a user gesture), pause with a button / Esc / leaving the tab. Copy the cow's `[data-cow-ui]` markup and `menu.js`.
9. **Docs**: a `docs/<name>.md` (GDD summary, roadmap, code by section, shipping), a row in the table above, the route in `architecture.md`, items in `plan.md`, an ADR for any decision that is costly to undo.

### Saving: database or not?

Not yet ([ADR 0005](adr/0005-no-database-for-games-yet.md)). Project Cow saves only the mute choice (`localStorage`). When a game needs to keep something:

- **Per visitor, no account** (best score, settings, unlocks): `localStorage`, versioned key per game (`game.cow.v1`), as E9 plans for reading progress. No server, nothing to add to the privacy policy beyond a line.
- **Shared or public** (leaderboard, global counters): server tables, but **generic, not one set per game**: e.g. `games` (`slug`, `name`, `enabled`) and `game_scores` (`game_id`, `player_name`, `score`, `payload` JSON, `created_at`, plus an IP hash for rate limits) or `game_counters` (`game_id`, `key`, `value`). A new game is then a row, not a migration; game-specific data goes in `payload`. Needs: rate limiting and validation (scores can be faked from the console: check plausibility, e.g. score vs. play time), a Filament resource to moderate names, and the privacy policy (E9b).
- Only give a game its own tables if it has relational data of its own (levels built in an editor, inventories with items…).

### Also keep in mind

- **Bundle size**: each game is a separate chunk (`CowLevel-*.js`); `World-*.js` is shared. A game that grows big assets (models, sound files) should load them in `load()` from `public/` and free them in `dispose()`.
- **Shared World**: World-level changes (the hooks above) affect every page; run the whole `npm test` + memory tests.
- **Phones**: test 375×812 (field size, touch hold, no scroll). Performance budget: one InstancedMesh per kind of thing.
- **Accessibility**: keyboard controls, reduced motion (starts on the first press), screen-reader text in the view, readable HTML UI in both themes when there is one.
- **SEO**: games are `noindex` while they are prototypes; when one is finished, drop `robots` and add it to the sitemap and the navigation.
