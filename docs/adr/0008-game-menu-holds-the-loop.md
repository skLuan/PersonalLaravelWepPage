# 0008. A game's HTML menu holds the World's loop; the game starts on a menu

**Status:** Accepted · **Date:** 2026-12-20

## Context
After 0003 the game page was only the canvas. Luan asked for a pause button, options, a way back to the site, and room to explain the game. Pausing must really stop the game (no ticks, no hum, no cows moving) and not cost GPU while the menu is open. Browsers only allow audio after a user gesture, and 0006 started the game on the first press with no visible hint.

## Decision
- **World:** a generic `World.hold(held)`. A held World keeps a still frame and runs no ticks (`#syncLoop` adds `!held`); unloading the level releases it. No game code in `World`.
- **Menu markup** in the view (`games/project-cow.blade.php`), inside a `[data-cow-ui]` overlay: a pause button bottom-right (`[data-cow-pause]`) and a dialog (`[data-cow-menu]`, `data-mode` = `loading` → `intro` → `paused`) with Play/Resume, New round, Sound, how to play, back to the site and the other language. Modes show their parts with Tailwind `group-data-[mode=…]`; all text is in `messages.cow.*`.
- **Menu behaviour** in `games/cow/menu.js` (`CowMenu`): shows/hides, writes the score, focuses Play, keeps Tab inside, reports clicks. It doesn't know the game.
- **States** in `CowLevel`: `intro` (loop held, menu open) → `playing` ⇄ `paused`. Play is the user gesture that starts sound and, with reduced motion, motion. Pause: the button, Esc or P, or leaving the tab/window. New round = a new `CowGame` with the next seed (other pasture), same meshes.
- Without a menu in the page (tests, the memory harness) the level plays at once, as before (0006).

## Options considered
| Option | For | Against |
|---|---|---|
| **`World.hold()` + HTML menu** (chosen) | Real pause (no ticks, no GPU); the menu is plain HTML, translatable and accessible | One more World switch to keep generic |
| Level skips `step()` while paused | No World change | Renders 60 fps behind a menu for nothing; Daylight and pointer keep ticking |
| `World.stop()` from the level | Exists | `start/stop` belong to the page (`3dMain.js`); a level stopping the World would fight it |
| Menu drawn in three.js | One surface | Text, focus and translations by hand; no screen-reader support |

## Consequences
- 0006 now applies only to pages without a menu; with a menu, Play is the explicit start.
- The start screen is server-rendered, so it shows (as "Loading…", Play disabled) before the 3D chunk arrives.
- New UI goes into this overlay; anything that can be pressed must sit inside `[data-cow-ui]` so it doesn't fire the beam.

## Revisit when
A second game needs a menu: move the generic part of `CowMenu` (modes, focus trap, pause button) to `World/games/` and keep only the game's actions per game.
