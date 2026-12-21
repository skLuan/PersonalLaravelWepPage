# Roadmap and Future Features

Status: `[ ]` todo · `[~]` in progress · `[x]` done. Each item says what "done" means.
The `#n` numbers point to the problem list in the 2026-11-23 entry of [journal.md](../journal.md).

---

## Phase 0: Stabilize (do first)

The site has open write endpoints and won't boot in a production container. Fix these before adding features.

- [x] **Protect portfolio CRUD** (#1): replaced on 2026-11-26 by the Filament panel, gated by `users.is_admin`; `/projects/*` now redirects to `/admin/projects`. Earlier: put `Route::resource('projects', …)` behind `auth` (and ideally an admin gate). *Done when* a guest gets redirected from `/projects/create`, and a `POST /projects` from a guest is rejected. Done 2026-11-25 with `auth` only; with registration closed, every user is an admin. There is no separate admin gate.
- [x] **Close registration** (#2): `/register` removed (404). Users come from `php artisan user:create`. Done 2026-11-25.
- [x] **One auth stack** (#3): keep Breeze (`routes/auth.php`) and remove `Auth::routes()` and the laravel/ui controllers and views. *Done when* `php artisan route:cache` succeeds. Done 2026-11-25: `composer remove laravel/ui`, Breeze login view restored; `route:cache` and `optimize` succeed.
- [x] **Unique route names** (#4): dropped the plain duplicates (`/privacy-policy`, `/home` → redirects). Covered by a test. Done 2026-11-25.
- [x] **Trim the portfolio resource** (#5): `Route::resource('portfolio', …)->only('index')`. Done 2026-11-25.
- [x] **Config, not `env()`** (#10, #11): add `services.google.tag_id` and `services.notion.*` to `config/services.php`, switch views and controllers to `config()`, and document the keys in `.env.example`. Done 2026-11-25 on `ci/deploy-hostinger` (merged into `main`, PR #9).
- [x] **Guard global JS** (#16): `darkMode_button.js` and `menu_buton.js` do nothing when their elements are missing, so `app.js` reaches `Alpine.start()` on every page. The toggle now also shows the current theme on load. Covered by `tests/js/unit/ui.test.js`. Done 2026-11-30.
- [x] **Track images** (#13): `public/imgs/*` and the mesh textures are in git; the global `*.png`/`*.jpg` ignore is gone, `/public/blog_images/` (uploads) is ignored explicitly, and `deploy.yml` no longer excludes `public/imgs/`. Done 2026-11-30.
- [x] **CI on `main`** (#15): `tests.yml` now runs on pushes to `main` and `develop/**`, on PRs, and from `deploy.yml`. Done 2026-11-26.
- [x] **Fix the 2 failing auth tests**: login and registration redirect to `/home` (laravel/ui) instead of `/dashboard` (Breeze), and `/home` isn't a route. Done 2026-11-25: login passes; the registration test was replaced by "registration is closed".
- [x] **Dependency advisories**: done 2026-11-26 by the Laravel 12 upgrade; `composer` now reports "No security vulnerability advisories found".
- [x] **`/dashboard` and `/profile`**: removed (with `PUT /password`, their controllers, views, `AppLayout` and the Breeze components only they used). Login goes to `/admin` (`RouteServiceProvider::HOME`); name, email and password are edited on Filament's `/admin/profile`. Done 2026-11-30.
- [x] Remove dead pieces: the `/inWork` route and view (#7) and the root `lang/` folder (#12). Done 2026-11-30. `lang/en/*` were unmodified Laravel 10 defaults (older than the framework's own), so they were deleted, not moved. (`layouts/projects.blade.php` #25 was removed 2026-11-26.)
- [x] **Local Docker environment**: `compose.yml` with app (PHP 8.3), node (Vite), MariaDB 11.4 and Mailpit, the same pattern as thelamb.studio-web. *Done when* `docker compose up -d` serves `http://localhost:8080` and `php artisan test` runs inside the container. Done 2026-11-23; see journal.

### Phase 0b: Deploy with GitHub Actions (Hostinger)

Hostinger shared hosting has PHP and MariaDB over SSH but **no Node**, so GitHub Actions builds everything and uploads files that are ready to run. Reference for the staging/tag extension: [`skLuan/thelamb.studio-web`](https://github.com/skLuan/thelamb.studio-web) (`.github/workflows/{tests,deploy,hostinger}.yml`, `docs/despliegue.md`).

**Current flow** (production only; see `docs/development.md` → Deployment)

```
push to main ─┐
Run workflow ─┴─▶ deploy.yml: tests (tests.yml, PHP 8.4 + MariaDB) ─▶ build (composer --no-dev, npm run build)
                 ─▶ check layout + server PHP ─▶ artisan down ─▶ rsync ─▶ drop bootstrap/cache/*.php
                 ─▶ migrate --force ─▶ optimize ─▶ public/storage (ln) ─▶ artisan up ─▶ smoke test
```

Server layout: `~/domains/luane.online` is the Laravel root and `public_html -> public` (set once with `scripts/hostinger/migrate-layout.sh`).

**Prerequisites**
- [x] One auth stack and unique route names (#3, #4). `optimize` runs `route:cache`. Done 2026-11-25, re-checked 2026-11-26 on Laravel 12 (62 routes, no duplicate names).
- [x] Config, not `env()` (#10). Done 2026-11-25.
- [x] Track images (#13). Done 2026-11-30: site images are in git and uploaded by the deploy; server-only image files stay protected from `--delete`.

**Workflows**
- [x] `deploy.yml`: push to `main` + `workflow_dispatch` → production, layout check, rsync, migrate, smoke test and "nothing outside `public/` is reachable" check. Done 2026-11-25 (PR #9).
- [x] PHP 8.4 in CI, the dev image and the server (hPanel shows 8.4.28). `nette/utils` 4.1.6 and `nette/schema` 1.4.0 in the Laravel 12 lock support up to 8.6. Done 2026-11-26.
- [x] Run the tests before every deploy: `tests.yml` is `workflow_call`-able with a MariaDB 11.4 service; `deploy.yml` needs it. Done 2026-11-26.
- [x] `route:cache` back in the deploy (`artisan optimize`). Done 2026-11-26.
- [x] Remove the Laravel skeleton workflows (`issues.yml`, `pull-requests.yml`, `update-changelog.yml`). Done 2026-11-26.
- [ ] Staging: push to `main` → staging, tag `v*` → production, `workflow_dispatch` with an environment choice (move the SSH part into a reusable `hostinger.yml`).
- [ ] Fail the deploy if the server `.env` is missing, `APP_KEY` is empty or `APP_DEBUG=true`.
- [ ] Normalize the SSH key (strip CRLF) and validate it with `ssh-keygen -y` before connecting.
- [ ] Move blog uploads from `public/blog_images` to `storage/app/public`, so rsync doesn't need an exclude to keep them.

**Hostinger (one-time)**
- [x] PHP 8.4 in hPanel (8.4.28 per the response headers, 2026-11-26).
- [ ] Confirm the CLI `php` over SSH is also 8.4 (the deploy prints it and warns otherwise; set the `HOSTINGER_PHP_BIN` variable, e.g. `/opt/alt/php84/usr/bin/php`, if not) and that `intl`, `gd`, `zip`, `bcmath`, `exif` and `fileinfo` are enabled. Filament needs `intl`.
- [ ] Staging subdomain (`testing.luane.online`) with its own database and `.env`.
- [ ] Cron every minute: `cd <app> && php artisan schedule:run`.
- [ ] Back up `public_html` and the database before the first Laravel 12 deploy.

**GitHub (one-time)**
- [ ] Secrets on `production`: `HOSTINGER_SSH_HOST`, `HOSTINGER_SSH_PORT`, `HOSTINGER_SSH_USER`, `HOSTINGER_SSH_KEY`, `HOSTINGER_DEPLOY_PATH`. Optional variable `HOSTINGER_PHP_BIN`. (Set? Not verifiable from here.)
- [ ] With staging: allow `production` only from `v*` tags and require a reviewer.

**Done when:**
- a push to `main` runs the tests, deploys, and the smoke test passes;
- a failed step leaves the site online (not stuck in maintenance mode);
- (staging) `git tag v1.0.0 && git push origin v1.0.0` deploys production;
- the unused `laravel-fans/docker` files (`docker/etc`, `docker/usr`, `docker/var`) are removed.

## Phase 0.5: Blog platform, SEO tool, semantic HTML

Design and reasoning: [design-blog-filament-seo.md](design-blog-filament-seo.md). Answers from Luan (2026-11-25): "RAG" = AI readability (yes); Hostinger can run up to PHP 8.5; posts exist in English too; `/` redirects by browser language.

- [x] **B. Upgrade**: PHP 8.4 (dev image), Laravel 10 → 12.74, Sanctum 4, PHPUnit 11, Collision 8. Done 2026-11-26. Blade 12 treats `@context` as a directive (footer JSON-LD now uses `@@context`).
- [x] **C. Filament panel**: Filament 5.12 (Livewire 4) at `/admin`, `User::canAccessPanel()` = `is_admin`, `user:create --admin`. Project and Skill resources replace the old `/projects` CRUD. Done 2026-11-26.
- [x] **D. Own blog**: `posts` / `categories` / `category_post` / `seo_meta`, row per locale with `translation_group`; Post and Category resources (rich editor, cover on the `blog` disk, SEO section, *Translation of*); `BlogController` + views under `resources/views/blog/`; unprefixed `/blog/*` redirects; `blog:import-binshops`; binshops, its views/config/assets and `laravel-fulltext` removed. Done 2026-11-26.
- [ ] **D2. Run the import in production** after deploying: `php artisan blog:import-binshops --dry-run`, fix languages with `--set`, pair translations with `--pair`, run it, then check `/admin/posts`, rename the second-language categories, and create the admin with `user:create --admin`. Then a later migration drops `binshops_blog_*` and `laravel_fulltext`.
- [~] **A. SEO + semantics on all pages** (2026-12-03: `<x-seo>` with title, description, canonical, hreflang, Open Graph and robots; dynamic `robots.txt` and `sitemap.xml` with hreflang alternates; the blog uses `seo_meta` overrides. **JSON-LD `@graph` done 2026-12-03** (WebSite + Person + page node; `BlogPosting` + `BreadcrumbList` on posts; config in `config/site.php`). **Still open:** `/` redirect by browser language, `llms.txt` and Markdown posts): `SeoData` + `<x-seo>` in the layout (title, description, canonical, hreflang, OG, JSON-LD `@graph`), using `seo_meta`; one `<h1>` per page and a real heading outline on home and portfolio (the blog views already have it); `/` and `/portfolio` redirect by browser language; dynamic `robots.txt`; `sitemap.xml`; `llms.txt` and Markdown versions of posts.
- [ ] **A2. SEO audit tool**: `php artisan seo:audit` + a feature test that fails CI on errors.
- [ ] **E. Admin SEO tool**: audit page, SEO settings, redirects resource.
- [ ] **F. (optional)** "Ask my site" chatbot over posts and projects.
- [ ] Responsive images for covers (`srcset`; binshops' medium/thumbnail files are not imported, only the large one).
- [x] Reading progress bar: rebuilt as `.skl-progress` (CSS scroll timeline, no JS) on the post page (2026-12-01).
- [x] **Reading redesign** (Medium-style) of home, blog index/category/search and post: Literata for prose, a `skl-paper` sheet, reading time, home lists the latest 3 posts (2026-12-01).
- [ ] Reading progress in Firefox: it has no `animation-timeline` without a flag, so the bar is hidden there. Add a small JS fallback in `app.js` if wanted.
- [ ] Home copy: `messages.home.subtitle` (en) has grammar slips ("Hobbies sometimes blends", "tendency of try"). It's Luan's wording, so it was not changed.
- [ ] Projects: `image_path` is still a URL; add uploads to the `blog`-style public disk.

## Phase 1: Finish what's started

- [ ] **Project detail page** (#6): create `projects/show.blade.php` that renders `body` (Markdown → HTML), the image, skills and site link, with SEO meta from the project. The public URL is `/portfolio/{slug}`.
- [x] **Portfolio filters**: done 2026-12-08 as a filter by skill (`projectFilter.js`, buttons from the skills that have projects, `aria-pressed`, live count). No `category` column needed; the old "Web product / Graphic design" buttons are gone.
- [x] **Skills section**: done 2026-12-08. Skills drive the project filter; "What I do" (`#what-i-do`) lists services from the lang files.
- [x] **"Let's work" / contact section**: done 2026-12-08 as `#contact`: big mailto (`config('site.email')`) + social pills. A form (rate-limited, honeypot) is still an option later.
- [x] **Hero section**: done 2026-12-08: kicker with project count, one `<h1>`, lead, two CTAs and the ping hint over the open sea ("Ping" concept, `docs/DESIGN.md`).
- [x] **Mobile header menu button**: done 2026-12-08: labelled pill "Menu" in the sticky header (was an icon in a bottom bar), full-screen menu panel, Escape/outside click, scroll lock; floating back-to-top.
- [ ] **Project descriptions per language**: `projects.description` is single-language (English), so `/es/portfolio` shows English descriptions. Add `description_es` or a translations JSON column + Filament field.
- [ ] **Pink on dark contrast**: `skl-pink` `#DC105F` on the dark desktop header (4.05:1) and footer (3.61:1) fails AA for small text (axe, 2026-12-08). Use a lighter pink in dark mode (e.g. a `skl-pink-light` token) for nav/footer links.
- [ ] **Mobile LCP**: `/es/portfolio` measured 3.6 s on a throttled phone (Playwright, 2026-12-08; target < 2.5 s). Likely the render-blocking Google Fonts CSS on every page: self-host or preload the fonts.
- [ ] **Favicon + default OG image**: the site has neither (audit 2026-12-08). Also compress `public/imgs/Luan_square.png` (669 KB, shown at ~400 px) to WebP.
- [x] **Blog localization** (#8): `/{locale}/blog/*` index, post, category, search and RSS feed all work, and the language switcher keeps the page. Done 2026-11-25 (fixes #27–#30). The `BlogPost`/`BlogCategories` models from `develop/multilang` were removed, because binshops never reads the `blog_post_model` config key; `URL::defaults` does their job.
- [ ] **Translate blog content**: posts have a single language. Showing an `es` version of a post needs a translation model (binshops has no translation support), or a `locale` column and a filter.
- [x] **Language switcher everywhere**: desktop dropdown + `variant="inline"` in the mobile menu (next to the theme toggle); switching keeps the current path (since 2026-11-25). Done 2026-12-01. Note: a blog post/category whose slug differs per language may 404 after switching, because only the prefix changes; use the post's `hreflang` translation links there.
- [ ] **Translate the remaining UI**: project CRUD views (currently hard-coded Spanish), blog chrome and privacy policy.
- [ ] **Real social links** (#24): the footer JSON-LD placeholders are gone (JSON-LD now uses `config/site.php`, only the GitHub profile); the navbar/footer link placeholders (`yourprofile`) remain. Add real URLs to `config/site.php` and use them in the views.
- [ ] **Per-page `<title>` and meta** (#23): the layout should use `$title`, plus meta descriptions, Open Graph, `hreflang` alternates and a sitemap.
- [x] **Dark-mode toggle in the main navbar**: in the desktop navbar and the mobile menu on every page (removed from single posts). All toggles stay in sync, the choice is shared with the Filament admin (`localStorage.theme`, "system" = follow the OS) and with other tabs. Light mode fixed where text was black on the dark boxes (home intro, portfolio hero titles, "What I do" and project cards, mobile menu). Done 2026-11-30.
- [ ] **Admin entry point**: give the project CRUD and `/blog_admin` a proper login and admin menu, once Phase 0 auth is done.

## Phase 2: 3D scene

- [x] **World + levels** (2026-11-27, `feat/3d-cleanup`): one `World` per page (renderer, camera, loop, input) loads one level at a time; `PortfolioWorld`/`BlogWorld` became `PortfolioLevel`/`BlogLevel` (config only). `World.dispose()` and `loadLevel()` free everything.
- [x] **Memory leak** (2026-11-27): `PathCreator` leaked one WebGL buffer per `resize` event (measured +30 after 30 resizes). Fixed, and covered by `npm test` + `npm run test:memory` (heap, listeners, live WebGL objects).
- [x] **Clean up debug output** (#17–#19): key handlers (the space key threw a `TypeError`), double `start()`, the click logger and `console.log`s removed; grid/axes/click logger only with `?debug3d`. Done 2026-11-27.
- [x] **Path and squids stay in sync** (#20): each vehicle copies the level's waypoints into its own Yuka path; on resize, the line and every vehicle switch together (`narrowWaypoints`). The old desktop override in `responsivePath()` was dropped: it only redrew the line, never moved the squids. Done 2026-11-27.
- [x] **Per-vehicle state** (#21): `VehicleStateController` owns its behaviors and switches them on/off ("follow" / "wander"). Done 2026-11-27. **Behavior change:** past 500 px of scroll all squids scatter and regroup when you scroll back; before, only the first squid scattered, permanently.
- [x] **Squid model** (#22): `squid_mini2.glb` loaded once per level through `LoaderManager` (`components/squidModel.js`), its 50 box parts merged into one geometry per school; cone fallback if it fails. Geometry, material and texture are in `level.disposables` (memory tests: 0 leftover textures/buffers). The 2025 "flicker" attempt used `gltf.scene.children[0]`, which is one box of the 50. Done 2026-12-01.
- [x] **Tentacles move like in water**: vertex-shader deformation (`components/squidSwim.js`), no rig needed; idle wave + faster beat and trailing arms at speed. One shared material/program, per-squid phase via `onBeforeRender`. Memory tests unchanged (0 leftover programs). Done 2026-12-02.
- [ ] **Squid colour per level**: both levels now show the model's own red texture; the blog's purple only applies to the cone fallback. Decide whether the blog school gets a tint (`material.color`) or a second texture.
- [~] **Bundle size**: done: dynamic `import()` after `requestIdleCallback` (entry 1.7 kB), the `/node_modules/three/...` imports fixed, unused GLTF/RGBE `Addons.js` import removed. 3D total 630 → 530 kB (three.js alone is 470 kB minified, 118 kB gzip). The squid model (2026-12-01) brought it back to ~630 kB (GLTFLoader + the three.js parts it uses; ~163 kB gzip) plus the 105 kB `.glb`; all still loaded after idle. Under 300 kB isn't realistic with `WebGLRenderer`; revisit only if Lighthouse flags it.
- [x] **Accessibility and performance**: `prefers-reduced-motion` → still frames only; loop paused while the tab is hidden; pixel ratio capped at 1.5; resize coalesced per frame; squids share one geometry + material. Done 2026-11-27. (Canvas is `fixed` full-screen, so it is never off-screen.)
- [ ] **Scroll-driven paths**: waypoints that follow page sections (`.to-path` elements). The old unfinished `PathCreator.DOMtoPath()` was removed; `systems/coordenatesSettler.js` (DOM → world coords) is kept for this. Implement as a level that calls `path.setWaypoints()` + `vehicle.stateController.setWaypoints()`.
- [x] **Home as floating glass panes** (2026-12-08, branch `3d`): intro, each latest post and the portfolio box are separate `.skl-glass-card` panes with open water between them, desktop and mobile, so the school shows. Blog index, category and search got the same (one pane per post) the same day.
- [~] **Per-page levels**: home done (`HomeLevel`, 2026-12-03); portfolio rebuilt as "Ping" (abyss field, sonar, depth driver, 2026-12-08). Still open: a level for single blog posts (they have no canvas today).
- [ ] **Sitemap 500 in the dev image**: `seo/sitemap.blade.php` starts with `{!! '<?xml …?>' !!}`; with `short_open_tag=On` (the dev container) it's a ParseError, so `SeoTest::test_sitemap_lists_pages…` fails there. Emit the XML declaration from the controller or split the string (`'<'.'?xml'`). **2026-12-19: not reproduced** outside the compose stack: the compiled view lints in `php:8.4-cli` (where `short_open_tag` defaults to on) and `SeoTest` passes with `-d short_open_tag=On` on PHP 8.4. Next time it fails in the `app` container, capture the real error before changing the view.
- [x] **Submarine handle CSS**: obsolete. The handle itself (DOM and CSS) was removed in `383ca72` (2026-12-03, direct touch listeners instead); nothing references `.submarine-handle` any more (checked 2026-12-19).
- [x] **Unused 3D files**: deleted `components/{cube,cylinder,sphere,cone,material,meshGroup}.js` and `systems/{aiVehicle,controls,mathUtils}.js`. Kept `LoaderManager.js` (for the `.glb`) and `coordenatesSettler.js` (for scroll paths). Done 2026-11-30.
- [x] **CI**: `tests.yml` has two more jobs, `js` (`npm test`) and `memory` (`npm run test:memory` in `mcr.microsoft.com/playwright:v1.49.1-noble`). Deploys wait for both. Done 2026-11-30.
- [x] **Consolidate the 3D work** (2026-12-08, branch `claude/3d-interactive-ecosystem-cb1271`): `3d` (pointer orbit, sub patrol, glass panes) + the "Ping" portfolio (from the `portfolio-interactive-ocean-space` worktree) + the submarine food (`FoodDropper`, from the Kilo worktree). The Kilo halo that flashed to the pointer was left out (it belonged to the pointer-driven sub).

## Phase 2b: Ecosystem "La Fosa"

Design and rules in [ecosystem.md](ecosystem.md). **Rule for every item: the visitor never plays with the ecosystem directly** (watch, inspect, navigate; everything else is indirect). Each step keeps `npm test` + `npm run test:memory` green and works under reduced motion and on touch.

- [x] **Locale everywhere** (2026-12-09): every unprefixed URL redirects (302) to the visitor's language (switcher cookie, else browser); `/{locale}/lab` public (noindex).
- [x] **E0. Simulation core** (2026-12-08): `resources/js/World/ecosystem/` (pure JS, seeded): avatar snack (fills to 0.45), plants that regrow, red predator lures, drifting plankton outside the view, hunger with a random appetite, school choice within a leash of the avatar, foraging/lost squids, starvation, cycle end + hatch at the nest, breeding up to maxAlive (10 slots). Headless runner + `npm run calibrate`; live lab at `/{locale}/lab` (local only) with a calibration panel (sliders, time scale, seed). **Calibration is still open:** first-guess numbers in `ECOSYSTEM_CONFIG`.
- [ ] **E0b. Calibrate** (base set by Luan 2026-12-08: eatRate 0.13, avatar emit 0.47, plant regen 0.04, catchChance 0.7, leash 25; 2026-12-09: catchChance 0.5, lureWeight 2; off-screen squids return to the avatar and lagging ones speed up, food only in view; fast scroll no longer starves anyone, predators still catch 24–38 in 20 min of non-stop fast scrolling (Luan: leave predators, meal length and breeding as they are for now): agree targets with Luan (e.g. "5 squids with a present visitor never die; 10 squids lose one every few minutes near predators") and tune `ECOSYSTEM_CONFIG` with the lab and `npm run calibrate`. Then decide whether the sub's pellets join the sim (they are paused in the lab).
- [x] **E1. Theme with three states** (2026-12-08): dark · auto · light radio switch; auto = local hour at entry (`data-daytime`), stored as a missing key; Filament's `"system"` still follows the OS and shows as auto; `themechange` event for E2.
- [x] **E2. Day/night in the world** (2026-12-09): `systems/Daylight.js` + `components/lightShafts.js`: shafts and full lights by day, dim lights + pulsing squid glow by night, eased, follows `themechange`. Portfolio opts out (`dayNight: false`, reference look). Later: which creatures show by day/night, how far light reaches (with E3/E4).
- [x] **E3. Avatar** (2026-12-09): `systems/Avatar.js` + `combJelly.js` + `planktonEmitter.js`; the school gathers around the jelly (`level.focus`); portfolio opts out (`avatar: false`). Later: tentacles, a real light on nearby squids if the cost is fine on phones, plankton amount tied to the sim (E4).
- [x] **E3b. Lab tools + economy on home/blog** (2026-12-09): `EcosystemDriver` shared by lab, home and blog; plankton clouds on plants/lures/star dust; the sub's pellets are sim snacks; sources laid out by view width (phones); lab panel bottom right + collapsible, "hold jelly" decoupler, log top left, "debug off". Lab saves nothing (demo).
- [x] **E4. Plankton economy** (2026-12-11): rules on home/blog since E3b; now `glowPlant.js` (frond rosettes, glow by fullness), plants spread down the real page length (pattern, re-checked every second), starved squids sink away, the jelly's plankton follows its sim source. Later: tune on the real pages with Luan; plant variety per page/zone. Original scope: sources = avatar (always enough), bioluminescent plants (~10 s feed, then regenerate), drifting off-screen plankton ("star dust"), the sub's food. School picks the next source that feeds all; hungry squids split off and can get lost; starving squids sink away. The candidate sources follow the viewport while scrolling.
- [x] **E5. Predator lights** (2026-12-19): `components/predatorLures.js` on home and blog: one lure every 90 units down the page at the view's edges (`LURES` in `HomeLevel.js`), red bead + glints and flicker when a hungry squid closes in, a flash when it strikes (the squid is pulled in), then dark for a while. Absence packs them closer: +1 per 90 units every 3 days away, at most 3×. Later: watch the losses on the real pages with Luan (E0b). Original scope: faint **red** lures that make little plankton; a hungry squid may go for one and be caught (probability, flicker before striking). Long absence raises the predator count on every level (capped).
- [x] **E6. Life cycle** (2026-12-19): the school and the generation persist between pages and visits (5 at first, room for one more per post read, 10 at most); end of a cycle = the jelly dims → the star shows → the camera sinks to the nest → eggs hatch → it rises (`systems/Hatchery.js`, `abyssStar.js`, `nestEggs.js`, sim `hatchDelay` 8 s); a faint star glimpse near every page's bottom. **Still open:** the performance test with 10 squids on a real phone (the cap), the newsletter moment at the hatch (E12). Original scope: death, population min 5 / max by posts read (cap 10, then a performance test), end of cycle → the star → the nest, eggs hatch, generation counter.
- [ ] **E6b. Nests and points**: three nest checkpoints per page (top, middle, end); the school reaching one earns a point. Hidden points: scroll patterns, exploring scenery (touching a nebula → more plankton).
- [x] **E7. HUD + reset** (2026-12-19): `<x-fosa.hud />` = a squid button + panel in the desktop navbar and a collapsible section in the mobile menu (`resources/js/fosa/hud.js`): alive/room, fed %, generation, posts read, day/night, "start over" with confirmation, link to the privacy section; opens by itself on the first visit only. Points join when they exist (E6b). Original scope: collapsible section in the main menu (alive/max, generation, hunger, posts read, points, day/night) and a **reset button** (with confirmation). Both languages.
- [ ] **E8. Home zones + tutorial**: each home section is a zone of `HomeLevel` (light, fauna, predators or helpers), measured from the DOM (`coordenatesSettler.js`). Tutorial: the hero has the squids and one or two food sources near the header (they loop with the avatar from the first touch); the second section shows three posts as unopened reef seeds, a line inviting to read one, and a speech bubble per seed (title + a little text) that shows they are clickable.
- [x] **E9. Reading progress** (2026-12-19): `resources/js/fosa/` from `app.js`: the store (`progress.js`, one versioned key `fosa`, in-memory fallback, cross-tab events), "post read" (`reading.js`: end sentinel + visible time ≥ words / 450 wpm, 15 s floor; translations count once; a note under the post when it counts) and project clicks (`data-fosa-project`). Later: check 450 wpm against real reading times. Original scope: a small module on every page (outside the 3D bundle) that records "post read" (end reached + at least `words / 450 wpm`, with a floor; translations count once) and projects opened in `localStorage` (versioned). Single posts have no canvas, so this must work without 3D.
- [x] **E9b. Privacy policy** (2026-12-19): all text in `resources/lang/{en,es}/privacy.php` (English kept word for word, Spanish new), new section "Stored on your device: La Fosa" (`#fosa`: what, why, how to reset, nothing sent; Clarity replays may show the panel), last-updated date 2026-12-19. **Luan to review** the Spanish and the new section before deploying: it is legal text in his name.
- [ ] **E9c. One school across tabs**: two open tabs with worlds each save their own school, and the last save wins (a squid that died in one tab can come back from the other). Fine for now; if it matters, merge on save (fewer squids, higher generation) or let one tab own the sim.
- [ ] **E10. Blog reef**: each post is a seed → sprout → bioluminescent coral by category in `BlogLevel`; hovering shows the title, clicking an unread seed opens the post.
- [ ] **E11. Portfolio school**: one procedural creature per project inside "Ping" (sonar contacts); opening a project lights it.
- [ ] **E12. Newsletter**: own list with double opt-in (rate limit, honeypot), shown softly at the end of a cycle and in the blog; subscribing hatches a guardian creature (random seed, never from the email). Medium: export our list and import it there by hand (Medium has an import/export UI, no public API found on 2026-12-08). Verify first.
- [ ] **E13. Later mechanics**: light power (radius), light quality (light vs plankton), plankton regeneration, bought with nest points (E6b).
- [x] **E13b. Sound** (2026-12-19): `resources/js/fosa/sound.js` + `soundSwitch.js`, a "Sound" switch in the HUD, off by default: a drone in A (its fifth beats when the school is hungry), water, glints, a bell per birth, a sinking tone per starved squid, a thump per catch, and the cycle end's chord + heartbeat + hatch arpeggio. Generated live (Web Audio), only where a school swims, only after a gesture. Later: Luan to listen and tune (levels in `LEVELS`), maybe sonar pings on the portfolio.
- [x] **E13c. Sound on Tone.js** (2026-12-20): same events and rules, now on a clock and in a key (pad, sub, water, a melody that walks one pentatonic step per squid alive, bells, thump, falling tone, chord + tempo climb + heartbeat + arpeggio at the end of a cycle). Tone loads only with the sound (~81 kB gz). Still to tune by ear (`LEVELS`).
- [x] **E15. Music mode in the lab** (2026-12-20): song file, line in or Web MIDI drive the school (bass → speed, beats/highs → glow, MIDI notes → pellets, CC1 intensity, CC2 time scale, clock → tempo); La Fosa's sound follows the song's tempo, beat and key (`fosa:music`). The lab now uses home's plants, lures and path line.
- [x] **E16. `/{locale}/demo`** (2026-12-20): home's ecosystem full screen, no UI or debug, nothing saved, autopilot when idle (`bare` layout).
- [ ] **E15b. Music mode, next**: try it with real machines (MIDI clock from a DAW/drum machine, a mixer's line in); music mode on `/demo` (projector/VJ use, a hidden key or `?music`); an OSC → WebSocket bridge for software without MIDI; more mappings (camera, colours); Safari has no Web MIDI (song/line in only).
- [ ] **E16b. Demo extras**: decide whether the demo gets the sound switch (today: none, no HUD) and a way out (a small link home).
- [ ] **E14. v2 collective reef**: anonymous aggregated counters on the server (reads per post, subscribers), rate-limited.

## Phase 3: Content and operations

- [ ] **Tests**: feature tests for the public pages (home, portfolio, blog index, privacy) in both locales, project CRUD authorization, and the locale switcher.
- [x] **Deployment docs**: Hostinger over SSH via GitHub Actions (`.github/workflows/deploy.yml`), documented in `docs/development.md` → Deployment.
- [x] **Fix `route:cache`** (#3) and add it back to the deploy workflow. Done 2026-11-26 (`artisan optimize`).
- [x] **Run tests before deploy**: `tests.yml` with a MariaDB service, called by `deploy.yml`. Done 2026-11-26.
- [ ] **Decide on Notion**: either delete `CurriculumVitae`, `NotionService`, `blog.blade.php` and `blogpost.blade.php`, or bring back a Notion-powered CV page on top of config-based IDs.
- [ ] **CV page**: a downloadable or online CV. The removed `inWork` view linked a Spanish CV at `https://data.skyrocket.com.co/index.php/s/rTTKPFFmtLcEEJg`.
- [ ] **Analytics consent**: a cookie or consent banner for GA and Clarity, in line with the privacy policy text.
- [ ] **Image handling**: uploads for project images (today they are URLs only), with responsive `srcset` (the `<source>` in `card/project` is empty).
- [ ] **Blog comments**: currently `disabled`. Decide whether to keep them off or use the built-in type with captcha.

## Ideas (not committed)

- RSS link in the footer (`/blog/feed` and `/{locale}/blog/feed` work, served by `BlogFeedController`).
- A "now" or changelog page generated from `journal.md`.
- Interactive squids that react to the cursor (Yuka `SeekBehavior` / `FleeBehavior`).
