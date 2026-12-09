import { Level } from "./Level.js";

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
        squids: { ...Level.config.squids, maxSpeed: 2.2 },
        /**
         * The plankton economy (EcosystemDriver): the school feeds on the comb
         * jelly, the plants down the page and the sub's pellets. No predators
         * yet (E5). Plants sit on the open-water side first (the hero's right).
         */
        ecosystem: {
            seed: 3,
            rules: {},
            plants: [
                { fx: 0.55, z: -14 },
                { fx: -0.5, z: 22 },
                { fx: 0.5, z: 58 },
                { fx: -0.5, z: 94 },
                { fx: 0.5, z: 130 },
            ],
            predators: [],
            pellets: true,
        },
    };
}

export { HomeLevel };
