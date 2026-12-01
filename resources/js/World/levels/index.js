import { PortfolioLevel } from "./PortfolioLevel.js";
import { BlogLevel } from "./BlogLevel.js";

/** Every level by id. Add new pages here. */
const levels = {
    [PortfolioLevel.id]: PortfolioLevel,
    [BlogLevel.id]: BlogLevel,
};

const defaultLevel = PortfolioLevel;

/**
 * Pick the level for a page: an explicit id (e.g. data-level on the canvas
 * container) wins, otherwise the URL path decides.
 */
function levelFor({ id = null, pathname = "/" } = {}) {
    if (id && levels[id]) return levels[id];
    const path = pathname.toLowerCase();
    if (path.includes("/blog")) return BlogLevel;
    if (path.includes("/portfolio")) return PortfolioLevel;
    return defaultLevel;
}

export { levels, levelFor, defaultLevel };
