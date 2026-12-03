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
    };
}

export { HomeLevel };
