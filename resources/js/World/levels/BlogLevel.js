import { Level } from "./Level.js";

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
        squids: { ...Level.config.squids, color: "purple" },
        /** The plankton economy, as on home (see HomeLevel): plants down the page, the sub's pellets. */
        ecosystem: {
            seed: 5,
            rules: {},
            plants: [
                { fx: -0.55, z: -10 },
                { fx: 0.55, z: 26 },
                { fx: -0.5, z: 62 },
                { fx: 0.5, z: 98 },
                { fx: -0.5, z: 134 },
                { fx: 0.5, z: 170 },
            ],
            predators: [],
            pellets: true,
        },
    };
}

export { BlogLevel };
