# 0007. Prototypes ship to production unlisted (`noindex`) behind a short link

**Status:** Accepted · **Date:** 2026-12-20

## Context
Luan wants to show Project Cow (the GDD's short-term goal: a playable alpha in a production environment, good for game jams). It is a prototype: no start screen, no way back to the site, numbers not tuned. Production deploys on every push to `main` (tests first, `.github/workflows/deploy.yml`).

## Decision
- Ship it at `/{locale}/project-cow` with `robots: noindex,nofollow` and out of the sitemap and navigation: reachable by link only.
- Short link `/cow` (and `/{locale}/cow`) → 302 to `/{locale}/project-cow` in the visitor's language.
- Same analytics as the rest of the site (GA + Clarity) to see if people play.
- No migration, no new env var, no server change: a normal deploy.

## Options considered
| Option | For | Against |
|---|---|---|
| **Unlisted in production** (chosen) | A real URL to share; same pipeline | Anyone with the link sees a rough prototype |
| Staging subdomain | Separate from the portfolio | No staging exists (Phase 0b); more hosting work |
| Listed (sitemap, nav) | Discoverable | Not finished; plan G4 does this later |

## Consequences
Release checklist in `docs/project-cow.md` → Shipping. When it is "finished" (plan G4): drop `noindex`, add it to the sitemap and a link.

## Revisit when
The game has a start screen, a goal and a way back to the site.
