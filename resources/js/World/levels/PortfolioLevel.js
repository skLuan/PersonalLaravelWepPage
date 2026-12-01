import { Level } from "./Level.js";

class PortfolioLevel extends Level {
    static id = "portfolio";

    static config = {
        ...Level.config,
        pathColor: "#101828",
        waypoints: [
            { x: -3, y: 0, z: -38 },
            { x: 17, y: 0, z: -38 },
            { x: 17, y: 0, z: 7 },
            { x: -15, y: 0, z: 5 },
        ],
        squids: { ...Level.config.squids, color: "#DC105F" },
    };
}

export { PortfolioLevel };
