# Architecture

This is a server-rendered Laravel 12 site (PHP 8.4 in development and on Hostinger). Blade builds every page; a Filament 5 panel at `/admin` manages the content. A Vite bundle adds small interactions (menu, dark mode, language dropdown), and on some pages a full-screen Three.js canvas with Yuka-driven agents sits behind the content.

```
Browser
  │  GET /es/portfolio
  ▼
Laravel (web middleware) ──► SetLocale (URL prefix → switcher cookie → Accept-Language → 'en')
  │
  ├── PortfolioController@index ──► Project::with('skills') ──► MySQL
  ├── BlogController / BlogFeedController (/{locale}/blog/*) ──► Post, Category ──► MariaDB
  ├── Filament panel /admin (Livewire) ──► Post, Category, Project, Skill
  ├── HomeController (home) ──► latest 3 published Posts of the locale
  └── closure (privacy-policy)
  │
  ▼
Blade: layouts/app ─ navbar ─ @yield('content') ─ footer
  │      ├─ @vite app.css + app.js            (every page)
  │      └─ @vite 3dMain.js                    (routes portfolio* / blog.*)
  ▼
Browser: <x-three-canvas/> #scene-container ◄── 3dMain.js → World (once) → HomeLevel | PortfolioLevel | BlogLevel
```

## Routes

Source: `routes/web.php`, `routes/auth.php`, plus routes registered by packages.

| URL | Handler | Notes |
|---|---|---|
| `/{locale}` (`home`) | `HomeController` → `home` view (latest 3 published posts of the locale) | `locale` ∈ `config('app.available_locales')` = `en`, `es`. |
| **Any URL without a locale** (`/`, `/portfolio`, `/lab`, `/privacy-policy`, …) | fallback route (last in `web.php`, any method) | 302 to the same path under `SetLocale::preferred()` (the switcher's `locale` cookie, else `Accept-Language`, else `en`), query kept, `Vary: Accept-Language, Cookie`. 404 if that localized page doesn't exist, if the path already starts with a locale, or for non-GET/HEAD. |
| `/home`, `/{locale}/home` | redirect | To `/` and `/{locale}`. |
| `/{locale}/portfolio` | `PortfolioController@index` | Lists projects with skills. `resource(...)->only('index')`. |
| `/projects/*`, `/blog_admin/*` | redirects | 301 to `/admin/projects` and `/admin/posts` (the old CRUDs are gone). |
| `/{locale}/blog`, `/search?s=`, `/feed`, `/category/{slug}`, `/{slug}` | `BlogController`, `BlogFeedController` | Lookups are scoped to the URL locale. A slug from the other language redirects to its translation (or to the post in its own language). Drafts/scheduled posts: 404, except for admins (preview). 10 per page. |
| `/blog`, `/blog/search`, `/blog/feed` | closures | 302 to the visitor's locale (switcher cookie → `Accept-Language` → `en`). |
| `/blog/{slug}`, `/blog/category/{slug}` | closures | 301 to the post/category in its own language (keeps old binshops links working). |
| `/admin/*` | Filament | Login at `/admin/login`. `User::canAccessPanel()` = `is_admin`. Resources: posts, categories, projects (route key `slug`), skills. |
| `/{locale}/privacy-policy` | closure | Plus redirects from `/privacy`, `/pp`, `/policy`, and several typo URLs (to `/privacy-policy`, then the fallback adds the locale). |
| `/{locale}/lab` (`lab`) | `Route::view` → `lab` | The ecosystem lab with its calibration panel, in every environment (since 2026-12-09). A demo: nothing is saved (a reload resets the rules). `noindex,nofollow`, not in the sitemap. Since 2026-12-20 it also has home's look (path line, plants down the page, lures) and the **music mode** (see Music mode). |
| `/{locale}/demo` (`demo`) | `Route::view` → `demo` | Home's ecosystem full screen and nothing else (2026-12-20): the `bare` layout (no navbar, footer, skip link or HUD), no debug, no panels; an autopilot swims the jelly when nobody touches it. Nothing is saved. `noindex,follow`, not in the sitemap. |
| `/robots.txt`, `/sitemap.xml` | `SeoController` | Generated (the static `public/robots.txt` was deleted). The sitemap lists the static pages and blog index per locale, published posts and categories, with `xhtml:link` hreflang alternates. `<head>` tags come from `<x-seo>` (`app/View/Components/Seo.php`); pages override description/canonical/alternates/image/`ogType`/robots through `@extends('layouts.app', [...])`. It also emits one JSON-LD `@graph` (WebSite + Person from `config/site.php` + the page nodes; pages pass `schema` to replace the default `WebPage`). |
| `/locale/{locale}` | closure | Saves the choice in a forever cookie `locale` (the only thing that changes the preferred language) and redirects to the previous path with the new prefix. If that path has no localized route (`/projects`, `/login`), it redirects to the path unchanged. |
| `/login`, `/forgot-password`, `/reset-password/*`, `/verify-email/*`, … | Breeze (`routes/auth.php`) | The only auth stack (laravel/ui was removed 2026-11-25). **No `/register`**: create users with `php artisan user:create`. After login → `/admin`. There is no Breeze `/dashboard` or `/profile` (removed 2026-11-30); the account page is Filament's `/admin/profile`. |
| `/api/user` | Sanctum | Laravel default. |

## Data model

```
users                     Laravel default (+ Breeze profile)
projects                  id, title, slug (unique), short_description, image_path (URL),
                          site_url, body (HTML/Markdown), timestamps
skills                    id, name (unique), timestamps         ← seeded: Ux/Ui, Wordpress, Frontend, Laravel
project_skill             id, project_id → projects (cascade), skill_id → skills (cascade), timestamps
posts                     id, translation_group (uuid), locale, slug, title, subtitle, excerpt, body (HTML),
                          cover_image (path on the `blog` disk), cover_alt, author_id → users, published_at
                          (null = draft, future = scheduled), legacy_id (binshops id)
                          UNIQUE(locale, slug), UNIQUE(translation_group, locale)
categories                id, translation_group, locale, slug, name, description, legacy_id
category_post             category_id, post_id
seo_meta                  morph seoable (posts today), title, description, og_image, canonical_url,
                          noindex, focus_keyword
users.is_admin            gate for /admin
binshops_*                old blog tables. Only read by `blog:import-binshops`; drop after the import
                          runs in production
laravel_fulltext          old binshops search index, unused; drop with binshops_*
```

`Project` uses `spatie/laravel-sluggable` (the slug comes from `title` unless one is typed in the admin) and binds routes by `slug`, including in Filament (`/admin/projects/{slug}/edit`).

## Blog

History: Notion → `binshops/laravel-blog` (April 2025) → own models + Filament (November 2026).

- **One row per language.** `Post` and `Category` use `HasTranslations`: rows sharing `translation_group` are translations, so each language has its own slug and URL. In the admin, *Translation of* sets the group.
- **SEO overrides** live in `seo_meta` (`HasSeo` → `$post->seo`), edited in the post form's SEO section. Empty fields fall back to the title and excerpt.
- **Images** use the `blog` disk = `public/blog_images` (URL `/blog_images`), so the old binshops files keep their URLs and no `storage:link` is needed. Covers go to `covers/`, editor attachments to `content/`.
- **Body** is HTML from Filament's rich editor (H2/H3 only; the title is the page H1), printed unescaped: only admins can write it.
- **Import:** `php artisan blog:import-binshops` copies posts, categories and SEO fields, guesses each post's language from common words (`--set=id:locale` overrides, `--locale=` forces all), links translations with `--pair=a:b`, and can run again (matches on `legacy_id`). `--dry-run` prints the plan.
- **Search** is a `LIKE` query on title, subtitle, excerpt and body in the current language.

## Internationalization

- `config/app.php`: `locale = en`, `fallback_locale = en`, `available_locales = ['en', 'es']`.
- The `SetLocale` middleware (alias `setlocale`) runs on the `{locale}`-prefixed group and the unprefixed fallback group. It sets `App::setLocale()` (URL prefix, else `SetLocale::preferred()`: switcher cookie → browser language → `en`; visiting a `/es` URL is not a choice and changes nothing) and sets `URL::defaults(['locale' => …])`, so `route('blog.show', ['post' => $slug])` works without passing a locale. It also **removes `locale` from the route parameters** (`forgetParameter`), because Laravel passes route parameters to controllers by position: `BlogController::show(string $slug)` gets the slug, not `es`.
- Strings live in `resources/lang/{en,es}/messages.php` (nav, home, footer, language switcher), `portfolio.php`, `blog.php`, `fosa.php` (the La Fosa HUD and the post-read note) and `privacy.php` (the whole privacy policy). The keys are flat with dots (`'hero.name'`). `FosaTest` checks that both privacy files have the same sections.
- `<x-language-switcher />` links to `route('locale.switch', $locale)`. Default `variant="dropdown"` (desktop navbar): fixed ids and an inline script, so render it **once** per page. `variant="inline"` (mobile header): every locale as a plain link, the current one marked `aria-current`; safe to repeat. `NavigationTest` checks both.
- **Mobile header** (`#mobile-header` in `components/navbar/main.blade.php`, `lg:hidden`, every page): `sticky top-0`, so it takes its own space and no page needs extra top padding. On blog pages its first row is the category bar; the last row holds the theme toggle, the compact inline language switcher (`<x-language-switcher variant="inline" compact />`, codes EN/ES) and the menu button `#burger-menu-btn` (`.skl-menu-btn`: a pill with three bars + the word "Menu", `aria-expanded`, turns yellow with an X when open). It opens `#mobile-menu` (`.skl-menu-panel`, full screen under the header, clip-path reveal): big page links with the current one marked, then the social icons. `menu_buton.js` toggles `.is-open` + `html.skl-menu-open` (scroll lock) and closes on outside click, link click, Escape (focus back to the button) or when the viewport reaches `lg`. Back-to-top is a floating round button (`#top-btn`, bottom right, phones only). (Until 2026-12-08 the burger lived in a fixed bottom bar `#mobile-navbar`.)
- The layout sets `<html lang dir>`, with RTL support ready for `ar`, `he`, `fa` and `ur`.
- Blog content is localized per row (see Blog). `develop/multilang` is superseded and should not be merged.

## Frontend

| File | Role |
|---|---|
| `resources/js/app.js` | Loaded on every page: iconify-icon, Alpine, `menu_buton.js` (mobile menu and back-to-top), `darkMode_button.js`, `projectFilter.js` (no-op without `[data-project-filter]`), `fosa/index.js` (La Fosa: visits, posts read, projects opened, the HUD; never throws). |
| `resources/js/3dMain.js` | Separate Vite entry (~2 kB). Finds `#scene-container`, waits for the browser to be idle, then loads three.js/yuka with a dynamic `import()`. It creates one `World` (with `progress: getProgress()`, the La Fosa store), loads the level named by `data-level` on the container (or by the URL: `/blog` → blog, otherwise portfolio) and starts it. Exports `ready`, a promise that resolves to the World. |
| `resources/js/fosa/` | La Fosa, the visitor's side of the ecosystem (see below): `progress.js` (the store), `reading.js` (post read), `hud.js` (the panel), `soundSwitch.js` + `sound.js` (the sound, on Tone.js; engine + Tone are their own chunks, loaded on demand), `index.js` (wires them up from `app.js`). |
| `resources/js/music/` | The lab's music mode, no three.js: `beat.js` (band levels, onsets, tempo estimate), `input.js` (a song file or line-in → `AnalyserNode`), `midi.js` (Web MIDI: clock, start/stop, CC, notes). |
| `resources/css/app.css` | Tailwind layers and global typography, plus the reading components (`skl-paper`, `skl-prose`, `skl-progress`, …, see below). (`resources/sass/` is legacy and is no longer a Vite input.) |
| `tailwind.config.js` | `skl-*` colors, `skl-titles` / `skl-nunito` / `skl-reading` (Literata) fonts, `darkMode: 'class'`. |

**Reading pages (home, blog index, category, search, post).** Two voices: Chakra Petch (`font-skl-titles`) for titles, meta and UI, and Literata (`font-skl-reading`) for the words, as on Medium. The pages set `@section('body_class', 'skl-paper')` (white, or `skl-abyss` `#060A13` in dark mode) and `@section('full_bleed', true)`, which removes `<main>`'s centred max-width and padding so each page lays out its own column (720–760 px for reading). On home and on the blog index, category and search pages the squid canvas shows in the header band, and `.skl-glass` panes scroll over it: a 72 % white / 60 % abyss tint with `backdrop-filter: blur(16px)`, so the squids and the submarine stay visible, blurred, behind the text. It falls back to opaque without `backdrop-filter` or with `prefers-reduced-transparency`. These pages don't use one sheet: every post row is its own floating pane (`post-card` with `$card`: `.skl-glass .skl-glass-card`, rounded with a full border), and on home so are the intro and the portfolio box, with open water between and beside them so the school stays visible. Pagination and the RSS link sit on the open sea. Posts have no canvas. Post rows are `blog/partials/post-card` (`$lead` for the first post on page 1, `$compact` on home). The post body uses `.skl-prose`. `.skl-progress` is a reading progress bar driven by a CSS scroll timeline on `.skl-article`, with no JS; browsers without `animation-timeline` don't show it. `.skl-plain` / `.skl-link` undo the global `a`/`p` base styles (text-xl, p-2, pink, Nunito). `Post::readingMinutes()` assumes 230 words per minute.

**Theme (three states, E1):** an inline `<head>` script applies `localStorage.theme` before paint: `"dark"` / `"light"` = chosen; `"system"` (written only by the Filament admin) = `prefers-color-scheme`; missing or anything else = **auto**: the local hour at entry, 06:00–18:00 light, else dark. The script stores that answer in `<html data-daytime="day|night">` so it never flips mid-visit. `<x-darkmode-button />` (desktop navbar + mobile header) is a three-position radio switch: dark · auto · light; picking auto **removes** the key, so the admin falls back to its own default. `darkMode_button.js` (`isDark`, `themeMode`, `daytimeAt`) keeps every switch in sync, sets `<html data-theme-mode>`, follows OS changes only for `"system"`, picks up other tabs (`storage` event) and fires `themechange` on `document` (`detail: { mode, dark }`) when the result changes.

**La Fosa (E7, E9, 2026-12-19):** the visitor's side of the ecosystem, in `resources/js/fosa/`, loaded on every page by `app.js` (post pages have no canvas).
- **Store (`progress.js`):** one versioned `localStorage` key, `fosa`, with ids and counters only: `since`, `seen`, `visits`, `away` (ms between the last two visits), `generation`, `school` (squids alive when the visitor left; `null` = never played), `points`, `read` (posts' `translation_group`s, so a translation counts once), `projects` (slugs), `subscribed`, `sound` (the visitor turned the sound on). `sanitize()` repairs anything stored. No cookie, nothing sent. Blocked storage → the state lives in memory for the page. Events on `document`: `fosa:progress` after every write, `fosa:reset` on "start over", `fosa:stats` (the world's live numbers twice a second, `null` when it stops; `saved: false` from the lab and the demo, which the HUD ignores), `fosa:sim` (`detail.type`: starved, caught, born, cycleEnd, hatch) and `fosa:music` (the lab's music mode: `{ type: "tempo", bpm }`, `{ type: "beat" }`, `{ type: "key", midi }`); other tabs come in through `storage`. A page load more than 30 min after the last one is a new visit. `maxSquids()` = 5 + posts read, at most 10.
- **Post read (`reading.js`):** `blog/show` marks published posts with `data-fosa-post` (translation group) and `data-words` (`Post::wordCount()`), plus a `[data-fosa-end]` sentinel after the body. The post counts once its end has been on screen **and** the tab was visible for words ÷ 450 wpm (at least 15 s); then the hidden `[data-fosa-read-note]` in the footer shows (`role="status"`).
- **Projects:** portfolio links carry `data-fosa-project="{slug}"`; a click or middle-click records it (nothing uses it yet: E6b).
- **HUD (`hud.js`, `<x-fosa.hud />`):** a squid button + panel in the desktop navbar (`variant="bar"`) and a `<details>` section in the mobile menu (`variant="menu"`); both share `<x-fosa.stats>`. Hidden until the script runs (no JS, no HUD), opened on the first visit. Rows: squids alive / room, fed (only while a world runs on the page), generation, posts read, light (day/night from `<html class="dark">`), a note, "start over" (confirm, then `progress.reset()`: the world restarts its school) and a link to the privacy policy's `#fosa`. Escape, outside click and the × close the panel. Strings: `resources/lang/{en,es}/fosa.php`; styles: `.skl-fosa*` in `app.css` (`.skl-fosa [hidden]` is forced to `display: none`, because Tailwind display classes beat the `hidden` attribute).

- **Sound (E13b, `soundSwitch.js` + `sound.js`, on Tone.js since 2026-12-20):** a "Sound" switch (`aria-pressed`) in the HUD, off by default, saved as `sound`. The engine is generated live with [Tone.js](https://tonejs.github.io/) (no audio files), on a clock (`Transport`, 72 BPM at rest) so events land on the beat: a pad in A minor pentatonic (chorus, breathing filter; it wobbles when the school is hungry), a sub, filtered water, a melody that walks one pentatonic step per squid alive (8ths, sparser with fewer squids), two bell notes per birth, a falling tone per starved squid, a thump per catch, and at the end of a cycle the pad dims while a chord swells with the star, the tempo climbs to 116 and a heartbeat plays until the hatch's arpeggio. Brighter by day. Levels: `LEVELS` in `sound.js`. In the lab's music mode it follows the song (`fosa:music`: tempo, key, beat). Rules: the engine (`sound-*.js`, ~2 kB gz) and Tone (two chunks, ~81 kB gz) load only once wanted, from `tone/build/esm/classes.js` + `core/Global.js`, not `tone`'s index, which would create an extra `AudioContext` at import; Tone wraps the page's own context (`setContext`); before that, `patchListener()` gives Firefox's `AudioListener` the `positionX…upZ` AudioParams it lacks (offsets of never-started `ConstantSourceNode`s), or Tone throws "param must be an AudioParam" and nothing plays (fixed 2026-12-21). An `AudioContext` is created only inside a user gesture (the switch's click, or on later pages the first tap/click/key) and only on a page whose school is swimming (`fosa:stats`), so posts and the portfolio never make one; hidden tab, school gone or switch off → fade out, then `suspend()`. Every node is freed in `dispose()` (unit tests use a fake Tone, `createFakeTone()` in `support.js`).

**Privacy policy:** `privacy-policy.blade.php` reads all its text from `resources/lang/{en,es}/privacy.php` (until 2026-12-19 it was English-only in the view); section `#fosa` describes the `fosa` key. Links inside the strings are built in the view and passed as placeholders.

**Analytics:** the layout loads Google Analytics (`GOOGLE_TAG_ID`) and Microsoft Clarity (project ID hard-coded). The privacy policy page and the footer text describe both.

## 3D engine (`resources/js/World/`)

The engine is split into a **World** (the "meta game", created once per page) and **levels** (what each page shows). They are called levels, not scenes, so they aren't confused with `THREE.Scene`; there is one `THREE.Scene`, owned by the World.

```
World/
├── World.js                           the meta game: renderer, camera, lights, Loop, Resizer,
│                                      scroll / visibility / reduced-motion input; loadLevel(), dispose()
├── levels/
│   ├── Level.js                       base level: path + school of squids, onScroll/onResize, dispose()
│   ├── HomeLevel.js BlogLevel.js      config only (colors, waypoints, speed)
│   ├── PortfolioLevel.js              "Ping": abyss field + sonar + depth driver (see Portfolio level)
│   ├── LabLevel.js                    the ecosystem lab (/lab): home's ecosystem on 10 squid slots + debug layer (panel, log, labels, dots) + music mode
│   ├── DemoLevel.js                   /demo: home's ecosystem, centred, nothing saved, path hidden, autopilot when idle
│   └── index.js                       registry { id → Level } + levelFor({ id, pathname })
├── components/
│   ├── camera.js scene.js lights.js   used by World
│   ├── PathCreator.js                 THREE.LineLoop of the waypoints; rewrites its GPU buffer in place
│   ├── squid.js                       Yuka vehicle + mesh (shared geometry/material), state controller
│   ├── squidModel.js                  loads the .glb, bakes its parts into one geometry (+ material)
│   ├── squidSwim.js                   tentacle weights (aTentacle) + vertex-shader patch for the swim motion (+ uGlow)
│   ├── abyssField.js                  one Points cloud: plankton → stars → pixel grid by uDepth, lit by pings
│   ├── sonar.js                       pooled flat rings: emit(x,z), tick, glowAt(x,z)
│   ├── lightShafts.js                 daylight bands under the school (one shared quad + shader), opacity-driven
│   ├── combJelly.js                   the avatar's body: low-poly lathe + 8 rainbow comb rows + halo (3 shaders)
│   ├── planktonEmitter.js             fixed pool of points born around the avatar, drifting and fading
│   ├── glowPlant.js                   bioluminescent plants: one InstancedMesh of frond rosettes, glow/opening by fullness
│   ├── predatorLures.js               predator lights (E5): one InstancedMesh of red beads; warn glints, strike flash, dark after eating
│   ├── abyssStar.js                   the star at the bottom: one shader quad far below (core, corona, rays), `reveal` 0..1
│   ├── nestEggs.js                    the clutch at the nest: one InstancedMesh of 7 eggs (show, hatch, burst)
│   └── sourceMarkers.js               placeholder dots for food sources: one InstancedMesh per kind
├── ecosystem/                         the ecosystem's rules, no three.js (docs/ecosystem.md)
│   ├── Ecosystem.js                   sources, hunger, school choice, foraging, predators, deaths, hatch; ECOSYSTEM_CONFIG
│   ├── headless.js                    moveSquids() + runHeadless(): runs without WebGL (tests, `npm run calibrate`)
│   └── random.js                      seeded RNG (mulberry32)
└── systems/
    ├── Loop.js                        setAnimationLoop → tick(delta) on every updatable; delta capped at 0.1 s
    ├── Resizer.js                     camera aspect + canvas size, one update per frame, pixel ratio ≤ 1.5
    ├── renderer.js                    WebGLRenderer { antialias, alpha }
    ├── VehicleStateController.js      per vehicle: states "orbit" (chase + circle the pointer) / "wander"
    ├── PointerTarget.js               mouse / touch point projected onto the y = 0 plane (what the squids chase)
    ├── SubmarinePatrol.js             the submarine: a Yuka vehicle looping the level path
    ├── FoodDropper.js                 pellets the patrolling sub drops (every 3 s); squids go for them
    ├── Daylight.js                    day/night from the page theme: light intensities, shafts, squid night glow
    ├── Avatar.js                      the visitor's comb jelly: spring-follows the pointer, emits plankton
    ├── EcosystemDriver.js             runs the sim for a level (config.ecosystem): steers squids, bridges the sub's pellets, lays sources out by view width,
    │                                  plants/lures along the page, plankton clouds per source, saves the school (persist), publishes fosa:stats
    ├── Hatchery.js                    the end of a cycle (E6): dim, star, camera dive to the nest, eggs, hatch, rise; star glimpse at the page bottom
    ├── ecosystemPanel.js              the lab's DOM panel (bottom right, collapsible): stats, hunger bars, sliders, hold jelly, debug off; event log overlay (top left)
    ├── labLabels.js                   the lab's DOM labels: food left per source, squid numbers (pooled spans)
    ├── musicPanel.js                  the lab's music panel (bottom left): song file, line in, MIDI, key, intensity, meters, BPM
    ├── MusicReactor.js                music frame → squid speed, glow, swim beat, jelly plankton; MIDI notes drop pellets
    ├── helpers.js                     grid + axes (only with ?debug3d)
    ├── LoaderManager.js               shared THREE.LoadingManager (used by squidModel.js)
    └── coordenatesSettler.js          not used yet (kept for DOM-driven paths, Phase 2)
```

**Avatar (E3):** `World` owns an `Avatar` (an updatable, ticked right after the pointer): a procedural comb jelly (`combJelly.js`, ~1.5 squid lengths, faceted transparent body, comb rows with a travelling rainbow, a halo) that follows `pointer.target` with a critically damped spring (max 40 u/s), faces where it swims and rolls slowly, and always gives off plankton (`planktonEmitter.js`, 180 points, ~32/s, 3–6 s life, world space so it leaves a trail). Additive on a dark page, alpha-blended and deeper colours on a light one (reads `daylight.dark`). Levels gather the school around `level.focus` = `world.avatar.position` (the raw pointer when `config.avatar: false`); the lab feeds it to the simulation as the avatar source. **The portfolio opts out** (`avatar: false`): hidden, the school follows the pointer as before. World's `loadLevel()` draws the avatar and the shafts once even when hidden (warm-up), so their GPU objects exist from the first frame and the memory tests stay flat; hidden, they cost nothing per frame.

**Day and night (E2):** `World` owns a `Daylight` (an updatable). Night = `<html class="dark">` (so auto follows the visitor's hour at entry, and an explicit light/dark choice wins); it re-reads on the `themechange` event. Day: directional 8 / hemisphere 1 and soft light shafts under the school (`lightShafts.js`, tinted on the light page, additive on a dark one). Night: directional 2.5 / hemisphere 0.35, no shafts, and `Level.updateSwim()` sets each squid's `glow` to a pulse of `daylight.glow`. Changes ease over ~1 s, or apply at once when the loop is idle (reduced motion). A level opts out with `config.dayNight: false`: **the portfolio does**, so Ping keeps its reference look (day lighting, no shafts, its own sonar glow). The shafts are always drawn (opacity 0 at night), so switching never creates GPU objects.

**Ecosystem lab (E0):** `Ecosystem` (`ecosystem/Ecosystem.js`) holds the rules of [ecosystem.md](ecosystem.md) with no rendering and a seeded RNG, so a run can be replayed and tested. A level feeds it the avatar (the pointer target), the visible rect of the y = 0 plane and the squids' real positions, calls `step(dt)`, and gets back events (`starved`, `caught`, `lost`, `found`, `born`, `cycleEnd`, `hatch`) and, per squid, a `target` and a `speed`. `LabLevel` is the only user so far: it creates all 10 squid slots once (dead ones hidden and `active = false`), steers each live one with `stateController.setFood(target, { speedBoost: speed })`, splits big deltas into ≤ 50 ms substeps (time scale up to 16×), pauses the sub's pellets while loaded, shows the sources with `sourceMarkers.js` (plant cyan, predator red, drift pale, avatar yellow-white) and labels them with `labLabels.js` (food left on each source, a 1-based number on each squid). Food is only picked inside the view; off-screen squids swim back to the avatar and lagging ones speed up (`speed.catchUp*`). The panel's sliders write into `eco.config` and call `eco.refreshSources()`; `window.__lab` exposes the level in the console. `npm run calibrate` prints a headless table (5/10 squids × five scenarios).

**Ecosystem on the pages (2026-12-09):** any level with `config.ecosystem` gets an `EcosystemDriver` (`systems/EcosystemDriver.js`), and `Level.tick` hands the squids to it instead of the orbit + `feed()` rules (those stay for levels without it: the portfolio). The driver steps the sim in ≤ 50 ms substeps, copies positions in and targets out, hides dead squids, and:
- **Layout:** plants/predators are `{ fx, z }`; `fx` is a share of the view's half width, re-applied whenever the view width changes, so they fit a phone.
- **Pellets:** each of the sub's pellets becomes a `pellet` source (a snack: a school squid below `hunger.seekBelow` darts off for one in view, eats it whole on contact, rejoins); eaten in the sim → `food.eat()` in the world.
- **Plants along the page:** `plants` can be a pattern `{ from, every, fx: [...] }` (home, blog): one plant every `every` units down to the bottom of the page, re-checked every second (`scrollHeight` × `camera.scrollFactor`), so a long post gets more plants and a short page none it never shows. Drawn by `glowPlant.js` (one instance per plant; full = bright and open, eaten = dim and curled).
- **Death:** a starved squid stops steering and sinks (down, smaller, 2.6 s) before it is hidden; a squid born again in that slot cancels the fall.
- **Avatar plankton:** the driver tells `world.avatar.setPlanktonLevel()` how full the sim's avatar source is; the jelly's particle rate goes from 25 % (eaten) to 100 % (full). Back to full when the level unloads.
- **Plankton clouds:** one fixed `planktonEmitter` pool per kind (plant cyan, predator red, drift pale); each source emits in proportion to the food it holds, so an empty plant's cloud fades out. In the lab they are the reference for the sliders; with "debug off" they are what visitors see.
- **Lures (E5, 2026-12-19):** predators are drawn by `predatorLures.js` (one instance each, capacity 32 like the plant mesh): a red bead that brightens and shows glints (`warningOf()`: a hungry squid closing in) before a strike, flashes when it catches one (the squid is pulled into it in 0.4 s and disappears), then stays dark. On home and blog they are a pattern too (`LURES` in `HomeLevel.js`: one every 90 units from z = 44, at the view's edges), and `absence: { perDays: 3, maxExtra: 2 }` packs them closer the longer the visitor was away (`daysAway()` of the La Fosa store: +1 per 90 units every 3 days, at most 3×).
- **Persistence (`persist: true`, home and blog):** the sim starts with the squids and the generation saved in `world.progress` (the La Fosa store; 5 the first time; a saved 0 means the visitor left during an ending, so the eggs hatched meanwhile: the next generation starts with 5), its room is `maxSquids()` (5 + posts read, up to 10, so both levels create 10 squid slots) and grows live when a post is counted in another tab. It saves on `starved`, `caught`, `born`, `cycleEnd`, `hatch` and on unload; "start over" (`fosa:reset`) restarts the sim. Every 0.5 s it publishes `fosa:stats` for the HUD (`null` on unload), and each of those events as `fosa:sim` (for the sound). The lab and the demo set `persist: false` and keep nothing, but `publish: true`, so the sound still plays there (their stats carry `saved: false`).
- **End of a cycle (E6, `Hatchery.js`, `cycle: true`):** driven by the sim's `hatchProgress` (0 → 1 over `population.hatchDelay` = 8 s): the jelly dims (`Avatar.setDim`), the star (`abyssStar.js`) shows far below for the first time, the camera sinks toward the nest (58 % of its height), the eggs (`nestEggs.js`) swell, beat and hatch, then the camera rises over 2.8 s and the new generation swims up. Outside an ending the star only glimmers when the view nears the bottom of the page. The star and eggs are hidden but drawn once on load (`warmUp`), so the sequence creates no GPU objects (memory test). Leaving the page mid-dive restores the camera and the jelly.

Home and blog use plants + lures + pellets + star dust, with persistence and the cycle. The lab adds the debug layer: source dots, labels, the panel (bottom right, collapsed on phones; pointer/touch over it never reaches the jelly), "hold jelly" or **Space** outside text fields (`pointer.held`: input ignored, the jelly stays at its spot on screen; **W A S D** then move it at 380 px/s via `pointer.moveScreenBy()`), the event log (top left, under the site bar) and "debug off" (only a small "lab" button stays). Since 2026-12-20 the lab uses home's layout too (plants every 36 units down the page, lures, the pink path line) so it shows what visitors see.

**Music mode (lab, 2026-12-20):** `musicPanel.js` (bottom left, hidden with "debug off") takes a **song file** (played through the page, looped), the **line in** (`getUserMedia` with echo cancellation, noise suppression and gain control off; only analysed, never played) or **MIDI** (Web MIDI; Chrome/Edge/Firefox, not Safari). `music/input.js` feeds an `AnalyserNode` (fft 2048) and `music/beat.js` turns it into a frame `{ bass, mid, high, energy, beat, onset, bpm }` (bands normalised against a slowly decaying peak; an onset is a bass rise over 1.3× its average, at most one per 0.28 s; the tempo is voted from the last onsets and folded into 75–170 BPM). MIDI clock (24 per beat) overrides the tempo and adds beats; start/stop follow the machine; CC 1 = intensity, CC 2 = time scale; a note drops a pellet across the view. `MusicReactor` applies the frame each tick: squids swim up to 1.9× faster on bass, glow on beats and highs, their swim cycle speeds up with energy, the jelly sheds more plankton; the intensity slider (0–2) scales all of it and 0 hands everything back. Each beat/tempo/key is also sent as `fosa:music`, so the La Fosa sound plays in the song's tempo and key.

**Demo (`DemoLevel`, 2026-12-20):** home's ecosystem (seed 7, 4 fixed plants, 2 lures at the view's edges), centred path (hidden), `publish: true` and no persistence. After 6 s without input (2 s at first) an autopilot swims the jelly in a slow figure eight with `pointer.setScreenTarget()`; any pointer, touch or key takes it back. Its listeners use its own `AbortController`, aborted in `dispose()`.

**Lifecycle:** `new World(container)` → `await world.loadLevel(PortfolioLevel)` → `world.start()`. `loadLevel()` disposes the current level first. `world.dispose()` unloads the level, removes every DOM listener (they all share one `AbortController`), disposes geometries and materials, and calls `renderer.dispose()` + `forceContextLoss()`. All of this is covered by the memory tests (see [development.md](development.md#javascript-tests)).

**How a frame works:** `Loop` calls `tick(delta)` on the current level. The level advances its Yuka `EntityManager`. Each vehicle's steering behaviours update its `worldMatrix`, and the `sync` callback copies that into the Three.js mesh (`matrixAutoUpdate = false`, so the mesh's own position/rotation/scale are ignored). Then the renderer draws the scene. The loop only runs while the world is started, the tab is visible and `prefers-reduced-motion` is off; otherwise the World renders single still frames (on load, scroll and resize).

**Camera:** top-down at `(0, level.config.camera.height, 0)` = `(0, 120, 0)`. Its `z` is `scrollY × 0.03`, so the scene "travels" with the page.

**Squids:** a level creates `config.squids.count` squids (5; 10 slots on home, blog and the lab, where the ecosystem decides how many are alive) at random positions, sharing one geometry and one material. The model is `public/3d_meshes/giant-squid/source/squid_mini2.glb` (`config.squids.model`): 50 box meshes with one textured material. `squidModel.js` loads it once per level (GLTFLoader), applies each part's node transform, merges them into one `BufferGeometry` (one draw call per squid), centres it and scales its z length to `model.length` (6). The file is already oriented for Yuka (+z forward), so squids swim mantle-first with the tentacles trailing. If loading fails, or a level sets `model: null`, the level uses the old cone (`color`, `radius`, `height`) and logs a warning. The level frees the model's geometry, material and texture in `dispose()`; `World` takes a `loadModel` option so unit tests can pass a fake glTF. The school **chases the pointer and circles it**: `PointerTarget` projects the mouse (or the last touch, also while scrolling) onto the y = 0 plane and each frame the level calls `stateController.aim(point, delta)`, which points a seek behaviour at a spot on a circle of `squids.orbit.radius` (random per squid) around the pointer, a little ahead of the squid. Far away that is the near side of the circle (the squid heads in, 1.7× faster); close by it keeps sliding along it (a lap in about 20 s). Before any input the pointer rests at the level's `config.pointerPark` (default: upper-left of the viewport). Each vehicle has four behaviours created once: seek, wander, separation and cohesion. Scrolling past `scatterScrollY` (500 px) switches every squid to "wander" (only wander active); scrolling back switches them to "orbit". The **submarine** is the one on the path loop: `SubmarinePatrol` (a Yuka vehicle with follow-path, speed 2.5, y = 8) swims the level's waypoints forever; levels hand it their waypoints in `load()` and on resize. A level can define `narrowWaypoints` for viewports ≤ 500 px; on resize the path line and the submarine switch together. **Food:** `World.food` (`FoodDropper`) drops a pellet from the sub on the first tick and then every `interval` s (default 3; World option `food`, or `<x-three-canvas food-interval="…">`, 0 = off). Pellets sink to y = 0, last 30 s, max 6. Each frame `Level.feed()` sends each squid to its nearest pellet within `config.food.attractRadius` (70), 2.5× faster; within `eatRadius` it eats it. `VehicleStateController.setFood()` overrides the orbit (and wander) while feeding. This is the first piece of the plankton economy in [ecosystem.md](ecosystem.md).

**Tentacles:** the `.glb` has no bones or animations, so the arms move in the vertex shader (`squidSwim.js`). After merging, `squidModel.js` gives every vertex an `aTentacle` attribute (weight 0 on the mantle/head → 1 at the arm tips, and its angle around the body axis), measured from `config.squids.model.tentacles.anchor` (where the arms leave the head) and `reach`. The level patches the shared material once (`onBeforeCompile`, one program for every level) and advances `uTime` in `tick()`. Each vehicle eases `vehicle.swim` (0..1) toward its speed; just before its mesh is drawn, `onBeforeRender` writes that and the squid's random phase into the shared uniforms (`material.uniformsNeedUpdate`). Idle squids wave their arms (`amplitude`); fast ones beat faster and stream the arms back (`trail`). Both are fractions of `model.length`; `tentacles: null` keeps the model rigid. Cones get no patch.

**Home level:** `HomeLevel` (data-level `home` on the home page, or a bare `/`, `/en`, `/es` path in `levelFor`): pink path in the open water right of the name, its own `narrowWaypoints` behind the title on phones, and the slowest school (`maxSpeed` 2.2; the base `Level` is 3, it was 5 before 2026-12-03).

**Portfolio level ("Ping"):** the page is a sonar screen; the design brief is in [DESIGN.md](DESIGN.md). `PortfolioLevel` hides the path line and adds an `abyssField` (3000 points) and a `Sonar`. One driver, `depth` (0 sea → 0.5 space → 1 screen), comes from the `[data-depth]` sections of `portfolio.blade.php` (their centres are measured on load/resize, never per scroll event) and is eased in `tick()`; the field's shader morphs drifting plankton into twinkling stars into a snapped pink/yellow pixel grid. Pings: the submarine sends one every 7 s at rest (first after 1.2 s), a click/tap on empty water sends one there (ray to the y = 0 plane), and hovering or focusing a `[data-ping]` element (project rows, CTAs, mail link) sends one at most every 1.2 s per element. Up to 4 rings feed `uPings` so the field brightens where a ring passes, and squids under a ring glow (`vehicle.glow` → `uGlow` in the swim shader, decays ~1.6/s). The sub's patrol path follows the camera in steps of 24 units (the squids follow the pointer, which already moves with the camera). The colours follow the theme (`MutationObserver` on `<html class>`). Under reduced motion there are no pings and the depth snaps. The level sets `config.pointerPark` (right edge) and `World.loadLevel` passes it to `PointerTarget.parkSpot`, so before any input the school waits there. `<x-three-canvas>` is `fixed inset-0` (it used to start below the header, which left a strip uncovered at the bottom). Projects are filtered by skill with `resources/js/projectFilter.js` (`[data-project-filter]` buttons with `aria-pressed`, rows with `data-skills`, live status text).

**Add a level:** create `levels/FooLevel.js` extending `Level` with `static id = "foo"` and a `static config`, register it in `levels/index.js`, and render `<x-three-canvas level="foo" />` (or route by URL in `levelFor`). Override `load`, `tick`, `onScroll` or `dispose` for different behaviour; everything added under `this.root` or pushed to `this.disposables` is freed automatically.

## Legacy: Notion integration

`CurriculumVitae` (controller) and `NotionService` (a plain class that extends `ServiceProvider` but isn't registered) read pages, blocks and databases from Notion through `fiveam-code/laravel-notion-api`, using `NOTION_API_TOKEN` and `NOTION_CURRICULUM_VITAE_ID`. They powered the first versions of the home page and blog (`blog.blade.php`, `blogpost.blade.php`). No route points to them now. [plan.md](plan.md) lists the decision on whether to keep them.

## Infrastructure

- `docker/` contains the files generated by `laravel-fans/docker`: an Apache vhost (`DocumentRoot public`, HTTPS and no-www redirects), a cron entry for `schedule:run`, and `docker-laravel-entrypoint`. The entrypoint takes `CONTAINER_ROLE` = `app` | `scheduler` | `queue`, generates `APP_KEY` locally, runs `config:cache` and `route:cache` outside local, and runs `migrate --force` on every start.
- There is **no Dockerfile or docker-compose** in the repo.
- `.github/workflows/`: `tests.yml` (PHP 8.4 + MariaDB, on PRs, `develop/**` pushes and before each deploy) and `deploy.yml` (push to `main` → tests → build → rsync to Hostinger). See `docs/development.md` → Deployment.
