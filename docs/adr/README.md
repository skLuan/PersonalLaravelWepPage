# Architecture decision records

One file per decision that shapes the code and would be costly to undo: what we chose, what else we looked at, and what it costs. Short is fine. Numbering is global; a decision that is replaced keeps its file with `Status: Superseded by NNNN`.

| # | Decision | Status |
|---|---|---|
| [0001](0001-games-are-levels-on-the-world.md) | Games are levels on the shared 3D World, each in its own lazy chunk | Accepted |
| [0002](0002-rules-apart-from-rendering.md) | A game's rules live apart from three.js: pure, seeded, testable headless | Accepted |
| [0003](0003-full-viewport-game-frame.md) | Game pages are a full-viewport frame without the site's chrome; feedback in the scene first | Accepted |
| [0004](0004-procedural-sound.md) | Sound is synthesised with the Web Audio API, no audio files; the UFO's sound is its noise | Accepted |
| [0005](0005-no-database-for-games-yet.md) | No database tables for games yet; `localStorage` first, generic tables later | Accepted |
| [0006](0006-reduced-motion-in-games.md) | With reduced motion a game waits for the first press | Accepted (pages without a menu; see 0008) |
| [0007](0007-ship-prototypes-unlisted.md) | Prototypes ship to production unlisted (`noindex`) behind a short link | Accepted |
| [0008](0008-game-menu-holds-the-loop.md) | A game's HTML menu holds the World's loop; the game starts on a menu | Accepted |

## Template

```markdown
# NNNN. <decision in one line>

**Status:** Proposed | Accepted | Superseded by NNNN · **Date:** YYYY-MM-DD

## Context
What forces the decision (requirements, constraints, what exists).

## Decision
What we do, concretely (files, names).

## Options considered
| Option | For | Against |
|---|---|---|

## Consequences
What gets easier, what gets harder, what we must keep doing.

## Revisit when
The signal that this should be looked at again.
```
