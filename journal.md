# Development Journal

One entry per working session, **newest first**. Each entry records what was done, what works, what is broken, and what could not be checked. Write down only what was run or read during the session, and label guesses as guesses.

<details>
<summary>Entry template</summary>

```markdown
## YYYY-MM-DD: <short session title>

**Branch:** <branch> · **Goal:** <one line>

### Done
- ...

### ✅ Works (verified)
- ...

### ❌ Broken / not working
- ...

### ❔ Not verified
- ...

### Next
- ...
```
</details>

---

## 2026-12-23: Deploy blocked at "Configure SSH": AWS runners

**Branch:** `claude/deploy-error-efef8a` · **Goal:** Luan: the deploys of PR #15 and #16 fail with "ssh-keyscan attempt 1..3 failed"; find out why and re-run (first look 2026-12-21).

### Cause
- Hostinger drops SSH (port 65002) from AWS addresses. Since 2026-10-28 GitHub runs standard 2- and 4-core Linux runners on Azure **or AWS** (GitHub changelog), so each deploy depended on the runner it got.
- Runs with an AWS region (`us-east-1`, `us-west-2`) fail since 2026-12-15 (they still worked 2026-12-09); every run with an Azure region worked. On 2026-12-21 this was wrongly read as a temporary block.

### Done
- `deploy.yml` split: `build` (`ubuntu-latest`) → artifact → `deploy` (`ubuntu-slim`), with a completeness check before the `rsync --delete`; the SSH error now names the runner's network. Docs: development, architecture, CLAUDE.md.
- Merged `main` (PR #17) into the branch: `HOSTED_SITES` now lives in the `deploy` job's env; every step after "Configure SSH" is identical to `main`; `actionlint` passes (without shellcheck).
- Re-ran run 50737932716: attempt 2 failed (us-west-2), attempt 3 deployed (westus2).

### ✅ Works (verified)
- Production has PR #15 and #16: smoke test passed, `https://luane.online/cow` → 200 `/en/project-cow`.
- Probe run 51398922424 (temporary workflow, deleted): `ubuntu-latest` on Amazon blocked (1), on Microsoft open (2); `ubuntu-slim` 3 of 3 on Microsoft and open, with ssh and rsync; `windows-latest` open.
- The secrets are right: host, port and user format checked from GitHub on 2026-12-21.

### ❔ Not verified
- The split workflow past "Configure SSH" (rsync, migrate, smoke test from `ubuntu-slim`). Up to there it passed on GitHub: dry run 51399574226 (temporary copy, deleted) built, handed over the artifact (18 MB, no `.env`), and got the host key.
- That `ubuntu-slim` always stays on Azure: the changelog lists only 2- and 4-core runners for AWS, but promises nothing.

### Next
- Optional: ask Hostinger support to allow GitHub's ranges (`https://api.github.com/meta` → `actions`) on port 65002.

---

## 2026-12-23: Deploy keeps the folders of other hosted sites

**Branch:** `claude/deploy-keep-hosted-sites` · **Goal:** `4-evergone.luane.online` (temporary staging of another project) lives in `public_html/4-evergone`, and `rsync --delete` would remove it.

### Done
- `deploy.yml`: `HOSTED_SITES` lists the folders of other sites; each becomes an rsync exclude. Invalid names, or names that exist in this repo's `public/`, stop the step.
- `docs/development.md`: how to add or remove a site.

### ✅ Works (verified)
- The real upload step, extracted from `deploy.yml` and run in a container with a local destination: `4-evergone` survives as a folder and as a symlink, unlisted folders are still deleted, `.env` is untouched. With an empty list `4-evergone` is deleted (that was the bug).
- `../x` and a name that exists in the repo's `public/` stop the step.
- `actionlint`: no findings in the changed step (six shellcheck info notes in steps this change doesn't touch).

### ❔ Not verified
- Not run on GitHub or against the real server.

### Next
- Hostinger blocks SSH from AWS runners, so a deploy works only when GitHub assigns an Azure one. Fix in `claude/deploy-error-efef8a` (local, not merged). It edits the same parts of `deploy.yml`: the second branch to merge has to resolve the conflict and keep `HOSTED_SITES` in the `deploy` job.

---

## 2026-12-21: CI tests on PRs into main, not repeated on deploy

**Branch:** `claude/actions-tests-main-only-a3169d` · **Goal:** Luan: save Actions minutes. Pushing branches runs nothing; a PR into `main` runs the tests; merging that PR must not run them again.

### Done
- `tests.yml`: triggers are `pull_request` (branches `[main]`), `workflow_call`, `workflow_dispatch` (removed `push: develop/**` and PRs into other branches). `concurrency` per PR number cancels the run for an older commit of the same PR.
- `deploy.yml`: new `pr-check` job. On `push`, it asks the API for the merged PR into `main` behind `github.sha` (`commits/{sha}/pulls`) and for a successful `pull_request` run of `tests.yml` on that PR's head SHA. If found, `tests` is skipped; otherwise it runs. `deploy` accepts `tests` = success or skipped. Permissions: `pull-requests: read`, `actions: read`.
- Docs: `docs/development.md` (Deployment → Tests), `docs/architecture.md`, `docs/plan.md` (#15), `CLAUDE.md` (Deploy gotcha).

### ✅ Works (verified)
- Both workflows parse as YAML (js-yaml).
- `pr-check` script run locally with `gh` against the real repo: merge commit of PR #14 (`994aa0d`) → `tested=true`; direct push `c84ae73` → `false`; `workflow_dispatch` → `false`. PR #10's head only has a manual run → 0 passing PR runs → tests would run.
- Found and fixed while testing: if `head` came back empty, `head_sha=` matched every run (fail-open). It now needs a 40-char SHA and no longer uses `jq`.

### ❔ Not verified
- Not run on GitHub yet: the skip path, `needs.tests.result == 'skipped'` letting `deploy` run, and the PR concurrency cancel. First real check is the PR for this branch and its merge.
- Assumption: `commits/{sha}/pulls` returns the PR right after the merge for squash and rebase merges too (checked only for a merge commit). If not, the deploy just runs the tests.

### ❌ Known trade-off
- The PR run tests the PR merged with `main` as it was then. If `main` moved before merging, that exact result is not re-tested. Branch protection "Require branches to be up to date" would close this.

---

## 2026-12-20 (3): Project Cow, pause button and menu

**Branch:** `claude/project-cow-game-22bf7d` · **Goal:** Luan (screenshot with the bottom-right corner circled): a button to pause the game, options, a way back to the home and the rest; use the space to explain the game a little.

### Done
- `World.hold(held)`: a level can hold the loop (still frame, no ticks); unloading the level releases it. ADR 0008.
- View: `[data-cow-ui]` overlay with a round pause button bottom-right and a menu dialog (`data-mode` loading → intro → paused): story line, Play/Resume, New round, Sound on/off, score when paused, how to play (fly, beam, stealth, energy), keys (Esc/P, M), back to the site, other language, prototype note. Game layout loads Chakra Petch + Nunito Sans.
- `games/cow/menu.js` (`CowMenu`): modes, score, focus, Tab trap, click callbacks. `CowLevel`: states intro → playing ⇄ paused; Play = the gesture for sound and reduced motion; pause by button, Esc/P, window blur or hidden tab (audio suspended); New round = next seed, same meshes. Old HUD code and its strings removed; `messages.cow.*` rewritten (en + es).
- Docs: ADR 0008, ADRs 0003/0004/0006 and the index updated; project-cow.md (menu section, states, tests, shipping check), games.md (step 8 menu), plan (G5 done, G6 settings), architecture.

### ✅ Works (verified)
- `npm test`: 12 files, 145 passed (cow 19: start held, Play, pause by button/Esc/P/blur, score, Space ignored in the menu, new round on another pasture with no new objects, sound button, hold released on unload).
- `ProjectCowPageTest`: 4 passed (menu markup, home + language links).
- Browser :8092 (build): start menu at 1024×768 and 375×812 (card 746 px tall, fits; page doesn't scroll); real click on Play → playing, loop running, audio running, pause button at the bottom-right (hit-tested); real click on pause → paused, loop held, audio suspended, Play focused, score shown; Esc → playing; "English" → `/en/project-cow` with "Play". No console errors.

- Memory tests (temporary headless-shell config, deleted after): 9 passed; `cow` 0 GL objects / 0 listeners, heap +0.32 MB; switching/recreate 0 GL objects.
- `php artisan test`: 95 passed, 1 failed = the known sitemap `short_open_tag` dev-image bug.

### ❔ Not verified
- A real phone (touch on the buttons, iOS audio after Play). Screen reader reading of the dialog.

---

## 2026-12-20 (2): Project Cow, ADRs, full-viewport frame, sound, ready to ship

**Branch:** `claude/project-cow-game-22bf7d` · **Goal:** Luan shared the GDD (Notion, "Project The Cow Project"): plan ADRs, plans and docs per code section and leave the game ready for production to show it. `/cow` redirects to the game; the page is a 100vh window with a 4 px margin and no scroll, only canvas and level (HTML UI later); add sound.

### Done
- Read the GDD on Notion (main page, GDD Global v1.0, Objetivos iniciales; Pitch, art bible and lore are empty) through Chrome; the Notion connector can't read that workspace and a plain fetch gets only the JS shell.
- Docs: `docs/adr/` (README + template, ADRs 0001–0007: games as levels, rules apart from rendering, full-viewport frame + in-game feedback, procedural sound, no DB yet, reduced motion waits for a press, ship unlisted). `docs/project-cow.md`: GDD summary, GDD vs. now, roadmap A0–C, code by section, shipping checklist. `games.md` is now the engine guide (cow section moved out); architecture, CLAUDE.md, plan (G4a done, G5 HTML UI added) updated.
- Page: new `layouts/game.blade.php` (`h-[100dvh] overflow-hidden p-1`, no navbar/footer/app.js); `<x-three-canvas framed />` (absolute, `touch-none select-none`); the view has only the canvas + screen-reader text. Theme script and analytics moved to `partials/` and included by both layouts. Strings: `cow.feedback`, `cow.start` added, `cow.motion`/`cow.play` removed, controls mention M (en + es).
- Routes: `/cow` (`games.cow.short`) and `/{locale}/cow` → 302 `games.cow`.
- `games/cow/audio.js` (`CowSound`): Web Audio hum that follows `ufo.noise`, beam noise, one-shots (grab, drop, land, abduct chime, collect plop, synthetic moo with cooldown), limiter, `M` mutes (`localStorage game.cow.muted`), suspended when the tab is hidden, closed on dispose; no-op without `AudioContext`.
- `CowLevel`: first press starts sound and, with reduced motion, the loop (replaces the "Play anyway" button); field margin 4 % instead of the header band; energy on the UFO: 10 instanced bulbs on the hull (lit = yellow, blink pink ≤ 20 %).

### ✅ Works (verified)
- `npm test`: 12 files, 142 passed (cow: 16, new: first-press start, sound with a fake AudioContext, mute remembered, jsdom no-op, energy gauge).
- Memory tests (temporary config with the installed headless shell 1255, deleted after): 9 passed; `cow` steady state 0 GL objects / 0 listeners, heap +0.39 MB.
- `php artisan test` in `luane-cow-app` (no env file): 94 passed, 1 failed = the known sitemap `short_open_tag` dev-image bug. `ProjectCowPageTest` (3 tests: page en/es, frame without nav/footer/HUD, `/cow` redirects) passes.
- Browser :8092 (production build): `/cow` → `/en/project-cow`; canvas at 4 px, 1016×760 in 1024×768, scrollHeight = viewport; 375×812 also no scroll. Real click → `AudioContext` running, master 0.55; M → muted, stored "1". Energy gauge 5/10 at 42 %. No console errors.
- `origin/main` has nothing this branch lacks (fetched).

### ❔ Not verified
- How it sounds: nothing was listened to (only the graph state was read). Volume balance and the moo need ears.
- Real phone: touch hold, iOS audio unlock, `100dvh` with collapsing toolbars.
- The deploy itself: nothing pushed or merged.

### Next
- Merge to `main` to deploy (unlisted, ADR 0007), then check `https://luane.online/cow`.
- Luan plays and tunes `COW_CONFIG` and the sound (G2); HTML UI (G5); roadmap A1 weight.

---

## 2026-12-20: Project Cow, a first game on the 3D engine

**Branch:** `claude/project-cow-game-22bf7d` (worktree, from `main` e963da2) · **Goal:** Luan: a new page /project-cow where the squids become cows grazing on pastures, the avatar a UFO whose noise scares them; a held click/tap abducts a cow; cow poop is the UFO's flying energy. Kept as another game on the same engine; asked whether it needs its own DB tables and what to keep in mind for more games.

### Done
- Engine hooks (generic): `levels/index.js` → `games` registry + `gameFor()` / async `resolveLevel()` (each game is its own lazy chunk; `3dMain.js` uses it); `Level.config.submarine` (false: sub hidden + `FoodDropper.setPaused`), `lightShafts` (Daylight without the underwater shafts); `Level.placeCamera(camera, scrollY)` (World calls it instead of setting z); `World.allowMotion()` (reduced-motion opt-in for games). The hidden sub is part of the load warm-up draw.
- `World/games/cow/`: `CowGame.js` (rules, no three.js, seeded), `meshes.js` (procedural InstancedMeshes: cows + "!" marks, pasture/patches/tufts, poop pool, UFO with beam/spot/shadow/noise ring), `CowLevel.js` (tilted camera fitted to the view, field under the HUD on phones, held mouse/finger/Space = beam, W A S D/arrows fly, HUD via `data-cow-*`, `window.__cow`).
- Route `games.cow` → `/{locale}/project-cow`, view `games/project-cow.blade.php` (glass HUD, energy meter, counters, `aria-live` status, how to play, reduced-motion "Play anyway"), `messages.cow.*` en + es, layout loads `3dMain.js` for `games.*`. `noindex`.
- Tests: `tests/js/unit/cow.test.js` (13), `cow` added to the memory steady-state test, `tests/Feature/ProjectCowPageTest.php`.
- Docs: new `docs/games.md` (game design, how to add a game, DB advice), architecture route + tree, plan Phase 2c, CLAUDE.md code map.

### ✅ Works (verified)
- `npm test`: 12 files, 139 passed.
- Memory tests: 9 passed, `cow` steady state 0 GL objects / 0 listeners, heap +0.34 MB. Run with a temporary config pointing at the installed headless shell 1255 (Playwright 1.49's 1148 isn't installed on this machine; nothing downloaded).
- `php artisan test` in a throwaway container `luane-cow-app` (:8092, this worktree, vendor volume `luane_vendor`, no env file): 92 passed, 1 failed = the known sitemap `short_open_tag` bug.
- Browser :8092 (production build): `/es/project-cow` and `/en/project-cow` desktop dark + light, 375×812 light; cows graze, UFO follows, noise ring shows; held beam grabbed a cow and (game stepped by hand, the pane was in the background at ~1 fps) abducted it, HUD 1, nearby cows got the "!" and ran. `/en` home doesn't download the `CowLevel` chunk. `/project-cow` with `Accept-Language: es` → 302 `/es/project-cow`.

### ❔ Not verified
- Real play on a phone (touch hold, no scroll) and a real mouse hold at full frame rate; the balance of `COW_CONFIG` (is it fun?).
- Night look beyond the first screenshot (the World's night lighting dims the field; no extra night tuning).

### Next
- Luan plays it and tunes `COW_CONFIG` (plan G2). Decide on saving (G3).
- Remove the throwaway container when done: `docker rm -f luane-cow-app`.

---

## 2026-12-11 (2): lab, Space holds the jelly, W A S D move it

**Branch:** `claude/3d-interactive-ecosystem-cb1271` · **Goal:** Luan: hold jelly on the space bar; while held, W A S D move the avatar.

### Done
- `LabLevel`: Space toggles the hold (ignored in inputs/textareas/selects; preventDefault on keydown and keyup so the page doesn't scroll and a focused button doesn't click). Held: W A S D (diagonals normalised) move the target at 380 px/s, real time; keys cleared on release and on window blur.
- `PointerTarget.moveScreenBy(dx, dy)`: moves the target even when held, clamped to the canvas.
- Panel button shows the state ("release jelly (space) · WASD"); lab hint (en/es) mentions Space and W A S D.

### ✅ Works (verified)
- `npm test`: 11 files passed (new keyboard test: hold, move, stop, inputs keep Space, no move when released).
- Browser `:8091/en/lab`: real Space press held it without scrolling; D for 1 s moved the target ~380 px and the jelly followed.

### ❔ Not verified
- Memory tests not rerun (only DOM listeners on the level's signal were added; the unit tests check removal of the lab DOM).

---

## 2026-12-11: E4, plants, page-long food, sinking squids

**Branch:** `claude/3d-interactive-ecosystem-cb1271` · **Goal:** Luan: continue with E4.

### Done
- `components/glowPlant.js`: plants as one InstancedMesh of 7-frond rosettes (top-down camera), per-instance fullness → glow and opening, sway in the shader; additive in dark, alpha in light.
- `EcosystemDriver`: plant pattern `{ from, every, fx }` filled to the page bottom and re-checked every second (home: from −14, blog: from −10, every 36); starved squids sink (2.6 s) then hide; the jelly's plankton rate follows the sim's avatar source (`Avatar.setPlanktonLevel`, emitter `setRate`).
- `luane-eco-app` (:8091) had died with its old Docker network; recreated it on `luane_default`, same mounts.

### ✅ Works (verified)
- `npm test`: 11 files passed (new: sinking, plant instances + fullness, jelly plankton level, plants follow page length).
- `npm run test:memory`: 8 passed, all deltas 0.
- Browser `:8091`: home dark and light (rosettes readable in both, plankton around them), a plant still in view at the page bottom.

### ❔ Not verified
- The fall on a real page (only in tests; deaths are rare with the avatar's plankton).
- Phones / GPU cost; whether Luan likes the plant shape and colours.
- A vitest gotcha: `vi.spyOn(document.documentElement, 'scrollHeight', 'get')` + restore made a later test recurse forever; the test uses an own getter and deletes it.

---

## 2026-12-09 (4): lab tools, plankton on plants, ecosystem on home and blog

**Branch:** `claude/3d-interactive-ecosystem-cb1271` · **Goal:** Luan's list before E4: decoupler, panel right, plants on phones, log on top, plankton on plants, home/blog squids with the food, lab "debug off", lab saves nothing.

### Done
- `systems/EcosystemDriver.js`: the sim for any level with `config.ecosystem` (lab, home, blog). Moved the lab's stepping/sync code there.
- Sub's pellets → `pellet` sources (`sources.pellet`, `snack: true`): school squids below `seekBelow` dart off for one, eat it whole, rejoin. First version let a squid leave half a pellet (it rejoined at `rejoinAt`, then Yuka overshoot); fixed with one-bite + "finish the snack".
- Plankton clouds per source kind (`planktonEmitter` got `emitAt`, colours, size, speed options).
- Plants/predators as `{ fx, z }`, laid out when the view width changes (first try laid them out before the camera had its height: all at x = 0; fixed).
- Panel: bottom right, collapsible (collapsed under 640 px), input over it stops at the panel, "hold jelly" (`PointerTarget.held`), "debug off" + "lab" button, log as its own overlay under the site bar (found by `elementFromPoint`, the phone bar is a sticky div, not `nav`).
- Lab hint text (en/es) says bottom right, hold jelly, nothing is saved.
- Old orbit/feed/scatter tests now run on the portfolio / a level without the sim.

### ✅ Works (verified)
- `npm test`: 11 files passed (new: pellets in the sim, plant plankton pools, phone layout, decoupler/debug off, home/blog ecosystem on, portfolio off).
- `npm run test:memory`: 8 passed, all deltas 0.
- Browser `:8091`: lab desktop + 375×812 (sources inside the view, collapsed panel, log under the bar, debug off), home and blog (school around the jelly, plant clouds visible).

### ❔ Not verified
- How the economy feels on home/blog over a long read; plant positions vs. each page's real length.
- The "getContext not implemented" lines in `npm test` come from the submarine halo texture under jsdom (pre-existing, harmless).

---

## 2026-12-09 (3): E3, the comb-jelly avatar

**Branch:** `claude/3d-interactive-ecosystem-cb1271` · **Goal:** Luan: continue with E3.

### Done
- `components/combJelly.js`: lathe body (8 sides, faceted via screen-space derivatives, fresnel rim, breathing), 8 comb-row ribbons with a travelling rainbow wave, radial halo. No textures, no lights.
- `components/planktonEmitter.js`: 180-point pool, ~32 births/s, 3–6 s life, swirl + drag, updated in place.
- `systems/Avatar.js` (World updatable): spring-follow of `pointer.target`, heading + roll, theme-aware blending, `snap()` on load / idle input.
- `Level.focus`: the school orbits the jelly; lab feeds it to the sim and hides its own avatar dot (label moved under the jelly). Portfolio: `avatar: false`.
- Memory-test finding: the hidden jelly was still drawn on the portfolio, slowing software-GL frames so the first sonar ping (1.2 s of sim time) landed after the baseline (+4 buffers = the ring, +2 programs). Not a leak. Fix: hidden avatar / night shafts are `visible = false`, and `World.loadLevel()` draws them once anyway (warm-up) so no GPU object appears later.

### ✅ Works (verified)
- `npm test`: 11 files passed (new `avatar.test.js`: spring follow + heading, pooled plankton, focus, portfolio opt-out, blending by theme, dispose).
- `npm run test:memory`: **8 passed**, every delta 0 GL objects / 0 listeners.
- Browser (`:8091`): jelly + rainbow combs + halo + plankton trail on home (dark and light) and in the lab; squids gather around it.

### ❔ Not verified
- Phones / real GPU cost of the jelly + 180 points.
- Whether Luan likes the size (1.5× a squid), colours and the light-theme look (greyer body).

---

## 2026-12-09 (2): Lab in production, a locale on every URL

**Branch:** `claude/3d-interactive-ecosystem-cb1271` · **Goal:** Luan: show the lab in production; `/lab` gave 404; always add the locale, browser language by default until the user changes it.

### Done
- `/{locale}/lab` registered in every environment (still `noindex,nofollow`, not in the sitemap).
- `SetLocale::preferred()`: switcher cookie `locale` (forever, set only by `/locale/{x}`) → `Accept-Language` → `en`. The middleware no longer writes the session on every request, so opening an `/en` link doesn't override the browser language.
- Fallback route (any method, last in `web.php`): unprefixed GET/HEAD → 302 to `/{preferred}{path}?query` if that route exists, `Vary: Accept-Language, Cookie`; else 404. Removed the unprefixed `home.fallback`, `portfolio.fallback`, `privacy-policy.fallback` page routes (old blog redirects stay). Switcher also treats the fallback as "no localized route" (`/login` stays `/login`).
- Tests: `LocaleRedirectTest` (browser es/fr, query kept, cookie beats browser, localized visit isn't a choice, 404s), `LabPageTest` `/lab` redirect; Example/Seo/AccessControl updated to the redirect.

### ✅ Works (verified)
- `php artisan test`: **91 passed, 1 failed** (known sitemap). `php artisan optimize` (route + config cache) OK.
- curl on :8091 with `Accept-Language: es`: `/lab` → `/es/lab`, `/` → `/es`, `/portfolio` → `/es/portfolio`, `/nope` → 404; with `en-US`: `/lab` → `/en/lab`.

### ❔ Not verified
- Behaviour behind Hostinger's cache/CDN with `Vary` (if any caching sits in front).
- Visitors who had a session `locale` lose it (it was written on every visit, not a real choice).

---

## 2026-12-09: Squids keep up with the scroll, lab labels, E2 day/night

**Branch:** `claude/3d-interactive-ecosystem-cb1271` · **Goal:** Luan's calibration notes (off-screen squids return, fast scroll catch-up, counters on plants, squid numbers, new values) and E2.

### Done
- Ecosystem: off-screen squids (> `school.offscreen` 2 outside the view) go back to the avatar at `catchUp + 0.3/unit` (max 8×); school/forage squids > 12 from the avatar speed up the same way; food only picked inside the view (+4 margin). Event `return`. Headless view now follows the avatar like the camera. Defaults: catchChance 0.5, lureWeight 2 (Luan).
- Lab: `labLabels.js` (food left on each source, 1-based number on each squid), panel rows numbered, "return" state shown.
- **E2:** `Daylight` (World updatable) + `lightShafts.js`. Day: lights 8/1 + shafts (opacity 0.14, tinted on white, additive on dark). Night: lights 2.5/0.35, no shafts, squid glow pulse (0.45). Eased; instant when the loop is idle. `config.dayNight: false` on PortfolioLevel keeps Ping as it was.

### ✅ Works (verified)
- `npm test`: 10 files passed (new: off-screen return, food only in view, lab labels pooled, day/night + portfolio unchanged + shafts disposed).
- `npm run test:memory` (Playwright container): **8 passed** (shafts are always drawn, so no GPU objects appear on a theme switch).
- Browser (`http://localhost:8091`): lab labels follow squids/sources; light theme shows blue shafts, dark shows glowing squids; switching to light live eases lights to 8 and shafts to 0.14; portfolio loads with no console errors.
- `npm run calibrate`: fast scroll no longer starves anyone (was 30 starved); predators still catch 24 (5 squids) / 38 (10 squids) in 20 min of non-stop fast scroll; everything else ~unchanged.

### ❔ Not verified
- Real GPU/phone performance of the shafts; how they look on a big screen.
- `php artisan test` not rerun (no PHP/Blade change).

### Next
- E3: the comb-jelly avatar.

---

## 2026-12-08 (6): Lab numbers as base, more sliders, E1 three-state theme

**Branch:** `claude/3d-interactive-ecosystem-cb1271` · **Goal:** Luan's lab numbers (tuned at 4×) become the defaults; continue the plan.

### Done
- `ECOSYSTEM_CONFIG`: eatRate 0.08→0.13, avatar emit 0.2→0.47, plant regen 0.05→0.04, catchChance 0.4→0.7, leash 35→25 (Luan: plants regrew faster than the school ate).
- Lab panel: sliders for seekBelow, plant food, lure pull, predator food, breedAfter, star dust; **copy rules** button (JSON to clipboard + console) so tuned values can be pasted back.
- **E1:** `<x-darkmode-button />` is now a dark · auto · light radio switch. Auto = local hour at entry (inline script writes `<html data-daytime>`), stored as *no* `localStorage.theme`; Filament's `"system"` still follows the OS and shows as auto. `darkMode_button.js` exports `isDark`, `themeMode`, `daytimeAt`, fires `themechange`. Strings `a11y.theme`, `theme.{dark,auto,light}` (en/es); `a11y.dark_mode` removed (unused).

### ✅ Works (verified)
- `npm test`: 10 files passed (theme tests rewritten: rule table, hour edges 05:59/06:00/17:59/18:00, sync, events, OS only for "system", storage event, blocked storage).
- `php artisan test`: 87 passed, 1 failed (known sitemap).
- Browser (`http://localhost:8091`, throwaway container): at 23:00 with no key → dark, switch on auto; clicking Light saves `"light"`, both switches move, page turns light; mobile header (375 px) fits the wider switch.
- `npm run calibrate` with the new base: 5 squids keep everyone in every scenario except **fast scroll (generation 5, 21 caught)**; 10 squids: + predators 6 caught, fast scroll 38 caught.

### ❔ Not verified
- The Filament admin with the key missing (it uses its own default; not opened).
- Memory tests not rerun (no 3D change this entry besides the panel).

### Next
- E0b open questions for Luan (fast scroll, meal length, predators, breeding).
- E2: World reads `html.dark` / `data-daytime` and listens to `themechange`.

---

## 2026-12-08 (5): E0, the ecosystem simulation + lab

**Branch:** `claude/3d-interactive-ecosystem-cb1271` · **Goal:** Luan: start E0 (simulation, calibrate by running it). Portfolio untouched: new work goes into its own level and link.

### Done
- `resources/js/World/ecosystem/`: `Ecosystem.js` (rules, `ECOSYSTEM_CONFIG`), `headless.js` (`moveSquids`, `runHeadless`), `random.js` (mulberry32). Rules as in docs/ecosystem.md; two calibrations made while probing: the avatar's plankton is a **snack** (fills a squid only to 0.45; with a full meal nobody was ever hungry), and `rejoinDistance` (40) is larger than the leash (35) so squids at the school's own plants don't flip lost/found.
- `npm run calibrate` (`tests/js/calibrate-ecosystem.mjs`): table of 5/10 squids × avatar only / two plants / + predators / slow scroll / fast scroll.
- `LabLevel` (`/{locale}/lab`, local/testing only, `noindex`): the sim drives 10 squid slots (dead hidden), placeholder dots per source kind (`sourceMarkers.js`, InstancedMesh), DOM panel (`ecosystemPanel.js`: stats, hunger bars, sliders, 0/1/4/16×, seed, restart, max alive), sub pellets paused while loaded, `window.__lab` for the console. `Level.updateSwim()` extracted from `tick()` (no behaviour change).
- Bug found and fixed in the browser: sources copied their numbers at creation, so the sliders didn't reach them → `eco.refreshSources()`.
- Tests: `ecosystem.test.js` (12), `lab.test.js` (5), `LabPageTest.php`, memory spec covers `lab`. Docs: architecture (tree, lab, route), development (calibrate), CLAUDE.md, plan (E0 ticked, E0b calibrate added).

### ✅ Works (verified)
- `npm test`: **10 files passed**. `npm run test:memory` (Playwright 1.49.1 container): **8 passed**, lab steady state 0 GL objects / 0 listeners left, +0.27 MB heap.
- `php artisan test` (one-off container, `testing` DB): **87 passed, 1 failed** = the known sitemap bug.
- In the built-in browser at `http://localhost:8091/en/lab` (throwaway container `luane-eco-app` serving this worktree with `npm run build` assets): squids follow the yellow-white avatar dot, cyan plants / red lures / pale drift visible, panel updates, 16× works. At 16× for ~170 s: one squid foraging at the only plant inside the leash (0.69 food, under `minAmount` 0.8), the rest snacking at the avatar — the rules as written.
- First calibration table (1200 s, seed 1): 5 squids lose nobody except 1 caught in "fast scroll"; 10 squids lose 3–7 depending on the scenario.

### ❔ Not verified
- Real GPU, phones/touch, the dark/light theme of the panel (it is always dark).
- Whether the numbers *feel* right: that is E0b, with Luan.

### Next
- E0b: Luan plays the lab and we set targets; then E1/E2 (theme + day/night).
- Stop the container when done: `docker rm -f luane-eco-app`.

---

## 2026-12-08 (4): More ecosystem decisions

**Branch:** `claude/3d-interactive-ecosystem-cb1271` · **Goal:** record Luan's answers to the open questions (docs only).

### Done
- `docs/ecosystem.md` and plan Phase 2b updated: avatar = comb jelly; day 06:00–18:00; red predator lights; long absence raises predators on every level; squid cap 10 (performance test later); "read" = end reached + `words / 450 wpm` with a floor; three nest checkpoints per page (top, middle, end) that give points, plus hidden points (scroll patterns, touching a nebula); points buy the later mechanics; home tutorial (squids + food near the header, then three post seeds with speech bubbles); reset button in the menu; sound later. Scenery exploration is allowed under the indirect-play rule; creatures are never touched.
- Found that `/{locale}/privacy-policy` already exists (Clarity, GA, cookies) but is English-only and hard-coded; plan item E9b adds the ecosystem storage and translation.

### ❔ Not verified
- The 450 wpm threshold and the ~240 wpm average are from general knowledge, not measured on this blog.

### Next
- E0: simulation core + debug panel, then calibrate.

---

## 2026-12-08 (3): Ecosystem design + consolidating the 3D branches

**Branch:** `claude/3d-interactive-ecosystem-cb1271` (worktree, from `3d`) · **Goal:** Luan: talk through the next 3D stage (an indirectly-played ecosystem), write the decisions down, and consolidate the parallel 3D work first.

### Done
- Fast-forwarded to `3d` (`91166d0`). Brought in, as two commits, the uncommitted work of two other worktrees (their folders were left untouched):
  - **Ping portfolio** (`portfolio-interactive-ocean-space`, session idle, its entry below): applied with 3-way merge. On `3d` the sub patrols and the squids orbit the pointer, so `config.submarinePark` became `config.pointerPark` → `PointerTarget.parkSpot`, and `PortfolioLevel` now shifts the sub's patrol path with the camera (the squids' per-vehicle paths no longer exist). Its test checks `orbit` instead of `follow`.
  - **Submarine food** (Kilo worktree `implement-squid-food-mechanic-and-halo-movement`, last touched 2026-12-03): `FoodDropper` + `Level.feed()` + `VehicleStateController.setFood()`, rewritten on top of the orbit (food overrides orbit/wander; `aim()` leaves a feeding squid alone). First pellet now drops on the first tick. Also its Vitest Windows fix (`fileURLToPath`). Left out: the halo that flashed ahead to the pointer.
- New `docs/ecosystem.md` (game design "La Fosa"), plan Phase 2b (E0–E14), architecture updated (food, `pointerPark`).
- Medium check (web search): writers can import a CSV/TXT list and export existing lists; new subscribers' emails are no longer shared; no public API found.

### ✅ Works (verified)
- `npm test` (Node 22 on Windows): **8 files passed**, 86 tests.
- `npm run test:memory` in `mcr.microsoft.com/playwright:v1.49.1-noble` (fresh `npm ci` in an anonymous volume): **7 passed**. The first run failed with +3 WebGL buffers on all three steady-state tests: the pellet geometry uploaded with the first drop at 3 s, after the baseline. Dropping on the first tick fixed it.
- `php artisan test` in a one-off `luane-app:dev` container on this worktree (vendor volume `luane_vendor`, DB forced to `testing` by `phpunit.xml`): **86 passed, 1 failed** = the known sitemap `short_open_tag` bug.

### ❌ Broken / not working
- Sitemap test, pre-existing (plan Phase 2).

### ❔ Not verified
- Nothing looked at in a browser: how the food from the patrolling sub mixes with the pointer orbit (squids leave the pointer for pellets within 70 units, 2.5× faster), and Ping on top of `3d`'s orbit. Tune in `Level.config.food` / `FoodDropper.js`.
- `.env` was copied from the main checkout into this worktree (gitignored) to run the PHP tests.
- The other two worktrees still hold their uncommitted copies; they were not cleaned up.

### Next
- Luan reviews the consolidated branch live, then merges it into `3d` (or replaces `3d` with it).
- Start Phase 2b with E0 (simulation core) + E1/E2 (theme and day/night).

---


## 2026-12-08 (2): Glass panes on blog index, category and search

**Branch:** `3d` · **Goal:** Luan: same panes as home on the blog lists.

### Done
- `blog/index.blade.php` (index + category) and `blog/search.blade.php`: no full-width `.skl-glass` sheet; each post is a pane (`post-card` `'card' => true`), 2–2.5 rem apart; the empty-state message is a pane too; pagination and RSS link sit on the open sea. The lead post's cover is `rounded-lg` inside its pane.
- Footer: `Â©` → `©` (mojibake from `46cde42`, **also live on `main`/production**).
- Docs: architecture.md, CLAUDE.md, plan.md.

### ✅ Works (verified)
- `php artisan test`: 81 passed, 1 failed (known `SeoTest` sitemap).
- Playwright screenshots (SwiftShader, scratch script): `/en/blog` dark + light 1366×860, `/es/blog` dark 390×844, `/en/blog/category/english` dark desktop + light mobile, `/en/blog/search?s=death` (1 pane) and `?s=zzzqqq` (empty pane) mobile. Squids/sub visible in the gaps, no page errors, no horizontal overflow.

### ❔ Not verified
- Pagination on a pane layout (no list has a second page locally); real phone / GPU.

### Next
- Cherry-pick the footer `©` fix to `main` if it should ship before `3d`.

---

## 2026-12-08: Home on separate glass panes, work moved to branch `3d`

**Branch:** `3d` (new, from local `main`) · **Goal:** Luan's desktop + mobile screenshots: break home's single glass sheet so the squids show more; keep the 3D work off `main` so a push doesn't deploy it.

### Done
- Branch `3d` created at `dec81fd` (it carries the two unpushed 3D commits `80caa32`, `dec81fd`). Local `main` moved back to `origin/main` (`46cde42`); nothing pushed.
- `.skl-glass-card` in `app.css` (rounded-2xl + full border; used together with `.skl-glass`).
- `home.blade.php`: no full-width sheet. The intro is a pane up to 46 rem wide (open water on its right on desktop); "Latest from the blog" heading and "All posts" sit on the open sea; each post is its own pane (`post-card` gets `$card`), 2–2.5 rem apart; the portfolio box is its own pane, aligned with the first post on desktop. Mobile: same panes with side margins and gaps.
- `post-card`: new `$card` flag (glass pane, hover border pink/yellow); without it the blog list is unchanged.
- Docs: architecture.md (Reading pages), CLAUDE.md (conventions), plan.md.

### ✅ Works (verified)
- `php artisan test`: **81 passed, 1 failed** (`SeoTest` sitemap, the known `short_open_tag` issue).
- Playwright 1.49.1 (SwiftShader), `/en`, 1366×860 dark + light and 390×844 dark (two scroll depths): the panes render, squids and the sub are sharp in the gaps and blurred under the panes, no page errors, no horizontal overflow. Note for screenshots: rewriting `localhost:5174` with `page.route` breaks Vite's module imports (`ERR_BLOCKED_BY_CLIENT`); a TCP forward inside the container (localhost:5174 → node:5174, localhost:8080 → app:8000) works.

### ❌ Broken / not working
- Nothing new.

### ❔ Not verified
- `npm test` / `npm run test:memory` not run (no JS changed).
- Real phone, real GPU.

### Next
- Decide whether blog index/category/search also get panes instead of the sheet.

---

## 2026-12-07: Squids chase the pointer, the submarine loops the path

**Branch:** `main` (uncommitted) · **Goal:** swap the roles: the school follows the mouse and circles it once it arrives; the submarine drives the path loop. "La comida está apagada": there is no food in the code (grep found none), so I read it as "no food mechanic"; nothing added.

### Done
- `systems/PointerTarget.js` (from the old `SubmarineController` input code, which is deleted): mouse / touch → world point on y = 0, parks upper-left until the first input.
- `systems/SubmarinePatrol.js`: Yuka vehicle with follow-path (speed 2.5, maxForce 4, y = 8) that loops `level.path`; copies position, yaw, bank and propeller spin onto the mesh. `Level.load()` and `onResize()` give it the waypoints.
- `VehicleStateController`: states now `orbit` / `wander`; the follow-path behaviour and per-vehicle path are gone. `aim(point, delta)` seeks a spot on a circle around the pointer, 0.9 rad ahead (spiral in, then lap); 1.7× faster while farther than 2 radii. `Level.config.squids.orbit = { radius: [8, 14], direction: 1 }`.
- `World`: `world.pointer` (new) + `world.submarine` (now the patrol); updatables `[pointer, level, submarine]`.
- Tests: `levels.test.js` (aim geometry, chase speed, a lone squid circles at radius 5–16 for ≥ 1 lap), `submarine.test.js` (renamed; PointerTarget + SubmarinePatrol), `world.test.js` adjusted. Docs: architecture.md.

### ✅ Works (verified)
- `docker compose run --rm node npm test`: **60 passed** (jsdom `getContext` warnings are pre-existing).

### ❌ Broken / not working
- `npm test` on the Windows host fails at startup (`lstat 'C:\C:'`, vitest path handling); it runs fine in the node container.

### ❔ Not verified
- `npm run test:memory`: Playwright's Chromium isn't installed in the node container, so all 7 specs failed to launch. Not run.
- Not looked at in a browser: the feel of the orbit (radius 8–14, chase 1.7×, sub speed 2.5) and how it reads on home/blog over the glass sheet. Tune in `Level.js`, `VehicleStateController.js`, `SubmarinePatrol.js`.
- Before the first mouse move the school circles the parking spot (upper-left), not the old path.

### Next
- Look at it live and tune; decide if the pointer-less rest spot should differ per level.

---

## 2026-12-08: Portfolio "Ping" (sea, space, screen) + mobile menu button

**Branch:** `claude/portfolio-interactive-ocean-space-d9923b` (worktree; nothing committed) · **Goal:** Luan: an interactive portfolio like the home, themed sea / universe / digital space ("the black can be one or all"), and a mobile menu button that reads as a menu button.

### Done
- Concept "Ping" (brief, 3 concepts, palette, motion, compositions in the new `docs/DESIGN.md`): the page is a sonar. The submarine pings every 7 s, a click/tap on the water pings there, hovering/focusing a project or CTA pings; rings light the particle field and make squids glow. One black: scrolling moves a single `depth` driver from sea (plankton) to space (stars) to screen (pixel grid).
- 3D: `components/abyssField.js`, `components/sonar.js`, `PortfolioLevel` rewritten (depth from `[data-depth]`, pings, school follows the camera, theme observer), `uGlow` in `squidSwim.js` + `vehicle.glow`, `config.submarinePark` → `SubmarineController.parkSpot`. `<x-three-canvas>` is now `fixed inset-0` (home too: before, a strip at the bottom showed no canvas).
- `portfolio.blade.php` rebuilt: hero (one `<h1>`, project count, CTAs), projects as a numbered list with a skill filter (`projectFilter.js`), two depth bands, "What I do", about + contact (mailto from `config('site.email')`, social pills). `PortfolioController` passes only skills that have projects. New lang keys in en/es; unused old keys removed.
- Mobile header: labelled "Menu" pill (`aria-expanded`, becomes X), full-screen menu panel with big links + socials, Escape/outside-click close, scroll lock; compact EN/ES switcher; bottom bar removed, floating back-to-top (it used `translateX`, which caused horizontal overflow on phones; now opacity/scale).
- Small fixes: email icon `akar-icons:mail-fill` (doesn't exist) → `akar-icons:envelope` in `config/site.php`; footer "Â©" → "©"; Tailwind variant `pointer-coarse` ("tap" vs "click" copy).
- Tests: `tests/js/unit/portfolio.test.js` (new), `ui.test.js` (filter, new menu), `world.test.js`, memory spec (level switching ends on portfolio), `tests/Feature/PortfolioPageTest.php` (new), `NavigationTest` (labelled menu button). Docs: architecture (mobile header, portfolio level, tree), development (tests), plan.

### ✅ Works (verified)
- `vitest` **72 passed**; memory tests **7 passed** (0 leftover GL objects/listeners); `php artisan test` all new tests pass, 1 failure = the known `SeoTest` sitemap (`short_open_tag`).
- Playwright on a production build (container on :8090), light + dark, 1440×900 and 390×844: no horizontal overflow, no console errors, idle motion present, CLS 0.045 desktop / 0.001 mobile, desktop LCP 2.3 s, ~94 fps scrolling (SwiftShader). Every hover target reacts. Dark and light both readable in every section, including the open menu.
- axe: no violations from the new page content.

### ❌ Broken / not working
- Mobile LCP 3.6 s on the throttled phone (target 2.5 s); probably the sitewide Google Fonts CSS. Added to plan.md.
- axe contrast: pink `#DC105F` links on the dark desktop header (4.05:1) and footer (3.61:1), pre-existing, sitewide. Added to plan.md.
- `/es/portfolio` shows English project descriptions (DB field is single-language). Added to plan.md.

### ❔ Not verified
- Real GPU / real phones and Safari/Firefox (only headless Chromium with SwiftShader). Whether 3000 points + blur glass hold 60 fps on a low-end phone.
- The compact language link colour fix (white instead of pink) was made after the last axe run.
- Luan's taste on the copy (hero lead, band lines) — written by me in both languages; adjust in `resources/lang/*/portfolio.php`.

### Next
- Luan reviews it live and decides on a commit. Then the plan follow-ups: project translations, dark pink token, fonts/LCP, favicon + OG image, project detail pages.

---

## 2026-12-03 (3): Glass over the sea, darker dark mode, home level, slower school

**Branch:** `feature/submarine` (main checkout, on top of the uncommitted submarine work; nothing committed) · **Goal:** Luan's screenshots: darker background; the post list as glass so the squids and the sub show through, legibility first; the same on home with its own level; slower motion.

### Done
- New token `skl-abyss` `#060A13`: the dark `skl-paper` background (was `skl-grey` `#101828`).
- `.skl-glass` in `app.css`: 72 % white / 60 % abyss tint + `backdrop-filter: blur(16px) saturate(140%)`, top hairline + inset highlight. Opaque fallback without `backdrop-filter` or with `prefers-reduced-transparency`. Used for the post-list sheet on blog index/category/search and for home's lower half.
- Home: hero (name + tagline) sits on the open sea in a `min-h-[58dvh]` band; the intro paragraph, latest posts and portfolio move onto the glass. `<x-three-canvas level="home" />` (component now takes `level` → `data-level`). Layout loads `3dMain.js` on `home` / `home.fallback` too.
- `levels/HomeLevel.js`: pink path in the open water right of the name (x 22–50, z −34…2), `narrowWaypoints` behind the title on phones, spawn on the path, `maxSpeed` 2.2. `levelFor` also maps `/`, `/en`, `/es` to it.
- Slower: base `Level.config.squids.maxSpeed` 5 → 3 (portfolio and blog inherit it). Submarine `FOLLOW_RATE` 6 → 2.5 and `TURN_RATE` 8 → 4 (the sub chased the cursor quickly on desktop). Assumption: "make it slower" meant both the school and the sub.
- Tests: `levels.test.js` (home paths, speeds, narrow waypoints), `world.test.js` level switching now cycles through 3 levels, memory spec covers `home`, `HomePageTest` checks `data-level="home"`.
- Docs: architecture (Reading pages, Home level, diagram, tree), CLAUDE.md (3D bundle routes, glass), plan (per-page levels `[~]`, two new bugs below).

### ✅ Works (verified)
- `npm test` **54 passed**. `npm run test:memory` **7 passed** (new `home: steady state` has 0 leftover GL objects/listeners, +0.25 MB heap).
- `php artisan test`: **80 passed, 1 failed** (`SeoTest` sitemap, see Broken; unrelated).
- Playwright (SwiftShader) screenshots, mouse moved so the sub sits under the glass: `/en/blog` dark + light at 1366×860, `/es/blog` dark at 390×844, `/en` dark top and scrolled. Home loads the `home` level; the school loops right of the name on the pink path; squids and sub show as soft shapes through the glass; no horizontal overflow. The only console messages were the HMR websocket (unreachable from the screenshot container) and SwiftShader `ReadPixels` warnings.

### ❌ Broken / not working
- **Sitemap 500 in the dev container** (pre-existing, from `64a6d04`): `short_open_tag=On` makes the `<?xml` string in `seo/sitemap.blade.php` a ParseError. Added to plan.md.
- **Submarine drag handle unstyled on touch** (in the uncommitted submarine work): its CSS is in `resources/sass/app.scss`, which Vite no longer builds. Added to plan.md; not changed here.
- `public/hot` was missing again at the start (Vite running), so the app served old `public/build` assets until `docker compose restart node`.

### ❔ Not verified
- A real GPU and Safari/Firefox: `backdrop-filter` blur over a WebGL canvas that redraws every frame may cost frames on low-end phones. If so, lower the blur or drop it on `(pointer: coarse)`.
- Contrast was estimated, not measured with a tool (worst case: muted text over a blurred red squid at 60 % tint).
- Whether 2.2 / 3 and the sub's 2.5 feel right live: tune in `HomeLevel.js`, `Level.js`, `SubmarineController.js`.

### Next
- Luan watches it live; commit (the submarine files are still uncommitted on this branch).

---

## 2026-12-03 (2): JSON-LD graph

**Branch:** `ccr-c1658e11-q5ji9c` (PR #11) · **Goal:** next step of plan item A.

### Done
- `<x-seo>` now prints one `application/ld+json` `@graph`: `WebSite` + `Person` (`config/site.php`, `sameAs` = only `https://github.com/skLuan`, taken from the repo URL) + a `WebPage` by default. Posts pass `BlogPosting` + `BreadcrumbList`. The placeholder JSON-LD in the footer was removed.

### ✅ Works (verified)
- `php artisan test`: 72 passed (PHP 8.3, local MariaDB). New test decodes the JSON and checks the node types on `/en` and on a post.

### ❔ Not verified
- Google's Rich Results / schema validator (no network tool used). Category and blog-index pages use the default `WebPage`, not `Blog`/`CollectionPage`. Social URLs for `sameAs` and the navbar/footer links are still unknown to me; Luan must supply them.

### Next
- `<h1>`/outline on portfolio, `/` redirect by language, `seo:audit`.

---

## 2026-12-03: SEO head tags, robots.txt and sitemap.xml

**Branch:** `ccr-c1658e11-q5ji9c` (from `develop/blog` merge `777ce02`) · **Goal:** "take HEAD and continue the general plan": first open slice of Phase 0.5 item A.

### Done
- `<x-seo>` (`app/View/Components/Seo.php` + `components/seo.blade.php`) replaces the bare `<title>` in the layout: description, canonical, `hreflang` (+ `x-default`), Open Graph, Twitter card and optional robots. Static pages (home, portfolio, privacy; also their unprefixed copies) get a localized canonical and alternates automatically. Blog post/index/category pass their own values (post: `seo_meta` overrides, translations as alternates, `og:type=article`, cover as image); search is `noindex,follow`; a draft or `noindex` post is `noindex`.
- `SeoController`: dynamic `/robots.txt` (blocks `/admin`, `/login`, has the `Sitemap:` line; `public/robots.txt` deleted) and `/sitemap.xml`.
- New `seo.description` string in en/es. `tests/Feature/SeoTest.php` (6 tests). `plan.md` item A set to `[~]`; `architecture.md` route table updated.

### ✅ Works (verified)
- `php artisan test`: 71 passed in this container (PHP 8.3.6 with `composer install --ignore-platform-req=php`, local MariaDB 10.11, `.env` copied from `.env.example`, `npm run build`).

### ❌ Broken / not working
- Nothing known. Still open in item A: JSON-LD `@graph`, `<h1>` and heading outline on portfolio, `/` redirect by language, `llms.txt`, Markdown posts.

### ❔ Not verified
- Anything under PHP 8.4 (the real target); locks need 8.4 and I ran 8.3 ignoring that. CI will show it.
- Docker, `npm test` / `npm run test:memory` (not run; no JS was changed).
- The pages in a browser; I only read the rendered HTML in tests. `og:image` for covers relies on `Storage::disk('blog')->url()` being absolute: unchecked. If it is relative, social crawlers will ignore it.
- Whether Search Console accepts the sitemap.

### Next
- JSON-LD `@graph` through `<x-seo>`, then `<h1>`/outline on portfolio, then `seo:audit` (A2).

---

## 2026-12-02: Squid tentacles move like they're in water

**Branch:** `develop/frontend` (main checkout, not committed) · **Goal:** Luan asked for the model's tentacles to animate as if in water while the squids move.

### Done
- Read `squid_mini2.glb`'s JSON: 50 box nodes (UUID names), **no skins, bones or animations**. So the arms are bent in the vertex shader, no rig.
- New `components/squidSwim.js`: `addTentacleAttribute()` (per-vertex `aTentacle` = weight 0 mantle → 1 tips, angle around the body axis) and `addSwimToMaterial()` (`onBeforeCompile` after `begin_vertex`, `customProgramCacheKey`). Travelling wave base → tip, radial open/close + sideways sway; with speed the beat gets faster and the arms stream back and close in.
- `squidModel.js` takes a `tentacles` option. `Level.config.squids.model.tentacles` = anchor `{x: -0.017, y: 0.012, z: -0.127}`, reach 0.6 (measured from the .glb bounds: head ring at z ≈ 1.3 in file units, longest tip ~3.5 world units away), amplitude 0.07, trail 0.12 (fractions of `length`). Bounding sphere grown by the max offset so culling doesn't clip arms.
- `Level.tick` advances `uTime` and eases each `vehicle.swim` toward speed/maxSpeed. `squid.js` sets `onBeforeRender` to write that squid's phase + swim into the shared uniforms (`uniformsNeedUpdate`). Cones are untouched.
- Tests: `squidSwim.test.js` (new, 2), +1 in `squidModel.test.js`, +2 in `world.test.js`. Docs: architecture (Tentacles paragraph + tree), development (test list), plan (ticked).

### ✅ Works (verified)
- `docker compose run --rm --no-deps node npm test`: **47 passed**.
- `npm run test:memory` in the Playwright 1.49.1 image: **6 passed**, 0 leftover buffers/textures/programs, no console errors (so the patched shader compiles in Chromium/SwiftShader).
- Close-up screenshots of one squid (scratch Playwright script, top and side views, swim 0 and 1, several `uTime`s): arms wave, boxes stay joined, at swim 1 they trail back and close in.

### ❌ Broken / not working
- Nothing found.

### ❔ Not verified
- Not looked at in a real browser with a GPU, or on the real pages (`/es/portfolio`, `/es/blog`); only in the harness. The stack was stopped.
- At the page's camera height (120) a squid is ~70 px, so the idle wave is subtle. 0.07 is a guess from stills; tune `amplitude` after watching it live.
- Normals aren't recomputed after the deformation (assumed fine for small offsets on boxes).

### Next
- Luan watches it live and tunes `amplitude` / `trail`; commit.

---

## 2026-12-01: Reading redesign of home, blog and post (Medium as the reference)

**Branch:** `develop/blog` (main checkout, not committed) · **Goal:** Luan's brief: rework home, blog and blog post. Medium is the reading app Luan uses most.

### Done
- **Concept:** two voices. Chakra Petch (machine) for titles, meta and UI; **Literata** (human, a serif built for e-reading) for prose. The reading happens on an opaque `skl-paper` sheet: white, or `skl-grey` navy in dark mode. On the blog index, category and search pages, the squid canvas shows only in the header band and the sheet scrolls over it. Posts have no canvas.
- **Layout hooks:** `@section('body_class')` and `@section('full_bleed')` in `layouts/app`. Literata is added to the Google Fonts link, and there is a new `font-skl-reading` token.
- **Home:** `HomeController` (replaces the closure for both `home` and `home.fallback`). Big name, lede in Literata, then the latest 3 posts of the locale and a portfolio block.
- **Blog index/category/search:** Medium-style rows (title, dek, date, reading time, categories, thumbnail on the right). The first post on page 1 gets a wide cover. New search form styling.
- **Post:** 720 px column, byline row (author or `app.name`, reading time, date), cover breaks out 64 px each side on desktop, `.skl-prose` body (20 px / 1.8 on desktop, 18 px on mobile), category chips. Reading progress bar via a CSS scroll timeline (`.skl-progress`), no JS.
- `Post::readingMinutes()` (230 wpm). New strings `home.latest_posts|all_posts|portfolio_line|portfolio_link` and `blog.read_time` in en and es. New Spanish pagination strings (`resources/lang/es/pagination.php`, `es.json`): `/es/blog` used to say "Showing … Previous/Next".
- Footer: the top border is now `skl-white/15`; it was invisible against the navy dark sheet.
- Tests: new `HomePageTest` (4 tests). `BlogLocaleTest`'s h2 check now matches structure instead of an exact class list.
- Docs: `architecture.md` (Reading pages, routes), `plan.md` (progress bar and redesign ticked, Firefox and home-copy items), CLAUDE.md conventions.

### ✅ Works (verified)
- `php artisan test` **69 passed**. `npm test` (with its config) **42 passed**. `npm run build` OK. `artisan optimize` + `optimize:clear` OK.
- Playwright screenshots (1.49.1 image, on the compose network) of `/es`, `/en`, `/es/blog`, a category, search and two posts, at 1366×860 and 390×844, light and dark. **No page errors**, and `scrollWidth == clientWidth` on every one. Squids render in the blog header band in both themes.
- Progress bar: `scaleX` is 0 / 0.25 / 0.51 / 0.77 / 1 at 0 / 25 / 50 / 75 / 100 % scroll (Chromium).
- `/es/blog` now shows "Mostrando", "Anterior" and "Siguiente".

### ❌ Broken / not working
- Nothing found in what was checked.
- Port 8080 was taken by another project (`petslodge-app`), so the app ran on **8081** via a scratch compose override (`ports: !override`). The repo's `compose.yml` is unchanged. `docker compose up -d` will fail the same way while petslodge runs.
- `docker compose run --rm node npm run build` deleted `public/hot`, so the app quietly served the stale `public/build` assets until `docker compose restart node`. That made one round of screenshots misleading. Restart `node` after any build.

### ❔ Not verified
- Firefox and Safari: the progress bar needs `animation-timeline` (Firefox hides it). Literata rendering on those browsers.
- `npm run test:memory` was not run (no JS or 3D changes).
- Contrast was estimated, not measured with a tool: `skl-muted` (65–70 % opacity) and pink/yellow links on both sheets.
- The squids sometimes swim behind the blog tagline on mobile. The text stays on top (z-10) but gets busy for a moment.
- Keyboard focus was not walked through. The rows use a stretched link (`after:inset-0`) with the category links raised above it.

### Next
- Luan reviews the look; commit on `develop/blog`.
- Possible: a JS fallback for the progress bar in Firefox; fix the English home subtitle grammar if Luan wants.

---

## 2026-12-01: Dev database wiped by a test run; restored and guarded

**Branch:** `develop/blog` (main checkout) · **Goal:** Luan couldn't log in to `/admin` and `/es/blog` said "Todavía no hay publicaciones".

### Done
- **Cause (from the DB and the other session's transcript):** every table in `luane` had `create_time` 05:19:54 UTC, all 16 migrations were in batch 1, and every table was empty. The log shows `userId: 1` at 04:42 and 05:09, so the user existed until then. At 05:18:33 and 05:19:44 the squid-model session ran `docker run --env-file <main .env> … luane-app:dev php artisan test` on its worktree. That made `DB_DATABASE=luane` a real env var. `phpunit.xml`'s `<env DB_DATABASE=testing>` had no `force`, so the env var won, and `RefreshDatabase` ran `migrate:fresh` on the dev DB. The 05:20 runs switched to a filtered env file, which is why `testing` was recreated at 05:23. The previous entry does not mention this. Not a routing or merge problem.
- **Restore:**
  - Loaded `docker/db/init/02-production-backup.sql` (phpMyAdmin dump from 2026-11-27) into a temporary `restore_tmp` DB. Checked that the column lists match for the 8 tables, then copied `binshops_blog_*` (5 tables), `projects`, `skills` and `project_skill` into `luane`. Dropped `restore_tmp`.
  - Ran `blog:import-binshops --pair=7:9 --pair=10:11`. The guessed languages were correct in `--dry-run`.
  - Ran `db:seed --class=LocalAdminSeeder`.
- **Guard:**
  - `phpunit.xml` now forces `APP_ENV` and `DB_DATABASE` with `force="true"` on both `<server>` and `<env>`. `<env force>` alone was **not enough**: Laravel reads `$_SERVER` first, and Docker puts env vars there.
  - `tests/CreatesApplication.php` throws if the database is not `testing` (or `:memory:`). This also covers a cached config.
- Docs: `development.md` (no longer says that an env var wins), and a new CLAUDE.md gotcha.

### ✅ Works (verified)
- `luane` now has 13 posts (11 es, 2 en), 10 categories, 3 `seo_meta` rows, 6 projects, 4 skills and 1 admin (`admin@example.test`, id 32). `Auth::attempt` returns true and `canAccessPanel` returns true.
- `/es/blog`, `/en/blog`, `/en/portfolio` and `/admin/login` all return 200. `/es/blog` renders 10 `<article>` elements and no "Todavía no hay".
- `php artisan test`: **65 passed**. It also gives **65 passed** with `-e DB_DATABASE=nonexistent_db`.
- **Mutation:** without `force` (temporary config, env var set to `nonexistent_db`, never `luane`), the guard threw `Refusing to run tests against database [nonexistent_db]`. With only `<env force>`, 64 tests failed on the guard. `luane` counts were unchanged after every run.

### ❌ Broken / not working
- **Lost for good:** anything created locally between the 2026-11-27 dump and 05:19 today. That includes the original local user (email unknown), local post edits, and translation links made in the panel beyond the two pairs above. There is no binlog or general log.

### ❔ Not verified
- Logging in through the browser (only checked with `Auth::attempt`).
- Whether the original local import used other `--pair`/`--set` values.
- Using `DB_DATABASE=testing_xxx` for a worktree no longer works, because the value is forced. That's on purpose. Run worktrees one at a time.

### Next
- Commit the guard (`phpunit.xml`, `tests/CreatesApplication.php`, docs).

---

## 2026-12-01: Squid model (#22) replaces the cones

**Branch:** `claude/3d-squids-991d12` (worktree), rebased onto `develop/blog` at `f51f2d4` and fast-forwarded into it · **Goal:** continue the 3D squid work. The next open Phase 2 item was the `.glb` model.

### Done
- **Cause of the 2025 "flicker" attempt** (b8d441e): `squid_mini2.glb` is **50 separate box meshes** (Blender export, no hierarchy, one shared `MASK` + double-sided material with a 1.4 kB pixel-art texture). The old code took `gltf.scene.children[0]`, which is one box. It loaded the file once per squid and set a scale that Yuka then overwrote.
- New `components/squidModel.js`: loads the glTF once per level (GLTFLoader + `LoaderManager`), bakes every part's node transform into one merged `BufferGeometry`, centres it and scales its z length to `config.squids.model.length` (6; the cones were 5). The result is one mesh per squid: 6 draw calls for 5 squids + the path line.
- `Level.squidAsset()`: model or, if it fails or `model: null`, the old cone with a `console.warn`. Geometry, material and texture go into `disposables`. The texture is freed with `dispose()` plus `ImageBitmap.close()`.
- `World` has a new `loadModel` option (injectable glTF loader, for tests). The harness Vite config serves Laravel's `public/`.
- Tests:
  - New `squidModel.test.js` (6 tests).
  - 5 new tests in `world.test.js`: all parts in one geometry, one load per level, texture freed on switch, cone fallback, `model: null`.
  - The memory spec now fails if the real textured model isn't the one loaded.
- Docs: `architecture.md` (squids, file map), `development.md` (JS tests), `plan.md` (#22 ticked, new colour item, bundle note).

### ✅ Works (verified)
- `npm test` **42 passed** (node:22 container). `npm run test:memory` **6 passed** (Playwright 1.49.1 image). GL deltas are 0 for buffers and textures in every scenario. Heap: +0.2 MB steady, +0.7 MB after 20 switches, +0.8 MB after 15 recreations (limits 1/2/3).
- **Mutation:** with the texture dispose disabled, the memory test showed **+20 textures** after 20 switches and failed, and the unit test failed too. Reverted.
- **Orientation:** the camera's screen-up is world −z, the vehicle heading was (−0.13, −0.99), and the mantle is drawn at the top. So the squids swim mantle-first with the tentacles trailing, and no `rotateY` is needed.
- **Real Laravel pages** (:8080 main stack, with this worktree's Vite inside the Playwright container serving the page's `localhost:5174` assets): on `/en/portfolio` (light and dark) and `/es/blog` (dark), the `.glb` returned 200 from Laravel, 5 textured squids (1800 vertices each) were drawn, and there were **0 page errors or warnings**. Screenshots were saved in the session scratchpad, not in the repo.
- **After rebasing onto `develop/blog`** (worktree, before the fast-forward): `npm test` 42 passed, `npm run test:memory` 6 passed, `vite build` OK. PHP in a throwaway `luane-app:dev` container run as CI does (`.env.example` → `.env`, `key:generate`, DB `testing` on the stack's MariaDB): `optimize` + `optimize:clear` OK, `php artisan test` **65 passed** on top of `f51f2d4` (64 on `e0f0de6` before that commit landed). The memory suite ran on `e0f0de6`; `f51f2d4` only touches Blade, PHP tests and docs.
- `vite build`: 3D chunks `three.module` 518 kB + `index` (yuka, levels, GLTFLoader) 105 kB + World 5 kB + entry 1.7 kB, about 630 kB total (530 kB before), ~163 kB gzip.

### ❌ Broken / not working
- Nothing found. **Visible change:** the blog squids are now the model's red, not purple (the level colour only applies to the cone fallback). Added to `plan.md` as a decision.

### ❔ Not verified
- **Flicker on a real GPU.** Only SwiftShader screenshots (stills) were checked, and they showed no z-fighting. The original flicker was never reproduced, so it's a guess that it came from the single-box/scale bug.
- Mobile, Safari, Firefox. Whether `length: 6` looks right at phone widths.
- The new memory-spec assertion and harness `publicDir` have not run on GitHub Actions yet.

### Next
- Decide the blog squid colour.
- Remaining Phase 2: scroll-driven paths (`.to-path`), per-page levels (home, single post).

---

## 2026-12-01: Theme toggle and language switcher in a mobile header; privacy page overflow

**Branch:** `develop/blog` (main checkout) · **Goal:** Luan's screenshot: move both controls out of the burger menu into the top bar on mobile.

### Done
- New `#mobile-header` (`lg:hidden`, on every page, `sticky top-0`, always `bg-skl-black`):
  - On blog pages, row 1 is the existing category bar. It was its own `fixed` nav and is now inside the header.
  - The last row has the dark-mode toggle (left) and `<x-language-switcher variant="inline">` (right).
  - Both controls were removed from the burger menu.
- **Sticky instead of fixed**: the header takes its own space in the flow, so no page needed new top padding.
- **Privacy pages were wider than a phone** (`scrollWidth` 441 vs 402 px, from the long Google URLs). Fixed with `[overflow-wrap:anywhere]` on the section. This was a pre-existing bug, found while checking the header.
- `NavigationTest`: the controls are now checked in `#mobile-header`, plus a new test that the burger menu no longer contains them.
- Docs: `architecture.md`.

### ✅ Works (verified)
- `php artisan test` **65 passed**, `npm test` **31 passed**.
- Playwright on :8080, 402×874 mobile emulation:
  - The header sits at the top of `/es`, `/en/portfolio`, `/es/blog`, a category, a post and privacy: 49 px tall, or 102 px on the blog with categories.
  - The first content in `<main>` starts below it, so nothing is covered.
  - After scrolling to 300/700/1500/3000 px, `getBoundingClientRect().top` stays 0, and `elementFromPoint` at the top is the header.
  - Tapping the toggle sets dark mode, and tapping "English" on `/es/blog/category/memento-mori` goes to `/en/…` (200). 0 page errors.
  - On desktop (1280) the header is hidden.
  - Every checked page now has `scrollWidth` = viewport width.

### ❔ Not verified
- Real phones (iOS Safari's dynamic toolbar with `sticky`). Headless screenshots taken after a programmatic `scrollTo` showed a grey band above the header, while the DOM said it was at `top: 0`. Screenshots after real wheel scrolling show it correctly, so this looks like a screenshot artifact. Not confirmed on a device.

---

## 2026-12-01: Language switcher in the mobile menu

**Branch:** `develop/blog` (main checkout, directly) · **Goal:** Luan's screenshot of `/es/blog/category/memento-mori` at 402 px: there was no way to change language on mobile.

### Done
- `<x-language-switcher>` takes `variant="inline"`. It renders a language icon plus every locale as a plain link (`hreflang`, `lang`), with the current one shown as a highlighted span with `aria-current="true"`. It has no ids and no script, so it can repeat. The default dropdown variant is unchanged (desktop only, once per page).
- Mobile menu: it now sits in one row with the dark-mode toggle (`flex-wrap`).
- `tests/Feature/NavigationTest.php`: on `/es`, `/en/portfolio` and `/es/blog`, the mobile menu (isolated from the HTML) contains the inline switcher, marks the current locale and links to the other one. A second test checks the desktop dropdown is rendered exactly once.
- Docs: `plan.md` (ticked "Language switcher everywhere"), `architecture.md`.

### ✅ Works (verified)
- `php artisan optimize` OK, `php artisan test` **64 passed**.
- Browser on :8080, 402×874 mobile emulation (touch):
  - On `/es/blog/category/memento-mori` and `/es/blog`, opening the menu shows the switcher with "Español" current. Tapping "English" leads to `/en/blog/category/memento-mori` (200, `lang="en"`) and `/en/blog` (200). No page errors. Screenshot: `../PersonalLaravelWepPage-wt/checks/shots/mobile-lang-*.png`.

### ❔ Not verified
- Categories and posts whose slugs differ between languages: the switcher only swaps the prefix, so those may 404. `memento-mori` happens to exist in both. This is the same behaviour as the desktop dropdown; noted in the plan.

---

## 2026-11-30: Merge `a11y/semantic-review` into `develop/blog`

**Branch:** `develop/blog` (main checkout switched from `a11y/semantic-review`) · **Goal:** get all the changes into `develop/blog`: the accessibility work (`90d7a04`) and the dark-mode/images/Breeze cleanup (`9546b98`).

### Done
- `git merge --no-ff a11y/semantic-review`. 5 conflicts:
  - `resources/lang/{en,es}/messages.php`: kept the a11y side, which has all the `a11y.*` keys plus `lang.label`. `a11y.dark_mode` appears once (both sides used the same key).
  - `components/darkmode-button.blade.php`: kept the `develop/blog` version (`data-theme-toggle`, no fixed id). It already had the a11y side's `role="switch"`, label and focus ring. The a11y version still used `id="check-dark-mode"`/`.toggler`, which the current JS no longer reads.
  - `components/navbar/main.blade.php` and `home.blade.php`: took the a11y versions (restructured with landmarks, `$current()` / `aria-current`, social links loop), then re-applied the three changes from `develop/blog`: the toggle in the mobile menu (after the links list), `text-skl-white` on `#mobile-menu`, and the toggle next to the language switcher on desktop. Also re-applied `text-skl-white` on the home description box.
- Auto-merged cleanly: `layouts/app.blade.php` (theme script + skip link + `#main-content`), `menu_buton.js` (a11y's `aria-expanded`/Escape/`invisible`), `blog/show` (no toggle of its own).

### ✅ Works (verified)
- Main stack (`luane-app`, now on `develop/blog`): `php artisan optimize` OK, `php artisan test` **60 passed**. `docker compose exec node npm test` **31 passed**. `npm run test:memory` **6 passed** (clean copy in the Playwright image).
- Browser on :8080 (Playwright through the stack network), 1280 and 390 px:
  - `/en`, `/en/portfolio`, `/es/blog`: 0 page errors, Alpine started.
  - The toggle (desktop navbar; mobile menu after opening it) sets dark, saves `"dark"`, keeps both toggles checked, and `/es/blog` then loads dark.
  - Mobile menu: `aria-expanded` is `"true"` when open and `"false"` after Escape.
  - The blog category bar and search (a11y branch) render next to the toggle (screenshots in `../PersonalLaravelWepPage-wt/checks/shots/merged-*`).

### ❔ Not verified
- Screen-reader behaviour of the a11y changes (only attributes and keyboard Escape were checked).
- Nothing pushed; GitHub Actions (`js`, `memory` jobs) still hasn't run.

---

## 2026-11-30: Images in git, Breeze dashboard/profile removed, site-wide dark-mode toggle

**Branch:** `feat/global-theme-cleanup` (worktree `../PersonalLaravelWepPage-wt/theme`, from `develop/blog` at `eb3d658`) · **Goal:** Luan's answers: (1) put the images in git, (2) delete `/dashboard` and `/profile`, (3) make the colour switch global without breaking anything, using the #16 fix.

### Done
- **Images (#13)**:
  - Committed `public/imgs/{Luan_square.png,hero1.jpg,hero1@2x.png}` (3.1 MB) and the two `3d_meshes/*/textures/gltf_embedded_0.png`.
  - `.gitignore`: dropped the global `*.png`/`*.jpg` rules and added `/public/blog_images/` (14 MB of blog uploads; content, not code).
  - `deploy.yml`: removed `--exclude='/public/imgs/'`, so a fresh server gets the images. `protect *.png/*.jpg/...` is kept, so server-only images survive `--delete`.
- **Breeze dashboard/profile**:
  - Deleted the `/dashboard` and `/profile` routes, `PUT /password`, `ProfileController`, `Auth/PasswordController` and `ProfileUpdateRequest`.
  - Deleted the views `dashboard`, `profile/*`, `layouts/navigation` and `welcome` (unused), plus `AppLayout` and the components only those used (`dropdown`, `dropdown-link`, `nav-link`, `responsive-nav-link`, `modal`, `danger-button`, `secondary-button`).
  - Deleted the broken `app/View/Components/darkmode-button.php` (`class darkmode-button` is invalid PHP; it was never loaded).
  - `RouteServiceProvider::HOME = '/admin'`. Filament `->profile()` gives `/admin/profile` (name, email, password).
- **Dark mode everywhere**:
  - `<x-darkmode-button />` rewritten. There's no fixed id now (`data-theme-toggle`, `data-theme-knob`, `role="switch"`, label `messages.a11y.dark_mode`), so it can appear more than once.
  - It's placed in the desktop navbar (next to the language switcher) and in the mobile menu, and removed from `blog/show`.
  - `darkMode_button.js`: `initThemeToggles()` keeps every toggle in sync, saves `light`/`dark`, follows OS changes while nothing explicit is saved, listens to `storage` (other tabs / admin), and works with storage blocked. `isDark()` is the same rule as the layout's inline script.
  - **Bug fixed:** Filament writes `localStorage.theme = "system"`. The layout treated that as light even with the OS in dark mode. It now means "follow the OS".
- **Light mode readability**:
  - Screenshots before the change (`../PersonalLaravelWepPage-wt/checks/shots/before-*`) showed dark mode was fine, but light mode had black text on `bg-skl-black-90` boxes: the home intro, portfolio "Interactive Designer / Web Development", the "What I do" cards and the mobile menu ("Social").
  - Added `text-skl-white` to those boxes and to `card/project`.
- Tests:
  - `ui.test.js`: the theme cases are rewritten (rule, sync of 2 toggles, OS following, `"system"`, storage event, blocked storage).
  - `AccessControlTest`: `/dashboard`, `/profile`, `PUT /password` → 404, and login → `/admin`.
  - `AdminPanelTest`: `/admin/profile`.
  - Removed `ProfileTest` and `PasswordUpdateTest`.
- Docs: `plan.md`, `CLAUDE.md`, `architecture.md`, `development.md`, `README.md`.

### ✅ Works (verified)
- PHP (worktree code, `luane-app:dev`): `php artisan optimize` OK (compiles every Blade view), `php artisan test` **60 passed**. `route:list`: `admin/profile` exists, `/dashboard` doesn't.
- `npm test` **31 passed**.
- Browser (Playwright, worktree served by its own PHP container + Vite), desktop 1280 and mobile 390:
  - Home, portfolio, blog, a post and privacy in light and dark: **0 page errors**. Light mode text on the dark boxes is readable (screenshots `after-*`).
  - Clicking the toggle (desktop navbar; on mobile after opening the menu) → `dark` class on, `localStorage.theme = "dark"`, both toggles checked, and the next page (`/es/blog`) loads dark.

### ❌ Broken / not working
- Nothing found in this branch.

### ❔ Not verified
- **Merged into `develop/blog` as a fast-forward** (`git fetch . feat/global-theme-cleanup:develop/blog`), without touching any working tree. The main checkout is on **`a11y/semantic-review`** (another session's work, based on `eb3d658`, with ~17 files uncommitted): navbar (~290 lines), home, layout, footer, language switcher, `darkmode-button`, `menu_buton.js`, `blog/*`, and `messages.php` with `a11y.*` keys. Not checked: the main stack on :8080 serves that branch, not `develop/blog`. To make that branch's merge easier, this one already uses its key `messages.a11y.dark_mode` and `role="switch"`. When `a11y/semantic-review` merges `develop/blog`, expect conflicts: `navbar/main.blade.php` (put the toggle in the new structure), `darkmode-button.blade.php`, `home.blade.php`, `layouts/app.blade.php`, `menu_buton.js` (keep both: their aria/Escape + nothing removed here), `messages.php` (same key both sides).
- `/login` (Breeze guest layout) has no theme support and no toggle. It's a plain light page, as before.
- The deploy change (images uploaded) hasn't run on Hostinger. If the server has *different* files with the same names in `public/imgs/`, the repo's copies will replace them.

---

## 2026-11-30: 3D merge, Alpine fixed on every page (#16), dead code removed, JS tests in CI

**Branch:** `develop/blog` (merge `11609b5`, then fast-forward to `a927ad1` from the short-lived worktree branch `fix/phase0-cleanup`) · **Goal:** merge `feat/3d-cleanup` and continue with the plan.

### Done
- **Merged `feat/3d-cleanup`** (`11609b5`). It was a real merge, because `develop/blog` had gained the Hostinger deploy commits (`4013259`, `f84ce2a`). Conflicts: `.gitignore` and `journal.md`, both resolved by keeping both sides (the journal entries in date order). Removed the 3D worktree, the `luane-3d` container, the `luane_3d_node_modules` volume and the branch.
- **#16**: `darkMode_button.js` threw `TypeError` on every page without the toggle. Because `app.js` imports it, `app.js` stopped before `Alpine.start()`. Both global modules now do nothing when their elements are missing, and the toggle shows the current theme on load. The duplicate theme-on-load block was removed (the layout's inline script already does this). Back-to-top now gets its correct state on load instead of only after the first scroll.
- **Dead code**:
  - `/inWork` route and view (#7). The Spanish CV link it held was moved into the plan's "CV page" item.
  - Root `lang/` (#12): `diff` against `vendor/laravel/framework/.../lang/en` showed unmodified Laravel 10 defaults (`auth`, `pagination` identical; `passwords` differs only in a comment; `validation` lacks newer rules). Deleted, not moved.
  - Unused 3D experiments: cube, cylinder, sphere, cone, material, meshGroup, aiVehicle, controls and mathUtils. `LoaderManager` and `coordenatesSettler` are kept for Phase 2.
- **CI**: `tests.yml` has new `js` (`npm test`) and `memory` (`npm run test:memory` in the Playwright 1.49.1 image) jobs. `deploy.yml` calls `tests.yml`, so deploys wait for them.
- Tests: `tests/js/unit/ui.test.js` (5). Docs: `plan.md`, `CLAUDE.md` gotchas, `architecture.md`, `development.md`.

### ✅ Works (verified)
- Main stack after `docker compose restart node`: `docker compose exec node npm test` gives 22 passed (before the cleanup); the documented node-container command works.
- **Real pages on :8080** (Playwright in the Playwright image, on the `luane_default` network, with a small TCP proxy so `localhost:8080`/`:5174` reach the stack):
  - After the 3D merge: `/en/portfolio` and `/es/blog` create the canvas and show the levels (screenshots in `../PersonalLaravelWepPage-wt/3d-shots/real-*.png`). The only page error was #16.
  - After the cleanup: `/`, `/es`, `/en/portfolio`, `/es/blog`, a single post and `/login` all have `window.Alpine` started and **0 page errors**. On the single post, the dark-mode toggle switches to dark and saves `localStorage.theme = "dark"`.
- Worktree code, before the fast-forward:
  - `php artisan optimize` OK, `php artisan test` **63 passed**, `/inWork` gone from `route:list`.
  - `npm test` **27 passed**.
  - CI simulation (clean copy, `npm ci`, Playwright image): `npm test` 27 passed, `npm run test:memory` 6 passed.

### ❌ Broken / not working
- Nothing new found.

### ❔ Not verified
- The new `js` and `memory` jobs have not run on GitHub Actions yet. They were only simulated locally in the same image. They will first run on the next push to `develop/**`.
- In the main checkout, `resources/views/blog/index.blade.php` and `components/navbar/main.blade.php` have **uncommitted changes that aren't from this session**. They were left alone. The :8080 checks above ran with them in place.

### Not a bug (checked)
- Navbar "active" link: on `/en/portfolio`, "Blog" looks highlighted (pink, bold) and "Portfolio" doesn't. That is the design: `a.active` in `app.css` makes the current link yellow, regular weight and smaller.

### Next (needs Luan's decision)
- **#13 Track images**: commit `public/imgs/*` (profile photo, hero) and the mesh textures to git, or serve them from elsewhere.
- **`/dashboard` and `/profile`**: now that admin is Filament (`/admin`), drop the Breeze dashboard/profile and send logins to `/admin`, or give them a working layout.

---

## 2026-11-27: 3D engine as World + levels, GPU memory leak, JS memory tests

**Branch:** `feat/3d-cleanup` (worktree `../PersonalLaravelWepPage-wt/3d-cleanup`, from `develop/blog` at `c90ac2c`) · **Goal:** Phase 2 cleanup. Luan suspected a memory leak and asked for it to be tested; portfolio and blog become levels of one World ("meta game").

### Done
- **Baseline first**: a Playwright test measured the old code in headless Chromium (software WebGL) after a forced GC. Over 30 resizes + 50 scrolls, the heap stayed flat (−0.06 MB) and listeners stayed flat, but **live WebGL buffers went 25 → 55 (+30), on both pages**. Cause: `PathCreator.responsivePath()` made a new `Float32BufferAttribute` on every `resize` event and never freed the old buffer.
- **Refactor**: `World.js` is now the meta game, created once per page. It owns the renderer, camera, lights, `Loop`, `Resizer`, scroll/visibility/reduced-motion input, `loadLevel()` and `dispose()`. `levels/Level.js` is the base level (path line + school of squids, `onScroll`, `onResize`, `dispose`). `PortfolioLevel` and `BlogLevel` contain only config, and `levels/index.js` holds the registry plus `levelFor({ id, pathname })`. Deleted `PortfolioWorld.js`, `BlogWorld.js` (near copies), `vehicleCreator.js` and `entityManager.js`.
- `3dMain.js`: about 2 kB. It loads the engine with `import()` after `requestIdleCallback`, reads `data-level` or the URL, and exports `ready`.
- **Leak fixes and cleanup**:
  - `PathCreator` rewrites its buffer in place.
  - All DOM listeners share one `AbortController`.
  - `dispose()` frees geometries, materials and the renderer, and calls `forceContextLoss`.
  - The squids share one geometry and one material.
  - `VehicleStateController` creates its 4 behaviors once and toggles `.active`. Each vehicle has its own Yuka path.
  - Resize is coalesced to one update per frame, and the pixel ratio is capped at 1.5.
  - The loop pauses while the tab is hidden, and the frame step is capped at 0.1 s.
  - With `prefers-reduced-motion`, only still frames are rendered.
  - Debug-only behind `?debug3d`: the grid and axes (shown in production before) and the click logger. Removed: the key handlers (the space key threw `TypeError`: `cubeGroup` undefined), the double `start()` and the `console.log`s.
  - The `/node_modules/three/...` imports are fixed, and the unused `Addons.js` (GLTF/RGBE) import is removed.
- **Kept the visuals the same on purpose** (each line has a code comment):
  - Lights: the old code passed `color.getHex` (ignored → white), and `HemisphereLight(fn, 5)` made 5 the ground colour (0x000005) with intensity 1.
  - `maxAcceleration` isn't a Yuka property, so `maxForce` stays at its default of 100.
  - `randFloatSpread(-17, 17)` takes one argument, so the real spawn area was x∈[−8.5, 8.5], z∈[−19, 19].
  - The mesh `scale(40)`/`rotateY` never applied, because `matrixAutoUpdate = false`.
- **Tests**:
  - `tests/js/unit` (Vitest + jsdom, fake renderer): 22 tests.
  - `tests/js/memory/world.spec.js` (Playwright 1.49.1): 6 tests: steady state per level, 20 level switches, 15 world create/dispose cycles, reduced motion on and off.
  - `gl-counter.js` counts live WebGL objects per context.
  - Harness: `tests/js/harness/world/`, with its own Vite config. npm scripts: `test`, `test:memory`, `harness`.
- Docs: `architecture.md` (3D engine), `development.md` (JS tests, adding a level, `?debug3d`), `plan.md` (Phase 2), `CLAUDE.md`.

### ✅ Works (verified)
- `npm test`: **22 passed**. `npm run test:memory`: **6 passed**, all in the `luane-3d` container (Playwright image).
- After the fix, deltas are 0 for WebGL buffers, textures, programs and contexts and for listeners in every scenario. Heap growth: +0.2 MB steady, +0.4 MB after 20 switches, +0.6 MB after 15 recreations.
- **Mutation check**:
  - Disabling `events.abort()` + `forceContextLoss()` made the recreate test fail: +15 contexts, +30 window / +15 document listeners.
  - Disabling buffer reuse in `PathCreator` failed 5 unit tests.
- **Visual parity**: screenshots of the old code (extracted from `c90ac2c`) and the new code, 1280×800, both levels. They show the same sizes, colours, path line and lighting, and no page errors.
- Bundle: 3D total 630 kB → 530 kB (entry 1.7 kB, three.js 470 kB, yuka + levels 53 kB, World 5 kB).

### ❌ Broken / not working
- Nothing new found. Behavior change, on purpose: past 500 px of scroll **all** squids scatter and regroup when scrolling back. Before, only the first squid scattered, for good, because the `hasSwitched` flag was shared.

### ❔ Not verified
- **Not checked on the real Laravel pages** (`/en/portfolio`, `/en/blog`). This worktree has no PHP container, so the 3D code was only run in the harness page. It should be checked on :8080 after the merge.
- Not tested on a real GPU, on mobile, or in Safari or Firefox. The memory tests use Chromium + SwiftShader.
- `docker compose run --rm node sh -c "npm install && npm test"` (documented in development.md) was not run. The tests ran in the Playwright container.
- An initial 3D-texture warning or similar from SwiftShader would not show up as a page error, so it was not checked.

### Next
- Merge `feat/3d-cleanup` into `develop/blog`. On the main stack, `docker compose restart node` (new devDependencies), then look at `/en/portfolio` and `/en/blog`.
- Add `npm test` to CI (`tests.yml`).
- Clean up: `docker rm -f luane-3d`, `docker volume rm luane_3d_node_modules`, `git worktree remove ../PersonalLaravelWepPage-wt/3d-cleanup`. The screenshots are in `../PersonalLaravelWepPage-wt/3d-shots/`.

---

## 2026-11-26: Deploy workflow on PHP 8.4, tests before deploy, `route:cache` back

**Branch:** `develop/blog` (merge of `origin/main` in progress, **not committed**) · **Goal:** act on the deploy session's last notes: server now on PHP 8.4 but the workflow builds with 8.2; `nette/utils`/`nette/schema` only support up to 8.3; `route:cache` skipped; no tests before deploy.

### Done
- **nette:** the warning applied to the `composer.lock` on `main` (Laravel 10: `nette/utils` 4.0.4 `>=8.0 <8.4`, `nette/schema` 1.3.0 `8.1 - 8.3`). The Laravel 12 lock on `develop/blog` already has `nette/utils` 4.1.6 (`8.2 - 8.6`) and `nette/schema` 1.4.0 (`8.1 - 8.6`). No package update and no downgrade to 8.3 needed: server, CI and the dev image stay on **8.4**.
- `git merge --no-commit origin/main` into `develop/blog`, to get `deploy.yml`, `scripts/hostinger/*` and the `env()` → `config()` fix (#10/#11). Conflicts resolved in `.env.example`, `CLAUDE.md`, `docs/development.md`, `docs/plan.md`, `journal.md` (kept both sides' entries) and `layouts/projects.blade.php` (kept deleted).
- `tests.yml` rewritten: PHP 8.4 + MariaDB 11.4 service, Composer cache, `optimize` + `optimize:clear` check, `php artisan test`. Triggers: PRs, pushes to `develop/**`, `workflow_dispatch`, `workflow_call`.
- `deploy.yml`: `tests` job (calls `tests.yml`) and `deploy` `needs: tests`; PHP 8.2 → 8.4, Node 20 → 22; `.env.example` copied before `composer install --no-dev` and a check that Filament assets were published; new "Check server PHP" step (fails < 8.2, warns ≠ 8.4); rsync also skips `docs/` and `compose.yml`; on the server `rm -f bootstrap/cache/*.php` then `migrate`, `optimize:clear`, **`optimize`** (includes `route:cache`); smoke test also checks `/en/portfolio`, `/en/blog`, `/es/blog`, `/admin/login`.
- Removed the Laravel skeleton workflows `issues.yml`, `pull-requests.yml`, `update-changelog.yml` (they call `laravel/.github@main`).
- Docs: `docs/development.md` (Deployment, tests, build), `docs/architecture.md`, `CLAUDE.md`, `docs/plan.md` (Phase 0b rewritten to match what exists; ticked #15, route:cache, tests before deploy).

### ✅ Works (verified)
- `luane-app` (PHP 8.4.28): `composer check-platform-reqs --no-dev` passes; installed `nette/utils` 4.1.6, `nette/schema` 1.4.0.
- `route:cache` succeeds; `route:list` = 62 routes, no duplicate names; no `laravel/ui`, no `Auth::routes()`. So the "duplicate Breeze + laravel/ui routes" note only applied to the old `main` code.
- After the merge: `php artisan test` **63 passed** (208 assertions); `optimize` + `optimize:clear` succeed (also caches blade-icons and Filament); `php -l` on the merged PHP files; `bash -n` on both Hostinger scripts; no `env()` outside `config/`.
- Both workflow files parse as YAML (symfony/yaml) with the expected jobs and steps. The "Check server PHP" comparison logic was run locally for 8.4/8.3/8.1/8.10.
- The deploy build step in a throwaway `luane-app:dev` container on a clean copy of the tree: `cp .env.example .env && composer install --no-dev …` exits 0 and publishes `public/{js,css,fonts}/filament`.
- A stale `bootstrap/cache/packages.php` naming the binshops provider makes `php artisan` fail (`ProviderRepository.php` line 205); after `rm -f bootstrap/cache/*.php` it boots. That is why the deploy now deletes them.

### ❔ Not verified
- No workflow has run on GitHub with these changes (actionlint not available locally). The MariaDB service healthcheck (`healthcheck.sh`) is the one `compose.yml` uses, not tried on a runner.
- The server CLI `php` over SSH (the web side shows 8.4.28 per the deploy session). Whether the `HOSTINGER_*` secrets are set.
- The first Laravel 12 deploy itself: new migrations on the production DB, Filament's `intl` on Hostinger, sessions/cache drivers in the server `.env`.

### Next
- Commit the merge, push `develop/blog`, open the PR to `main` (Tests runs on the PR). Back up the production DB and `public_html` before merging: the merge deploys Laravel 12.
- After the deploy: `blog:import-binshops` and `user:create --admin` over SSH (plan D2).

---

## 2026-11-26: Unstyled :8080 (stale `public/hot`), temporary worktree container removed

**Branch:** `claude/blog-filament-seo-migration-6c5c1d` · **Goal:** Luan saw :8080 render without CSS/JS, with CORS errors for `http://127.0.0.1:8000/@vite/client`, and asked whether `luane-fil-app` was the stack to use.

### Done
- **Cause:** at 00:12 the main checkout switched to `ci/deploy-hostinger` (reflog), which still has the pre-Docker `vite.config.js` (host 127.0.0.1, port 8000). Vite in `luane-node` hot-reloaded that config (its log showed `Local: http://127.0.0.1:8000`) and wrote `public/hot` = `http://127.0.0.1:8000`. The containers were then killed (exit 137), so Vite never removed the file. Laravel kept pointing every asset at an address the browser can't reach.
- `docker compose up -d` in the main checkout: Vite rewrote `public/hot` = `http://localhost:5174`, and pages are styled again (checked in the built-in browser).
- `compose.yml`: `init: true` on `app` and `node`; `exec php artisan serve`; node runs `exec node_modules/.bin/vite` (with `npx vite`, the stop still left `public/hot` behind).
- Removed the temporary `luane-fil-app` container (made by hand for this worktree on :8091), the `luane_fil_vendor` and `luane_fil_node_modules` volumes, the `luane-app:php84` image tag, and the `luane_fil` / `testing_fil` databases.
- Docs: troubleshooting note and branch table in `docs/development.md`, a gotcha in `CLAUDE.md`.

### ✅ Works (verified)
- New compose config, applied to the `luane` project with `-f <worktree>/compose.yml --project-directory <main checkout>`: `stop` takes ~1 s (before: 10 s then kill). `luane-node` exits 0 and **`public/hot` is deleted**. While node is stopped, :8080 serves `/build/assets/app-*.css`. On `start`, `public/hot` is `http://localhost:5174` again. :8080 → 200.

### ❔ Not verified
- `luane-app` and `luane-node` are currently running with this branch's compose config. `develop/blog` still has the previous `compose.yml` until this branch is merged. The old config still works; it just doesn't stop cleanly.

### Known, unrelated
- `darkMode_button.js:4` still throws `TypeError` on every page except single posts (#16).

---

## 2026-11-26: Main stack 500 after the merge (`Filament\PanelProvider` not found), branch cleanup

**Branch:** `claude/blog-filament-seo-migration-6c5c1d` (commit `8dff4ef`) · **Goal:** fix the main Docker stack after `develop/blog` was fast-forwarded to `de62ac1`, then delete merged branches.

### Done
- Cause: `compose.yml` ran `composer install` only when `vendor/autoload.php` was missing. The `luane_vendor` volume still held Laravel 10.48 without Filament, and the image was still PHP 8.3.
- Rebuilt `luane-app:dev` (PHP 8.4.28). Ran `composer install` + `migrate --force` in a one-off `docker compose run --rm app`, which applied the 2 new migrations to the `luane` DB.
- `compose.yml` (on this branch, **not yet in `develop/blog`**): every app start now runs `git config safe.directory` → `composer install` → `migrate --force` → `serve`. Documented in `CLAUDE.md` and `docs/development.md`.
- Removed the `fix/blog-locale-auth` worktree, the `luane-wt-app` container and the `luane_wt_vendor` volume. Deleted the merged local branches `fix/blog-locale-auth`, `develop/multilang`, `develop/threejs`, `develop/views`, `blog/larablog`, `blog/notion` and `portfolio` (`git branch -d`).

### ✅ Works (verified)
- `:8080` after the fix: `/`, `/es`, `/en/blog`, `/en/portfolio` and `/admin/login` return 200; `/blog` → 302 `/en/blog`; `/admin` → login.
- The new start command (without `serve`) exits 0 in a throwaway container on the main stack's volumes, reporting Laravel 12.74.0.

### ❔ Not verified
- The edited `compose.yml` has not been used by the real `luane-app` container yet: it starts from `develop/blog`, which still has the old command.

### Kept on purpose
- `feat/3d-cleanup` (worktree `../PersonalLaravelWepPage-wt/3d-cleanup`, no commits of its own yet, probably in use), `ci/deploy-hostinger` (2 unmerged commits), `main`, `develop/blog`, and this branch (1 commit ahead of `develop/blog`).
- Remote branches `origin/develop/threejs`, `origin/develop/views` and `origin/portfolio` were merged into `develop/blog` and had no open PRs. Deleted on GitHub with Luan's OK (`git push origin --delete`). Remaining on GitHub: `main`, `develop/blog`, `ci/deploy-hostinger`.

---

## 2026-11-26: Laravel 12 + Filament 5, own blog models, binshops removed

**Branch:** `claude/blog-filament-seo-migration-6c5c1d` (worktree `.claude/worktrees/blog-filament-seo-migration-6c5c1d`, with `fix/blog-locale-auth` merged in at `1b99869`) · **Goal:** phases B, C and D of [docs/design-blog-filament-seo.md](docs/design-blog-filament-seo.md), so the SEO work can start.

### Done
- Merged `fix/blog-locale-auth` (security and locale fixes) into this branch. It was a real merge, because `main` has 2 PR merge commits that the fix branch lacks. There were no conflicts.
- **PHP 8.4** dev image (`docker/app/Dockerfile`). **Laravel 10.48 → 12.74**, Sanctum 4.5, PHPUnit 11.5, Collision 8.9, Breeze 2.4, Sail 1.71. `composer` resolved this with no conflicts. Fixed one break: Blade 12 compiles `@context` in the footer JSON-LD as a directive (ParseError), so it is now `@@context`.
- **Filament 5.12 + Livewire 4.4**: `/admin` panel with skl-pink as the primary color, `users.is_admin` + `User::canAccessPanel()`, `user:create --admin`, `LocalAdminSeeder`. Resources: Post, Category, Project, Skill.
- **Own blog**: migrations `posts`, `categories`, `category_post` and `seo_meta` (one row per language via `translation_group`). Models `Post`, `Category` and `SeoMeta`, traits `HasTranslations` and `HasSeo`. `blog` disk = `public/blog_images`. `BlogController` and views `resources/views/blog/{index,show,search}` + partials, with one `<h1>` per page, posts as `<article>`, `<time datetime>`, breadcrumb `<nav>`, restored pagination and `hreflang` links to translations. `resources/lang/{en,es}/blog.php`. New RSS feed on `Post`.
- Routes: `/{locale}/blog/*` → `BlogController`. Unprefixed `/blog/{slug}` and `/blog/category/{slug}` 301 to their own language; `/blog`, `/blog/search` and `/blog/feed` 302 to the visitor's language. `/projects/*` and `/blog_admin/*` 301 to the panel.
- `php artisan blog:import-binshops`: guesses each post's language, takes `--set`, `--pair`, `--locale` and `--dry-run`, can run again (`legacy_id`), copies `seo_title`/`meta_desc` to `seo_meta`, and creates one category per language.
- Removed: `binshops/laravel-blog` (and with it intervention/image 2, swisnl/laravel-fulltext, cviebrock sluggable, laravel/helpers), `config/binshopsblog.php`, `config/laravel-fulltext.php`, `resources/views/vendor/binshopsblog`, `public/binshops-*`, `ProjectController` + `resources/views/projects`, and `layouts/projects.blade.php` (#25).
- Tests: rewrote `BlogLocaleTest` (13) and added `AdminPanelTest` (17) and `ImportBinshopsBlogTest` (4). Updated `AccessControlTest`.
- Docs: `CLAUDE.md`, `docs/architecture.md`, `docs/development.md`, `docs/plan.md` (Phase 0.5) and `README.md`.

### ✅ Works (verified)
- `php artisan test` in container `luane-fil-app` (PHP 8.4.28) against DB `testing_fil`: **63 passed** (208 assertions). `route:cache` and `optimize` succeed. `composer` reports no security advisories.
- `npm run build` succeeds; the 3D chunk is still 630 kB.
- HTTP on :8091 (built assets, DB `luane_fil` with 2 sample binshops posts imported via `--pair=1:2`): 200 for `/`, `/es`, `/en/blog`, `/es/blog`, both posts, search, feed, `/en/portfolio` and `/admin/login`. `/blog` → 302 `/es/blog` (with `Accept-Language: es`). `/blog/existir-como-humano` → 301. `/projects` and `/blog_admin` → 301 to the panel. `/admin` → login.
- In the built-in browser: the Spanish post page renders (breadcrumb, h1, Spanish date, body h2), the blog index renders with the 3D canvas, admin login works, the posts table shows locale, linked translation and category, and the post edit form loads the imported SEO description. **Saving the form updated `seo_meta` through the relationship.**
- The import's language guess was right for both sample posts (es and en).

### ❌ Broken / not working
- The English category created by the import is named "Reflexiones": binshops categories have a single name. Rename it in the admin after importing.
- The reading progress bar never worked (the layout never loaded `binshops-blog.js`). It was dropped; added to the plan.
- Imported posts keep only binshops' *large* image as the cover. The medium and thumbnail files are not used, so there is no `srcset` yet.

### ❔ Not verified
- The import against **real** data: the dev DB had 0 posts. The real posts are in production (Hostinger) or the old local MySQL (`.env.backup`).
- Rich-editor image attachments (upload into `blog_images/content`) and cover upload in the browser. Only a text field was saved.
- Hostinger: PHP 8.4 availability (Luan says up to 8.5), and whether `composer install` there runs `filament:upgrade` correctly.
- Dark mode and mobile layout of the new blog views. The admin panel on mobile.
- The JS errors from #16 (`darkMode_button.js`) were not rechecked.

### Next
- Review, then merge this branch (it includes `fix/blog-locale-auth`).
- Phase 0.5-A: `SeoData` + `<x-seo>`, semantic home/portfolio, `/` redirect by language, sitemap, robots, `llms.txt`.
- After deploying: run `blog:import-binshops` in production (plan item D2).
- Clean up: `docker rm -f luane-fil-app`, plus the `luane_fil_vendor` and `luane_fil_node_modules` volumes and the `luane_fil`/`testing_fil` DBs when this worktree is done.

---

## 2026-11-25: GitHub Actions deploy to Hostinger

**Branch:** `ci/deploy-hostinger` · **Goal:** deploy `main` to luane.online automatically.

### Done
- Added `.github/workflows/deploy.yml`: build in CI (Composer no-dev + Vite), rsync over SSH, migrate, cache, smoke test.
- Fixed #10/#11: `GOOGLE_TAG_ID` and `NOTION_*` now go through `config/services.php`; keys added to `.env.example`.
- Documented the deploy in `docs/development.md`.
- Security: moved to a layout where only Laravel's `public/` is web-served (`public_html -> public`, app one level up). Added `scripts/hostinger/migrate-layout.sh` (one-time, dry run by default, backup) and `rollback-layout.sh`. The workflow checks the layout before deploying and fails if `/.env`, `/artisan`, etc. answer 200.

### ✅ Works (verified)
- `https://luane.online` answers 200 from Hostinger (`platform: hostinger`, `x-powered-by: PHP/8.2`).
- Workflow passes `actionlint` and YAML parsing.
- No `env()` calls left outside `config/` (`rg "env\(" app resources routes`).
- Before the move (from outside): `/.env` 403, `/.git/config` 403 (a `.git` folder exists in `public_html`), `/storage/logs/laravel.log` 403, `/public/index.php` 200, `/composer.json` and `/artisan` 404. Protection relied entirely on the root `.htaccess`.
- `migrate-layout.sh`, `rollback-layout.sh`, the layout check and the rsync filters were run against a simulated Hostinger folder with a fake `php`: files move up, `public_html -> public`, rsync deletes stale repo files only and keeps `.env`, `storage/`, `public/imgs`, `public/blog_images`, `.htaccess`, the symlink and unknown top-level folders.

### ❌ Broken / not working
- `route:cache` still fails (#3), so the workflow skips it.
- 2026-11-26, after the manual migration: `https://luane.online/storage/logs/laravel.log` answered 200 (it showed the server path). `artisan storage:link` fails on Hostinger (`Call to undefined function Illuminate\Filesystem\symlink()`), and `public/storage` ended up exposing the whole `storage/` folder. Fix: `ln -s ../storage/app/public public/storage`. Scripts and workflow now use `ln` and the layout check rejects a wrong `public/storage`.

### ❔ Not verified
- The migration has not run on the real server. Hostinger is expected to follow the `public_html` symlink (common setup), but this is not verified.
- The real server path, SSH user and whether `php` on the server CLI is 8.2. The workflow has not run yet because the secrets are not set.
- PHP was not available in the session, so the config changes were not run through `php -l` (CI will).

### Next
- Run `migrate-layout.sh` on the server, set the `HOSTINGER_*` secrets (`HOSTINGER_DEPLOY_PATH=/home/<user>/domains/luane.online`), merge to `main`, watch the first run.

---

## 2026-11-25: Design: Filament vs binshops, SEO tool, semantic HTML

**Branch:** `claude/blog-filament-seo-migration-6c5c1d` · **Goal:** decide whether to move the blog to Filament, and plan the SEO/AI-visibility and HTML-structure fixes.

### Done
- Wrote [docs/design-blog-filament-seo.md](docs/design-blog-filament-seo.md). The recommendation is own blog models + a Filament admin, after a Laravel upgrade; SEO and semantic fixes come next.

### ✅ Works (verified)
- Packagist (2026-11-25): binshops v10.0.0 (2025-04-16) is the latest; Filament 5.12.0 requires PHP ^8.2.

### ❌ Broken / not working (from reading the views)
- No `<h1>` on home, portfolio or blog index. Blog pagination was commented out (only 10 posts linked). The post body was wrapped in `<p>`. `/` vs `/en` serve duplicate content with no canonical. No sitemap. The mobile menu element has `id` twice. (The blog items were fixed on 2026-11-26.)

### ❔ Not verified
- None beyond what the next entry covers.

---

## 2026-11-25: Blog localization fixes and auth cleanup

**Branch:** `fix/blog-locale-auth` (from `develop/blog` at `1764524`, git worktree at `../PersonalLaravelWepPage-wt/blog-locale-auth`) · **Goal:** fix #27–#30 and do the Phase 0 auth cleanup (#1–#5, #26).

### Done
- **#27 `/es/blog` 404**: confirmed the cause. `BinshopsBlogReaderController@index($category_slug)` received `es`. `SetLocale` now calls `$request->route()->forgetParameter('locale')` and sets `URL::defaults(['locale' => …])`.
- **#28 search 500**: fixed by the same `URL::defaults`, because `route('binshopsblog.search')` now gets the locale. Before the fix, `/blog/search` (unprefixed) also returned 500.
- **#29 feed 500**: new `BlogFeedController` + `resources/views/feed/rss.blade.php` (RSS 2.0, published posts only, `<language>` = current locale). It replaces binshops' controller, which needs `laravelium/feed`; that package is archived and its latest version requires PHP ^8.3.
- **#30 language switcher**: it only adds the prefix when the localized path matches a route. Otherwise (`/projects`, `/login`) it redirects to the same path. It also keeps the query string, and it no longer treats `/essay` as starting with the `es` prefix.
- New bug found and fixed: `partials/index_loop.blade.php` built post links as the relative `blog/<slug>`, which breaks on category pages (`/es/blog/category/x` → `/es/blog/category/blog/<slug>`). It now uses `$post->url()`.
- Removed `App\Models\BlogPost` and `BlogCategories` and their config keys. I grepped `vendor/binshops`: nothing reads `blog_post_model` or `blog_category_model`, so these models were never used.
- **Auth (#1–#3, #26)**: ran `composer remove laravel/ui`, deleted `Auth::routes()`, the 6 laravel/ui controllers, `auth/verify`, `auth/passwords/*` and `HomeController`. `auth/login.blade.php` was laravel/ui's Bootstrap view and has been replaced by Breeze's stub. Removed `/register` and `RegisteredUserController`. Added `php artisan user:create <email>`. Put `/projects` behind `auth`.
- **Routes (#4, #5)**: `/home` and `/{locale}/home` now redirect to `/` and `/{locale}`. Removed the duplicate plain `/privacy-policy`, because the fallback group serves it. The portfolio resource is now `->only('index')`.
- Tests: added `BlogLocaleTest` (11) and `AccessControlTest` (7), and removed `RegistrationTest`. `tests/TestCase.php` now calls `withoutVite()`: without `public/hot` or `public/build`, 15 tests failed with `ViteManifestNotFoundException`.
- Docs: `plan.md` (ticked items, added new ones), `architecture.md`, `development.md`, `CLAUDE.md`.

### ✅ Works (verified)
- `php artisan test`: **40 passed** (116 assertions), in the worktree container.
- `php artisan route:cache` and `php artisan optimize` succeed, with 78 routes and no duplicate names.
- Over HTTP on the worktree server (:8090), with routes cached:
  - 200: `/`, `/es`, `/blog`, `/es/blog`, `/en/blog`, `/es/blog/search?s=a`, `/blog/feed`, `/es/blog/feed`, `/portfolio`, `/es/portfolio`, `/privacy-policy`, `/es/privacy-policy`, `/login`, `/forgot-password`.
  - 302: `/home` → `/`, `/es/home` → `/es`. `/projects`, `/projects/create` and `/dashboard` → `/login`.
  - 404: `/register`, `/es/portfolio/1`.
  - 401: `/blog_admin` (guest).
- The feed output starts with `<?xml` (no leading whitespace) and links to `/es/blog`.

### ❌ Broken / not working
- `composer` reports **61 security advisories in 16 packages** (it was already like this; added to the plan).
- `/dashboard` and `/profile` use `<x-app-layout>` → `layouts/app.blade.php`, which has `@yield('content')` and no `$slot`. Reading the code, the Breeze content likely doesn't render. I did not check this in a browser.

### ❔ Not verified
- Nothing has been checked in a real browser: login form styling (Breeze view on the guest layout), the 3D canvas on blog pages, the language switcher click.
- The dev DB is still empty, so posts, categories and the feed were only tested with test data in the `testing` DB.
- The blog admin login: no user exists yet. `canManageBinshopsBlogPosts()` requires `id === 1` and a fixed email. Running `php artisan user:create <that email>` on an empty `users` table should satisfy that check (not tried).

### Next
- Merge `fix/blog-locale-auth` into `develop/blog`, then run `git worktree remove` and remove the `luane-wt-app` container and `luane_wt_vendor` volume.
- On the main stack after the merge: `docker compose exec app composer install` (laravel/ui is gone from the lock file).
- Fix the dashboard and profile layout, or set `RouteServiceProvider::HOME = '/projects'`.

---

## 2026-11-24: Docker local environment and deployment plan

**Branch:** `develop/blog` (after merge `58ddd15`) · **Goal:** add `compose.yml`, start the local stack, and plan GitHub Actions deployment based on `skLuan/thelamb.studio-web`.

### Done
- Added `compose.yml`, `docker/app/Dockerfile` (PHP 8.3 CLI + `pdo_mysql`, `intl`, `gd`, `zip`, `bcmath`, `exif`, `opcache`, `pcntl`), `docker/app/php.ini`, and `docker/db/init/01-testing-database.sql`. These copy the thelamb.studio-web layout. Services: `app` (:8080), `node` (Vite :5174), `db` (MariaDB 11.4 :3308), `mailpit` (:8026). vendor, node_modules and db each live in a named volume.
- `vite.config.js`: Docker-aware (`VITE_IN_DOCKER`), port **5174** with polling. This resolves #14: Vite no longer takes port 8000.
- `.env`: backed up to `.env.backup`, then pointed at the containers (`APP_URL=http://localhost:8080`, `DB_HOST=db`, user and password `luane`/`luane`). `.env.example` now has the same defaults plus `GOOGLE_TAG_ID` and `NOTION_*` (partly resolves #11).
- `package.json`: added `"name": "luane-personal-site"`. Without it, npm wrote the folder name into `package-lock.json`, which is `www` inside the container.
- `docs/plan.md`: added **Phase 0b**, deployment through GitHub Actions to Hostinger. Updated `docs/development.md`, `CLAUDE.md` and `README.md` for Docker.

### ✅ Works (verified)
- `docker compose up -d`: all 4 containers come up and `db` is healthy. On first start, `composer install` runs in the `vendor` volume and `npm install` in the `node_modules` volume.
- `php artisan migrate --seed` on MariaDB: all 14 migrations run, including the binshops and fulltext ones, and the seeder runs.
- HTTP 200: `/`, `/es`, `/portfolio`, `/es/portfolio`, `/en/portfolio`, `/blog`, `/privacy-policy`, `/es/privacy-policy`, `/login`. Spanish pages render `lang="es"` and Spanish copy.
- Vite: the pages load `localhost:5174/@vite/client`, `app.css` and `app.js`. `app.js` and `3dMain.js` return 200 from 5174. Mailpit UI returns 200.
- **Test suite runs for the first time: 23 passed, 2 failed.**

### ❌ Broken / not working
- 26. **2 auth tests fail**: `users can authenticate…` and `new users can register` expect `/dashboard` but get `/home`. The laravel/ui `LoginController` and `RegisterController` (`$redirectTo = '/home'`) override Breeze's (#3), and `/home` is only defined as `/{locale}/home`, so after logging in a real user lands on a 404.
- 27. **`/es/blog` and `/en/blog` return 404**, even though `route:list` shows `{locale}/blog`. Likely cause (unconfirmed): binshops' `BinshopsBlogReaderController@index($category_slug = null)` receives `es` as the category slug, because the route parameters are passed by position.
- 28. **`/es/blog/search` returns 500**: `search_form.blade.php` calls `route('binshopsblog.search')` without the `locale` parameter.
- 29. **`/blog/feed` returns 500**: `Class "Laravelium\Feed\Feed" does not exist`. The RSS dependency isn't installed.
- 30. The language switcher on `/blog` redirects to `/es/blog`, which is the 404 above. On `/projects` it redirects to `/es/projects`, which is also a 404 (#8).
- Re-confirmed over HTTP: `/projects/create` and `/register` return 200 to guests (#1, #2), `/inWork` returns 500 (#7), and `/es/home` redirects to login (#9).
- `/blog_admin` returns **401** to guests. That is correct, but there is no admin user to log in with yet.

### ❔ Not verified
- Anything in a real browser: the 3D canvas, HMR, dark mode, mobile layout.
- Single blog posts and categories: the new MariaDB database is **empty**, with no posts and no projects. The old local MySQL data, which `.env.backup` points at, was not imported.
- Anything about the deployment (Phase 0b is a plan only). It's also unconfirmed that `luane.online` is on the same Hostinger account as thelamb.studio.

### Next
- Fix #27–#29 to finish "Blog localization", then tick it.
- Phase 0 auth cleanup (it fixes #3, #26 and `route:cache`, and unblocks Phase 0b).
- Optionally, import the old DB: `mysqldump luane | docker compose exec -T db mariadb -uluane -pluane luane`.

---

## 2026-11-23: Resolve `develop/multilang` merge conflict in routes

**Branch:** `develop/blog` · **Goal:** resolve the `routes/web.php` conflict from merging `develop/multilang`.

### Done
- Resolved all conflict hunks in `routes/web.php` and staged it. The merge commit is not made yet.
- Kept multilang's structure: manual blog routes inside `{locale}`, plus the unprefixed fallback group (`*.fallback` names, `/blog_admin`). This is required because multilang sets `include_default_routes => false` and `BlogPost`/`BlogCategories` build URLs from the `.fallback` names.
- Kept HEAD's `App` and `HomeController` imports, and used `HomeController::class` in both groups.
- Dropped HEAD's unprefixed `/` and `/portfolio` routes. The fallback group serves the same URLs, and no view calls `route('home')` or `route('portfolio')` without a locale (checked with grep).

### ✅ Works (verified)
- `php -l routes/web.php` passes, and no conflict markers are left.
- `php artisan route:list` shows 98 routes. It includes the 6 public blog routes under `/{locale}/blog` and 6 under `/blog`, the 20 `binshopsblog.admin.*` routes, and `portfolio.fallback` / `home.fallback`.

### ❌ Broken / not working
- `home.fallback` is the name of both `/` and `/home`, and `home` is the name of both `{locale}` and `{locale}/home`. This was already the case on both branches, and `route:cache` was already failing (#3, #4).

### ❔ Not verified
- I did not test any page in a browser. The blog index, single post, category links and language switcher on `/blog` all still need checking.

### Next
- Commit the merge, then check `/blog`, `/es/blog` and the language switcher in a browser. If they work, tick "Blog localization" in `docs/plan.md`.

---

## 2026-11-23: Full project read-through and documentation

**Branch:** `develop/blog` · **Goal:** read the whole project and its git history, then write the project docs.

### Done
- Read all application code (routes, controllers, models, middleware, views, 3D engine, config, Docker, CI) and the full git log (63 commits, June 2024 → October 2025).
- Added `CLAUDE.md`, this journal, `docs/plan.md`, `docs/architecture.md`, `docs/development.md` and `docs/history.md`, and rewrote `README.md`.
- No application code was changed.

### ✅ Works (verified)
- `php artisan` boots on PHP 8.1.10 (Laravel 10.48.12). `route:list` shows 55 routes, plus the binshops blog routes.
- `vite build` succeeds: `app.js` 69 kB, `app.css` 49 kB, `3dMain.js` **630 kB** (one chunk; Vite warns it is over 500 kB).
- Translations resolve: `__('messages.nav.home')` returns "Home", and validation messages fall back to the framework's English files.
- Locale detection order in `SetLocale` (URL prefix → session → `Accept-Language` → default) matches its code.

### ❌ Broken / not working
**Security**
1. `/projects` CRUD (create, update, delete) has **no auth**, so anyone can change portfolio content.
2. `/register` is open. Anyone can create a user account.

**Routing**
3. `php artisan route:cache` throws `LogicException: Another route has already been assigned name [password.request]`. Breeze `routes/auth.php` and laravel/ui `Auth::routes()` are both loaded. The production entrypoint runs `route:cache`, so a production container would fail on start.
4. Route names `home`, `portfolio` and `privacy-policy` are defined twice (plain and `{locale}`). `route('portfolio')` with no arguments resolves to the localized version and needs a `locale` parameter.
5. `Route::resource('portfolio', …)` registers create/store/show/edit/update/destroy actions, but `PortfolioController` only has `index()`. Those URLs return 500 errors.
6. `projects.show` returns `view('projects.show')`, which doesn't exist (500). The "Ver más" link on `/projects` points there.
7. `/inWork` calls `route('inWorkPortfolio')`, but that route is commented out, so the page errors.
8. The language switcher sends `/blog/...` and `/projects` to `/{locale}/blog/...` and `/{locale}/projects`, and neither route exists (404). Blog localization is on the unmerged `develop/multilang` branch.
9. `/{locale}/home` uses `HomeController`, whose constructor requires `auth`. Guests get sent to the login page.

**Configuration**
10. `env('GOOGLE_TAG_ID')` and `env('NOTION_*')` are called directly in views and controllers. After `config:cache` (which runs in the production entrypoint) they return `null`, so Google Analytics gets an empty ID.
11. `.env.example` is missing `NOTION_API_TOKEN`, `NOTION_CURRICULUM_VITAE_ID` and `GOOGLE_TAG_ID`.
12. The root `lang/en/*.php` files (added in d728263) are ignored, because Laravel 10 uses `resources/lang/` when that folder exists.
13. `.gitignore` excludes `*.png` and `*.jpg`, so `public/imgs/Luan_square.png`, `hero1.jpg` and the squid textures are not tracked. A fresh clone shows broken images.
14. Vite's dev server is pinned to `127.0.0.1:8000`, the same port `php artisan serve` uses by default.
15. The CI workflow `tests.yml` triggers on `master` and `*.x` pushes, but the repo uses `main`. It only runs on PRs.

**Frontend and 3D**
16. `darkMode_button.js` looks for `#check-dark-mode`, which only exists on single blog posts. Every other page throws `TypeError` (null `addEventListener`), which stops the rest of `app.js` from running, including `Alpine.start()`.
17. Pressing space on any 3D page throws: `keyBoardKeys()` toggles `cubeGroup`, which is never assigned.
18. `world.start()` runs twice: `init()` calls `this.start()`, then `main()` calls it again. This registers duplicate keypress listeners.
19. Debug output ships to production: grid and axes helpers are added to the scene, every click logs the world position, and there are many `console.log`s.
20. `PathCreator.responsivePath()` only runs on `resize`, and it only moves the drawn line. Squids hold a *cloned* path (`VehicleStateController.updatePath`), so after a resize the line and the squids' route no longer match.
21. `VehicleStateController` keeps `hasSwitched` and `target` at module level, so all squids share them, and only the first squid reacts to the scroll threshold. This looks unintended.
22. The squid `.glb` model is commented out; squids are rendered as cones. The model "flickered" when last tried (commit b8d441e).
23. The layout `<title>` is always `config('app.name')`. The `$title` passed by the portfolio, privacy and blog views is ignored.
24. The social links in the mobile navbar and the footer JSON-LD are placeholders (`twitter.com/yourprofile`, `youremail@example.com`).
25. `layouts/projects.blade.php` loads `resources/sass/app.scss`, which isn't a Vite input. The layout is unused, but would error if used.

### ❔ Not verified
- **Test suite:** `phpunit` hangs or fails, because no MySQL is reachable on `localhost:3306` and no containers are running. The failures could not be attributed to code.
- Page rendering in a browser, dark mode visuals, and mobile layout. Nothing was served this session.
- Blog admin (`/blog_admin`) permissions: binshops requires `canManageBinshopsBlogPosts()` on the `User` model, and this wasn't checked.
- The deployment target and process. There is no Dockerfile or compose file in the repo, only `docker/` entrypoint and config files from `laravel-fans/docker`.

### Next
- Start with **Phase 0** in [docs/plan.md](docs/plan.md): lock down `/projects` and `/register`, remove the duplicate auth stack, fix `route:cache`, and guard `darkMode_button.js`.
