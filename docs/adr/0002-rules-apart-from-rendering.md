# 0002. A game's rules live apart from three.js: pure, seeded, testable headless

**Status:** Accepted · **Date:** 2026-12-20

## Context
The GDD (Project Cow, Alpha 3.0) asks for systems that interact: weight and handling, fuel, noise (stealth), altitude, abduction. Balancing them means changing numbers often and checking that nothing broke. Vitest runs in jsdom, without WebGL. The ecosystem (`World/ecosystem/`) already works this way.

## Decision
Each game has three layers:

| Layer | Cow file | Knows about |
|---|---|---|
| **Rules** | `CowGame.js` | Numbers and state only. `step(delta, input)` → events. Seeded RNG (`ecosystem/random.js`), fixed sub-steps. Every tunable in one `COW_CONFIG`. |
| **Meshes** | `meshes.js` | three.js. Builds fixed pools at load; `update(state)` writes transforms/colours. No rules. |
| **Level** | `CowLevel.js` | Glue: input → rules → meshes, sound, camera, page. |

Sound (`audio.js`) is a fourth consumer of the same state and events (see 0004).

## Options considered
| Option | For | Against |
|---|---|---|
| **Split rules / meshes / level** (chosen) | Rules tested without a GPU; same seed = same game, so bugs replay; balancing is editing one object | More files; state is copied into meshes every frame |
| Rules inside mesh classes (Yuka entities, like the squids) | Fewer files | Tests need three.js; random behaviour can't be replayed |
| Physics engine (Rapier, cannon-es) | Real physics for "collection WITH physics" (GDD) | Large WASM/JS; not needed until objects stack or collide |

## Consequences
- New mechanics from the GDD (weight, fuel, altitude) are added to the rules first, with a unit test, then drawn.
- `CowGame` must stay free of `three` imports (the unit test imports it in jsdom).
- Events (`grab`, `abduct`, `collect`, …) are the contract for meshes and sound; renaming one means updating both.

## Revisit when
The GDD's "physics" items (objects that collide, stack or tumble) arrive: then a small physics step inside the rules, or a physics library behind the same `step()`.
