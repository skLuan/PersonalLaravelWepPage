# 0001. Games are levels on the shared 3D World, each in its own lazy chunk

**Status:** Accepted · **Date:** 2026-12-20

## Context
The site already has a 3D engine (`resources/js/World/`): one `World` (renderer, camera, loop, input, lights, memory rules) runs one `Level` at a time (portfolio, blog, lab). Project Cow is the first game; more are planned. A game needs the same renderer, pointer, resize and dispose machinery, but different objects, camera and rules, and its code must not weigh on the pages that don't use it.

## Decision
- A game is a `Level` subclass in `resources/js/World/games/<name>/`, registered in `levels/index.js` → `games` with a `path` and a `load: () => import(...)`.
- `resolveLevel({ id, pathname })` (used by `3dMain.js`) picks a site level synchronously or a game by `data-level` / URL segment, and only then downloads the game's chunk.
- The World gives levels generic switches instead of game code: `config.submarine`, `config.lightShafts`, `config.avatar`, `Level.placeCamera()`, `World.allowMotion()`.

## Options considered
| Option | For | Against |
|---|---|---|
| **Level on the shared World** (chosen) | One renderer and one set of memory tests; a game reuses input, resize, day/night; small chunks (`CowLevel-*.js` ≈ 22 kB) | World changes affect every page; a game can't swap the renderer |
| Separate Vite entry and a second engine per game | Full freedom per game | Duplicated loop/resize/dispose code; two engines to keep leak-free |
| A game engine (Phaser, PlayCanvas, Babylon) | Physics, audio, scenes built in | New dependency and bundle (hundreds of kB); throws away the existing engine and its tests |

## Consequences
- Every World hook is generic and has a default that keeps the old pages unchanged; run the whole `npm test` + `npm run test:memory` after touching `World/`.
- A game must follow the level rules (everything under `this.root`, `this.disposables`, no objects per frame, listeners on a signal). `docs/games.md` is the checklist.
- The home and blog never download a game chunk (checked in the browser on 2026-12-20).

## Revisit when
A game needs something the World can't give without game-specific code (real physics, multiple cameras, post-processing), or the shared `World-*.js` chunk grows mainly because of games.
