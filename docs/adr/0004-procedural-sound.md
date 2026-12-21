# 0004. Sound is synthesised with the Web Audio API, no audio files; the UFO's sound is its noise

**Status:** Accepted · **Date:** 2026-12-20

## Context
The GDD lists "Sonido de la nave" and "Sistema antisonido", and asks to "use the audio prototype (visualisation) as a stealth component". The game already has a noise value (speed² of the UFO) that scares cows, drawn as a ring. There are no sound assets, and the site loads nothing heavy up front.

## Decision
`resources/js/World/games/cow/audio.js` (`CowSound`) builds a small Web Audio graph on the first press:

- **Engine hum**: two detuned oscillators through a low-pass filter. Pitch, filter and volume follow `ufo.noise`, so what you hear is exactly what the cows hear (the ring and the sound are the same number).
- **Beam**: a filtered noise buffer that fades in while the beam is on, wobbling while it holds a cow.
- **One-shots** from game events: `grab` (rising tone), `abduct` (chime), `collect` (plop), `scared` (a short synthetic moo, rate-limited), `drop` (falling tone).
- A master gain with a limiter (`DynamicsCompressor`). `M` mutes; the choice is kept in `localStorage` (`game.cow.muted`).
- The `AudioContext` is created and resumed inside a user gesture (browsers block autoplay), suspended when the tab is hidden and closed in `dispose()`.

## Options considered
| Option | For | Against |
|---|---|---|
| **Synthesised Web Audio** (chosen) | 0 kB of assets; parameters follow the game continuously; nothing to license | Synthetic sound; tuning by code |
| Audio files (OGG/MP3) + `<audio>` | Real recorded moos | Downloads, licences, no continuous control, latency on mobile |
| three.js `PositionalAudio` | 3D panning | Needs an `AudioListener` on the camera and files; panning adds little in a top-down view |
| Howler.js | Sprites, fallbacks | A dependency for what Web Audio does natively |

## Consequences
- jsdom has no `AudioContext`: `CowSound` does nothing when it is missing (unit tests stay green, old browsers stay silent).
- No sound until a user gesture, by browser policy: the menu's Play (0008), or the first press on pages without a menu (0006). Paused = audio suspended.
- Sound files can still come later (recorded moos) by adding buffers to the same class.

## Revisit when
Recorded sounds or music are wanted, or several games need sound: then move the shared parts (context, master, mute) to `World/systems/`.
