# CLAUDE.md

Guidance for Claude Code when working in this repository.

## Session workflow (do this every session)

1. **Start:** read [journal.md](journal.md), at least the latest entry, and the open items in [docs/plan.md](docs/plan.md).
2. **End:** add a new entry at the top of `journal.md`, using the template in that file. List what works, what doesn't, and what you could not verify. Record only what you ran or read yourself; label assumptions.
3. When a feature from `docs/plan.md` is finished, tick it there. When you find new work, add it there.
4. If you change architecture, routes, env vars or commands, update the matching file in [docs/](docs/) in the same change.

## What this project is

Luan Erazo's personal site: a home page, a portfolio and a blog, with an animated Three.js + Yuka.js background (a school of "squid" agents that follow a path).

- **Backend:** Laravel 12 (PHP ^8.2; the dev image and Hostinger target are PHP 8.4), MariaDB, Blade views.
- **Admin:** Filament 5 panel at `/admin` (posts, categories, projects, skills). Only users with `is_admin` get in.
- **Blog:** own models `Post` / `Category` (one row per language, linked by `translation_group`) + `SeoMeta`. Public pages at `/{locale}/blog/*` (`BlogController`). The old `binshops/laravel-blog` package is removed; `php artisan blog:import-binshops` copies its tables.
- **Portfolio:** `Project` and `Skill` models (many-to-many via `project_skill`), managed in the admin panel.
- **Frontend:** Vite 5, Tailwind 3 (`darkMode: 'class'`), Alpine, iconify-icon, Three.js 0.167, Yuka 0.7.8.
- **i18n:** English and Spanish, using URL prefixes `/{locale}/...` and the `SetLocale` middleware.
- **Legacy:** Notion API (`CurriculumVitae` controller, `NotionService`). No route uses it any more; it is kept for reference.

See [docs/architecture.md](docs/architecture.md) for the full map.

## Commands

The local environment is Docker (`compose.yml`): app at http://localhost:8080, Vite at :5174, MariaDB at :3308 (`luane`/`luane`), Mailpit at :8026.

```bash
docker compose up -d                                   # start everything; app runs composer install + migrate on every start
docker compose restart app                             # after pulling new packages/migrations (e.g. a 500 "Class … not found")
docker compose up -d --build app                       # after a Dockerfile change (PHP version)
docker compose exec app php artisan migrate --seed     # seeds the skills table only
docker compose exec app php artisan test               # uses the `testing` DB (docker/db/init)
docker compose exec app php artisan route:list --except-vendor
docker compose exec app composer …                     # composer runs INSIDE: vendor/ is a named volume
docker compose run --rm node npm run build             # production assets -> public/build (gitignored)
npm run calibrate                                      # ecosystem rules, headless table (docs/ecosystem.md)
docker compose logs -f app node
```

`.env` uses container hosts (`DB_HOST=db`, `MAIL_HOST=mailpit`). The pre-Docker `.env` is saved as `.env.backup`. Running natively also works (see docs/development.md, Option B), with Vite on 127.0.0.1:5174.

Deployment isn't built yet. The plan is GitHub Actions → Hostinger over SSH, copied from `skLuan/thelamb.studio-web` (local checkout at `../thelamb.studio`); see Phase 0b in `docs/plan.md`.

## Code map

| Area | Location |
|---|---|
| Routes | `routes/web.php` (public + localized), `routes/auth.php` (Breeze) |
| Controllers | `app/Http/Controllers/` (`PortfolioController`, `BlogController`, `BlogFeedController`, Breeze `Auth/*`, legacy `CurriculumVitae`) |
| Admin | `app/Filament/Resources/{Posts,Categories,Projects,Skills}`, panel in `app/Providers/Filament/AdminPanelProvider.php` |
| Blog models | `app/Models/{Post,Category,SeoMeta}.php`, traits `app/Models/Concerns/{HasTranslations,HasSeo}.php` |
| Commands | `php artisan user:create <email> [--admin]` (registration is closed), `php artisan blog:import-binshops [--dry-run] [--pair=a:b] [--set=id:locale]` |
| Locale | `app/Http/Middleware/SetLocale.php` (alias `setlocale`), `config/app.php` → `available_locales` |
| Translations | `resources/lang/{en,es}/messages.php`, `portfolio.php`, `blog.php`, `fosa.php`, `privacy.php` (the whole privacy policy). Don't create a root `lang/` folder (see gotchas) |
| Layout | `resources/views/layouts/app.blade.php`. Every page extends it. It loads GA + Clarity |
| Components | Classes in `app/View/Components/`, Blade in `resources/views/components/` |
| 3D entry | `resources/js/3dMain.js`. Lazy-loads the engine, creates one `World`, loads the level from `data-level` or the URL path |
| Music mode | `resources/js/music/` (`beat.js`, `input.js`, `midi.js`), `World/systems/{musicPanel,MusicReactor}.js`; event `fosa:music` |
| Ecosystem | `resources/js/World/ecosystem/` (rules, no three.js; design in `docs/ecosystem.md`), lab level `levels/LabLevel.js` at `/{locale}/lab`, end of a cycle `systems/Hatchery.js` |
| La Fosa (visitor side) | `resources/js/fosa/` from `app.js` on every page: `progress.js` (the `localStorage.fosa` store + events), `reading.js` (post read), `hud.js`, `soundSwitch.js` (+ `sound.js`, Tone.js, loaded on demand from `tone/build/esm/classes.js`, never `tone`'s index); Blade `components/fosa/{hud,stats}` (`<x-fosa.hud />` in the navbar and mobile menu) |
| 3D engine | `resources/js/World/` → `World.js` (the "meta game": renderer, camera, loop, input), `levels/` (`Level` base, `PortfolioLevel`, `BlogLevel`, registry), `components/` (`PathCreator`, `squid`, …), `systems/` (`Loop`, `Resizer`, `VehicleStateController`, …) |
| JS tests | `tests/js/unit` (Vitest, `npm test`: global UI modules, La Fosa + 3D engine), `tests/js/memory` (Playwright memory tests, `npm run test:memory`), harness page `tests/js/harness/world`. Both run in CI (`tests.yml`) |
| Styles | `resources/css/app.css`, theme tokens in `tailwind.config.js` |

## Conventions

- **Colors:** use the `skl-*` Tailwind tokens (`skl-black`, `skl-grey`, `skl-white`, `skl-pink` `#DC105F`, `skl-yellow` `#FFC030`, `skl-purple` `#301770`). Fonts are `font-skl-titles` (Chakra Petch), `font-skl-nunito`, and `font-skl-reading` (Literata) for long-form text. Reading pages (home, blog) use `@section('body_class', 'skl-paper')` (white / `skl-abyss` in dark), `.skl-glass` + `.skl-glass-card` for the frosted panes over the 3D sea (one per post, `post-card` `$card`), + `@section('full_bleed', true)` and the `skl-*` components in `app.css`; inside them use `skl-plain`/`skl-link` on links, because the global `a`/`p` base styles add text-xl, p-2 and pink (see docs/architecture.md → Reading pages).
- **Dark mode:** the `dark` class on `<html>`. `localStorage.theme` is `"light"`, `"dark"`, `"system"` (admin only: follow the OS) or missing = auto (local hour at entry, 06–18 light; `<html data-daytime>`). The key is shared with the Filament admin. The inline script in the layout applies it before paint and `resources/js/darkMode_button.js` (`isDark()`) must use the same rule; it fires `themechange` on `document`. `<x-darkmode-button />` (navbar + mobile menu) can appear any number of times. Both themes must stay readable: on the dark `bg-skl-black-90` boxes, set `text-skl-white` explicitly (the body text is black in light mode).
- **Strings:** never hard-code UI text. Add it to **both** `resources/lang/en/*.php` and `resources/lang/es/*.php`. Files use flat dotted keys (`'nav.home' => ...`), read with `__('messages.nav.home')`.
- **3D:** page-specific content lives in a **level** (`World/levels/`), never in `World`. A level puts its objects under `this.root`, pushes anything with `dispose()` to `this.disposables`, updates them in `tick(delta)`, and registers DOM listeners with its own `AbortController` aborted in `dispose()` (the world's signal only fires when the world dies, so it leaks across level switches). Don't create objects or listeners per frame or per resize/scroll event. Yuka-driven meshes set `matrixAutoUpdate = false` and sync from `entity.worldMatrix`. `npm test` + `npm run test:memory` must pass (they catch leaked WebGL objects and listeners). `?debug3d` shows helpers.
- **3D bundle:** `3dMain.js` is only included on routes named `home`, `home.fallback`, `portfolio*`, `blog.*`, `lab` or `demo` (see the layout). `/{locale}/lab` is the ecosystem lab (public, noindex, saves nothing; has the music mode). `/{locale}/demo` is home's ecosystem full screen with `@section('bare', true)` (no navbar/footer/HUD), saves nothing. Home and blog run the ecosystem via `config.ecosystem` (EcosystemDriver) with `persist: true`, so the visitor's school and generation live in `localStorage.fosa` (`resources/js/fosa/progress.js`; describe any new key in `privacy.php`); the portfolio doesn't. Pages that want the canvas also render `<x-three-canvas />`.
- **Commits:** conventional commits (`feat(i18n): …`, `fix(...)`, `docs: …`). The active branch is `develop/blog`; PRs target `main`.
- Existing code comments are often in Spanish. Either language is fine; keep new comments short.

## Gotchas (verified 2026-11-26)

- **Route names must stay unique**, or `route:cache` / `optimize` (which the deploy runs) fail. `AccessControlTest::test_route_names_are_unique` catches this. Localized routes use the plain name (`home`, `portfolio`, `blog.index`); the unprefixed copies end in `.fallback`.
- **Every public URL has a locale.** An unprefixed URL is redirected by the fallback route at the end of `routes/web.php` to `SetLocale::preferred()` (switcher cookie `locale` → `Accept-Language` → `en`). Don't add unprefixed page routes; add the page inside the `{locale}` group and the redirect comes for free.
- `SetLocale` removes `{locale}` from the route parameters, so controllers inside the `{locale}` group **can't** take a `$locale` argument. Use `app()->getLocale()` instead. `route()` fills in `locale` from `URL::defaults`.
- **Tests can only use the `testing` DB.** `phpunit.xml` forces it and `tests/CreatesApplication.php` throws otherwise. Never weaken either: `RefreshDatabase` runs `migrate:fresh`, and a stray `DB_DATABASE` (e.g. `docker run --env-file .env`) wiped all local data on 2026-12-01. The restore steps are in that day's `journal.md` entry.
- Never call `env()` outside `config/`. Production runs `optimize` (`config:cache`), so `env()` returns `null` there. `GOOGLE_TAG_ID` and `NOTION_*` are read via `config('services.google.tag_id')` / `config('services.notion.*')`.
- **Deploy:** every push to `main` runs the tests and then deploys to Hostinger (`.github/workflows/deploy.yml`, which calls `tests.yml`). CI and the dev image use PHP 8.4, like the server. See `docs/development.md` → Deployment.
- A root `lang/` folder would be ignored, because Laravel prefers `resources/lang/` when it exists. (The old one, unmodified framework defaults, was deleted 2026-11-30; English validation/auth messages come from the framework.)
- `app.js` imports `menu_buton.js`, `darkMode_button.js`, `projectFilter.js` and `fosa/index.js` on **every** page. A module that throws at import time stops `app.js` before `Alpine.start()`, so these modules must do nothing when their elements are missing (`tests/js/unit/ui.test.js` checks it).
- Site images (`public/imgs/`, `public/3d_meshes/`) are in git and deployed. Blog uploads go to `public/blog_images/` (the `blog` disk), which is gitignored. Any deploy that syncs `public/` with `--delete` must exclude it (`deploy.yml` does).
- There is no Breeze `/dashboard` or `/profile`: after login users land on `/admin`, and the account page is Filament's `/admin/profile`.
- Unstyled pages + CORS errors for `127.0.0.1:8000/@vite/client` = stale `public/hot`. It happens when Vite is killed or reloads with an old `vite.config.js` (e.g. on `ci/deploy-hostinger`). `docker compose restart node` fixes it. The only local stack is compose project `luane`.
- Filament's assets (`public/{js,css,fonts}/filament`) are gitignored. `composer install` regenerates them (`filament:upgrade` in `post-autoload-dump`).
- Blade 12 treats `@context` as a directive: write `@@context` in inline JSON-LD.
- Local admin for `/admin`: `php artisan db:seed --class=LocalAdminSeeder` (local/testing only; credentials in that file).

The full list, with status, is in `journal.md`.
