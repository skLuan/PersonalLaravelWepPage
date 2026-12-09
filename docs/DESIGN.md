# DESIGN: portfolio page ("Ping") and mobile header

Design notes for `/{locale}/portfolio` and the mobile header, written 2026-12-08
before building them. Later passes should stay consistent with this file.

## Brief

- **Subject:** David Luan Erazo, interactive designer and web developer in Cali, Colombia.
  Six real client sites in the `projects` table (Elavoe, Dr Carlos Gamboa, Constructora
  Gracol, Goddess Shape, Vidrios x Metro, Ecolitio), designed in Figma, built mostly on
  WordPress.
- **Audience:** clients and recruiters who arrive from the home page, the blog or a CV link.
- **Job:** show the work within one scroll, say what he does, make contact one tap away.
- **Luan's direction:** an interactive page like the home (the sub you steer over the sea of
  squids). Theme: the sea, the universe and digital space. "The black can be one, or all."
- **Constraints:** the existing Laravel/Blade + Tailwind + Three.js/Yuka stack, the shared
  `World` (one level per page), both themes, both languages, `npm test` + memory tests.

## Concepts

| | Idea | Anchor | Signature | O / F / Fe / P |
|---|---|---|---|---|
| **A. Ping** (material) | The page is a sonar. A ping is the same gesture at sea (sonar), in space (radio telescopes) and on a network (`ping`). The sub sends pings into one black; whatever echoes back is the work. | The site already has a sub the visitor steers; "ping" is literally the word that joins the three worlds Luan named. | Clicking the water sends a ring from the sub. Squids it passes light up as contacts, the specks it crosses flare. Hovering a project pings from that row. | 4 / 5 / 4 / 2 |
| B. Dive log (process) | Each project is a logbook entry from a dive: depth, gear (skills), coordinates (domain). | How a diver records a dive. | Entries stamp in as you descend. | 3 / 3 / 5 / 3 |
| C. One black (formal) | One particle field that is marine snow at the top, stars in the middle and pixels at the bottom. Scroll is depth. | Luan's "the black can be one, or all". | The field morphs from drifting snow to twinkling stars to a snapped pixel grid. | 4 / 4 / 4 / 3 |

**Pick A, with C as its ground.** A gives the interaction and the verb; C gives the scroll
story and keeps the concept alive between pings. B donates one detail: projects are listed
as contacts with their real domain.

## Concept card

```
Idea:        The portfolio is a sonar: you ping the dark, and the work echoes back.
Metaphor:    Sonar / radio telescope / network ping. Sea, space and screen share one black.
Signature:   A ping ring leaves the sub (click/tap the water, every few seconds at rest, or
             hover/focus a project). Squids it crosses glow like sonar contacts; the specks
             of the field flare as the front passes. (PortfolioLevel + components/abyssField.js
             + components/sonar.js)
Emotion:     Calm, deep, then a small jolt of discovery when the ring finds something.
Motion verb: Pulse and echo. Things appear as a front passes them: a ring expands, fades,
             leaves a brief glow. Nothing slides in from the side.
Screenshot:  The hero on the dark sea: a yellow ring halfway out from the sub, three squids
             lit inside it, the headline beside it.
```

## The driver

One variable, `depth` (0 → 1), owned by `PortfolioLevel`:

- 0 at the top of the page, 0.5 when the "Espacio / Space" band is centred in the viewport,
  1 when the "Pantalla / Screen" band is centred. Piecewise linear between the bands'
  cached offsets (read on load, resize and window `load`, never per frame).
- It eases toward its target in `tick()` (no jumps on fast scroll).
- It drives the particle field: shape (soft dot → star → square), colour, motion (drift up
  → twinkle → snap to a grid and blink like bits) and size.
- Idle: the field always drifts/twinkles a little, and the sub pings every ~6 s when nobody
  else has. Both stop under reduced motion (the World renders still frames).

## Art direction

**Palette** (existing tokens; GL-only tints marked):

| Role | Light | Dark |
|---|---|---|
| Ground | `skl-white-true` #FFFFFF | `skl-abyss` #060A13 |
| Ink | `skl-black` #0A090B | `skl-white` #D9D9D9 |
| Muted | ink 65 % | ink 70 % |
| Line | ink 10 % | ink 15 % |
| Accent | `skl-pink` #DC105F | `skl-yellow` #FFC030 |
| Ping | `skl-yellow` #FFC030 (the sub's colour) on both |
| Field (GL) | sea `skl-purple`, stars `skl-black`, pixels `skl-pink` | sea #9CC9D6 (GL only), stars #FFFFFF, pixels `skl-pink` / `skl-yellow` |

**Type:** Chakra Petch for the machine voice (display, labels, nav, the sonar readouts),
Literata for the human voice (descriptions, the about text). Display tracking −0.03em,
labels uppercase +0.14em at 12–13 px.

**Grid:** `max-w-[1120px]` with 20/32 px side padding (same as home). Desktop project rows
use a 12-column grid: index 1, title 5, meta 3, image 3.

**Shape:** pills for buttons and chips (`rounded-full`), 2 px radius for images; nothing in
between.

**Motion:** CSS transitions with one ease, `cubic-bezier(.2,.7,.1,1)`; 180 ms for small
things, 420 ms for panels, 2.4 s for a ping ring. Under reduced motion: no transitions on
the menu, no pings.

## Composition

```
HERO (open sea, no glass)          PROJECTS (glass)                 BAND (open sea)
┌───────────────────────────┐      ┌──────────────────────────┐     ┌────────────────────┐
│ PORTAFOLIO · 6 PROYECTOS  │      │ Proyectos   [Todos][WP]… │     │                    │
│                           │      │ 01 ● Elavoe     tags  [img]│    │   ESPACIO          │
│ Diseño interactivo        │      │ 02 ● Dr Gamboa  tags  [img]│    │   (huge outline)   │
│ y desarrollo web          │      │ …                          │    │ one line of copy   │
│ (concept line, Literata)  │      └──────────────────────────┘     └────────────────────┘
│ [Ver proyectos] [Escríbeme]│
│ Toca el agua: ping        │      WHAT I DO (glass)                BAND "PANTALLA"
└───────────────────────────┘      sticky label | two lists         ABOUT + CONTACT (glass)
```

Each section uses a different family: hero = poster over GL; projects = index list;
bands = single giant word; what I do = sticky label + split lists; about = portrait +
text; contact = one giant mail link.

## Mobile header

The old header held only the theme switch and languages; the menu was a pink "align
right" icon floating near the bottom right, which read as decoration, not as a menu.

- One sticky row on every page: theme switch, languages (compact), then on the right a
  **pill button with a label: "Menú" + two bars** that turn into an X ("Cerrar") when open.
  44 px tall, bordered, high contrast. The menu opens as a sheet under the header with large
  links (current page marked), social links and email.
- Back-to-top stays as a lone floating button at the bottom right (no bottom bar).

## Genericness test

- "Dark portfolio with particles" is what a generic model would make. What makes this one
  Luan's: the sub that already exists on the home is the instrument; the ping lights real
  agents (the squid school) rather than decoration; the three bands name the three blacks he
  asked for. Changed from the first draft: dropped a scroll-progress gauge (generic HUD) in
  favour of the bands, which carry the same information in the content.

## Not built (decisions)

- No GSAP/Lenis: the World's loop is the one clock, and native scroll is kept.
- No project detail pages yet (plan item); rows link to the live site.
- The about text is Luan's own; it was kept as written.
- The hero hint ("click the water to send a ping") is hidden under reduced motion on
  purpose: there are no pings then, so the hint would promise something that doesn't happen.
- Project descriptions come from the database in one language (English); see plan.md.
