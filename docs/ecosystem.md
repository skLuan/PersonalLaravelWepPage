# Ecosystem: "La Fosa" (game design)

Design notes for the next stage of the 3D background: a living ecosystem that
the visitor shapes only indirectly. Decided with Luan on 2026-12-08, in
discussion, before any of it was built. The build order is Phase 2b in
[plan.md](plan.md). The portfolio's visual concept ("Ping") is in
[DESIGN.md](DESIGN.md); the engine is described in [architecture.md](architecture.md).

Status: **design**. Nothing here is implemented yet, except the submarine food
(`systems/FoodDropper.js`), which is the seed of the plankton economy.

## Concept

An abyss that could be the bottom of the sea or the depth of space: marine snow
looks like star dust. The emotional line is **"we are not that deep"** / **"there
is a star nearby"**: it's dark, but there is always some light.

- **By day** light shafts come down from the surface: there is something above.
- **By night** the surface goes dark; the light left comes from the avatar, the
  bioluminescence and, at the bottom, **the star** (seen fully only at the end
  of a cycle, next to the nest).

References: **Rain World** (an ecosystem that runs without you; predators and
prey; procedural creature animation; cycles), **Subnautica** (bioluminescence,
wonder and fear of the deep), **Loop Hero** (you never control the hero, you
place things and the loop reacts; idle progress).

## The golden rule: indirect play

**The visitor never plays with the ecosystem directly.** This holds on every
page, not only home.

- Allowed: **watch, inspect and navigate**. Hovering a creature or coral can say
  what it is; clicking a seed in the blog reef can open its post.
- Never: drag, kill, feed by hand, or click a creature to change it.
- Everything changes as a consequence of what the visitor does on the page:
  where the pointer is, scrolling, reading posts, opening projects, the theme,
  the time of day, subscribing.

Check every new mechanic against this rule.

## Light and time

- The theme toggle gets **three states**: **auto** (default), **light**, **dark**.
- **Auto:** the visitor's local hour **at page entry** decides day (light
  theme) or night (dark theme). It is fixed for the visit, never flips mid-page.
- An explicit light/dark choice overrides it **globally**: page and world.
- Day/night changes the world: light shafts, how far light reaches, which
  creatures show, how strong bioluminescence looks.
- Open: the exact hours (e.g. 06:00–18:00 = day), and how this coexists with
  Filament, which shares `localStorage.theme` and reads `system` as "follow the
  OS".

## Actors

| Actor | What it is | Rules |
|---|---|---|
| **Avatar** | The visitor's presence: a small light-emitting creature or a transparent probe (candidate: a low-poly, procedural **comb jelly**). Follows the pointer / last touch. | **Always emits plankton** (shader/particles around its light), always enough for the school to survive, so the school never leaves the visitor wherever they are on the page. |
| **Squid school** | The current squids. | Each squid has **hunger**. Minimum **5** squids; the maximum grows with posts read. Squids can **die**. |
| **Submarine** | Another explorer of the abyss (NPC). | Patrols on its own and drops a little food (today's `FoodDropper`). Never controlled by the visitor. |
| **Predator light** | A faint light in the dark (anglerfish-like lure). | Makes **a little** plankton. A **hungry** squid may go for it, with some probability, and get caught. So predators are part of the plankton economy, indirectly. The lure should be visible (flicker) so losses feel fair. |
| **Bioluminescent plants** | Fixed food sources in a level. | Feed the school for ~10 s, then are depleted and **regenerate** over time. |
| **Drifting plankton** | Plankton floating around, also off-screen in the shadows, like star dust or sea dust. | Appears procedurally; lets hungry squids split off toward it. |
| **Portfolio school** | One creature per project, a school of its own. | Lives inside the portfolio's "Ping" concept (sonar contacts). Opening a project's detail lights its creature. |

## The plankton economy (the "loop")

The loop is **not a fixed path**. It is a cycle between food sources:

1. The school picks the nearest source that can feed **all** of it.
2. It feeds there (e.g. 10 s on a plant) until the source runs low.
3. It moves to the next source that can feed everyone, giving the previous one
   time to regenerate.
4. As the visitor scrolls down the page, the candidate sources change with the
   viewport, so the loop updates as they go down.

Each squid's hunger drops over time and rises while eating. A **very hungry**
squid leaves the school for the nearest source that is enough for it alone
(drifting plankton, a predator's lure); it may get **lost**. A squid that
**starves** sinks away from the viewer into the dark and goes out.

Because the avatar always makes enough plankton, a visitor who keeps the
pointer near the school keeps it alive; the risk comes from hungry squids
splitting off and from predator lights.

Home page sections are **zones of the level** (light, fauna, predators or
helpers). They change the ecosystem but are no longer part of the loop.

## End of a cycle (all squids dead)

Not a "game over" screen. Like Rain World's cycles:

1. The last squid dies; the avatar's light dims.
2. For the first time the **star** at the bottom is fully visible.
3. The camera drifts down to the **nest** next to the star; eggs hatch (the
   respawn animation); the **generation** counter goes up.
4. At that moment the **newsletter** shows, softly, without blocking anything
   (the visitor can also just wait for the hatch and watch).

## Newsletter (waiting list)

- It is the blog newsletter, a new feature.
- Subscribing makes something happen: a **guardian creature** of the visitor's
  own is born at the nest (procedural, from a random seed, **never** derived
  from the email). In v2 each subscriber is also a light in the collective reef.
- **Medium:** Luan has subscribers there. As of 2026-12-08 Medium lets a writer
  **import** an email list (CSV/TXT, Settings → Publishing → Import email
  subscribers, under Medium's Email Import Terms) and **export** an existing
  one, but new subscribers' emails are no longer shared with writers, and no
  public API for this was found. Proposed: our own list (double opt-in) in
  Laravel; periodically export it and import it into Medium by hand; keep
  cross-posting to Medium. Verify before building.

## HUD

A collapsible panel, as a section of the main menu: squids alive / maximum,
generation, the school's hunger, posts read, day or night. Hidden by default
after the first visit.

## Persistence

- **v1, personal:** `localStorage`, versioned schema, only ids and counters
  (posts read, projects opened, generation, subscribed flag). No cookies. The
  privacy policy must say what is stored. A way to reset it.
- **v2, collective:** anonymous aggregated counters on the server (reads per
  post, subscribers, maybe generations), rate-limited. The v1 events are shaped
  so they can be sent later.

## Later mechanics (not in the first version)

- **Light power:** the radius of the avatar's light.
- **Light quality:** e.g. little light but a lot of plankton (a trade-off).
- **Plankton regeneration:** how fast sources recover.

Open: how they are earned (they need an indirect currency, see below).

## Open questions

- What counts as "reading" a post (end reached + minimum time? Translations of
  the same post count once?).
- What happens while the visitor is away (idle progress, but never punishing:
  squids must not all be dead when they come back).
- How the later mechanics are earned (generations survived, posts read, a
  resource gathered by the school).
- The avatar's final form (comb jelly, probe or another creature).
- Population cap for performance (posts read can be many).
- Sound (Subnautica relies on it): off by default if any.
