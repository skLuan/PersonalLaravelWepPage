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
    };
}

export { BlogLevel };
