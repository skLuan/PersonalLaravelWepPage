import { Level } from "./Level.js";
import { LURES } from "./HomeLevel.js";

class BlogLevel extends Level {
    static id = "blog";

    static config = {
        ...Level.config,
        pathColor: "#FFC030",
        waypoints: [
            { x: -3, y: 0, z: -38 },
            { x: 17, y: 0, z: -38 },
            { x: 10, y: 0, z: 4 },
            { x: -14, y: 0, z: -10 },
        ],
        squids: { ...Level.config.squids, color: "purple", count: 10 },
        /** The plankton economy, as on home (see HomeLevel): plants and lures down the page, the sub's pellets. */
        ecosystem: {
            seed: 5,
            rules: {},
            plants: { from: -10, every: 36, fx: [-0.55, 0.55] }, // one every 36 units to the page bottom
            predators: LURES,
            pellets: true,
            persist: true,
        },
    };
}

export { BlogLevel };
