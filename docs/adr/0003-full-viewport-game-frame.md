# 0003. Game pages are a full-viewport frame without the site's chrome; feedback in the scene first

**Status:** Accepted · **Date:** 2026-12-20

## Context
The first version of `/{locale}/project-cow` used the site layout: navbar, footer, a glass HUD and a play area of `100svh - 12rem`. The page could scroll, the header covered part of the field, and a held finger near the edges scrolled instead of beaming. Luan wants the page to be only the canvas and the level, in a window the size of the viewport with a 4 px margin; HTML UI comes later. The GDD asks for feedback "in game", Dead Space style (no floating HUD).

## Decision
- New layout `resources/views/layouts/game.blade.php`: same `<head>` essentials as the site (SEO component, theme script, Vite, analytics partial), no navbar/footer/app.js. `<body>` is `h-[100dvh] overflow-hidden p-1` (4 px), and the 3D container fills it (`<x-three-canvas framed />`: `absolute inset-0` inside the rounded `<main>`, `touch-none select-none`).
- The game view (`games/project-cow.blade.php`) holds the canvas and, since 0008, the menu overlay (start screen, pause menu, pause button).
- Feedback lives in the scene: the UFO's rim lights show the energy (lit bulbs = energy, pink blink when low), the noise ring shows the noise, "!" marks show fear.
- Later HTML UI goes in a `[data-cow-ui]` overlay inside the frame (absolute positioned); `CowLevel` already ignores presses on it.

## Options considered
| Option | For | Against |
|---|---|---|
| **Own layout, full frame** (chosen) | No scroll, no header over the field, the canvas gets every press; easy to embed or show at a jam | A second layout to keep in step with `app.blade.php` (head, analytics) |
| Keep `app.blade.php`, hide chrome with a section flag | One layout | `app.js` (Alpine, menu) still loads; conditionals spread through the main layout |
| Fullscreen API | Real fullscreen | Needs a click and UI; iOS Safari supports it badly |

## Consequences
- The way back to the site, the explanation and the options live in the menu (0008).
- `#measure()` in `CowLevel` no longer skips a header band: the field is the whole canvas minus a small margin at the far edge.
- `100dvh` keeps the frame inside the visible area on phones with collapsing toolbars (Safari 15.4+, Chrome 108+; older browsers ignore it and the `h-full` html still bounds the page).
- Analytics: the head snippet moved to `partials/analytics.blade.php`, included by both layouts.

## Revisit when
The game gets its HTML UI (menus, score, settings): decide then whether the overlay belongs to the layout or to each game view.
