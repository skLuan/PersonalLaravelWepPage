# Ecosystem: "La Fosa" (game design)

Design notes for the next stage of the 3D background: a living ecosystem that
the visitor shapes only indirectly. Decided with Luan on 2026-12-08, in
discussion, before any of it was built. The build order is Phase 2b in
[plan.md](plan.md). The portfolio's visual concept ("Ping") is in
[DESIGN.md](DESIGN.md); the engine is described in [architecture.md](architecture.md).

Status (2026-12-19): **partly built**. Running on home and blog: the plankton
economy (avatar, plants, drifting plankton, the sub's pellets), predator lures,
absence, the life cycle with the star and the nest, the HUD, reading progress
and persistence (E0–E7, E9, E9b in [plan.md](plan.md)), and sound (E13b). Not
built yet: nests and points, the home tutorial and zones, the blog reef, the
portfolio school, the newsletter, the collective v2. Notes marked **Built** below say how
the design turned out in code; the engine side is in
[architecture.md](architecture.md) → Ecosystem on the pages.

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
- Exploring the **scenery** is allowed and can be rewarded (touching a nebula,
  finding a hidden spot): it changes the world around the school, never a
  creature directly.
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
- **Day is 06:00–18:00** local time; the rest is night.
- Stored as: auto = no `localStorage.theme`; `"light"`/`"dark"` = chosen;
  `"system"` (only the Filament admin writes it) = the OS, shown as auto.
- Open: how this coexists with Filament, which shares `localStorage.theme` and
  reads `system` as "follow the OS".

## Actors

| Actor | What it is | Rules |
|---|---|---|
| **Avatar** | The visitor's presence: a low-poly, procedural **comb jelly** (ctenophore): transparent, with its own light and the rainbow shimmer of its comb rows. Follows the pointer / last touch. | **Always emits plankton** (shader/particles around its light), always enough for the school to survive, so the school never leaves the visitor wherever they are on the page. |
| **Squid school** | The current squids. | Each squid has **hunger**. Minimum **5** squids; the maximum grows with posts read, **capped at 10** for now (raise it after a performance test). Squids can **die**. |
| **Submarine** | Another explorer of the abyss (NPC). | Patrols on its own and drops a little food (today's `FoodDropper`). Never controlled by the visitor. |
| **Predator light** | A faint **red** light in the dark (anglerfish-like lure). Red for now, out of visual habit; the colour may change later. | Makes **a little** plankton. A **hungry** squid may go for it, with some probability, and get caught. So predators are part of the plankton economy, indirectly. The lure flickers before it strikes, so losses feel fair. |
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

## Absence

Being away for a long time **increases the number of predators on every
level** (capped, so a returning visitor still has a chance). Nothing else is
lost while away.

**Built (E5):** home and blog lay one lure every 90 units down the page (about
3000 px of scroll), at the view's edges, starting below the hero. Every 3 days
away adds one more per 90 units, up to 3 per 90 (`LURES.absence` in
`HomeLevel.js`). "Away" is the gap between the last two visits (a visit = a
page load more than 30 min after the previous one). The lab keeps its own
fixed predators.

## Tutorial (home)

The home page teaches the game without text walls:

1. **Hero:** the squids swim near the header, with one or two food sources
   close by, so they loop between them and the avatar as soon as the visitor
   first moves the pointer or touches the screen.
2. **Second section:** a view of the world with **three posts as unopened reef
   seeds** and a short line inviting the visitor to read one. Each reef shows a
   **speech bubble** with the post's title and a little of its text, which
   shows they can be clicked.

## Reading a post

A post counts as **read** when the visitor reaches its end **and** has spent a
minimum time on it. The minimum is set below the average so fast readers are
not punished: initially `words / 450 wpm` (average adult silent reading is
around 240 wpm), with a small floor. Calibrate with real numbers. Translations
of the same post (`translation_group`) count once.

**Built (E9):** `resources/js/fosa/reading.js`, on every page (posts have no
canvas). "End" = a sentinel after the body has been on screen; "time" = time
with the tab visible, at least `words / 450 wpm` and never under 15 s. When it
counts, a short note under the post says so and how big the school can now be.
Drafts previewed by an admin count for nothing.

## Nests and points

- At least **three nest checkpoints** per page: at the top, in the middle and at
  the end. Each time the school reaches a nest, the visitor earns **a point**.
  Points are the currency for the later mechanics (light power, light quality,
  plankton regeneration).
- **Hidden points** inside page interactions, for example:
  - **Scroll patterns:** scrolling in a given rhythm or pattern earns points.
  - **Exploration:** touching a nebula (or another piece of scenery) gives more
    plankton.
- Which nest is "the nest" at the end of a cycle (where the eggs hatch) is the
  nearest one, next to the star.

## End of a cycle (all squids dead)

Not a "game over" screen. Like Rain World's cycles:

1. The last squid dies; the avatar's light dims.
2. For the first time the **star** at the bottom is fully visible.
3. The camera drifts down to the **nest** next to the star; eggs hatch (the
   respawn animation); the **generation** counter goes up.
4. At that moment the **newsletter** shows, softly, without blocking anything
   (the visitor can also just wait for the hatch and watch).

**Built (E6), steps 1–3:** `systems/Hatchery.js`, over the sim's 8 s hatch
delay: the jelly dims, the star shows, the camera sinks toward the nest, seven
eggs swell, beat and hatch, the camera rises and the new generation swims up.
The nest is right below the view where the cycle ended (centre of the screen);
the new generation of 5 hatches there. Near the bottom of any page the star
glimmers faintly ("there is a star nearby"). If the visitor leaves during an
ending, the next page starts the next generation directly. Step 4 waits for
the newsletter (E12).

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

**Built (E7):** a small squid button with "alive/room" in the desktop navbar
that opens a panel, and a collapsible section in the mobile menu. Rows: squids
(alive of room), fed (the school's hunger as a percentage, only on pages with
a live world), generation, posts read, light (day/night). Points are not shown
until they exist (E6b). It opens by itself on the first visit only, explains
itself in one line, holds the reset and links to the privacy policy. Without
JavaScript it isn't shown.

## Persistence

- **v1, personal:** `localStorage`, versioned schema, only ids and counters
  (posts read, projects opened, generation, points, last visit, subscribed
  flag). No cookies.
- A **reset button in the main menu** clears it (with a confirmation).
- The privacy policy (`/{locale}/privacy-policy`, today English-only and
  hard-coded in the view) must describe this storage next to the existing
  Clarity and Google Analytics sections, and be translated.
- **v2, collective:** anonymous aggregated counters on the server (reads per
  post, subscribers, maybe generations), rate-limited. The v1 events are shaped
  so they can be sent later.

**Built (v1, E7 + E9b):** `resources/js/fosa/progress.js`, one key `fosa`:
`{ v: 1, since, seen, visits, away, generation, school, points, read[],
projects[], subscribed }` (times in ms, `read` = translation groups, `projects`
= slugs; `school` = squids alive when the visitor left, `null` before the
first world). Anything malformed is repaired on read; with storage blocked it
lives in memory for the page. The school is saved when it changes (a death, a
birth, a hatch) and when the page unloads. Reset: "Start over" in the HUD
(asks first). The privacy policy is now in both languages and has a section on
this key (`#fosa`). Known limit: two open tabs with worlds each save their own
school; the last one to save wins.

## Sound

Off by default, and only ever started by the visitor (a "Sound" switch in the
HUD). It follows the same golden rule: the visitor doesn't play it, it plays
what the ecosystem does.

**Built (E13b, on Tone.js since 2026-12-20):** generated live, no recordings
(`resources/js/fosa/sound.js`). Everything runs on one clock (72 BPM at rest),
so events land on the beat and the piece stays in A minor pentatonic:

- **The abyss:** a slow pad on the root and fifth with a chorus and a filter
  that breathes, a sub an octave below, and filtered brown noise for the
  water. Day opens the filters ("there is something above"); night closes
  them.
- **Hunger:** a hungry school makes the pad wobble (a vibrato that deepens as
  the school starves).
- **The school is the melody:** eighth notes that walk one pentatonic step per
  squid alive: 2 squids hum between two notes, 10 squids climb almost two
  octaves; more squids, more notes.
- **Life:** two bell notes when a squid is born, a tone that falls for as long
  as a starved squid sinks (2.6 s), a thump with a muffled hiss when a lure
  catches one.
- **The end of a cycle:** the pad dims, a wide chord swells as the star shows,
  the tempo climbs to 116 BPM with a heartbeat while the eggs get ready, and
  the hatch is a rising arpeggio; then the tempo eases back.

It plays only where a school swims (home, blog, lab, demo), only after a
gesture (browser rule), and falls silent when the tab is hidden. Levels were
checked on an offline render (no clipping, peak about −10 dBFS), not by ear on
real speakers yet.

**Music mode (lab, 2026-12-20):** the first step towards a space for DJs. In
the lab a song file, the line in or a MIDI machine drives the school (bass =
speed, beats and highs = glow, MIDI notes = pellets, MIDI clock = tempo), and
La Fosa's sound follows the song's tempo, beat and chosen key. Next steps, not
built: the same on `/demo` for a projector, an OSC bridge for software that
doesn't speak MIDI, and mapping more controls.

## Later mechanics (not in the first version)

- **Light power:** the radius of the avatar's light.
- **Light quality:** e.g. little light but a lot of plankton (a trade-off).
- **Plankton regeneration:** how fast sources recover.

They are bought with the **points** from nests and hidden interactions (see
"Nests and points").

## Open questions

- Exact tuning of hunger, feeding, regeneration and predator odds: decided by
  running the simulation (plan E0) and calibrating.
- Which scroll patterns earn points, and how a visitor can learn they exist.
- How the later mechanics are spent (where the points are used: the nest?).
- Sound: built (see Sound), on Tone.js since 2026-12-20; still to decide by ear
  whether it suits the site, and whether the portfolio gets sonar pings.
