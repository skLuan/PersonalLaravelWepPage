# 0005. No database tables for games yet; `localStorage` first, generic tables later

**Status:** Accepted · **Date:** 2026-12-20

## Context
Luan asked whether Project Cow needs its own tables. The GDD's long-term ideas (inventory, ship upgrades, maps that remember the player, 4–16 players) would need storage, but the current prototype has none of them. The site runs on shared hosting (Hostinger, MariaDB) and deploys migrations on push to `main`.

## Decision
- Now: no tables, no API. The game saves nothing.
- Per-visitor data (best score, settings such as mute, unlocks): `localStorage`, one versioned key per game (`game.cow.v1`, `game.cow.muted`).
- Shared data (leaderboard, global counters), when it comes: **generic** tables, not one set per game: `games` (`slug`, `name`, `enabled`), `game_scores` (`game_id`, `player_name`, `score`, `payload` JSON, IP hash, timestamps) or `game_counters`. Rate-limited, plausibility-checked, moderated in Filament, and listed in the privacy policy.
- Own tables only for relational data of one game (an inventory with items, editor-made maps).

## Options considered
| Option | For | Against |
|---|---|---|
| **Nothing now, localStorage next** (chosen) | No migration, no privacy work, nothing to abuse | No cross-device progress, no leaderboard |
| `cow_*` tables now | Ready for upgrades/inventory | Schema guessed before the mechanics exist; a migration per game |
| Generic tables now | One migration for all games | An API to secure and moderate with nothing to put in it yet |

## Consequences
Deploying the game needs no migration. Details and the planned schema are in `docs/games.md` → Saving.

## Revisit when
A shared leaderboard is wanted, or progress must follow a player across devices (then accounts or a code).
