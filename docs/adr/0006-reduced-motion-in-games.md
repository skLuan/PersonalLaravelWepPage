# 0006. With reduced motion a game waits for the first press

**Status:** Accepted, narrowed by [0008](0008-game-menu-holds-the-loop.md) (with a menu, Play is the start) · **Date:** 2026-12-20

## Context
The World does not animate when the visitor's system asks for reduced motion (`prefers-reduced-motion: reduce`): the 3D background is decoration. A game is not decoration, but it still should not start moving on its own. The first version showed a "Play anyway" button in the HUD; with the frame of 0003 there is no visible HTML.

## Decision
- With reduced motion, the game shows one still frame and starts (`World.allowMotion()`) on the first press inside the frame: mouse, touch or a key (Space, W A S D, arrows).
- That press also starts the sound (0004), so both wait for the same gesture.
- The screen-reader text in the view says so.

## Options considered
| Option | For | Against |
|---|---|---|
| **Start on first press** (chosen) | The visitor chooses to move it; no UI needed | A still frame with no visible hint until the HTML UI exists |
| Ignore the setting in games | Simple | Starts motion the visitor asked to avoid |
| Keep a "Play anyway" HTML button | Explicit | Needs visible UI, which 0003 postpones |

## Consequences
When the HTML UI arrives (plan G5), a start screen should show the hint for everyone; the rule here stays as the fallback.

## Revisit when
A start/title screen exists.
