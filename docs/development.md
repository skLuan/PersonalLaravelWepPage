# Development Guide

## Option A: Docker (recommended)

Everything runs in containers: PHP 8.4 (the same as the Hostinger target; hPanel allows up to 8.5), Vite, MariaDB 11.4 and Mailpit. You need Docker Desktop and nothing else.

```bash
cp .env.example .env               # already set to the container hosts (DB_HOST=db, MAIL_HOST=mailpit)
docker compose up -d               # builds the image; each start runs composer install + migrate (app) and npm install (node)
docker compose restart app         # after a pull that changes composer.lock or adds migrations
docker compose up -d --build app   # after a Dockerfile change (e.g. the PHP version)
docker compose exec app php artisan key:generate
docker compose exec app php artisan migrate --seed
```

| Service | URL / port | Notes |
|---|---|---|
| `app` | http://localhost:8080 | `php artisan serve` inside the container |
| `node` | http://localhost:5174 | Vite dev server + HMR (writes `public/hot`) |
| `db` | `localhost:3308` | MariaDB. User and password `luane`/`luane`, database `luane`, plus `testing` for PHPUnit |
| `mailpit` | http://localhost:8026 | Catches all outgoing mail |

Day-to-day commands:

```bash
docker compose exec app php artisan …        # artisan, tinker, test
docker compose exec app composer require …   # composer always runs INSIDE (vendor/ is a volume)
docker compose run --rm node npm run build   # production assets → public/build
docker compose logs -f app node              # server output
docker compose down                          # stop (data stays in the `db` volume)
docker compose down -v                       # stop and DELETE db, vendor, node_modules volumes
```

Notes:
- `vendor/` and `node_modules/` live in named volumes, not in your working copy (on Windows, bind-mounted `vendor/` is slow). Your IDE won't see the container's `vendor/`. Run `composer install` on the host as well if you want autocompletion.
- The ports are offset from thelamb.studio-web (8000/5173/3307/8025), so both stacks can run at once.
- `docker/db/init/` runs only when the `db` volume is first created. To re-run it, `docker compose down -v`.
- **Page without styles, console shows CORS errors for `127.0.0.1:8000/@vite/client`** (or any address other than `localhost:5174`): `public/hot` is stale. Vite writes it on start and deletes it on a clean stop (`init: true` + `exec` in `compose.yml` make `docker compose stop` clean). It goes stale when Vite is killed, or when you check out a branch with the old pre-Docker `vite.config.js` (port 8000) while `node` runs: Vite reloads with that config. Fix: `docker compose restart node` (or delete `public/hot`). While `node` is stopped, pages use `public/build` (`docker compose run --rm node npm run build` to refresh it).
- The only local stack is the compose project **`luane`** (containers `luane-app`, `luane-node`, `luane-db`, `luane-mailpit`). Containers with other names (e.g. `luane-fil-app`, `luane-wt-app`) were temporary, made by hand for a git worktree; remove them when that worktree is done.

## Option B: Native toolchain

### Prerequisites

- PHP **8.2+** (8.4 recommended) with `pdo_mysql`, `mbstring`, `intl` (Filament), `gd`, `zip`, `curl`
- Composer 2
- Node.js 18+ (verified with Node 22) and npm
- MySQL 8 or MariaDB

### First-time setup

```bash
git clone git@github.com:skLuan/PersonalLaravelWepPage.git
cd PersonalLaravelWepPage

composer install
npm install

cp .env.example .env
php artisan key:generate
```

Edit `.env`:

```dotenv
APP_URL=http://localhost:8080

DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=personal_web
DB_USERNAME=...
DB_PASSWORD=...

# Optional
GOOGLE_TAG_ID=G-XXXXXXX            # Google Analytics; leave empty locally
NOTION_API_TOKEN=                  # legacy Notion integration only
NOTION_CURRICULUM_VITAE_ID=
```

Then:

```bash
php artisan migrate --seed     # creates app + blog tables, seeds 4 skills
php artisan db:seed --class=LocalAdminSeeder   # admin user for /admin (local only)
```

> **Images:** `.gitignore` excludes `*.png`/`*.jpg`, so `public/imgs/` (profile photo, hero) is not in the repo. Copy those files over by hand until this is fixed (see [plan.md](plan.md), Phase 0).

### Running locally

In two terminals:

```bash
npm run dev                      # Vite on http://127.0.0.1:5174
php artisan serve --port=8080    # app on http://localhost:8080
```

| Page | URL |
|---|---|
| Home | `/`, `/es` |
| Portfolio | `/portfolio`, `/es/portfolio` |
| Blog | `/en/blog`, `/es/blog` (`/blog` redirects by browser language) |
| Admin (Filament) | `/admin`: posts, categories, projects, skills. Needs `is_admin`: `php artisan user:create you@example.com --admin` |
| Login | `/admin/login` for the panel, `/login` (Breeze) for the rest. There is no `/register` |
| Privacy | `/privacy-policy` |

## Common tasks

**Add a UI string:** add the key to both `resources/lang/en/<file>.php` and `resources/lang/es/<file>.php`, then use `{{ __('<file>.<key>') }}`. Don't use the root `lang/` folder, because Laravel ignores it here.

**Add a portfolio project:** `/admin/projects` → *New project*. `image_path` must be a full URL. Skills can be created from the skills field.

**Add a blog post:** `/admin/posts` → *New post*. Pick the language; for a translation, create a second post in the other language and set *Translation of*. Empty *Publish at* = draft; admins can preview drafts at their URL.

**Import the old binshops blog** (once, where the `binshops_blog_*` tables have data):
```bash
php artisan blog:import-binshops --dry-run          # shows each post with its guessed language
php artisan blog:import-binshops --set=7:en --pair=3:7
```
Then check `/admin/posts`, rename the categories created for the second language, and link any missing translations.

**Add a page with the 3D background:**
1. Render `<x-three-canvas />` at the top of the section.
2. Make the route name match `portfolio*` or `blog.*`, or extend the `@if` in `layouts/app.blade.php` that includes `3dMain.js`.
3. If the page needs its own scene, add a **level** (see [architecture.md → 3D engine](architecture.md#3d-engine-resourcesjsworld)) and pick it with `data-level` on `#scene-container`.

**Add something animated to a level:** add the object under `this.root` in the level's `load()` and update it from the level's `tick(delta)`. Push anything with a `dispose()` (geometries, materials, textures) to `this.disposables`, and register DOM listeners with `{ signal: this.world.events.signal }`, so they are freed with the level and the world. Run `npm test` and `npm run test:memory` afterwards.

**Debug the 3D scene:** add `?debug3d` to the URL for the grid, axes and a click logger that prints world coordinates.

## Tests

```bash
docker compose exec app php artisan test     # Docker: the `testing` DB is created for you
php artisan test                             # native: create a `testing` database yourself
```

`phpunit.xml` uses `DB_DATABASE=testing` on the `.env` connection (a real `DB_DATABASE` env var wins, e.g. `DB_DATABASE=testing_fil php artisan test` for a worktree). Besides the Breeze auth/profile tests: `BlogLocaleTest` (blog per locale, redirects, drafts, search, pagination, RSS, language switcher), `AdminPanelTest` (panel access and pages), `ImportBinshopsBlogTest` (import command) and `AccessControlTest` (closed registration, unique route names, `user:create`). Status on 2026-11-26: **63 passed**.

Two checkouts running tests at the same time (for example a git worktree plus the main stack) share the `testing` database, and `RefreshDatabase` in one will break the other. Run them one at a time.

### JavaScript tests

The 3D engine has two suites under `tests/js/`. They don't need Laravel or the database: a harness page (`tests/js/harness/world/`, served by `tests/js/vite.config.js`) loads the real `resources/js/3dMain.js`.

```bash
# unit tests (Vitest + jsdom, fake renderer, ~2 s); any Node 22 container
docker compose run --rm node sh -c "npm install && npm test"

# memory tests (Playwright + headless Chromium with software WebGL, ~40 s)
docker run --rm --init --ipc=host -v "$PWD:/var/www" -v luane_node_modules:/var/www/node_modules \
  -w /var/www mcr.microsoft.com/playwright:v1.49.1-noble npm run test:memory

# look at the harness yourself: http://localhost:5175/world/?level=blog&debug3d
npm run harness   # inside a container that publishes port 5175, with VITE_IN_DOCKER=1
```

- **Unit** (`tests/js/unit/`): `dispose()` removes every window/document listener and frees renderer and canvas; switching levels 50× disposes every geometry and material; steering behaviors don't pile up on scroll; resize updates path and squids together and reuses the GPU buffer; reduced motion, hidden tab and the frame-step cap.
- **Memory** (`tests/js/memory/world.spec.js`): after a forced GC, checks the JS heap, window/document listeners (CDP `DOMDebugger.getEventListeners`) and live WebGL buffers/textures/programs/contexts (counted by `gl-counter.js`, which wraps `create*`/`delete*`). Scenarios: 30 resizes + 50 scrolls per level, 20 level switches, 15 world create/dispose cycles, and reduced motion.
- The Playwright npm package is pinned to **1.49.1** to match the Docker image; upgrade both together.
- Baseline before the 2026-11-27 refactor: **one WebGL buffer leaked per resize event** (+30 after 30 resizes), heap and listeners flat.

## Building for production

```bash
composer install --no-dev --optimize-autoloader
npm ci && npm run build          # → public/build (gitignored, so build on deploy)
php artisan migrate --force
php artisan config:cache
php artisan route:cache          # works since 2026-11-25 (one auth stack, unique route names)
php artisan view:cache
```

## Deployment

> **Not set up yet.** The planned process is GitHub Actions → Hostinger over SSH (push to `main` → staging, tag `v*` → production), copied from thelamb.studio-web. See **Phase 0b** in [plan.md](plan.md). When it's built, the full guide goes in `docs/deployment.md`.
>
> The `docker/etc`, `docker/usr` and `docker/var` files (laravel-fans Apache image) are left over from an earlier plan and aren't used. `docker/app` and `docker/db` belong to the local compose stack.

Production checklist:
- `APP_ENV=production`, `APP_DEBUG=false`, and `APP_URL` set to the real domain.
- `GOOGLE_TAG_ID` set. After moving it to `config/services.php`, it survives `config:cache`; today it doesn't (journal #10).
- `public/imgs/*` and the mesh textures are present on the server.
- `storage/` and `bootstrap/cache/` are writable by the web user.

## Branches

| Branch | State (2026-11-26) |
|---|---|
| `develop/blog` | Active. Laravel 12 + Filament admin, own blog models, portfolio, i18n. |
| `main` | Behind `develop/blog`; PRs target it. |
| `ci/deploy-hostinger` | 2 commits (GitHub Actions deploy), branched from `main` **before** the Docker setup: its `vite.config.js` is the old one (port 8000). Rebase it on `develop/blog` before working on it, or Vite in Docker breaks (see the stale `public/hot` note above). |
| `feat/3d-cleanup` | Worktree `../PersonalLaravelWepPage-wt/3d-cleanup`. 3D engine refactor (World + levels), memory leak fix, JS test suites. Not merged yet. |

`develop/multilang`, `fix/blog-locale-auth`, `blog/larablog`, `blog/notion`, `develop/threejs`, `develop/views` and `portfolio` were merged and deleted on 2026-11-26 (locally and on GitHub).
