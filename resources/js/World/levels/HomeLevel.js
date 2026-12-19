import { Level } from "./Level.js";

/**
 * Predator lures on the reading pages (home, blog): one every 90 units (about
 * 3000 px of scroll) at the edges of the view, packed closer the longer the
 * visitor stayed away (every 3 days → one more per 90 units, at most 3).
 */
export const LURES = { from: 44, every: 90, fx: [-0.8, 0.78], absence: { perDays: 3, maxExtra: 2 } };

/**
 * Home page. The name and tagline fill the left of the hero, so on wide
 * screens the school loops through the open water on the right; on phones it
 * swims behind the title. The slowest school of the site: home is a calm page.
 */
class HomeLevel extends Level {
    static id = "home";

    static config = {
        ...Level.config,
        pathColor: "#DC105F",
        waypoints: [
            { x: 22, y: 0, z: -34 },
            { x: 50, y: 0, z: -30 },
            { x: 48, y: 0, z: 2 },
            { x: 24, y: 0, z: -4 },
        ],
        narrowWaypoints: [
            { x: -10, y: 0, z: -34 },
            { x: 12, y: 0, z: -36 },
            { x: 13, y: 0, z: -10 },
            { x: -9, y: 0, z: -6 },
        ],
        spawn: { x: [22, 48], z: [-30, -2] },
        // 10 slots: 5 alive at first, one more per post read (fosa/progress.js).
        squids: { ...Level.config.squids, maxSpeed: 2.2, count: 10 },
        /**
         * The plankton economy (EcosystemDriver): the school feeds on the comb
         * jelly, the plants down the page and the sub's pellets, and risks the
         * lures at the edges. Plants sit on the open-water side first (the
         * hero's right); the first lure waits below the hero.
         */
        ecosystem: {
            seed: 3,
            rules: {},
            plants: { from: -14, every: 36, fx: [0.55, -0.5] }, // one every 36 units to the page bottom
            predators: LURES,
            pellets: true,
            persist: true,
        },
    };
}

export { HomeLevel };
